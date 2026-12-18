// The format is the same in every game that uses it; the tables come from this game's own copy of the decoder.
// A picture is three planes of 8x8 blocks. Each row of blocks first tops up nine lists (kinds of block, colours,
// movements...), then each block takes what it needs from them.
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "gu_bink.h"
#include "gu_bink_tables.h"

enum { KINDS, SUB_KINDS, COLORS, PATTERN, X_OFF, Y_OFF, INTRA_DC, INTER_DC, RUN, LISTS };
enum { SKIP, SCALED, MOTION, RUNS, RESIDUE, INTRA, FILL, INTER, TWO_COLORS, RAW };

typedef struct { const uint8_t *p; uint32_t at, end; bool over; } Bits;        // lowest bit first
typedef struct { uint8_t kind, value[16]; } Tree;
typedef struct { uint8_t *data, *end, *filled, *taken; int bits; bool done; Tree tree; } List;

#define AUDIO_MAX 2048

struct GuBink {
    GuBinkRead read;
    void      *user;
    GuBinkInfo info;
    uint32_t   size, *places, packetMax;
    uint8_t   *packet;
    int        at, track;
    bool       damaged;
    uint8_t   *plane[2][3];         // this picture and the one before
    int        stride[3], rows[3], now;
    List       list[LISTS];
    Tree       high[16];
    int        lastHigh;
    const uint8_t *codes[16];
    // Sound
    int        step, overlap, bandCount;
    int        band[27];
    float      quant[96], before[2][AUDIO_MAX / 16], *turn;
    bool       started;
    int16_t   *sound;
    int        soundCount, soundMax;
};

static uint32_t u32(const uint8_t *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }

// ---- bits ----

static uint32_t peek(const Bits *b, int n)
{
    uint64_t v = 0;
    uint32_t byte = b->at >> 3, last = (b->end + 7) >> 3;
    for (uint32_t i = 0; i < 5 && byte + i < last; i++) v |= (uint64_t)b->p[byte + i] << (8 * i);
    return (uint32_t)(v >> (b->at & 7)) & ((1u << n) - 1);
}
static void skip(Bits *b, uint32_t n) { if (n > b->end - b->at) { b->over = true; b->at = b->end; } else b->at += n; }
static uint32_t take(Bits *b, int n) { uint32_t v = peek(b, n); skip(b, n); return v; }
static int take_signed(Bits *b, int v) { return take(b, 1) ? -v : v; }
static void align32(Bits *b) { b->at = (b->at + 31) & ~31u; if (b->at > b->end) b->at = b->end; }

static int code(const GuBink *k, Bits *b, const Tree *t)
{
    uint8_t c = k->codes[t->kind][peek(b, s_codeBits[t->kind])];
    skip(b, c >> 4);
    return t->value[c & 15];
}

static void merge(Bits *b, uint8_t *to, const uint8_t *from, int size)
{
    const uint8_t *other = from + size;
    int n = size, m = size;
    while (n && m) if (take(b, 1)) { *to++ = *other++; m--; } else { *to++ = *from++; n--; }
    while (n--) *to++ = *from++;
    while (m--) *to++ = *other++;
}

static void read_tree(Bits *b, Tree *t)
{
    t->kind = take(b, 4);
    for (int i = 0; i < 16; i++) t->value[i] = i;
    if (!t->kind) return;
    if (take(b, 1)) {
        bool used[16] = { 0 };
        int n = take(b, 3);
        for (int i = 0; i <= n; i++) used[t->value[i] = take(b, 4)] = true;
        for (int i = 0; i < 16 && n < 15; i++) if (!used[i]) t->value[++n] = i;
    } else {
        uint8_t other[16];
        int n = take(b, 2);
        for (int i = 0; i <= n; i++) {
            int size = 1 << i;
            for (int k = 0; k < 16; k += size * 2) merge(b, other + k, t->value + k, size);
            memcpy(t->value, other, 16);
        }
    }
}

