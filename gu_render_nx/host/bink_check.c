// PC check: decodes every film and looks for damage. bink_check <game folder> [part of the name] [picture picture ...]
// With picture numbers it also saves those as film<number>.ppm and the sound as film.wav.
// The part "damage" instead decodes broken copies of a few films: nothing may crash.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#include <windows.h>
#include "../source/gu_bink.h"

static bool rd(void *f, uint32_t at, uint32_t n, void *to) { return !fseek(f, at, SEEK_SET) && fread(to, 1, n, f) == n; }

static uint32_t s_seed = 1, s_rate;
static uint32_t rnd(void) { s_seed ^= s_seed << 13; s_seed ^= s_seed >> 17; return s_seed ^= s_seed << 5; }
static bool rd_damaged(void *f, uint32_t at, uint32_t n, void *to)
{
    bool ok = rd(f, at, n, to);
    if (n > 44) for (uint32_t i = 0; i < n; i++) if (rnd() % s_rate == 0) ((uint8_t *)to)[i] = rnd();
    return ok;
}

int main(int argc, char **argv)
{
    static const char *dirs[] = { "English", "PAL" };
    int files = 0, bad = 0;
    bool damage = argc > 2 && !strcmp(argv[2], "damage");
    for (int d = 0; d < 2; d++) {
        char find[600];
        snprintf(find, sizeof(find), "%s/movies/%s/*.bik", argv[1], dirs[d]);
        WIN32_FIND_DATAA w;
        HANDLE h = FindFirstFileA(find, &w);
        if (h == INVALID_HANDLE_VALUE) continue;
        do {
            char path[600];
            snprintf(path, sizeof(path), "%s/movies/%s/%s", argv[1], dirs[d], w.cFileName);
            const char *name = path + strlen(argv[1]) + 8;
            if (argc > 2 && !damage && !strstr(path, argv[2])) continue;
            FILE *f = fopen(path, "rb"), *wav = NULL;
            fseek(f, 0, SEEK_END);
            uint32_t size = ftell(f);
            if (damage) {
                if (size > 1000000) { fclose(f); continue; }
                int opened = 0, whole = 0;
                for (int t = 0; t < 12; t++) {
                    s_rate = t < 4 ? 20000 : t < 8 ? 3000 : 200;
                    GuBink *b = gu_bink_open(rd_damaged, f, size, 0);
                    if (!b) continue;
                    opened++;
                    while (gu_bink_next(b)) ;
                    whole += gu_bink_frame(b) == gu_bink_info(b)->frames && !gu_bink_damaged(b);
                    gu_bink_close(b);
                }
                printf("%-24s 12 damaged copies: %d opened, %d played to the end\n", name, opened, whole);
                files++;
                fclose(f);
                continue;
            }
            GuBink *b = gu_bink_open(rd, f, size, 0);
            files++;
            if (!b) { printf("%-24s not opened\n", name); bad++; fclose(f); continue; }
            GuBinkInfo i = *gu_bink_info(b);
            uint8_t *pic = malloc((size_t)i.width * i.height * 4);
            if (argc > 3 && i.channels) { wav = fopen("film.wav", "wb"); fseek(wav, 44, SEEK_SET); }
            long long samples = 0, clipped = 0;
            int peak = 0;
            double power = 0;
            clock_t start = clock();
            while (gu_bink_next(b)) {
                int n;
                const int16_t *s = gu_bink_sound(b, &n);
                for (int j = 0; j < n * i.channels; j++) { if (abs(s[j]) >= 32767) clipped++; if (abs(s[j]) > peak) peak = abs(s[j]); power += (double)s[j] * s[j]; }
                samples += n;
                if (wav) fwrite(s, 2 * i.channels, n, wav);
                for (int j = 3; j < argc; j++) if (atoi(argv[j]) == gu_bink_frame(b)) {
                    char out[40];
                    snprintf(out, sizeof(out), "film%d.ppm", gu_bink_frame(b));
                    gu_bink_picture(b, pic, i.width * 4);
                    FILE *o = fopen(out, "wb");
                    fprintf(o, "P6\n%d %d\n255\n", i.width, i.height);
                    for (int k = 0; k < i.width * i.height; k++) fwrite(pic + k * 4, 1, 3, o);
                    fclose(o);
                }
            }
            double took = (double)(clock() - start) / CLOCKS_PER_SEC;
            bool ok = !gu_bink_damaged(b) && gu_bink_frame(b) == i.frames;
            bad += !ok;
            printf("%-24s %4dx%-4d %5d of %5d pictures, %6.1f s, sound %6.1f s, level %5.0f, peak %5d, %lld clipped, %.2f ms each%s\n", name, i.width, i.height, gu_bink_frame(b), i.frames, i.frames / i.rate,
                   i.soundRate ? (double)samples / i.soundRate : 0, samples ? sqrt(power / (samples * i.channels)) : 0, peak, clipped, took * 1000 / i.frames, ok ? "" : "   DAMAGED");
            if (wav) {
                uint32_t bytes = (uint32_t)samples * 2 * i.channels, v[11] = { 0x46464952, bytes + 36, 0x45564157, 0x20746d66, 16, 1 | i.channels << 16, i.soundRate, i.soundRate * 2 * i.channels, 2 * i.channels | 16 << 16, 0x61746164, bytes };
                fseek(wav, 0, SEEK_SET);
                fwrite(v, 4, 11, wav);
                fclose(wav);
            }
            free(pic);
            gu_bink_close(b);
            fclose(f);
        } while (FindNextFileA(h, &w));
        FindClose(h);
    }
    printf("%d films, %d bad\n", files, bad);
    return bad != 0;
}
