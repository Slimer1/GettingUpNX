// Renders the mixer on a PC and measures it: host_test <game folder>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#include <threads.h>
#include "gu_file.h"
#include "../source/gu_sound.h"
#include "../source/gu_adpcm.h"

static int s_fails;
static void check(const char *n, bool ok, const char *fmt, double a, double b)
{
    printf("%s  %-28s ", ok ? "PASS" : "FAIL", n); printf(fmt, a, b); printf("\n"); s_fails += !ok;
}
static int16_t s_out[48000 * 2 * 20];
static double s_l, s_r;     // loudness of the last render
static void render(int frames, int skip)
{
    double l = 0, r = 0;
    for (int at = 0; at < frames; at += 800) { gu_sound_update(800 / 48000.0f); gu_sound_mix(s_out + 2 * at, 800); }
    for (int i = skip; i < frames; i++) { l += (double)s_out[2 * i] * s_out[2 * i]; r += (double)s_out[2 * i + 1] * s_out[2 * i + 1]; }
    s_l = sqrt(l / (frames - skip)); s_r = sqrt(r / (frames - skip));
}
static void quiet(void) { gu_sound_stop_all(); render(4800, 0); }
static double db(double a, double b) { return 20 * log10(a / b); }
static bool near_(double a, double b, double t) { return fabs(a - b) <= t; }

static volatile bool s_go;
static int mixer(void *x) { static int16_t b[2048]; while (s_go) { gu_sound_mix(b, 1024); thrd_sleep(&(struct timespec){ .tv_nsec = 100000 }, NULL); } return 0; }