// ---- lists ----

static int log2i(int v) { int n = 0; while (v >>= 1) n++; return n; }

// How many values come next. 0 = none: there are still some left, or the list has ended.
static int more(GuBink *k, Bits *b, List *l, int size)
{
    if (l->done || l->filled > l->taken) return 0;
    int n = take(b, l->bits);
    if (!n) l->done = true;
    if (l->end - l->filled < (ptrdiff_t)n * size) { k->damaged = true; return 0; }
    return n;
}

static void read_kinds(GuBink *k, Bits *b, List *l)
{
    static const uint8_t runs[4] = { 4, 8, 12, 32 };
    int n = more(k, b, l, 1), last = 0;
    if (!n) return;
    if (take(b, 1)) { memset(l->filled, take(b, 4), n); l->filled += n; return; }
    for (uint8_t *end = l->filled + n; l->filled < end; ) {
        int v = code(k, b, &l->tree);
        if (v < 12) { *l->filled++ = last = v; continue; }
        int run = runs[v - 12];
        if (run > end - l->filled) { k->damaged = true; return; }
        memset(l->filled, last, run);
        l->filled += run;
    }
}

static void read_runs(GuBink *k, Bits *b, List *l)
{
    int n = more(k, b, l, 1);
    if (!n) return;
    if (take(b, 1)) { memset(l->filled, take(b, 4), n); l->filled += n; return; }
    while (n--) *l->filled++ = code(k, b, &l->tree);
}

static void read_moves(GuBink *k, Bits *b, List *l)
{
    int n = more(k, b, l, 1);
    if (!n) return;
    if (take(b, 1)) {
        int v = take(b, 4);
        if (v) v = take_signed(b, v);
        memset(l->filled, v, n);
        l->filled += n;
        return;
    }
    while (n--) { int v = code(k, b, &l->tree); *l->filled++ = v ? take_signed(b, v) : 0; }
}

static void read_patterns(GuBink *k, Bits *b, List *l)
{
    int n = more(k, b, l, 1);
    while (n--) { int v = code(k, b, &l->tree); v |= code(k, b, &l->tree) << 4; *l->filled++ = v; }
}

static void read_colors(GuBink *k, Bits *b, List *l)
{
    int n = more(k, b, l, 1);
    if (!n) return;
    bool same = take(b, 1);
    for (int i = 0; i < (same ? 1 : n); i++) {
        k->lastHigh = code(k, b, &k->high[k->lastHigh]);
        int v = k->lastHigh << 4;
        v |= code(k, b, &l->tree);
        if (same) { memset(l->filled, v, n); l->filled += n; } else *l->filled++ = v;
    }
}

static void read_dcs(GuBink *k, Bits *b, List *l, bool hasSign)
{
    int n = more(k, b, l, 2);
    if (!n) return;
    int v = take(b, hasSign ? 10 : 11);
    if (v && hasSign) v = take_signed(b, v);
    int16_t *to = (int16_t *)l->filled;
    *to++ = v;
    for (int i = 1; i < n; i += 8) {
        int size = take(b, 4);
        for (int j = i; j < n && j < i + 8; j++) {
            if (size) { int d = take(b, size); if (d) d = take_signed(b, d); v += d; }
            *to++ = v;
        }
    }
    l->filled = (uint8_t *)to;
}

static int next(GuBink *b, int which)
{
    List *l = &b->list[which];
    if (l->taken >= l->filled) { b->damaged = true; return 0; }
    if (which == INTRA_DC || which == INTER_DC) { int v = *(int16_t *)l->taken; l->taken += 2; return v; }
    if (which == X_OFF || which == Y_OFF) return (int8_t)*l->taken++;
    return *l->taken++;
}

// ---- blocks ----

// Which places of a block have numbers, as a tree that is opened bit by bit. Both kinds of block walk it the same way.
typedef struct { int at[128], from, to; uint8_t mode[128]; } Walk;

