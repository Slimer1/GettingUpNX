// Switch replacement for Getting Up's Xbox sound layer. See gu_sound.h.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <threads.h>
#include "gu_sound.h"
#include "gu_adpcm.h"
#include "gu_wma.h"
#include "gu_file.h"

#define SLOTS        40         // the 24 voices plus ones fading to silence over a few milliseconds
#define RAMP_FRAMES  240        // 5 ms: how fast a volume change is spread out, to avoid clicks
#define LOAD_PIECE   0x10000
#define HEADROOM     0.7943282f // the game gives every sound 2 dB of headroom (SetHeadroom 200)
#define OCCLUDE_TIME 0.3f       // 300 ms

// Music is read 0.74 s at a time, about 6 s ahead. (The Xbox kept 1.1 s of decoded sound.)
#define PIECE_PACKETS 2
#define PIECES        8
#define MUSIC_RATE    44100

typedef struct {
    GuAioFile *aio[2];          // intro (may be NULL), track
    GuWmaInfo  wma[2];
    int        file;            // the one being read
    uint32_t   at;              // next packet to read from it
    bool       loop, reading, done;
    uint32_t   filled, played;  // pieces, counted up for ever
    struct { int file; uint32_t packet, count; } piece[PIECES];
    uint32_t   used;            // packets taken from the piece being played
    GuWma     *decoder;
    uint32_t   left, skip;      // frames to play of the track being decoded, and to drop first
    float      pcm[2][GU_WMA_FRAME];    // the frame being played
    uint8_t    buf[PIECES][PIECE_PACKETS][GU_WMA_PACKET];
} Stream;

struct GuSample {
    Stream    *stream;          // music, otherwise NULL
    uint8_t   *file;
    uint32_t   size, at;        // at: bytes requested so far
    uint32_t   base;            // where it starts inside the .rpx
    GuAioFile *aio;             // set while loading
    GuWav      wav;
    bool       ready, failed;
    GuSample  *next;
};

typedef struct { char name[32]; uint32_t offset, size, stamp; } RpxEntry;
struct GuDialogue { char path[GU_PATH_MAX]; int count; RpxEntry *e; };

typedef struct {
    GuVoice       id;           // 0 = free slot
    GuSample     *s;
    GuSoundParams p;
    int32_t       category;
    uint32_t      updates;
    float         fade, fadeRate;   // level and change per second
    bool          fadingOut, paused, dying;
    float         occluded;     // smoothed volume factor
    float         distSq;
    // Mixer state
    bool          started, ended;
    float         gain[2], target[2], delta[2];
    int           ramp;
    double        step, frac;
    uint32_t      block;
    int           inBlock, blockLen, tail, playing;     // music: block counts frames, playing is which file
    int16_t       pcm[GU_ADPCM_SAMPLES];
    float         h[2][4];      // the four samples around the play position, per channel
} Voice;

static Voice     s_v[SLOTS];
static GuSample *s_loading, *s_streams;
static uint32_t  s_gaps;
static GuVoice   s_nextId;
static mtx_t     s_lock;
static bool      s_init, s_listener;
static float     s_lpos[3], s_lfwd[3], s_lup[3];
static float     s_master, s_effects, s_voices, s_music, s_warmUp;
static uint32_t  s_updates;
static void    (*s_feed)(void *user, float *out, int count);
static void     *s_feedUser;

static float clampf(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }

bool gu_sound_init(void)
{
    if (s_init || mtx_init(&s_lock, mtx_plain) != thrd_success) return false;
    memset(s_v, 0, sizeof(s_v));
    s_loading = s_streams = NULL;
    s_gaps = 0;
    s_nextId = 1;
    s_listener = false;
    s_master = s_effects = s_voices = s_music = 1.0f;
    s_warmUp = 0.0f;
    s_updates = 0;
    s_feed = NULL;
    s_init = true;
    return true;
}

static void free_stream(GuSample *s)
{
    for (int i = 0; i < 2; i++) if (s->stream->aio[i]) gu_aio_close(s->stream->aio[i]);
    free(s->stream->decoder);
    free(s->stream);
    free(s);
}

void gu_sound_exit(void)
{
    if (!s_init) return;
    memset(s_v, 0, sizeof(s_v));
    for (GuSample *s = s_streams, *next; s; s = next) { next = s->next; free_stream(s); }
    s_streams = NULL;
    mtx_destroy(&s_lock);
    s_init = false;
}

