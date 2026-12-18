// Checks music streaming on a PC: music_test <game folder>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <windows.h>
#include "gu_file.h"
#include "../source/gu_wma.h"
#include "../source/gu_dynamic_music.h"

static int s_fails;
static void check(const char *n, bool ok, const char *fmt, double a, double b)
{
    printf("%s  %-30s ", ok ? "PASS" : "FAIL", n); printf(fmt, a, b); printf("\n"); s_fails += !ok;
}
typedef struct { int16_t *pcm; uint32_t n; } Clip;
static Clip load(const char *name)      // whole file, decoded separately from the streaming code
{
    char path[200]; void *d; size_t size; GuWmaInfo w; Clip c = { 0 };
    sprintf(path, "music\\%s.wma", name);
    if (!gu_file_load(path, &d, &size, 0) || !gu_wma_open(d, size, size, &w)) return c;
    static float o[2][2048]; GuWma *m = gu_wma_new(); c.pcm = malloc((w.packets * 16 + 1) * 2048 * 4);
    for (uint32_t p = 0; p <= w.packets; p++) {
        if (p < w.packets) gu_wma_packet(m, (uint8_t *)d + w.start + p * GU_WMA_PACKET); else gu_wma_rest(m, o);
        while (p == w.packets || gu_wma_frame(m, o)) {
            for (int i = 0; i < 2048; i++, c.n++) for (int k = 0; k < 2; k++) c.pcm[2 * c.n + k] = (int16_t)lrintf(fmaxf(-32768, fminf(32767, o[k][i])));
            if (p == w.packets) break;
        }
    }
    memmove(c.pcm, c.pcm + 2 * 4096, (c.n - 4096) * 4); c.n = w.frames * 2048;
    free(m); free(d); return c;
}
static int16_t *s_out;
static void render(int frames)          // waits for the disk as real time would
{
    for (int at = 0; at < frames; at += 800) {
        gu_sound_update(1 / 60.0f);
        gu_sound_mix(s_out + 2 * at, 800);
        if (at % 8000 == 0) Sleep(1);
    }
}
static double level(int from, int n) { double e = 0; for (int i = 2 * from; i < 2 * (from + n); i++) e += (double)s_out[i] * s_out[i]; return sqrt(e / (2 * n)); }

static volatile LONG s_go = 1, s_mixes;
static double s_longest;     // milliseconds the mixer took, waiting included
static DWORD WINAPI audio(void *x)
{
    static int16_t b[2048];
    while (s_go) {
        LARGE_INTEGER f, t0, t1;
        QueryPerformanceFrequency(&f); QueryPerformanceCounter(&t0);
        gu_sound_mix(b, 1024);
        QueryPerformanceCounter(&t1);
        double ms = (t1.QuadPart - t0.QuadPart) * 1000.0 / f.QuadPart;
        if (ms > s_longest) s_longest = ms;
        s_mixes++;
        Sleep(1);
    }
    return 0;
}