// Opens entry i (i is moved on when it is used up). Returns how many places to look at from *c on.
static int open_entry(Walk *w, int *i, int *c, bool *single)
{
    int m = w->mode[*i];
    *c = w->at[*i];
    *single = m == 3;
    if (m == 1) {
        w->mode[*i] = 2;
        for (int j = 1; j < 4 && w->to < 128; j++) { w->at[w->to] = *c + j * 4; w->mode[w->to++] = 2; }
        return 0;
    }
    if (m == 0) { w->at[*i] = *c + 4; w->mode[*i] = 1; } else { w->at[*i] = 0; w->mode[(*i)++] = 0; }
    return m == 3 ? 1 : 4;
}
static void add_single(Walk *w, int c) { if (w->from > 0) { w->at[--w->from] = c; w->mode[w->from] = 3; } }

static void start_walk(Walk *w, const uint8_t (*first)[2], int n)
{
    w->from = w->to = 64;
    for (int i = 0; i < n; i++) { w->at[w->to] = first[i][0]; w->mode[w->to++] = first[i][1]; }
}

static void read_dct(GuBink *k, Bits *b, int32_t *block, const uint32_t (*quant)[64])
{
    static const uint8_t first[6][2] = { { 4, 0 }, { 24, 0 }, { 44, 0 }, { 1, 3 }, { 2, 3 }, { 3, 3 } };
    Walk w;
    int used[64], count = 0, c;
    bool single;
    start_walk(&w, first, 6);
    for (int bits = (int)take(b, 4) - 1; bits >= 0; bits--)
        for (int i = w.from; i < w.to; ) {
            if (!(w.mode[i] | w.at[i]) || !take(b, 1)) { i++; continue; }
            for (int n = open_entry(&w, &i, &c, &single); n > 0; n--, c++) {
                if (!single && take(b, 1)) { add_single(&w, c); continue; }
                int v = bits ? (int)take(b, bits) | 1 << bits : 1;
                v = take_signed(b, v);
                if (c > 63 || count > 63) { k->damaged = true; return; }
                block[s_scan[c]] = v;
                used[count++] = s_scan[c];
            }
        }
    const uint32_t *q = quant[take(b, 4)];
    block[0] = (int32_t)((uint32_t)block[0] * q[0]) >> 11;
    for (int i = 0; i < count; i++) block[used[i]] = (int32_t)((uint32_t)block[used[i]] * q[used[i]]) >> 11;
}

static void read_residue(GuBink *k, Bits *b, int16_t *block, int left)
{
    static const uint8_t first[4][2] = { { 4, 0 }, { 24, 0 }, { 44, 0 }, { 0, 2 } };
    Walk w;
    int used[64], count = 0, c;
    bool single;
    start_walk(&w, first, 4);
    for (int mask = 1 << take(b, 3); mask; mask >>= 1) {
        for (int i = 0; i < count; i++) {
            if (!take(b, 1)) continue;
            block[used[i]] += block[used[i]] < 0 ? -mask : mask;
            if (--left < 0) return;
        }
        for (int i = w.from; i < w.to; ) {
            if (!(w.mode[i] | w.at[i]) || !take(b, 1)) { i++; continue; }
            for (int n = open_entry(&w, &i, &c, &single); n > 0; n--, c++) {
                if (!single && take(b, 1)) { add_single(&w, c); continue; }
                if (c > 63 || count > 63) { k->damaged = true; return; }
                used[count++] = s_scan[c];
                block[s_scan[c]] = take_signed(b, mask);
                if (--left < 0) return;
            }
        }
    }
}

static int mul(int a, int b) { return (int32_t)((uint32_t)a * (uint32_t)b) >> 11; }

