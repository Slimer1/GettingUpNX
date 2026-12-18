// Decodes every effect and every dialogue line and checks each block against the next one's header.
// adpcm_check <game folder>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <io.h>
#include "../source/gu_adpcm.h"

static unsigned long long s_blocks, s_match, s_samples;
static int s_bad, s_clips, s_worst; static char s_worstName[64];

static void check(const char *name, const unsigned char *p, size_t n)
{
    GuWav w; int16_t o[64]; int miss = 0;
    if (!gu_wav_parse(p, n, &w)) { s_bad++; if (s_bad < 10) printf("not decodable: %s\n", name); return; }
    s_clips++; s_samples += w.samples;
    for (unsigned i = 0; i + 1 < w.blocks; i++) {
        const unsigned char *b = w.data + i * 36;
        s_blocks++;
        if (gu_adpcm_decode(b, o) == b[38]) s_match++; else miss++;
    }
    if (w.dataSize % 36 && s_bad < 10) printf("partial block: %s (%u)\n", name, w.dataSize % 36);
    if (miss > s_worst) { s_worst = miss; strcpy(s_worstName, name); }
}
static void report(const char *what)
{
    printf("%s: %d clips, %d undecodable, %.1f min, blocks matching %llu of %llu (%.4f%%), worst %s (%d)\n", what, s_clips, s_bad,
           s_samples / 22050.0 / 60, s_match, s_blocks, 100.0 * s_match / (s_blocks ? s_blocks : 1), s_worstName, s_worst);
    s_blocks = s_match = s_samples = 0; s_bad = s_clips = s_worst = 0; s_worstName[0] = 0;
}
static unsigned char *load(const char *path, size_t *n)
{
    FILE *f = fopen(path, "rb"); if (!f) return 0;
    fseek(f, 0, 2); *n = ftell(f); rewind(f);
    unsigned char *p = malloc(*n); fread(p, 1, *n, f); fclose(f); return p;
}
int main(int c, char **v)
{
    char path[600]; struct _finddata_t d; size_t n;
    snprintf(path, 600, "%s\\sfx\\*.wxb", v[1]);
    intptr_t h = _findfirst(path, &d);
    do { snprintf(path, 600, "%s\\sfx\\%s", v[1], d.name); unsigned char *p = load(path, &n); check(d.name, p, n); free(p); } while (!_findnext(h, &d));
    report("sfx");
    const char *r[] = { "", "_fra", "_ger", "_ita", "_spa" };
    for (int i = 0; i < 5; i++) {
        snprintf(path, 600, "%s\\dialogue\\all_dialogue%s.rpx", v[1], r[i]);
        unsigned char *p = load(path, &n);
        unsigned count = *(unsigned *)(p + 4), over = 0, unaligned = 0, unsorted = 0;
        for (unsigned k = 0; k < count; k++) {
            unsigned char *e = p + 0x20 + k * 44; unsigned off = *(unsigned *)(e + 32), len = *(unsigned *)(e + 36);
            if (off % 2048) unaligned++;
            if (k && _stricmp((char *)e - 44, (char *)e) >= 0) unsorted++;
            if ((size_t)off + len > n) { over++; continue; }
            check((char *)e, p + off, len);
        }
        char t[80]; snprintf(t, 80, "dialogue%s (%u entries, %u past end, %u unaligned, %u out of order)", r[i], count, over, unaligned, unsorted); report(t);
        free(p);
    }
    return 0;
}