int main(int argc, char **argv)
{
    setvbuf(stdout, NULL, _IONBF, 0);
    if (argc < 2 || !gu_file_init(argv[1]) || !gu_sound_init()) return 2;
    s_out = malloc(48000 * 4 * 400);
    render(24000);
    GuSoundParams p; gu_sound_default_params(&p);

    // Played at 48 kHz so every output frame is one source sample: the mix must be the files, joined up
    Clip a = load("SFC_FHT_01-PICKUP"), b = load("SFC_FHT_01");
    check("Files decode", a.n && b.n, "%.0f + %.0f samples", a.n, b.n);
    p.pitch = 48000.0f / 44100.0f; p.loop = true;
    GuVoice v = gu_music_play("SFC_FHT_01", "SFC_FHT_01-PICKUP", &p);
    for (int i = 0; i < 5; i++) { gu_sound_update(0.01f); gu_sound_mix(s_out, 0); Sleep(20); }
    gu_sound_mix(s_out, 1); Sleep(50); gu_sound_mix(s_out, 1); Sleep(50);  // these start the reads, nothing is heard yet
    render(a.n + b.n * 2 + 48000);
    int start = 0; while (start < 48000 && !s_out[2 * start] && !s_out[2 * start + 1]) start++;
    int first = 0; while (!a.pcm[2 * first] && !a.pcm[2 * first + 1]) first++;
    double worst = 0; uint32_t total = a.n + 2 * b.n; long bad = 0;
    for (int shift = first - 2; shift <= first + 2; shift++) {
        double w = 0; long k = 0;
        for (uint32_t i = first + 10; i < total; i++) {
            const int16_t *want = i < a.n ? a.pcm + 2 * i : b.pcm + 2 * ((i - a.n) % b.n);
            for (int c = 0; c < 2; c++) { double e = fabs(s_out[2 * (start + (int)i - shift) + c] - want[c] * 0.7943282); if (e > w) w = e; k += e > 1; }
        }
        if (shift == first - 2 || w < worst) { worst = w; bad = k; }
    }
    check("Intro, track, loop: exact", worst <= 1.01, "worst error %.2f, %.0f samples off", worst, bad);
    check("No gaps", gu_music_gaps() == 0, "%.0f", gu_music_gaps(), 0);
    check("Time and length", fabs(gu_music_length(v) - b.n / 44100.0) < .01 && gu_music_time(v) > 0.5 && gu_music_time(v) < 2, "%.2f of %.2f s", gu_music_time(v), gu_music_length(v));
    gu_sound_set_sliders(1, 1, 1, 0); render(9600);
    check("Music slider", level(4800, 4800) == 0, "", 0, 0);
    gu_sound_set_sliders(1, 0, 0, 1); render(9600);
    check("Other sliders ignored", level(4800, 4800) > 100, "", 0, 0);
    gu_sound_set_sliders(1, 1, 1, 1);
    gu_sound_stop(v, 1.0f); render(47200); bool on = gu_sound_playing(v); render(3200);
    check("Fade out, then closed", on && !gu_sound_playing(v) && gu_sound_count() == 0, "", 0, 0);

    p.loop = false; p.pitch = 1; v = gu_music_play("SFC_DIS_02", NULL, &p); render(48000 * 4);
    check("Plays once", !gu_sound_playing(v) && level(4800, 48000) > 100, "", 0, 0);
    check("Missing track", !gu_music_play("nope", NULL, &p) && !gu_music_play("SFC_FHT_01", "nope", &p), "", 0, 0);

    // The game stops updating for 5 s (a level load): the mixer alone must keep the music going
    p.loop = true; v = gu_music_play("VANR_HTD_01", NULL, &p); render(48000);
    for (int i = 0; i < 300; i++) { gu_sound_mix(s_out, 800); if (i % 10 == 0) Sleep(1); }
    check("Carries on during a load", gu_music_gaps() == 0 && gu_music_time(v) > 5, "%.1f s", gu_music_time(v), 0);
    gu_sound_stop_all(); render(4800);

    GuMusicSet set = { 0 };
    set.choice[GU_MOOD_STEALTH][0] = (GuMoodTrack){ "SFC_STH_01", NULL, 80, 1, 1, true };
    set.choice[GU_MOOD_FIGHT][0] = (GuMoodTrack){ "SFC_FHT_01", "SFC_FHT_01-PICKUP", 100, 0, .5f, true };
    set.choice[GU_MOOD_FIGHT][1] = (GuMoodTrack){ "SFC_FHT_02", "SFC_FHT_02-PICKUP", 100, 0, .5f, true };
    set.choice[GU_MOOD_VICTORY][0] = (GuMoodTrack){ "SFC_VTY_02", NULL, 100, 0, 0, false };
    gu_dynamic_music_set(&set);
    gu_dynamic_music_update(GU_MOOD_STEALTH); render(48000); GuVoice st = gu_dynamic_music_voice();
    gu_dynamic_music_update(GU_MOOD_STEALTH); bool same = st && st == gu_dynamic_music_voice();
    gu_dynamic_music_update(GU_MOOD_FIGHT); render(9600);
    check("Mood change crossfades", same && gu_sound_count() == 2 && gu_sound_playing(st), "%.0f playing", gu_sound_count(), 0);
    render(48000);
    check("Old track gone", gu_sound_count() == 1 && !gu_sound_playing(st) && gu_sound_playing(gu_dynamic_music_voice()), "", 0, 0);
    gu_dynamic_music_update(GU_MOOD_VICTORY); render(48000 * 5);
    check("Victory plays once", gu_sound_count() == 0, "", 0, 0);
    gu_dynamic_music_update(GU_MOOD_NONE); gu_dynamic_music_set(NULL);

    // Sounds told to stop the moment they end must give their slot back (there are 40)
    GuSample *s = gu_sample_load("sfx\\2x4_drop.wxb"); GuSoundParams q; gu_sound_default_params(&q); q.noLimit = true; q.pitch = 4; int got = 0;
    for (int i = 0; i < 100; i++) { v = gu_sound_play(s, &q, 0); got += v != 0; gu_sound_update(.01f); gu_sound_mix(s_out, 48000 * 3); gu_sound_stop(v, 0); gu_sound_update(.01f); }
    check("Slots are given back", got == 100, "%.0f of 100", got, 0);
    gu_sample_free(s);

    // Every track opens, and its streamed length matches
    WIN32_FIND_DATAA d; char find[300]; sprintf(find, "%s\\music\\*.wma", argv[1]); int n = 0, good = 0;
    HANDLE h = FindFirstFileA(find, &d);
    if (h != INVALID_HANDLE_VALUE) do {
        d.cFileName[strlen(d.cFileName) - 4] = 0; n++;
        v = gu_music_play(d.cFileName, NULL, &p); good += v != 0 && gu_music_length(v) > 1;
        for (int i = 0; i < 40; i++) { gu_sound_update(1 / 60.f); gu_sound_mix(s_out, 800); Sleep(0); }
        if (!gu_sound_playing(v)) good--, printf("   %s\n", d.cFileName);
        gu_sound_stop(v, 0); render(1600);
    } while (FindNextFileA(h, &d));
    check("Every track streams", n == 251 && good == n, "%.0f of %.0f", good, n);

    // Random starting and stopping while another thread mixes, as on the Switch
    HANDLE th = CreateThread(NULL, 0, audio, NULL, 0, NULL);
    srand(2); const char *nm[4] = { "SFC_FHT_01", "SFC_STH_01", "SFC_VTY_01", "SFC_DME_02" };
    for (int i = 0; i < 4000; i++) {
        if (i % 1000 == 0) printf("      %d starts, %ld mixes, %d playing\n", i, s_mixes, gu_sound_count());
        p.loop = rand() & 1; p.fadeIn = (rand() & 1) * .1f;
        v = gu_music_play(nm[rand() % 4], rand() % 3 ? NULL : "SFC_FHT_02-PICKUP", &p);
        for (int k = rand() % 4; k > 0; k--) { Sleep(0); gu_sound_update(1 / 60.f); }
        if (rand() % 3) gu_sound_stop(v, rand() % 2 * .05f);
        if (rand() % 40 == 0) gu_sound_stop_all();
    }
    gu_sound_stop_all();
    for (int i = 0; i < 60; i++) { Sleep(2); gu_sound_update(1 / 60.f); }
    s_go = 0; WaitForSingleObject(th, INFINITE);
    check("Two-thread stress", gu_sound_count() == 0 && s_longest < 21, "longest mix %.1f ms of 21", s_longest, 0);
    int files = 0; GuAioFile *f[GU_AIO_HANDLES]; while (files < GU_AIO_HANDLES && gu_aio_open("vars_xbox.cfg", NULL, &f[files]) == GU_IO_OK) files++;
    check("No files left open", files == GU_AIO_HANDLES, "%.0f of 64 free", files, 0);
    for (int i = 0; i < files; i++) gu_aio_close(f[i]);
    gu_music_play("SFC_FHT_01", NULL, &p); gu_sound_mix(s_out, 800);    // still reading when we exit
    gu_sound_exit(); gu_file_exit();
    printf("%d failed\n", s_fails);
    return s_fails;
}
