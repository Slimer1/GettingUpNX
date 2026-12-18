#include <string.h>
#include "gu_texture.h"

#define HEADER 260

static uint32_t u32(const uint8_t *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }
static uint32_t dim(uint32_t v, int mip) { v >>= mip; return v ? v : 1; }

static uint32_t level_size(GuTexFormat f, uint32_t w, uint32_t h)
{
    if (f == GU_TEX_BGRA8) return w * h * 4;
    if (f == GU_TEX_PALETTE) return w * h;
    return ((w + 3) / 4) * ((h + 3) / 4) * (f == GU_TEX_DXT1 ? 8 : 16);
}

uint32_t gu_texture_mip_size(const GuTexture *t, int mip)
{
    return level_size(t->format, dim(t->width, mip), dim(t->height, mip));
}

bool gu_texture_parse(const void *data, size_t size, GuTexture *t)
{
    const uint8_t *p = data;
    if (size < HEADER || (memcmp(p, "STX", 4) && memcmp(p, "ST\0", 4)) || u32(p + 4) != 4) return false;    // "ST": a level's light map
    memset(t, 0, sizeof(*t));
    uint32_t f = u32(p + 8), bytes = u32(p + 0x34), block = u32(p + 0x38);
    t->format = (GuTexFormat)f;
    t->width = u32(p + 0xc);
    t->height = u32(p + 0x10);
    t->artWidth = u32(p + 0x14);
    t->artHeight = u32(p + 0x18);
    t->mips = (int)u32(p + 0x28);
    if ((f != GU_TEX_BGRA8 && f != GU_TEX_PALETTE && f != GU_TEX_DXT1 && f != GU_TEX_DXT5) || !t->width || !t->height ||
        t->width > 2048 || t->height > 2048 || t->mips < 1 || t->mips > GU_TEX_MAX_MIPS || bytes > size - HEADER) return false;
    if ((t->width & (t->width - 1)) || (t->height & (t->height - 1))) return false;
    uint32_t at = block;                // levels follow each other with no padding
    if (f == GU_TEX_PALETTE) {
        if (at > bytes || bytes - at < 1024) return false;
        t->palette = p + HEADER + at;
        at += 1024;
    }
    for (int i = 0; i < t->mips; i++) {
        uint32_t n = gu_texture_mip_size(t, i);
        if (at > bytes || n > bytes - at) return false;
        t->mip[i] = p + HEADER + at;
        at += n;
    }
    memcpy(t->name, p + 0x40, 32);
    t->recordSize = HEADER + (size_t)bytes;
    return true;
}

bool gu_texture_next(const void *pak, size_t size, size_t *at, GuTexture *t)
{
    const uint8_t *p = pak;
    while (*at < size) {
        const uint8_t *s = memchr(p + *at, 'S', size - *at);
        if (!s) break;
        *at = (size_t)(s - p);
        if (s[size - *at > 2 ? 2 : 0] == 'X' && gu_texture_parse(s, size - *at, t)) { *at += t->recordSize; return true; }
        ++*at;
    }
    *at = size;
    return false;
}

// The Xbox GPU stores pixels in Morton order: the bits of x and y take turns, x first, until the
// shorter side runs out of bits.
void gu_texture_unswizzle(const GuTexture *t, int mip, uint32_t *out)
{
    uint32_t w = dim(t->width, mip), h = dim(t->height, mip), mx = 0, my = 0;
    for (uint32_t bit = 1, b = 1; b < w || b < h; b <<= 1) {
        if (b < w) { mx |= bit; bit <<= 1; }
        if (b < h) { my |= bit; bit <<= 1; }
    }
    const uint8_t *p = t->mip[mip];
    for (uint32_t y = 0, sy = 0; y < h; y++, sy = (sy - my) & my)
        for (uint32_t x = 0, sx = 0; x < w; x++, sx = (sx - mx) & mx)
            memcpy(out + y * w + x, t->format == GU_TEX_PALETTE ? t->palette + 4 * p[sx | sy] : p + 4 * (sx | sy), 4);
}

static void color_block(const uint8_t *p, bool dxt1, uint8_t out[16][4])
{
    uint32_t c[2] = { p[0] | p[1] << 8, p[2] | p[3] << 8 }, bits = u32(p + 4);
    uint8_t pal[4][4];
    for (int i = 0; i < 2; i++) {
        uint32_t r = c[i] >> 11, g = c[i] >> 5 & 63, b = c[i] & 31;
        pal[i][0] = (uint8_t)(r << 3 | r >> 2);
        pal[i][1] = (uint8_t)(g << 2 | g >> 4);
        pal[i][2] = (uint8_t)(b << 3 | b >> 2);
        pal[i][3] = 255;
    }
    for (int k = 0; k < 4; k++) {
        if (!dxt1 || c[0] > c[1]) {
            pal[2][k] = (uint8_t)((2 * pal[0][k] + pal[1][k]) / 3);
            pal[3][k] = (uint8_t)((pal[0][k] + 2 * pal[1][k]) / 3);
        } else {
            pal[2][k] = (uint8_t)((pal[0][k] + pal[1][k]) / 2);
            pal[3][k] = 0;
        }
    }
    for (int i = 0; i < 16; i++) memcpy(out[i], pal[bits >> (2 * i) & 3], 4);
}

void gu_texture_decode(const GuTexture *t, int mip, uint8_t *rgba)
{
    uint32_t w = dim(t->width, mip), h = dim(t->height, mip);
    if (t->format == GU_TEX_BGRA8 || t->format == GU_TEX_PALETTE) {
        gu_texture_unswizzle(t, mip, (uint32_t *)rgba);
        for (uint32_t i = 0; i < w * h; i++) { uint8_t b = rgba[4 * i]; rgba[4 * i] = rgba[4 * i + 2]; rgba[4 * i + 2] = b; }
        return;
    }
    const uint8_t *p = t->mip[mip];
    for (uint32_t by = 0; by < h; by += 4) {
        for (uint32_t bx = 0; bx < w; bx += 4) {
            uint8_t px[16][4];
            if (t->format == GU_TEX_DXT5) {
                color_block(p + 8, false, px);
                int a[8] = { p[0], p[1] };
                for (int i = 1; i < 7; i++) {
                    if (a[0] > a[1]) a[i + 1] = ((7 - i) * a[0] + i * a[1]) / 7;
                    else a[i + 1] = i < 5 ? ((5 - i) * a[0] + i * a[1]) / 5 : i == 5 ? 0 : 255;
                }
                uint64_t bits = 0;
                for (int i = 0; i < 6; i++) bits |= (uint64_t)p[2 + i] << (8 * i);
                for (int i = 0; i < 16; i++) px[i][3] = (uint8_t)a[bits >> (3 * i) & 7];
                p += 16;
            } else {
                color_block(p, true, px);
                p += 8;
            }
            for (uint32_t y = 0; y < 4 && by + y < h; y++)
                for (uint32_t x = 0; x < 4 && bx + x < w; x++)
                    memcpy(rgba + 4 * ((by + y) * w + bx + x), px[4 * y + x], 4);
        }
    }
}