void gu_sound_default_params(GuSoundParams *p)
{
    memset(p, 0, sizeof(*p));
    p->volume = 100.0f;
    p->pitch = 1.0f;
    p->minDist = 100.0f;
    p->maxDist = 1000.0f;
}

// ---- samples ----

static bool finish_sample(GuSample *s)
{
    s->ready = gu_wav_parse(s->file, s->size, &s->wav);
    s->failed = !s->ready;
    return s->ready;
}

GuSample *gu_sample_load(const char *path)
{
    GuSample *s = calloc(1, sizeof(*s));
    GuAioFile *f;
    if (!s) return NULL;
    if (gu_aio_open(path, &s->size, &f) != GU_IO_OK) { free(s); return NULL; }
    s->file = malloc(s->size ? s->size : 1);
    bool ok = s->file && gu_aio_read_sync(f, 0, s->size, s->file) == GU_IO_OK;
    gu_aio_close(f);
    if (!ok || !finish_sample(s)) { free(s->file); free(s); return NULL; }
    return s;
}

GuDialogue *gu_dialogue_open(const char *path)
{
    // Header: version (1), line count, 24 unused bytes. Then 44 bytes per line, sorted by name.
    uint32_t head[2], size;
    GuAioFile *f;
    if (strlen(path) >= GU_PATH_MAX || gu_aio_open(path, &size, &f) != GU_IO_OK) return NULL;
    GuDialogue *d = calloc(1, sizeof(*d));
    bool ok = d && size >= 32 && gu_aio_read_sync(f, 0, 8, head) == GU_IO_OK && head[0] == 1 &&
              head[1] <= (size - 32) / sizeof(RpxEntry);
    if (ok) {
        strcpy(d->path, path);
        d->count = (int)head[1];
        d->e = malloc(head[1] * sizeof(RpxEntry) + 1);
        ok = d->e && gu_aio_read_sync(f, 32, head[1] * (uint32_t)sizeof(RpxEntry), d->e) == GU_IO_OK;
    }
    gu_aio_close(f);
    if (!ok) { if (d) free(d->e); free(d); return NULL; }
    for (int i = 0; i < d->count; i++) d->e[i].name[31] = '\0';
    return d;
}

void gu_dialogue_close(GuDialogue *d) { if (d) { free(d->e); free(d); } }
int gu_dialogue_count(const GuDialogue *d) { return d->count; }
const char *gu_dialogue_name(const GuDialogue *d, int i) { return d->e[i].name; }

static int compare_names(const char *a, const char *b)      // ignoring case
{
    for (;; a++, b++) {
        int x = *a >= 'A' && *a <= 'Z' ? *a + 32 : *a, y = *b >= 'A' && *b <= 'Z' ? *b + 32 : *b;
        if (x != y || !x) return x - y;
    }
}

GuSample *gu_dialogue_load(GuDialogue *d, const char *line)
{
    int lo = 0, hi = d->count - 1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2, c = compare_names(line, d->e[mid].name);
        if (c < 0) hi = mid - 1;
        else if (c > 0) lo = mid + 1;
        else { lo = mid; break; }
    }
    if (lo > hi) return NULL;

    GuSample *s = calloc(1, sizeof(*s));
    if (!s) return NULL;
    s->size = d->e[lo].size;
    s->base = d->e[lo].offset;
    s->file = malloc(s->size ? s->size : 1);
    if (!s->file || gu_aio_open(d->path, NULL, &s->aio) != GU_IO_OK) { free(s->file); free(s); return NULL; }
    mtx_lock(&s_lock);
    s->next = s_loading;
    s_loading = s;
    mtx_unlock(&s_lock);
    return s;
}

// One step per update: queue the next 64 KB once the last piece has arrived. Call with s_lock held.
static void poll_loading(void)
{
    for (GuSample **link = &s_loading; *link; ) {
        GuSample *s = *link;
        if (gu_aio_busy(s->aio)) { link = &s->next; continue; }
        if (s->at < s->size) {
            uint32_t n = s->size - s->at < LOAD_PIECE ? s->size - s->at : LOAD_PIECE;
            if (gu_aio_read(s->aio, s->base + s->at, n, s->file + s->at) == GU_IO_OK) s->at += n;
            link = &s->next;
            continue;
        }
        gu_aio_close(s->aio);
        s->aio = NULL;
        finish_sample(s);
        *link = s->next;
        s->next = NULL;
    }
}