static void transform(const int32_t *s, int step, int32_t *d)
{
    int a0 = s[0] + s[4 * step], a1 = s[0] - s[4 * step], a2 = s[2 * step] + s[6 * step], a3 = mul(2896, s[2 * step] - s[6 * step]);
    int a4 = s[5 * step] + s[3 * step], a5 = s[5 * step] - s[3 * step], a6 = s[step] + s[7 * step], a7 = s[step] - s[7 * step];
    int b0 = a4 + a6, b1 = mul(3784, a5 + a7), b2 = mul(-5352, a5) - b0 + b1, b3 = mul(2896, a6 - a4) - b2, b4 = mul(2217, a7) + b3 - b1;
    d[0] = a0 + a2 + b0;
    d[step] = a1 + a3 - a2 + b2;
    d[2 * step] = a1 - a3 + a2 + b3;
    d[3 * step] = a0 - a2 - b4;
    d[4 * step] = a0 - a2 + b4;
    d[5 * step] = a1 - a3 + a2 - b3;
    d[6 * step] = a1 + a3 - a2 - b2;
    d[7 * step] = a0 + a2 - b0;
}

// The results wrap around at 256 rather than being cut off: the films count on it (0x5ffee0, 0x600610).
static void idct(int32_t *block)
{
    int32_t t[64];
    for (int i = 0; i < 8; i++) transform(block + i, 8, t + i);
    for (int i = 0; i < 8; i++) transform(t + i * 8, 1, block + i * 8);
    for (int i = 0; i < 64; i++) block[i] = (block[i] + 127) >> 8;
}

// The kinds that make a block out of nothing. False = it is one of the others.
static bool fresh_block(GuBink *k, Bits *b, int kind, uint8_t *to, int stride)
{
    if (kind == RUNS) {
        const uint8_t *scan = s_patterns[take(b, 4)];
        int i = 0;
        do {
            int run = next(k, RUN) + 1;
            if (i + run > 64) { k->damaged = true; return true; }
            bool same = take(b, 1);
            int v = same ? next(k, COLORS) : 0;
            for (int j = 0; j < run; j++, i++) to[(scan[i] >> 3) * stride + (scan[i] & 7)] = same ? v : next(k, COLORS);
        } while (i < 63);
        if (i == 63) to[(scan[63] >> 3) * stride + (scan[63] & 7)] = next(k, COLORS);
    } else if (kind == INTRA) {
        int32_t dct[64] = { 0 };
        dct[0] = next(k, INTRA_DC);
        read_dct(k, b, dct, s_intra);
        idct(dct);
        for (int i = 0; i < 64; i++) to[(i >> 3) * stride + (i & 7)] = (uint8_t)dct[i];
    } else if (kind == FILL) {
        int v = next(k, COLORS);
        for (int i = 0; i < 8; i++) memset(to + i * stride, v, 8);
    } else if (kind == TWO_COLORS) {
        uint8_t c[2];
        c[0] = next(k, COLORS);
        c[1] = next(k, COLORS);
        for (int y = 0; y < 8; y++) {
            int v = next(k, PATTERN);
            for (int x = 0; x < 8; x++, v >>= 1) to[y * stride + x] = c[v & 1];
        }
    } else if (kind == RAW) {
        for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) to[y * stride + x] = next(k, COLORS);
    } else return false;
    return true;
}