int main(int argc, char **argv)
{
    if (argc < 2 || !gu_file_init(argv[1]) || !gu_sound_init()) return 2;
    setvbuf(stdout, NULL, _IONBF, 0);
    GuSoundParams p, q;
    gu_sound_default_params(&p);
    float o[3] = { 0, 0, 0 }, f[3] = { 0, 0, 1 }, u[3] = { 0, 1, 0 };

    GuSample *s = gu_sample_load("sfx\\ac_large.wxb");
    check("Load effect", s && near_(gu_sample_length(s), 396 * 64 / 22050.0, 0.01), "%.3f s", s ? gu_sample_length(s) : 0, 0);
    check("Missing effect", !gu_sample_load("sfx\\nope.wxb") && !gu_sample_load("vars_xbox.cfg"), "", 0, 0);
    check("Volume curve", gu_sound_millibels(1) == 0 && abs(gu_sound_millibels(.5f) + 602) <= 1 && gu_sound_millibels(.1f) == -2000 &&
          gu_sound_millibels(.009f) == -6000, "half = %.0f, tenth = %.0f", gu_sound_millibels(.5f), gu_sound_millibels(.1f));

    render(24000, 0);       // let the start-up fade finish
    check("Silence when idle", s_l == 0 && s_r == 0, "", 0, 0);

    // Length and level, against the raw decoded samples
    void *raw; size_t rawSize; GuWav w;
    gu_file_load("sfx\\ac_large.wxb", &raw, &rawSize, 0); gu_wav_parse(raw, rawSize, &w);
    double e = 0; int16_t pcm[64];
    for (unsigned b = 0; b < w.blocks; b++) { gu_adpcm_decode(w.data + 36 * b, pcm); for (int i = 0; i < 64; i++) e += (double)pcm[i] * pcm[i]; }
    e = sqrt(e / w.samples);
    GuVoice v = gu_sound_play(s, &p, 0);
    render(48000 * 2, 0);
    int last = 0; for (int i = 0; i < 96000; i++) if (s_out[2 * i]) last = i;
    check("Plays once, right length", !gu_sound_playing(v) && gu_sound_count() == 0 && near_(last / 48000.0, w.samples / (double)w.rate, 0.01),
          "%.3f s, want %.3f", last / 48000.0, w.samples / (double)w.rate);
    double lvl = sqrt(s_l * s_l * 96000 / (w.samples * 48000.0 / w.rate));
    check("Level", near_(db(lvl, e), -2 - 3.01, 0.6), "%.2f dB of the source, want %.2f", db(lvl, e), -5.01);
    p.pitch = 2; v = gu_sound_play(s, &p, 0); render(96000, 0);
    for (int i = last = 0; i < 96000; i++) if (s_out[2 * i]) last = i;
    check("Double pitch, half length", near_(last / 48000.0, w.samples / 2.0 / w.rate, 0.01), "%.3f s", last / 48000.0, 0);
    p.pitch = 1;

    p.loop = true; v = gu_sound_play(s, &p, 0);
    render(48000 * 4, 4800); double full = s_l;
    check("Loop keeps going", gu_sound_playing(v) && near_(db(s_l, e), -5.01, 0.6), "%.2f dB", db(s_l, e), 0);
    gu_sound_set_volume(v, 50); render(48000 * 4, 4800);
    check("Half volume", near_(db(s_l, full), -6.02, 0.2), "%.2f dB, want %.2f", db(s_l, full), -6.02);
    gu_sound_set_volume(v, 100); gu_sound_set_sliders(1, .5f, 1, 1); render(48000 * 4, 4800);
    check("Effects slider", near_(db(s_l, full), -6.02, 0.2), "%.2f dB", db(s_l, full), 0);
    gu_sound_set_sliders(1, 1, .1f, .1f); render(48000 * 4, 4800);
    check("Other sliders ignored", near_(db(s_l, full), 0, 0.2), "%.2f dB", db(s_l, full), 0);
    gu_sound_set_sliders(1, 1, 1, 1);
    gu_sound_pause(v, true); render(4800, 800); double paused = s_l; gu_sound_pause(v, false); render(48000, 4800);
    check("Pause and resume", paused == 0 && s_l > 0, "", 0, 0);
    gu_sound_stop(v, 1.0f); render(24000, 0); bool on = gu_sound_playing(v); render(26400, 0);
    check("One second fade out", on && !gu_sound_playing(v), "", 0, 0);

    // 3D
    quiet();
    p.is3D = true; p.pos[2] = 50; v = gu_sound_play(s, &p, 0); render(48000, 4800);
    check("3D silent without listener", s_l == 0 && gu_sound_playing(v), "", 0, 0);
    gu_sound_set_listener(o, f, u); render(48000 * 4, 4800);
    check("In front: centred, full", near_(s_l / s_r, 1, .001) && near_(db(s_l, full), 0, 0.2), "%.2f dB", db(s_l, full), 0);
    float pos[3] = { 0, 0, 550 }; gu_sound_set_pos(v, pos); render(48000 * 4, 4800);
    check("Halfway: an eighth", near_(db(s_l, full), -18.06, 0.3), "%.2f dB, want %.2f", db(s_l, full), -18.06);
    pos[0] = 50; pos[2] = 0; gu_sound_set_pos(v, pos); render(48000, 4800);
    check("On the right", s_r > 1000 * (s_l + .001), "L %.1f R %.1f", s_l, s_r);
    pos[0] = -50; gu_sound_set_pos(v, pos); render(48000, 4800);
    check("On the left", s_l > 1000 * (s_r + .001), "L %.1f R %.1f", s_l, s_r);
    float back[3] = { 0, 0, -1 }; gu_sound_set_listener(o, back, u); render(48000, 4800);
    check("Turn around: now right", s_r > 1000 * (s_l + .001), "L %.1f R %.1f", s_l, s_r);
    gu_sound_set_listener(o, f, u); pos[0] = 0; pos[2] = 50; gu_sound_set_pos(v, pos);
    gu_sound_set_occlusion(v, 50); render(48000 * 4, 24000);
    check("Blocked at 50%", near_(db(s_l, full), -6.02, 0.3), "%.2f dB", db(s_l, full), 0);
    pos[2] = 1001; gu_sound_set_pos(v, pos); render(4800, 0);
    check("Out of range: stops", !gu_sound_playing(v), "", 0, 0);
    q = p; q.keepOutOfRange = true; q.pos[2] = 5000; v = gu_sound_play(s, &q, 0); render(4800, 0);
    check("Unless told to keep", gu_sound_playing(v) && s_l == 0, "", 0, 0);
    quiet();

    // Limits
    GuVoice a = gu_sound_play(s, &p, 0), b = gu_sound_play(s, &p, 0);
    check("No doubles in 3 updates", a && !b, "", 0, 0);
    for (int i = 0; i < 2; i++) { render(3200, 0); b = gu_sound_play(s, &p, 0); }
    q = p; q.pos[2] = 400; gu_sound_set_pos(a, q.pos); render(3200, 0);
    q.pos[2] = 390; GuVoice far_ = gu_sound_play(s, &q, 0); q.pos[2] = 100; GuVoice closer = gu_sound_play(s, &q, 0); render(24000, 0);
    check("4th copy: closer one wins", !far_ && closer && !gu_sound_playing(a) && gu_sound_playing(b), "", 0, 0);
    quiet();
    gu_sound_default_params(&q); q.loop = q.noLimit = true; q.volume = 10; int n = 0; GuVoice first = 0;
    for (int i = 0; i < 40; i++) { v = gu_sound_play(s, &q, i ? 5 : 1); if (v) n++; if (!i) first = v; }
    render(3200, 0);
    GuVoice music = gu_sound_play(s, &q, GU_SOUND_MUSIC); render(3200, 0);
    check("24 at once", n == 24 && gu_sound_count() == 24, "%.0f", n, 0);
    check("Music replaces the lowest", music && gu_sound_playing(music) && !gu_sound_playing(first), "", 0, 0);
    clock_t t = clock(); render(48000 * 20, 0);
    check("Speed, 24 voices", true, "%.0fx real time", 20.0 / ((clock() - t + 1) / (double)CLOCKS_PER_SEC), 0);
    quiet();

    // Dialogue
    GuDialogue *d = gu_dialogue_open("dialogue\\all_dialogue.rpx");
    check("Dialogue index", d && gu_dialogue_count(d) == 4894, "%.0f lines", d ? gu_dialogue_count(d) : 0, 0);
    int found = 0, good = 0;
    for (int i = 0; i < gu_dialogue_count(d); i += 37) {
        GuSample *x = gu_dialogue_load(d, gu_dialogue_name(d, i)); found++;
        if (x) { while (!gu_sample_ready(x) && !gu_sample_failed(x)) { gu_sound_update(.01f); thrd_yield(); } good += gu_sample_ready(x); gu_sample_free(x); }
    }
    check("Dialogue by name", found == good, "%.0f of %.0f", good, found);
    check("Unknown line", !gu_dialogue_load(d, "zzz") && !gu_dialogue_load(d, "") , "", 0, 0);
    GuSample *line = gu_dialogue_load(d, "AN1100");     // wrong case on purpose, played before it has loaded
    gu_sound_default_params(&q); v = gu_sound_play(line, &q, GU_SOUND_VOICE);
    bool early = v && !gu_sample_ready(line);
    while (!gu_sample_ready(line)) { gu_sound_update(.001f); thrd_yield(); }
    render(48000, 0);
    check("Plays once loaded", early && s_l > 10, "", 0, 0);
    GuSample *half = gu_dialogue_load(d, "an1100"); gu_sound_update(.01f); gu_sample_free(half);
    check("Free while loading", true, "", 0, 0);

    // Game thread and audio thread fighting over everything
    s_go = true; thrd_t th; thrd_create(&th, mixer, NULL);
    srand(1); GuSample *pool[8] = { 0 };
    for (int i = 0; i < 60000; i++) {
        int k = rand() % 8;
        if (rand() % 50 == 0) { gu_sample_free(pool[k]); pool[k] = rand() % 2 ? gu_sample_load("sfx\\2x4_drop.wxb") : gu_dialogue_load(d, gu_dialogue_name(d, rand() % 4894)); }
        gu_sound_default_params(&q); q.noLimit = rand() % 2; q.loop = rand() % 2; q.is3D = rand() % 2; q.pitch = .5f + rand() % 100 / 50.f; q.pos[0] = (float)(rand() % 1200);
        v = gu_sound_play(pool[k], &q, rand() % 3 ? 0 : GU_SOUND_MUSIC);
        if (rand() % 3 == 0) gu_sound_stop(v, rand() % 2 ? .1f : 0);
        if (rand() % 400 == 0) gu_sound_stop_all();
        if (rand() % 3 == 0) gu_sound_update(1 / 60.f);
    }
    s_go = false; thrd_join(th, NULL);
    for (int i = 0; i < 8; i++) gu_sample_free(pool[i]);
    quiet();
    check("Two-thread stress", gu_sound_count() == 0, "", 0, 0);

    gu_sample_free(line); gu_sample_free(s); gu_dialogue_close(d); free(raw);
    gu_sound_exit(); gu_file_exit();
    printf("%d failed\n", s_fails);
    return s_fails;
}