// ---- music streams ----

// Takes in a finished read and starts the next. Runs in the mixer, so music carries on while the game is
// busy loading; neither call waits for the card. Call with s_lock held.
static void poll_stream(Stream *m)
{
    if (m->reading) {
        if (gu_aio_busy(m->aio[m->file])) return;
        m->at += m->piece[m->filled++ % PIECES].count;
        m->reading = false;
        if (m->at == m->wma[m->file].packets) {
            m->at = 0;
            if (m->file == 0) m->file = 1;
            else if (!m->loop) m->done = true;
        }
    }
    if (m->done || m->filled - m->played == PIECES) return;
    uint32_t left = m->wma[m->file].packets - m->at, n = left < PIECE_PACKETS ? left : PIECE_PACKETS;
    uint8_t *dst = m->buf[m->filled % PIECES][0];
    memset(dst, 0, n * GU_WMA_PACKET);      // a failed read is heard as silence, not as noise
    m->piece[m->filled % PIECES].file = m->file;
    m->piece[m->filled % PIECES].packet = m->at;
    m->piece[m->filled % PIECES].count = n;
    m->reading = gu_aio_read(m->aio[m->file], m->wma[m->file].start + m->at * GU_WMA_PACKET, n * GU_WMA_PACKET, dst) == GU_IO_OK;
}

static bool open_music(Stream *m, int i, const char *name)
{
    char path[GU_PATH_MAX];
    uint8_t head[GU_WMA_HEAD];
    uint32_t size;
    if (snprintf(path, sizeof(path), "music\\%s.wma", name) >= (int)sizeof(path)) return false;
    if (gu_aio_open(path, &size, &m->aio[i]) != GU_IO_OK) { m->aio[i] = NULL; return false; }
    return size >= sizeof(head) && gu_aio_read_sync(m->aio[i], 0, sizeof(head), head) == GU_IO_OK &&
           gu_wma_open(head, sizeof(head), size, &m->wma[i]);
}

GuVoice gu_music_play(const char *name, const char *intro, const GuSoundParams *p)
{
    GuSample *s = calloc(1, sizeof(*s));
    Stream *m = s ? calloc(1, sizeof(*m)) : NULL;
    if (!m) { free(s); return 0; }
    s->stream = m;
    m->loop = p->loop;
    m->file = intro ? 0 : 1;
    m->decoder = gu_wma_new();
    if (!m->decoder || !open_music(m, 1, name) || (intro && !open_music(m, 0, intro))) {
        free_stream(s);
        return 0;
    }
    s->wav.rate = MUSIC_RATE;
    s->ready = true;
    GuSoundParams q = *p;
    q.is3D = false;
    GuVoice v = gu_sound_play(s, &q, GU_SOUND_MUSIC);
    if (!v) { free_stream(s); return 0; }
    mtx_lock(&s_lock);
    s->next = s_streams;
    s_streams = s;
    mtx_unlock(&s_lock);
    return v;
}

// Takes music that has stopped, and whose last read is over, off the list. Call with s_lock held, but free
// the result without it: closing files can be slow and would hold up the mixer.
static GuSample *take_stopped_music(void)
{
    GuSample *gone = NULL;
    for (GuSample **link = &s_streams; *link; ) {
        GuSample *s = *link;
        bool used = s->stream->reading && gu_aio_busy(s->stream->aio[s->stream->file]);
        for (int i = 0; i < SLOTS; i++) used |= s_v[i].id && s_v[i].s == s;
        if (used) { link = &s->next; continue; }
        *link = s->next;
        s->next = gone;
        gone = s;
    }
    return gone;
}

uint32_t gu_music_gaps(void) { return s_gaps; }

bool gu_sample_ready(const GuSample *s) { return s->ready; }
bool gu_sample_failed(const GuSample *s) { return s->failed; }
float gu_sample_length(const GuSample *s) { return s->ready ? (float)s->wav.samples / s->wav.rate : 0.0f; }

