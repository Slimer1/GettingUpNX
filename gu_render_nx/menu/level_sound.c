// See level_sound.h. Effects are in sfx\, ambience and music in music\, lines in dialogue\all_dialogue.rpx.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "gu_file.h"
#include "gu_sound.h"
#include "gu_strings.h"
#include "gu_talk.h"
#include "level_sound.h"
#include "level_voices.h"
#include "gu_people.h"
#include "gu_graffiti.h"
#include "gu_weather.h"
#include "viewer.h"

#define MAX_FILES 128
#define MAX_LINES 4
#define MAX_SAID  4            // at once, or being loaded

typedef struct { int thing, part; GuVoice voice; GuSample *sample; bool want, inside, refused, known; float pause; } Source;

static const GuWorld *s_world;
static GuLogic  *s_logic;
static Source   *s_source;              // the things that can be heard
static int       s_count;
static struct { char name[48]; GuSample *sample; } s_file[MAX_FILES];      // effects stay in memory: a level has less than 1 MB
static int       s_files;
static GuDialogue *s_lines;
static GuStrings *s_words[2];
static struct { char tag[24]; float age; } s_wait[MAX_LINES];
static int       s_waiting;
static struct { GuVoice voice; GuSample *sample; char tag[24]; } s_line;
static GuTalk   *s_talk;                // of all cutscenes of this level
static int       s_talkCount;
static char      s_talkFile[16];        // "m01"
static struct { int next, end; bool paused; struct { GuVoice voice; GuSample *sample; int line; bool begun; } now[MAX_SAID]; } s_film;        // numbers into s_talk
static int       s_music, s_ambience;   // numbers into s_source, -1 = none
static bool      s_paused;
static GuVoice   s_spray;
static struct { GuVoice voice; char name[48]; } s_rain;   // gu_weather_sound

static const char *const FIGHT[] = { "hit_high_a_1", "hit_high_a_2", "hit_high_b_1", "hit_high_b_2", "hit_mid_a_1", "hit_mid_a_2", "hit_mid_b_1", "hit_mid_b_2", "block_high_1", "block_mid_1",
                                     "punch_swish", "punch_swish_2", "kick_swish", "heavy_whoosh", "body_fall_cement_1", "body_fall_cement_2" };
static const char *const PAINT[] = { "spray_can_loop", "spray_can_shake_1", "spray_drip", "graff_finish" };

static float between(const float *r) { return r[0] + (r[1] - r[0]) * ((float)rand() / (float)RAND_MAX); }

static void plain(const char *from, char *to, size_t size)      // "\Name " -> "name"
{
    const char *cut = strrchr(from, '\\');
    size_t n = 0;
    for (from = cut ? cut + 1 : from; *from && n + 1 < size; from++) to[n++] = *from >= 'A' && *from <= 'Z' ? *from + 32 : *from;
    while (n && to[n - 1] == ' ') n--;
    to[n] = 0;
}

static GuSample *effect(const char *text)
{
    char name[48], path[64];
    plain(text, name, sizeof(name));
    if (!name[0]) return NULL;
    for (int i = 0; i < s_files; i++) if (!strcmp(s_file[i].name, name)) return s_file[i].sample;
    if (s_files == MAX_FILES) return NULL;
    snprintf(path, sizeof(path), "sfx\\%s.wxb", name);
    strcpy(s_file[s_files].name, name);
    return s_file[s_files++].sample = gu_sample_load(path);
}

static GuStrings *words(const char *name)
{
    char path[80];
    void *file;
    size_t size;
    snprintf(path, sizeof(path), "gameinfo\\strings\\%s_dialogue.str", name);
    if (!gu_file_load(path, &file, &size, 0)) return NULL;
    GuStrings *s = gu_strings_parse(file, size);
    free(file);
    return s;
}