static void decode_plane(GuBink *k, Bits *b, int which)
{
    int stride = k->stride[which], wide = stride / 8, high = k->rows[which] / 8;
    int width = ((which ? k->info.width >> 1 : k->info.width) + 7) & ~7;
    // As many bits as the largest count could need
    for (int i = 0; i < LISTS; i++) k->list[i].bits = log2i((width >> 3) + 511) + 1;
    k->list[SUB_KINDS].bits = log2i((width >> 4) + 511) + 1;
    k->list[COLORS].bits = log2i(wide * 64 + 511) + 1;
    k->list[PATTERN].bits = log2i(wide * 8 + 511) + 1;
    k->list[RUN].bits = log2i(wide * 48 + 511) + 1;
    for (int i = 0; i < LISTS; i++) {
        List *l = &k->list[i];
        if (i == COLORS) { for (int j = 0; j < 16; j++) read_tree(b, &k->high[j]); k->lastHigh = 0; }
        if (i != INTRA_DC && i != INTER_DC) read_tree(b, &l->tree);
        l->filled = l->taken = l->data;
        l->done = false;
    }
    uint8_t *now = k->plane[k->now][which];
    const uint8_t *old = k->plane[!k->now][which];
    for (int by = 0; by < high && !k->damaged; by++) {
        for (int i = 0; i < LISTS; i++) if (k->list[i].taken == k->list[i].filled) k->list[i].filled = k->list[i].taken = k->list[i].data;
        read_kinds(k, b, &k->list[KINDS]);
        read_kinds(k, b, &k->list[SUB_KINDS]);
        read_colors(k, b, &k->list[COLORS]);
        read_patterns(k, b, &k->list[PATTERN]);
        read_moves(k, b, &k->list[X_OFF]);
        read_moves(k, b, &k->list[Y_OFF]);
        read_dcs(k, b, &k->list[INTRA_DC], false);
        read_dcs(k, b, &k->list[INTER_DC], true);
        read_runs(k, b, &k->list[RUN]);
        for (int bx = 0; bx < wide && !k->damaged; bx++) {
            int place = by * 8 * stride + bx * 8, kind = next(k, KINDS);
            uint8_t *to = now + place;
            if (kind == SCALED) {
                if ((by | bx) & 1) { bx++; continue; }      // the lower half of one from the row above
                uint8_t small[64];
                if (bx + 1 >= wide || by + 1 >= high || !fresh_block(k, b, next(k, SUB_KINDS), small, 8)) { k->damaged = true; return; }
                for (int y = 0; y < 16; y++) for (int x = 0; x < 16; x++) to[y * stride + x] = small[(y >> 1) * 8 + (x >> 1)];
                bx++;
                continue;
            }
            if (fresh_block(k, b, kind, to, stride)) continue;
            if (kind > INTER) { k->damaged = true; return; }
            const uint8_t *from = old + place;
            if (kind != SKIP) {
                int x = bx * 8 + next(k, X_OFF), y = by * 8 + next(k, Y_OFF);
                if (x < 0 || y < 0 || x + 8 > stride || y + 8 > k->rows[which]) { k->damaged = true; return; }
                from = old + y * stride + x;
            }
            for (int y = 0; y < 8; y++) memcpy(to + y * stride, from + y * stride, 8);
            if (kind == RESIDUE) {
                int16_t r[64] = { 0 };
                read_residue(k, b, r, take(b, 7));
                for (int i = 0; i < 64; i++) to[(i >> 3) * stride + (i & 7)] += (uint8_t)r[i];
            } else if (kind == INTER) {
                int32_t dct[64] = { 0 };
                dct[0] = next(k, INTER_DC);
                read_dct(k, b, dct, s_inter);
                idct(dct);
                for (int i = 0; i < 64; i++) to[(i >> 3) * stride + (i & 7)] += (uint8_t)dct[i];
            }
        }
    }
    if (b->over) k->damaged = true;
    align32(b);
}

// ---- sound ----

static float take_float(Bits *b)
{
    int power = take(b, 5);
    float f = ldexpf((float)take(b, 23), power - 23);
    return take(b, 1) ? -f : f;
}

// cos and sin of m * pi / 2n, for m = 0..2n. turn holds them for 0..n.
static void angle(const float *turn, int n, int m, float *co, float *si)
{
    bool past = m > n;
    if (past) m = 2 * n - m;
    *co = past ? -turn[m * 2] : turn[m * 2];
    *si = turn[m * 2 + 1];
}