void gu_sample_free(GuSample *s)
{
    if (!s) return;
    mtx_lock(&s_lock);
    for (int i = 0; i < SLOTS; i++)
        if (s_v[i].id && s_v[i].s == s) s_v[i].id = 0;
    for (GuSample **link = &s_loading; *link; link = &(*link)->next)
        if (*link == s) { *link = s->next; break; }
    mtx_unlock(&s_lock);
    if (s->aio) gu_aio_close(s->aio);       // waits for a read still writing into s->file
    free(s->file);
    free(s);
}

// ---- voices ----

// Voices the game can see: in use and not already on their way out of the mixer.
static bool live(const Voice *v) { return v->id && !v->dying; }

static Voice *find(GuVoice id)
{
    for (int i = 0; id && i < SLOTS; i++)
        if (s_v[i].id == id && live(&s_v[i])) return &s_v[i];
    return NULL;
}

static void kill_voice(Voice *v)
{
    if (!v->started || v->paused || v->ended) v->id = 0;
    else v->dying = true;                   // the mixer takes it to silence, then frees it
}

static void fade_out(Voice *v, float seconds)
{
    if (seconds <= 0.01f) { kill_voice(v); return; }
    if (v->fadingOut) return;
    v->fadeRate = -1.0f / seconds;          // the Xbox jumps back to full volume here; this does not
    v->fadingOut = true;
}

static float distance_sq(const float a[3], const float b[3])
{
    float x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
    return x * x + y * y + z * z;
}

int gu_sound_millibels(float v)
{
    if (!(v >= 0.01f)) return -6000;
    if (v > 1.0f) v = 1.0f;
    int mb = (int)(log10f(v) * 2000.0f);
    return mb < -6000 ? -6000 : mb;
}

// Works out left and right volume and the play speed. Call with s_lock held.
static void refresh(Voice *v)
{
    const GuSoundParams *p = &v->p;
    float vol = p->volume * 0.01f * v->fade * s_master * s_warmUp;
    vol *= v->category == GU_SOUND_VOICE ? s_voices : v->category == GU_SOUND_MUSIC ? s_music : s_effects;
    float pan = 0.0f;
    if (p->is3D) {
        float near_ = 0.0f;
        if (s_listener) {
            float d = sqrtf(v->distSq);
            if (d <= p->maxDist) near_ = d < p->minDist ? 1.0f : 1.0f - (d - p->minDist) / (p->maxDist - p->minDist);
            if (d > 1.0f) {
                // right = up x forward
                float r[3] = { s_lup[1] * s_lfwd[2] - s_lup[2] * s_lfwd[1],
                               s_lup[2] * s_lfwd[0] - s_lup[0] * s_lfwd[2],
                               s_lup[0] * s_lfwd[1] - s_lup[1] * s_lfwd[0] };
                float n = sqrtf(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]);
                if (n > 1e-6f)
                    pan = ((p->pos[0] - s_lpos[0]) * r[0] + (p->pos[1] - s_lpos[1]) * r[1] +
                           (p->pos[2] - s_lpos[2]) * r[2]) / (n * d);
            }
        }
        vol *= near_ * near_ * near_ * v->occluded;     // distance is linear, then cubed (0x214390)
    }
    if (p->muted) vol = 0.0f;
    bool stereo = v->s->stream != NULL;
    int mb = gu_sound_millibels(vol);
    float g = mb <= -6000 ? 0.0f : powf(10.0f, mb / 2000.0f) * HEADROOM;
    float a = (clampf(pan, -1.0f, 1.0f) + 1.0f) * 0.78539816f;
    float l = stereo ? g : g * cosf(a), r = stereo ? g : g * sinf(a);
    if (l != v->target[0] || r != v->target[1]) {
        v->target[0] = l;
        v->target[1] = r;
        if (v->started) {
            v->ramp = RAMP_FRAMES;
            for (int c = 0; c < 2; c++) v->delta[c] = (v->target[c] - v->gain[c]) / RAMP_FRAMES;
        }
    }
    if (!v->started) { v->gain[0] = l; v->gain[1] = r; }    // start at full attack
    if (v->s->ready) v->step = clampf(v->s->wav.rate * p->pitch, 188.0f, 191983.0f) / GU_MIX_RATE;
}