void level_sound_talk(const char *name, const void *ddb, size_t size)
{
    free(s_talk);
    s_talkCount = gu_talk_read(ddb, size, &s_talk);
    level_voices_read(ddb, size);
    plain(name, s_talkFile, sizeof(s_talkFile));
    char *cut = strchr(s_talkFile, '_');
    if (cut) *cut = 0;
}

static void end_said(int i)
{
    if (s_film.now[i].sample) gu_sample_free(s_film.now[i].sample);
    memset(&s_film.now[i], 0, sizeof(s_film.now[i]));
}

void level_sound_film(const char *film)
{
    for (int i = 0; i < MAX_SAID; i++) end_said(i);
    memset(&s_film, 0, sizeof(s_film));
    if (!film) return;
    while (s_film.next < s_talkCount && strcmp(s_talk[s_film.next].film, film)) s_film.next++;
    for (s_film.end = s_film.next; s_film.end < s_talkCount && !strcmp(s_talk[s_film.end].film, film); ) s_film.end++;
}

void level_sound_film_step(float time, bool paused)
{
    if (paused != s_film.paused) for (int i = 0; i < MAX_SAID; i++) if (s_film.now[i].voice) gu_sound_pause(s_film.now[i].voice, paused);
    s_film.paused = paused;
    if (paused) return;
    for (int i = 0; i < MAX_SAID; i++) {
        if (s_film.now[i].begun && !gu_sound_playing(s_film.now[i].voice)) end_said(i);
        if (!s_film.now[i].sample && s_film.next < s_film.end && s_talk[s_film.next].time < time + 3) {       // loaded a little ahead
            int k = s_film.next++;
            if (!s_lines || s_talk[k].time < time - 2) continue;        // too late for it
            s_film.now[i].sample = gu_dialogue_load(s_lines, s_talk[k].line);
            s_film.now[i].line = k;
        }
        if (s_film.now[i].sample && !s_film.now[i].begun && s_talk[s_film.now[i].line].time <= time) {
            GuSoundParams p;
            gu_sound_default_params(&p);
            p.volume = 100;
            s_film.now[i].voice = gu_sound_play(s_film.now[i].sample, &p, GU_SOUND_VOICE);
            s_film.now[i].begun = s_film.now[i].voice != 0;
            if (!s_film.now[i].begun && s_talk[s_film.now[i].line].time < time - 2) end_said(i);      // refused: tried again for a while
        }
    }
}

void level_sound_open(const GuWorld *w, const char *map)
{
    char mission[4] = { 'm', map[0] ? map[1] : 0, map[0] && map[1] ? map[2] : 0, 0 };
    level_sound_close();
    s_world = w;
    s_logic = w->level->logic;
    s_source = calloc((size_t)s_logic->count * 4 + 1, sizeof(Source));
    if (!s_source) return;
    for (int i = 0; i < s_logic->count; i++) {
        const GuThing *t = &s_logic->things[i];
        for (int k = 0; k < 3; k++) if (t->moves[k].text) s_source[s_count++] = (Source){ .thing = i, .part = k, .sample = effect(s_logic->text + t->moves[k].text) };
        if (t->kind == GU_T_SFX || t->kind == GU_T_AMBIENCE || t->kind == GU_T_MUSIC)
            s_source[s_count++] = (Source){ .thing = i, .part = -1, .sample = t->kind == GU_T_SFX && t->text ? effect(s_logic->text + t->text) : NULL };
    }
    if (s_logic->people->count) for (size_t i = 0; i < sizeof(FIGHT) / sizeof(FIGHT[0]); i++) effect(FIGHT[i]);      // now, so that the first punch does not have to wait for the card
    if (s_logic->graffiti->count || s_logic->graffiti->free.artCount) for (size_t i = 0; i < sizeof(PAINT) / sizeof(PAINT[0]); i++) effect(PAINT[i]);
    s_lines = gu_dialogue_open("dialogue\\all_dialogue.rpx");
    s_words[0] = words(s_talkFile[0] ? s_talkFile : mission);        // Tranes_Hood_3 has those of "m13"
    s_words[1] = words("gen");
    level_voices_open(s_logic, s_lines);
}