// Turns the strengths of n pitches into n samples (x[0] + the sum of x[i] cos(pi i (t + 1/2) / n)), through an FFT of half the size.
static void sound_transform(const float *turn, float *x, int n)
{
    float a[AUDIO_MAX], c[AUDIO_MAX], re[AUDIO_MAX / 2], im[AUDIO_MAX / 2], co, si;
    int h = n / 2, bits = log2i(h);
    a[0] = x[0];
    c[0] = 0;
    for (int i = 1; i < n; i++) {           // spectrum of the samples in another order: every second one, then the rest backwards
        co = turn[i * 2];
        si = turn[i * 2 + 1];
        a[i] = 0.5f * (x[i] * co + x[n - i] * si);
        c[i] = 0.5f * (x[i] * si - x[n - i] * co);
    }
    for (int i = 0; i < h; i++) {           // the samples are real, so two of them fit in one complex number
        float evenR = a[i] + a[i + h], evenI = c[i] + c[i + h], oddR = a[i] - a[i + h], oddI = c[i] - c[i + h];
        angle(turn, n, i * 4, &co, &si);
        float r = oddR * co - oddI * si, m = oddR * si + oddI * co;
        int to = 0;
        for (int k = 0; k < bits; k++) to |= (i >> k & 1) << (bits - 1 - k);
        re[to] = evenR - m;
        im[to] = evenI + r;
    }
    for (int size = 2; size <= h; size *= 2)
        for (int k = 0; k < size / 2; k++) {
            angle(turn, n, k * (4 * n / size), &co, &si);
            for (int i = k; i < h; i += size) {
                int j = i + size / 2;
                float r = re[j] * co - im[j] * si, m = re[j] * si + im[j] * co;
                re[j] = re[i] - r;
                im[j] = im[i] - m;
                re[i] += r;
                im[i] += m;
            }
        }
    for (int i = 0; i < h; i++) {
        x[i * 2] = i & 1 ? im[i / 2] : re[i / 2];
        int back = n - 1 - i;
        x[i * 2 + 1] = back & 1 ? im[back / 2] : re[back / 2];
    }
}

static void decode_sound(GuBink *k, Bits *b)
{
    static const uint8_t runs[16] = { 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 32, 64 };
    static float out[2][AUDIO_MAX];
    int n = k->step, channels = k->info.channels;
    float root = 2.0f / (sqrtf((float)n) * 32768.0f);          // 0x5f97a0
    while (b->end - b->at > 64) {
        skip(b, 2);
        for (int ch = 0; ch < channels; ch++) {
            float *x = out[ch], quant[26];
            x[0] = take_float(b) * root;
            x[1] = take_float(b) * root;
            for (int i = 0; i < k->bandCount; i++) { int v = take(b, 8); quant[i] = k->quant[v > 95 ? 95 : v] * root; }
            int band = 0;
            float q = quant[0];
            for (int i = 2; i < n; ) {
                int to = i + (take(b, 1) ? runs[take(b, 4)] * 8 : 8), width = take(b, 4);
                if (to > n) to = n;
                if (!width) {
                    memset(x + i, 0, (to - i) * sizeof(float));
                    i = to;
                    while (k->band[band] < i) q = quant[band++];
                } else for (; i < to; i++) {
                    if (k->band[band] == i) q = quant[band++];
                    int v = take(b, width);
                    x[i] = v ? take_signed(b, v) * q : 0;
                }
                if (b->over) return;
            }
            sound_transform(k->turn, x, n);
            for (int i = 0; i < k->overlap && k->started; i++) {
                float part = (float)(i * channels + ch) / (k->overlap * channels);
                x[i] = k->before[ch][i] * (1 - part) + x[i] * part;
            }
            memcpy(k->before[ch], x + n - k->overlap, k->overlap * sizeof(float));
        }
        k->started = true;
        int count = n - k->overlap;
        if (k->soundCount + count > k->soundMax) break;
        for (int i = 0; i < count; i++)
            for (int ch = 0; ch < channels; ch++) {
                float v = out[ch][i] * 32768.0f;
                k->sound[(k->soundCount + i) * channels + ch] = v > 32767 ? 32767 : v < -32768 ? -32768 : (int16_t)lrintf(v);
            }
        k->soundCount += count;
        align32(b);
    }
}