// 0x214710: keeps one sound from piling up. Call with s_lock held.
static bool same_sound_ok(const GuSample *s, const GuSoundParams *p)
{
    Voice *far_ = NULL;
    int copies = 0;
    for (int i = 0; i < SLOTS; i++) {
        Voice *v = &s_v[i];
        if (!live(v) || v->s != s || v->fadingOut) continue;
        if (v->updates < 3) return false;
        copies++;
        if (!far_ || v->distSq > far_->distSq) far_ = v;
    }
    if (copies <= 2) return true;
    float d = p->is3D ? distance_sq(p->pos, s_lpos) : 0.0f;
    if (far_->distSq * 0.7f < d) return false;
    fade_out(far_, 0.2f);
    return true;
}

GuVoice gu_sound_play(GuSample *s, const GuSoundParams *p, int32_t category)
{
    if (!s || !p || s->failed) return 0;
    GuVoice id = 0;
    mtx_lock(&s_lock);
    if (category < 0 || p->noLimit || same_sound_ok(s, p)) {
        int count = 0;
        Voice *slot = NULL, *lowest = NULL;
        for (int i = 0; i < SLOTS; i++) {
            Voice *v = &s_v[i];
            if (live(v)) {
                count++;
                if (v->category >= 0 && (!lowest || v->category < lowest->category)) lowest = v;
            } else if (!v->id && !slot) slot = v;
        }
        if (count >= GU_MAX_VOICES && category < 0 && lowest) { kill_voice(lowest); count--; }   // 0x214680
        if (count < GU_MAX_VOICES && slot) {
            memset(slot, 0, sizeof(*slot));
            slot->id = id = s_nextId++;
            if (!s_nextId) s_nextId = 1;
            slot->s = s;
            slot->p = *p;
            slot->p.volume = clampf(p->volume, 0.0f, 100.0f);
            slot->category = category;
            slot->fade = 1.0f;
            if (p->fadeIn > 0.01f) { slot->fade = 0.0f; slot->fadeRate = 1.0f / p->fadeIn; }
            slot->occluded = p->occlusion != 0.0f ? p->occlusion * 0.01f : 1.0f;
            slot->distSq = p->is3D ? distance_sq(p->pos, s_lpos) : 0.0f;
            refresh(slot);
        }
    }
    mtx_unlock(&s_lock);
    return id;
}

void gu_sound_stop(GuVoice id, float seconds)
{
    mtx_lock(&s_lock);
    Voice *v = find(id);
    if (v) fade_out(v, seconds < 0.0f ? v->p.fadeOut : seconds);
    mtx_unlock(&s_lock);
}

void gu_sound_stop_all(void)
{
    mtx_lock(&s_lock);
    for (int i = 0; i < SLOTS; i++) if (live(&s_v[i])) kill_voice(&s_v[i]);
    mtx_unlock(&s_lock);
}

bool gu_sound_playing(GuVoice id)
{
    mtx_lock(&s_lock);
    Voice *v = find(id);
    bool on = v && !v->ended;
    mtx_unlock(&s_lock);
    return on;
}

int gu_sound_count(void)
{
    int n = 0;
    mtx_lock(&s_lock);
    for (int i = 0; i < SLOTS; i++) n += live(&s_v[i]);
    mtx_unlock(&s_lock);
    return n;
}

#define WITH_VOICE(code) do { mtx_lock(&s_lock); Voice *v = find(id); if (v) { code; } mtx_unlock(&s_lock); } while (0)
void gu_sound_set_volume(GuVoice id, float volume) { WITH_VOICE(v->p.volume = clampf(volume, 0.0f, 100.0f)); }
void gu_sound_set_pitch(GuVoice id, float pitch) { WITH_VOICE(if (pitch > 0.0f) v->p.pitch = pitch); }
void gu_sound_set_pos(GuVoice id, const float pos[3]) { WITH_VOICE(memcpy(v->p.pos, pos, sizeof(v->p.pos))); }
void gu_sound_set_occlusion(GuVoice id, float percent) { WITH_VOICE(v->p.occlusion = percent); }
void gu_sound_pause(GuVoice id, bool paused) { WITH_VOICE(v->paused = paused); }

float gu_music_time(GuVoice id)
{
    float t = 0.0f;
    WITH_VOICE(if (v->s->stream && v->started)
        t = (float)(v->block * GU_WMA_FRAME + (uint32_t)v->inBlock) / v->s->wav.rate);
    return t;
}

