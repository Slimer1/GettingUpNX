#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdatomic.h>
#ifdef __SWITCH__
#include <switch.h>
#else
#include <threads.h>
#include <time.h>
#endif
#include "gu_film.h"
#include "gu_bink.h"
#include "gu_file.h"
#include "gu_sound.h"

#define PICTURES    6
#define SOUND_RING  (1 << 17)       // samples a channel: 2.7 s
#define HEADROOM    0.7943282f      // what the game's other sounds get too
#define OUT_DELAY   0.05f           // sound mixed now is heard this much later

struct GuFilm {
    GuBink    *bink;
    GuBinkInfo info;
    GuAioFile *file;
    uint8_t   *picture[PICTURES];
    atomic_uint made, shown;        // pictures decoded, and given back for reuse. made - 1 is the newest one's number
    atomic_bool stop, finished;     // finished: no more pictures will come
    int16_t   *sound;               // ring, always two channels
    atomic_uint in, out;            // samples put in and taken out
    double     frac;
    atomic_bool playing;
    bool       running;
    float      time;
    int        onScreen;            // number of the picture showing, -1 = none yet
    int        late;
#ifdef __SWITCH__
    Thread     thread;
#else
    thrd_t     thread;
#endif
};

static bool read_film(void *user, uint32_t from, uint32_t size, void *to)
{
    return gu_aio_read_sync(user, from, size, to) == GU_IO_OK;
}

static void nap(void)
{
#ifdef __SWITCH__
    svcSleepThread(2000000);
#else
    thrd_sleep(&(struct timespec){ .tv_nsec = 1000000 }, NULL);
#endif
}

static void store_sound(GuFilm *f)
{
    int n, two = f->info.channels > 1;
    const int16_t *s = gu_bink_sound(f->bink, &n);
    unsigned in = atomic_load(&f->in);
    for (int i = 0; i < n; i++) {
        while (in - atomic_load(&f->out) >= SOUND_RING - 8) {
            atomic_store(&f->in, in);
            if (atomic_load(&f->stop)) return;
            if (!atomic_load(&f->out)) return;          // nothing takes it out: drop it rather than wait for ever
            nap();
        }
        int16_t *to = f->sound + 2 * (in++ % SOUND_RING);
        to[0] = s[two ? 2 * i : i];
        to[1] = s[two ? 2 * i + 1 : i];
    }
    atomic_store(&f->in, in);
}

static void work(GuFilm *f)
{
    while (!atomic_load(&f->stop)) {
        if (atomic_load(&f->made) - atomic_load(&f->shown) == PICTURES) { nap(); continue; }
        if (!gu_bink_next(f->bink)) break;
        gu_bink_picture(f->bink, f->picture[atomic_load(&f->made) % PICTURES], f->info.width * 4);
        if (f->info.channels) store_sound(f);
        atomic_fetch_add(&f->made, 1);
    }
    atomic_store(&f->finished, true);
}

#ifdef __SWITCH__
static void thread_main(void *f) { work(f); }
static bool start_thread(GuFilm *f)
{
    // On the second core, so that drawing keeps the first. Below the sound thread.
    for (int core = 1; core >= -2; core -= 3) {
        if (R_FAILED(threadCreate(&f->thread, thread_main, f, NULL, 0x40000, 0x2C, core))) continue;
        if (R_SUCCEEDED(threadStart(&f->thread))) return true;
        threadClose(&f->thread);
    }
    return false;
}
static void end_thread(GuFilm *f) { threadWaitForExit(&f->thread); threadClose(&f->thread); }
#else
static int thread_main(void *f) { work(f); return 0; }
static bool start_thread(GuFilm *f) { return thrd_create(&f->thread, thread_main, f) == thrd_success; }
static void end_thread(GuFilm *f) { thrd_join(f->thread, NULL); }
#endif