static bool start_sound(GuBink *k)
{
    static const int edges[25] = { 100, 200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480, 1720, 2000, 2320, 2700, 3150, 3700, 4400,
                                   5300, 6400, 7700, 9500, 12000, 15500, 24500 };
    int rate = k->info.soundRate, half = (rate + 1) / 2, n = rate < 22050 ? 512 : rate < 44100 ? 1024 : 2048;
    k->step = n;
    k->overlap = n / 16;
    for (int i = 0; i < 96; i++) k->quant[i] = expf(i * 0.15289164787221953823f);
    for (k->bandCount = 1; k->bandCount < 25 && half > edges[k->bandCount - 1]; k->bandCount++) ;
    k->band[0] = 2;
    for (int i = 1; i < k->bandCount; i++) k->band[i] = (int)((int64_t)edges[i - 1] * n / half) & ~1;
    k->band[k->bandCount] = n;
    k->turn = malloc((n + 1) * 2 * sizeof(float));
    for (int i = 0; i <= n && k->turn; i++) {
        double a = 3.14159265358979323846 * i / (2 * n);
        k->turn[i * 2] = (float)cos(a);
        k->turn[i * 2 + 1] = (float)sin(a);
    }
    k->soundMax = rate * 2;
    k->sound = malloc((size_t)k->soundMax * 4);
    return k->turn && k->sound;
}

// ---- the file ----

GuBink *gu_bink_open(GuBinkRead read, void *user, uint32_t size, int track)
{
    uint8_t h[44], t[4];
    if (size < 64 || !bink_tables() || !read(user, 0, 44, h) || memcmp(h, "BIKi", 4)) return NULL;     // no tables: no default.xbe
    GuBink *k = calloc(1, sizeof(*k));
    if (!k) return NULL;
    k->read = read;
    k->user = user;
    k->size = size;
    k->info.frames = u32(h + 8);
    k->packetMax = u32(h + 12);
    k->info.width = u32(h + 20);
    k->info.height = u32(h + 24);
    k->info.tracks = u32(h + 40);
    k->track = track >= 0 && track < k->info.tracks ? track : 0;
    uint32_t rate = u32(h + 28), per = u32(h + 32), flags = u32(h + 36), at = 44;
    const GuBinkInfo *i = &k->info;
    bool ok = i->frames > 0 && i->frames < 1000000 && i->width >= 16 && i->width <= 1920 && i->height >= 16 && i->height <= 1088 && rate && per
           && !(flags & 0x100000) && i->tracks >= 0 && i->tracks <= 16 && k->packetMax <= size;
    if (!ok) { free(k); return NULL; }
    k->info.rate = (float)rate / per;
    if (i->tracks) {                        // for every track: most bytes per packet, then all the rates and kinds, then the numbers
        ok = read(user, at + 4 * (i->tracks + k->track), 4, t);
        uint32_t kind = ok ? u32(t) : 0;
        k->info.soundRate = kind & 0xffff;
        k->info.channels = kind & 0x20000000 ? 2 : 1;
        ok = kind & 0x10000000 && k->info.soundRate >= 8000 && k->info.soundRate <= 48000 && start_sound(k);      // 0x1000: the cosine kind
        at += 12 * i->tracks;
    }
    for (int p = 0; p < 3; p++) {
        k->stride[p] = p ? (k->info.width + 15) / 16 * 8 : (k->info.width + 7) / 8 * 8;
        k->rows[p] = p ? (k->info.height + 15) / 16 * 8 : (k->info.height + 7) / 8 * 8;
        size_t n = (size_t)k->stride[p] * k->rows[p];
        for (int j = 0; j < 2; j++) {
            k->plane[j][p] = malloc(n);
            if (k->plane[j][p]) memset(k->plane[j][p], p ? 128 : 16, n); else ok = false;
        }
    }
    for (int j = 0; j < LISTS; j++) {
        size_t n = (size_t)k->stride[0] * k->rows[0] + 1024;
        k->list[j].data = malloc(n);
        k->list[j].end = k->list[j].data ? k->list[j].data + n : NULL;
        ok = ok && k->list[j].data;
    }
    size_t places = ((size_t)k->info.frames + 1) * 4;
    k->places = malloc(places);
    k->packet = malloc((size_t)k->packetMax + 8);
    ok = ok && k->places && k->packet && at + places <= size && read(user, at, (uint32_t)places, k->places);
    if (!ok) { gu_bink_close(k); return NULL; }
    for (int j = 0; j <= k->info.frames; j++) k->places[j] = u32((uint8_t *)&k->places[j]) & ~1u;     // lowest bit: needs no other picture
    const uint8_t *from = s_codes;
    for (int j = 0; j < 16; j++) { k->codes[j] = from; from += (size_t)1 << s_codeBits[j]; }
    return k;
}