float gu_music_length(GuVoice id)
{
    float t = 0.0f;
    WITH_VOICE(Stream *m = v->s->stream; if (m)
        t = (float)(m->wma[v->started ? v->playing : m->file].frames * GU_WMA_FRAME) / v->s->wav.rate);
    return t;
}

void gu_sound_set_sliders(float master, float effects, float voices, float music)
{
    mtx_lock(&s_lock);
    s_master  = clampf(master, 0.0f, 1.0f);
    s_effects = clampf(effects, 0.0f, 1.0f);
    s_voices  = clampf(voices, 0.0f, 1.0f);
    s_music   = clampf(music, 0.0f, 1.0f);
    mtx_unlock(&s_lock);
}

void gu_sound_set_feed(void (*feed)(void *user, float *out, int count), void *user)
{
    mtx_lock(&s_lock);
    s_feed = feed;
    s_feedUser = user;
    mtx_unlock(&s_lock);
}

void gu_sound_set_listener(const float pos[3], const float forward[3], const float up[3])
{
    mtx_lock(&s_lock);
    memcpy(s_lpos, pos, sizeof(s_lpos));
    memcpy(s_lfwd, forward, sizeof(s_lfwd));
    memcpy(s_lup, up, sizeof(s_lup));
    s_listener = true;
    mtx_unlock(&s_lock);
}

void gu_sound_update(float dt)
{
    mtx_lock(&s_lock);
    poll_loading();
    if (++s_updates > 2) s_warmUp = clampf(s_warmUp + 0.1f, 0.0f, 1.0f);    // 0x2148c0: fades in at start-up
    for (int i = 0; i < SLOTS; i++) {
        Voice *v = &s_v[i];
        if (!live(v)) continue;
        if (v->ended || v->s->failed) { v->id = 0; continue; }
        v->updates++;
        v->fade = clampf(v->fade + v->fadeRate * dt, 0.0f, 1.0f);
        if (v->fadingOut && v->fade <= 0.001f) { kill_voice(v); continue; }
        if (v->p.is3D) {
            v->distSq = distance_sq(v->p.pos, s_lpos);
            if (s_listener && !v->p.keepOutOfRange && v->distSq > v->p.maxDist * v->p.maxDist) {
                kill_voice(v);
                continue;
            }
        }
        float want = v->p.occlusion != 0.0f ? v->p.occlusion * 0.01f : 1.0f;
        float most = dt / OCCLUDE_TIME;
        v->occluded += clampf(want - v->occluded, -most, most);
        refresh(v);
    }
    GuSample *gone = take_stopped_music();
    mtx_unlock(&s_lock);
    for (GuSample *s = gone, *next; s; s = next) { next = s->next; free_stream(s); }
}

// ---- mixer ----

// Decodes the next frame of music, 46 ms. False if the card has not delivered it yet.
static bool next_music_frame(Voice *v)
{
    Stream *m = v->s->stream;
    for (;;) {
        if (m->left && gu_wma_frame(m->decoder, m->pcm)) {
            if (!m->skip) break;
            m->skip--;
            continue;
        }
        if (m->filled != m->played && m->used == m->piece[m->played % PIECES].count) { m->played++; m->used = 0; }
        bool empty = m->filled == m->played;
        if (empty && !(m->done && m->left)) {
            if (m->done) v->tail = 1;
            return m->done;
        }
        uint32_t i = m->played % PIECES;
        bool first = !empty && m->piece[i].packet + m->used == 0;
        if (m->left && (empty || first)) { gu_wma_rest(m->decoder, m->pcm); break; }    // no packets left of this track
        if (first) {                        // the next track, or the same one again
            gu_wma_reset(m->decoder);
            v->playing = m->piece[i].file;
            m->left = m->wma[v->playing].frames;
            m->skip = GU_WMA_SKIP;
        }
        gu_wma_packet(m->decoder, m->buf[i][m->used++]);
    }
    v->block = m->wma[v->playing].frames - m->left--;
    v->blockLen = GU_WMA_FRAME;
    v->inBlock = 0;
    return true;
}