static void hush(Source *s, float fade)
{
    if (s->voice) gu_sound_stop(s->voice, fade);
    s->voice = 0;
}

static void end_line(void)
{
    if (s_line.sample) gu_sample_free(s_line.sample);           // stops it, too
    memset(&s_line, 0, sizeof(s_line));
}

void level_sound_silence(void)
{
    for (int i = 0; i < s_count; i++) {
        hush(&s_source[i], 0.3f);
        s_source[i].want = s_source[i].inside = s_source[i].known = false;
        s_source[i].pause = 0;
    }
    if (s_spray) gu_sound_stop(s_spray, 0.1f);
    s_spray = 0;
    if (s_rain.voice) gu_sound_stop(s_rain.voice, 0.3f);
    s_rain.voice = 0;
    level_voices_hush();
    end_line();
    s_waiting = 0;
    s_music = s_ambience = -1;
    s_paused = false;
}

void level_sound_close(void)
{
    if (s_source) level_sound_silence();
    for (int i = 0; i < s_files; i++) if (s_file[i].sample) gu_sample_free(s_file[i].sample);
    level_sound_film(NULL);
    level_voices_close();
    if (s_lines) gu_dialogue_close(s_lines);
    for (int i = 0; i < 2; i++) { gu_strings_free(s_words[i]); s_words[i] = NULL; }
    free(s_source);
    s_source = NULL;
    s_lines = NULL;
    s_files = s_count = 0;
    s_music = s_ambience = -1;
}

static float distance(const Source *s, const float *ear)
{
    float m[12];
    gu_logic_place(s_logic, s->thing, m);
    return sqrtf((m[9] - ear[0]) * (m[9] - ear[0]) + (m[10] - ear[1]) * (m[10] - ear[1]) + (m[11] - ear[2]) * (m[11] - ear[2]));
}

static void play(Source *s, GuSample *sample)
{
    const GuThing *t = &s_logic->things[s->thing];
    GuThingSound mover = { .volume = { 100, 100 }, .pitch = { 1, 1 }, .fadeOut = 0.3f, .loop = s->part == 1 };
    const GuThingSound *q = &mover;
    if (s->part >= 0) { mover.near_ = t->moves[s->part].near_; mover.far_ = t->moves[s->part].far_; }
    else q = &s_logic->sounds[t->sound];
    GuSoundParams p;
    char name[48];
    float m[12];
    gu_sound_default_params(&p);
    p.volume = between(q->volume);
    p.pitch = between(q->pitch);
    p.fadeIn = q->fadeIn;
    p.fadeOut = q->fadeOut;
    p.loop = q->loop;
    if (s->part < 0 && t->kind != GU_T_SFX) {
        plain(s_logic->text + t->text, name, sizeof(name));
        if (p.fadeOut < 1) p.fadeOut = 1;
        s->voice = gu_music_play(name, NULL, &p);
        s->refused = !s->voice;
        return;
    }
    if (!sample) { s->refused = true; return; }
    p.is3D = !q->flat;
    gu_logic_place(s_logic, s->thing, m);
    memcpy(p.pos, m + 9, 12);
    p.minDist = q->near_;
    p.maxDist = q->far_ > q->near_ ? q->far_ : q->near_ + 1;
    s->voice = gu_sound_play(sample, &p, GU_SOUND_EFFECT);
}

static void become(int *now, int i, float fade)         // only one music and one ambience at a time
{
    if (*now == i) return;
    if (*now >= 0) { hush(&s_source[*now], fade); s_source[*now].want = false; }
    *now = i;
    if (i >= 0) { s_source[i].want = true; s_source[i].refused = false; }
}

