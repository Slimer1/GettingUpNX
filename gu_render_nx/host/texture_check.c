// Parses and decodes every texture in the game: texture_check <game folder> [pak or folder, output.ppm]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <windows.h>
#include "../source/gu_texture.h"

static unsigned s_count, s_bad, s_fmt[8], s_small, s_mipBad;
static uint8_t *s_sheet;                // 8 x 5 tiles of 160
static int s_tile, s_skip;

static uint8_t *load(const char *path, size_t *size)
{
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;
    fseek(f, 0, SEEK_END); *size = ftell(f); rewind(f);
    uint8_t *p = malloc(*size + 1);
    if (fread(p, 1, *size, f) != *size) *size = 0;
    fclose(f);
    return p;
}

static void use(const GuTexture *t)
{
    s_count++; s_fmt[t->format]++;
    if (t->format && ((t->width >> (t->mips - 1)) < 4 || (t->height >> (t->mips - 1)) < 4)) s_small++;
    uint8_t *px[GU_TEX_MAX_MIPS];
    for (int m = 0; m < t->mips; m++) {
        uint32_t w = t->width >> m ? t->width >> m : 1, h = t->height >> m ? t->height >> m : 1;
        px[m] = malloc(4 * w * h);
        gu_texture_decode(t, m, px[m]);
    }
    if (t->mips > 1) {                  // a level must look like the one above it, shrunk
        uint32_t w = t->width / 2, h = t->height / 2; double err = 0;
        for (uint32_t y = 0; y < h; y++) for (uint32_t x = 0; x < w; x++) for (int c = 0; c < 4; c++) {
            uint8_t *a = px[0] + 4 * (2 * y * t->width + 2 * x) + c;
            int avg = (a[0] + a[4] + a[4 * t->width] + a[4 * t->width + 4]) / 4;
            err += abs(avg - px[1][4 * (y * w + x) + c]);
        }
        err /= w * h * 4.0;
        if (err > 12) { s_mipBad++; printf("  mip differs by %.1f: %s %ux%u\n", err, t->name, t->width, t->height); }
    }
    if (s_sheet && s_skip-- <= 0 && s_tile < 40) {
        int ox = s_tile % 8 * 160, oy = s_tile / 8 * 160; s_tile++;
        float k = 156.0f / (t->width > t->height ? t->width : t->height);
        for (int y = 0; y < (int)(t->height * k); y++) for (int x = 0; x < (int)(t->width * k); x++) {
            uint8_t *s = px[0] + 4 * ((uint32_t)(y / k) * t->width + (uint32_t)(x / k)), *d = s_sheet + 3 * ((oy + y) * 1280 + ox + x);
            int bg = ((x >> 3) + (y >> 3)) & 1 ? 110 : 70;
            for (int c = 0; c < 3; c++) d[c] = (uint8_t)((s[c] * s[3] + bg * (255 - s[3])) / 255);
        }
    }
    for (int m = 0; m < t->mips; m++) free(px[m]);
}

static void file(const char *path)
{
    size_t size; uint8_t *p = load(path, &size); GuTexture t;
    if (!p) return;
    if (strstr(path, ".stx")) { if (gu_texture_parse(p, size, &t) && t.recordSize == size) use(&t); else { s_bad++; printf("  bad: %s\n", path); } }
    else for (size_t at = 0; gu_texture_next(p, size, &at, &t); ) use(&t);
    free(p);
}

static void folder(const char *dir, const char *ext)
{
    char s[600]; WIN32_FIND_DATAA d; sprintf(s, "%s\\*", dir);
    HANDLE h = FindFirstFileA(s, &d);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        sprintf(s, "%s\\%s", dir, d.cFileName);
        if (d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) { if (d.cFileName[0] != '.') folder(s, ext); }
        else if (strstr(d.cFileName, ext)) file(s);
    } while (FindNextFileA(h, &d));
    FindClose(h);
}

int main(int argc, char **argv)
{
    char s[600];
    if (argc > 3) {
        s_sheet = calloc(1, 1280 * 800 * 3);
        s_skip = argc > 4 ? atoi(argv[4]) : 0;
        sprintf(s, "%s\\%s", argv[1], argv[2]);
        if (strstr(argv[2], ".pak")) file(s); else folder(s, ".stx");
        FILE *f = fopen(argv[3], "wb"); fprintf(f, "P6\n1280 800\n255\n"); fwrite(s_sheet, 1, 1280 * 800 * 3, f); fclose(f);
        return 0;
    }
    sprintf(s, "%s\\textures", argv[1]); folder(s, ".stx");
    sprintf(s, "%s\\interfc", argv[1]); folder(s, ".stx");
    printf("%u files, %u bad\n", s_count, s_bad);
    unsigned files = s_count;
    sprintf(s, "%s\\pak", argv[1]); folder(s, ".pak");
    printf("%u in paks; DXT1 %u, DXT5 %u, 32-bit %u; %u with odd mip levels, %u with part-block levels\n", s_count - files, s_fmt[3], s_fmt[4], s_fmt[0], s_mipBad, s_small);
    return s_bad != 0;
}