// Moves the filter on by one sample in each channel.
static void next_sample(Voice *v)
{
    const GuWav *w = &v->s->wav;
    int channels = v->s->stream ? 2 : 1;
    for (int c = 0; c < channels; c++) memmove(v->h[c], v->h[c] + 1, 3 * sizeof(float));
    if (v->s->stream) {
        if (!v->tail && v->inBlock == v->blockLen && !next_music_frame(v)) {
            s_gaps += v->h[0][2] != 0.0f || v->h[1][2] != 0.0f;     // count it once, as it goes quiet
            v->h[0][3] = v->h[1][3] = 0.0f;
            return;
        }
    } else if (v->inBlock == GU_ADPCM_SAMPLES) {
        v->inBlock = 0;
        if (++v->block == w->blocks) v->block = 0;
        if (v->block == 0 && !v->p.loop) v->tail = 1;
        if (!v->tail) gu_adpcm_decode(w->data + v->block * GU_ADPCM_BLOCK, v->pcm);
    }
    if (v->tail) {                          // let the last samples leave the filter, then finish
        if (v->tail++ == 4) v->ended = true;
        v->h[0][3] = v->h[1][3] = 0.0f;
        return;
    }
    if (!v->s->stream) v->h[0][3] = v->pcm[v->inBlock];     // loud music goes past 16 bits here; the Xbox cut it off too
    else for (int c = 0; c < 2; c++) v->h[c][3] = clampf(v->s->stream->pcm[c][v->inBlock], -32768.0f, 32767.0f);
    v->inBlock++;
}

static void start_voice(Voice *v)
{
    v->started = true;
    v->block = 0;
    v->inBlock = v->blockLen = 0;
    if (!v->s->stream) gu_adpcm_decode(v->s->wav.data, v->pcm);
    for (int i = 0; i < 3; i++) next_sample(v);
}

// Four-point cubic (Catmull-Rom) between h[1] and h[2]
static inline float cubic(const float *h, float t)
{
    return h[1] + 0.5f * t * (h[2] - h[0] + t * (2.0f * h[0] - 5.0f * h[1] + 4.0f * h[2] - h[3] +
           t * (3.0f * (h[1] - h[2]) + h[3] - h[0])));
}

static void mix_voice(Voice *v, float *out, int frames)
{
    bool stereo = v->s->stream != NULL;
    if (!v->started) start_voice(v);
    if (v->dying && (v->target[0] != 0.0f || v->target[1] != 0.0f || !v->ramp)) {
        v->target[0] = v->target[1] = 0.0f;
        v->ramp = RAMP_FRAMES;
        for (int c = 0; c < 2; c++) v->delta[c] = -v->gain[c] / RAMP_FRAMES;
    }
    for (int i = 0; i < frames && !v->ended; i++) {
        float l = cubic(v->h[0], (float)v->frac), r = stereo ? cubic(v->h[1], (float)v->frac) : l;
        out[2 * i]     += l * v->gain[0];
        out[2 * i + 1] += r * v->gain[1];
        if (v->ramp) {
            v->gain[0] += v->delta[0];
            v->gain[1] += v->delta[1];
            if (--v->ramp == 0) {
                v->gain[0] = v->target[0];
                v->gain[1] = v->target[1];
                if (v->dying) { v->id = 0; return; }
            }
        }
        for (v->frac += v->step; v->frac >= 1.0 && !v->ended; v->frac -= 1.0) next_sample(v);
    }
    if (v->ended && v->dying) v->id = 0;
}

void gu_sound_mix(int16_t *out, int frames)
{
    float buf[512];
    while (frames > 0) {
        int n = frames < 256 ? frames : 256;
        memset(buf, 0, sizeof(float) * 2 * (size_t)n);
        mtx_lock(&s_lock);
        for (int i = 0; i < SLOTS; i++) {
            Voice *v = &s_v[i];
            if (v->id && v->s->stream) {
                Stream *m = v->s->stream;
                poll_stream(m);
                if (!v->started && !m->done && m->filled < 2) continue;     // wait for 1.5 s before starting
            }
            // step is 0 until an update has seen that the sample finished loading
            if (v->id && v->s->ready && v->step > 0.0 && !v->paused && !v->ended) mix_voice(v, buf, n);
        }
        if (s_feed) s_feed(s_feedUser, buf, n);
        mtx_unlock(&s_lock);
        for (int i = 0; i < 2 * n; i++) out[i] = (int16_t)lrintf(clampf(buf[i], -32768.0f, 32767.0f));
        out += 2 * n;
        frames -= n;
    }
}