void level_sound_do(const GuDo *d)
{
    if (!s_source) return;
    if (d->kind == GU_DO_SAY) { level_voices_say(d); return; }
    if (d->kind == GU_DO_NOISE) {
        GuSample *a = d->text ? effect(d->text) : NULL;
        GuSoundParams p;
        if (!a) return;
        gu_sound_default_params(&p);
        p.volume = 100 * d->amount;
        p.pitch = 0.94f + 0.12f * ((float)rand() / (float)RAND_MAX);
        p.is3D = true;
        memcpy(p.pos, d->at, 12);
        p.minDist = 150;
        p.maxDist = 1400;
        gu_sound_play(a, &p, GU_SOUND_EFFECT);
        return;
    }
    if (d->thing < 0) { end_line(); s_waiting = 0; return; }
    const GuThing *t = &s_logic->things[d->thing];
    bool stop = d->kind == GU_DO_SOUND_STOP;
    if (t->kind == GU_T_LINE) {
        if (stop || !d->text || s_waiting == MAX_LINES) return;
        snprintf(s_wait[s_waiting].tag, sizeof(s_wait[0].tag), "%s", d->text);
        char *e = s_wait[s_waiting].tag + strlen(s_wait[s_waiting].tag);
        while (e > s_wait[s_waiting].tag && e[-1] == ' ') *--e = 0;
        s_wait[s_waiting++].age = 0;
        return;
    }
    for (int i = 0; i < s_count; i++) {
        Source *s = &s_source[i];
        if (s->thing != d->thing || s->part >= 0) continue;
        if (stop) {
            s->want = false;
            hush(s, d->seconds);
            if (s_music == i) s_music = -1;
            if (s_ambience == i) s_ambience = -1;
        } else if (t->kind == GU_T_MUSIC) become(&s_music, i, 1.5f);
        else if (t->kind == GU_T_AMBIENCE) become(&s_ambience, i, 1.5f);
        else { s->want = true; s->refused = false; }
        return;
    }
}

void level_sound_pause(bool paused)
{
    if (paused == s_paused) return;
    s_paused = paused;
    for (int i = 0; i < s_count; i++) if (s_source[i].voice) gu_sound_pause(s_source[i].voice, paused);
    if (s_line.voice) gu_sound_pause(s_line.voice, paused);
    if (s_spray) gu_sound_pause(s_spray, paused);
    level_voices_pause(paused);
}

static void step_lines(float dt)
{
    if (s_line.voice && gu_sound_playing(s_line.voice)) {
        for (int i = 0; i < s_waiting; i++) s_wait[i].age += dt;
        return;
    }
    end_line();
    while (s_waiting && !s_line.voice) {
        GuSoundParams p;
        if (s_lines && s_wait[0].age < 6) {             // later than that it would no longer fit
            s_line.sample = gu_dialogue_load(s_lines, s_wait[0].tag);
            gu_sound_default_params(&p);
            p.volume = 100;
            if (s_line.sample) s_line.voice = gu_sound_play(s_line.sample, &p, GU_SOUND_VOICE);
            strcpy(s_line.tag, s_wait[0].tag);
            if (!s_line.voice) end_line();
        }
        memmove(s_wait, s_wait + 1, (size_t)--s_waiting * sizeof(s_wait[0]));
    }
}