// The mixer asks for count samples at 48000 a second.
static void feed(void *user, float *out, int count)
{
    GuFilm *f = user;
    if (!atomic_load(&f->playing)) return;
    unsigned at = atomic_load(&f->out), in = atomic_load(&f->in);
    double step = (double)f->info.soundRate / GU_MIX_RATE;
    for (int i = 0; i < count; i++) {
        if (in - at < 4) break;                         // ran dry, or the end
        float t = (float)f->frac;
        for (int c = 0; c < 2; c++) {                   // a smooth curve through four samples
            float a = f->sound[2 * (at % SOUND_RING) + c], b = f->sound[2 * ((at + 1) % SOUND_RING) + c];
            float d = f->sound[2 * ((at + 2) % SOUND_RING) + c], e = f->sound[2 * ((at + 3) % SOUND_RING) + c];
            out[2 * i + c] += HEADROOM * (b + 0.5f * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))));
        }
        for (f->frac += step; f->frac >= 1.0; f->frac -= 1.0) at++;
    }
    atomic_store(&f->out, at);
}

GuFilm *gu_film_open(const char *path, int track)
{
    uint32_t size;
    GuFilm *f = calloc(1, sizeof(*f));
    if (!f) return NULL;
    f->onScreen = -1;
    if (gu_aio_open(path, &size, &f->file) != GU_IO_OK) { free(f); return NULL; }
    f->bink = gu_bink_open(read_film, f->file, size, track);
    bool ok = f->bink != NULL;
    if (ok) {
        f->info = *gu_bink_info(f->bink);
        ok = f->info.width > 0 && f->info.height > 0 && f->info.rate > 0;
        for (int i = 0; ok && i < PICTURES; i++) ok = (f->picture[i] = malloc((size_t)f->info.width * f->info.height * 4)) != NULL;
        if (ok && f->info.channels) ok = (f->sound = malloc(SOUND_RING * 4)) != NULL;
    }
    if (ok) ok = f->running = start_thread(f);
    if (!ok) { gu_film_close(f); return NULL; }
    if (f->info.channels) gu_sound_set_feed(feed, f);
    return f;
}

void gu_film_close(GuFilm *f)
{
    if (!f) return;
    if (f->running) {
        if (f->info.channels) gu_sound_set_feed(NULL, NULL);
        atomic_store(&f->stop, true);
        end_thread(f);
    }
    if (f->bink) gu_bink_close(f->bink);
    gu_aio_close(f->file);
    for (int i = 0; i < PICTURES; i++) free(f->picture[i]);
    free(f->sound);
    free(f);
}

const uint8_t *gu_film_update(GuFilm *f, float dt)
{
#ifndef __SWITCH__      // the PC check runs faster than real time, so there the film is waited for
    while (!atomic_load(&f->finished) && atomic_load(&f->made) - atomic_load(&f->shown) < PICTURES) nap();
#endif
    bool finished = atomic_load(&f->finished);
    int made = (int)atomic_load(&f->made);
    if (!atomic_load(&f->playing)) {
        if (made < PICTURES - 1 && !finished) return NULL;      // get a little ahead first
        atomic_store(&f->playing, true);
    } else {
        f->time += dt;
        unsigned heard = atomic_load(&f->out);
        // Follow the sound while it plays. Small differences are evened out over a few frames.
        if (f->info.channels && heard && atomic_load(&f->in) - heard >= 4) {
            float off = (float)heard / f->info.soundRate - OUT_DELAY - f->time;
            f->time += fabsf(off) > 0.15f ? off : off * 0.1f;
            if (f->time < 0) f->time = 0;
        }
    }
    int want = (int)(f->time * f->info.rate);
    if (want >= made) want = made - 1;
    if (want <= f->onScreen) return NULL;
    if (f->onScreen >= 0) f->late += want - f->onScreen - 1;
    f->onScreen = want;
    atomic_store(&f->shown, (unsigned)want);        // the ones before it can be used again
    return f->picture[want % PICTURES];
}

void  gu_film_size(const GuFilm *f, int *w, int *h) { *w = f->info.width; *h = f->info.height; }
float gu_film_time(const GuFilm *f) { return f->time; }
float gu_film_length(const GuFilm *f) { return f->info.frames / f->info.rate; }
int   gu_film_late(const GuFilm *f) { return f->late; }
bool  gu_film_done(const GuFilm *f)
{
    int made = (int)atomic_load(&f->made);
    return atomic_load(&f->finished) && (!made || f->time * f->info.rate >= made);
}