void gu_bink_close(GuBink *k)
{
    if (!k) return;
    for (int p = 0; p < 3; p++) { free(k->plane[0][p]); free(k->plane[1][p]); }
    for (int j = 0; j < LISTS; j++) free(k->list[j].data);
    free(k->places);
    free(k->packet);
    free(k->turn);
    free(k->sound);
    free(k);
}

bool gu_bink_next(GuBink *k)
{
    static const int order[3] = { 0, 2, 1 };
    k->soundCount = 0;
    if (k->at >= k->info.frames || k->damaged) return false;
    uint32_t from = k->places[k->at], to = k->places[k->at + 1];
    if (to > k->size || from > to || to - from > k->packetMax || !k->read(k->user, from, to - from, k->packet)) { k->damaged = true; return false; }
    uint32_t left = to - from;
    const uint8_t *p = k->packet;
    for (int t = 0; t < k->info.tracks; t++) {
        uint32_t n = left >= 4 ? u32(p) : 0;
        if (left < 4 || n > left - 4) { k->damaged = true; return false; }
        if (n > 4 && t == k->track) { Bits b = { p + 8, 0, (n - 4) * 8, false }; decode_sound(k, &b); }       // starts with how much sound it makes
        p += 4 + n;
        left -= 4 + n;
    }
    k->at++;
    if (left <= 4) return true;         // nothing has changed
    k->now = !k->now;
    Bits b = { p, 32, left * 8, false };
    for (int i = 0; i < 3; i++) {
        int w = order[i];
        if (b.at < b.end) decode_plane(k, &b, w);
        else memcpy(k->plane[k->now][w], k->plane[!k->now][w], (size_t)k->stride[w] * k->rows[w]);
    }
    return !k->damaged;
}

int gu_bink_frame(const GuBink *k) { return k->at; }
const GuBinkInfo *gu_bink_info(const GuBink *k) { return &k->info; }
bool gu_bink_damaged(const GuBink *k) { return k->damaged; }
const int16_t *gu_bink_sound(const GuBink *k, int *n) { *n = k->soundCount; return k->sound; }

static uint8_t clamp(int v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

void gu_bink_picture(const GuBink *k, uint8_t *rgba, int stride)
{
    uint8_t *const *p = k->plane[k->now];
    for (int y = 0; y < k->info.height; y++) {
        const uint8_t *l = p[0] + y * k->stride[0], *u = p[1] + (y >> 1) * k->stride[1], *v = p[2] + (y >> 1) * k->stride[2];
        uint8_t *o = rgba + (size_t)y * stride;
        for (int x = 0; x < k->info.width; x++, o += 4) {
            int c = (l[x] - 16) * 1192, d = u[x >> 1] - 128, e = v[x >> 1] - 128;
            o[0] = clamp((c + 1634 * e) >> 10);
            o[1] = clamp((c - 401 * d - 833 * e) >> 10);
            o[2] = clamp((c + 2066 * d) >> 10);
            o[3] = 255;
        }
    }
}