void level_sound_step(const GuPlayer *p, const float *eye, float turn, float dt)
{
    static const float UP[3] = { 0, 1, 0 };
    float ahead[3], right[3], ear[3];
    if (!s_source) return;
    viewer_ahead(turn, 0, ahead, right);
    for (int k = 0; k < 3; k++) ear[k] = (eye[k] + p->body.pos[k]) / 2;         // between the camera and him
    gu_sound_set_listener(ear, ahead, UP);
    if (s_paused) return;
    for (int i = 0; i < s_count; i++) {
        Source *s = &s_source[i];
        const GuThing *t = &s_logic->things[s->thing];
        const GuThingSound *q = s->part < 0 ? &s_logic->sounds[t->sound] : NULL;
        bool sounds = s->voice && gu_sound_playing(s->voice);
        if (s->voice && !sounds) s->voice = 0;
        if (!q) {
            bool moves = gu_logic_moves(s_logic, s->thing);
            if (s->part == 1) { s->want = moves; if (!moves) hush(s, 0.5f); }
            else if (s->known && moves != s->inside && moves == !s->part) { s->want = true; s->refused = false; }
            s->inside = moves;
            s->known = true;
        }
        if (q && (q->bound || q->random)) {
            bool in = gu_logic_near(s_logic, s->thing, p->body.pos, p->body.height), came = in && !s->inside, went = !in && s->inside;
            s->inside = in;
            if (t->kind == GU_T_MUSIC || t->kind == GU_T_AMBIENCE) {
                int *now = t->kind == GU_T_MUSIC ? &s_music : &s_ambience;
                if (came) become(now, i, 1.5f);
                if (went && *now == i) {                // back to one he is still inside of
                    int other = -1;
                    for (int k = 0; k < s_count; k++) if (k != i && s_source[k].inside && s_logic->things[s_source[k].thing].kind == t->kind) other = k;
                    become(now, other, 1.5f);
                }
            } else if (q->random) {
                if (came) s->pause = between(q->pause);
                if (in && !sounds && (s->pause -= dt) <= 0) { play(s, s->sample); s->pause = between(q->pause); }
            } else {
                if (came) { s->want = true; s->refused = false; }
                if (went) { s->want = false; if (q->loop) hush(s, q->fadeOut); }
            }
        }
        if (sounds && s->voice && (!q || !q->flat)) {
            float m[12];
            gu_logic_place(s_logic, s->thing, m);
            gu_sound_set_pos(s->voice, m + 9);
        }
        if (!s->want || s->voice || s->refused) continue;
        bool near_ = q ? q->flat || distance(s, ear) < q->far_ : distance(s, ear) < t->moves[s->part].far_;       // what is too far away does not take up a voice
        if (near_) play(s, s->sample);
        if (q ? !q->loop : s->part != 1) s->want = false;
    }
    if (s_logic->graffiti->spraying != (s_spray != 0)) {
        GuSample *a = s_spray ? NULL : effect("spray_can_loop");
        if (s_spray) { gu_sound_stop(s_spray, 0.08f); s_spray = 0; }
        else if (a) {
            GuSoundParams q;
            gu_sound_default_params(&q);
            q.volume = 70;
            q.loop = true;
            s_spray = gu_sound_play(a, &q, GU_SOUND_EFFECT);
        }
    }
    float loud;
    const char *rain = gu_weather_sound(&loud);
    char name[48] = "";
    if (rain) plain(rain, name, sizeof(name));
    char *dot = strrchr(name, '.');
    if (dot) *dot = 0;
    if (s_rain.voice && (!gu_sound_playing(s_rain.voice) || strcmp(name, s_rain.name))) { gu_sound_stop(s_rain.voice, 1.0f); s_rain.voice = 0; }
    if (!s_rain.voice && *name && loud > 0.02f) {
        GuSample *a = effect(name);
        if (a) {
            GuSoundParams q;
            gu_sound_default_params(&q);
            q.volume = 80;
            q.loop = true;
            s_rain.voice = gu_sound_play(a, &q, GU_SOUND_EFFECT);
            snprintf(s_rain.name, sizeof(s_rain.name), "%s", name);
        }
    }
    if (s_rain.voice) gu_sound_set_volume(s_rain.voice, 80 * loud);
    step_lines(dt);
    level_voices_step(p, ear, s_line.voice != 0, dt);
}

const char *level_sound_words(void)
{
    const char *line = s_line.voice ? s_line.tag : NULL;
    int last = -1;
    for (int i = 0; i < MAX_SAID; i++) if (s_film.now[i].begun && s_film.now[i].line > last) { last = s_film.now[i].line; line = s_talk[last].line; }      // the one who spoke up last
    if (!line) return NULL;
    for (int i = 0; i < 2; i++) {
        const char *t = gu_strings_find(s_words[i], line);
        if (t && *t) return t[0] == '#' ? t + 1 : t;
    }
    return NULL;
}
