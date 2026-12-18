// WMA 2 decoder. See gu_wma.h.
// A frame is 2048 samples, cut into blocks of 128 to 2048. A block has, for each channel, a rough curve (powers) and
// whole numbers (coefficients). Curve times numbers gives the spectrum; the transform and the overlap with the block
// before it give the sound. Frames do not line up with packets: one often begins in a packet and ends in the next.
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "gu_wma.h"
#include "wma_tables.inc"

#define FRAME_BITS 11
#define SIZES      5            // blocks of 2048 >> 0..4
#define SUPER      5945         // bytes of sound in a packet
#define OFFSET_BITS 13
#define PI 3.14159265358979323846

typedef struct { const uint8_t *p; uint32_t at, end; } Bits;        // in bits

struct GuWma {
    uint8_t  data[SUPER + 8], split[SUPER * 2 + 16];    // split: the frame that began in the packet before
    Bits     in, splitIn;
    int      frames;            // left in this packet
    bool     haveSplit, fresh;
    uint32_t carry;             // bytes of split that hold the end of the last packet. 0 = none
    uint32_t carrySkip, errors;
    bool     resetSizes;
    int      sizeBits, prevBits, nextBits;
    float    power[2][GU_WMA_FRAME], most[2];
    int      powerSize[2];      // -1 = none yet
    float    coef[2][GU_WMA_FRAME], half[2][2 * GU_WMA_FRAME + GU_WMA_FRAME / 2];       // half: sound not finished yet
};

static const uint8_t k_bands128[]  = { 12, 4,4,4,4,4,8,8,8,12,16,20,36 };
static const uint8_t k_bands256[]  = { 15, 4,8,4,8,8,4,8,8,12,12,12,24,28,40,76 };
static const uint8_t k_bands512[]  = { 17, 4,8,8,4,12,12,8,8,24,16,20,24,32,40,60,80,152 };
static const uint16_t k_critical[] = { 100,200,300,400,510,630,770,920,1080,1270,1480,1720,2000,2320,2700,3150,3700,4400,
                                       5300,6400,7700,9500,12000,15500,24500 };

static struct {
    bool  ready;
    int   bands[SIZES], band[SIZES][25];
    float window[SIZES][GU_WMA_FRAME];
    float twist[SIZES][GU_WMA_FRAME][2];        // for the transform: N/2 turns each
    float turn[GU_WMA_FRAME / 2][2];
    float power[156];                           // 10^(n / 16), n from -60
} T;

static void make_tables(void)
{
    if (T.ready) return;
    for (int s = 0; s < SIZES; s++) {
        int n = GU_WMA_FRAME >> s, at = 0;
        const uint8_t *fixed = s == 4 ? k_bands128 : s == 3 ? k_bands256 : s == 2 ? k_bands512 : NULL;
        if (fixed) { T.bands[s] = fixed[0]; for (int i = 0; i < fixed[0]; i++) T.band[s][i] = fixed[i + 1]; }
        else for (int i = 0; i < 25; i++) {
            int to = (n * 2 * k_critical[i] + (44100 << 1)) / (4 * 44100) * 4;
            if (to > n) to = n;
            if (to > at) T.band[s][T.bands[s]++] = to - at;
            if (to >= n) break;
            at = to;
        }
        for (int i = 0; i < n; i++) T.window[s][i] = (float)sin((i + 0.5) * PI / (2.0 * n));
        for (int i = 0; i < n / 2; i++) {
            double a = -PI * (4 * i + 1) / (4.0 * n);
            T.twist[s][i][0] = (float)cos(a);
            T.twist[s][i][1] = (float)sin(a);
        }
    }
    for (int i = 0; i < GU_WMA_FRAME / 2; i++) { T.turn[i][0] = (float)cos(-4 * PI * i / GU_WMA_FRAME); T.turn[i][1] = (float)sin(-4 * PI * i / GU_WMA_FRAME); }
    for (int i = 0; i < 156; i++) T.power[i] = (float)pow(10, (i - 60) / 16.0);
    T.ready = true;
}

// ---- bits ----

static uint32_t peek(const Bits *b)             // the next 25 or more, at the top. Past the end there are zeros
{
    uint32_t v = 0, byte = b->at >> 3, last = (b->end + 7) >> 3;
    for (uint32_t i = 0; i < 4; i++) v = v << 8 | (byte + i < last ? b->p[byte + i] : 0);
    return v << (b->at & 7);
}

static uint32_t take(Bits *b, int n)            // n from 1 to 24
{
    uint32_t v = peek(b) >> (32 - n);
    b->at += (uint32_t)n;
    return v;
}

static int symbol(Bits *b, const uint16_t *tree)        // codes are at most 21 bits long
{
    uint32_t v = peek(b), pos = 0;
    for (int used = 0; used < 25; ) {
        int step = used < 16 ? 2 : 1;
        pos += v >> (32 - step);
        v <<= step;
        used += step;
        uint32_t e = tree[pos];
        if (e & 0x8000) { b->at += e >> 10 & 31; return (int)(e & 1023); }
        pos += e;
    }
    return 0;                                   // cannot happen: the trees are complete
}

// ---- transform ----

static void fft(float (*v)[2], int n)           // in place, n a power of two
{
    for (int i = 1, j = 0; i < n; i++) {
        int bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) { float a = v[i][0], b = v[i][1]; v[i][0] = v[j][0]; v[i][1] = v[j][1]; v[j][0] = a; v[j][1] = b; }
    }
    for (int i = 0; i < n; i += 2) {
        float a = v[i + 1][0], b = v[i + 1][1];
        v[i + 1][0] = v[i][0] - a; v[i + 1][1] = v[i][1] - b;
        v[i][0] += a; v[i][1] += b;
    }
    for (int len = 4; len <= n; len <<= 1) {
        int half = len / 2, step = GU_WMA_FRAME / 2 / len;
        for (int i = 0; i < n; i += len)
            for (int k = 0; k < half; k++) {
                const float *w = T.turn[k * step];
                float *p = v[i + k], *q = v[i + k + half], a = q[0] * w[0] - q[1] * w[1], b = q[0] * w[1] + q[1] * w[0];
                q[0] = p[0] - a; q[1] = p[1] - b;
                p[0] += a; p[1] += b;
            }
    }
}

// The inverse MDCT: n numbers to 2n samples, through a DCT-IV
static void transform(const float *x, float *out, int size)
{
    float v[GU_WMA_FRAME / 2][2], u[GU_WMA_FRAME];
    int n = GU_WMA_FRAME >> size;
    const float (*w)[2] = (const float (*)[2])T.twist[size];
    for (int i = 0; i < n / 2; i++) {
        float a = x[2 * i], b = x[n - 1 - 2 * i];
        v[i][0] = a * w[i][0] - b * w[i][1];
        v[i][1] = a * w[i][1] + b * w[i][0];
    }
    fft(v, n / 2);
    for (int i = 0; i < n / 2; i++) {
        float a = v[i][0] * w[i][0] - v[i][1] * w[i][1], b = v[i][0] * w[i][1] + v[i][1] * w[i][0];
        u[2 * i] = a;
        u[n - 1 - 2 * i] = -b;
    }
    for (int i = 0; i < n / 2; i++) {
        out[i] = u[n / 2 + i];
        out[n / 2 + i] = -u[n - 1 - i];
        out[n + i] = -u[n / 2 - 1 - i];
        out[n + n / 2 + i] = -u[i];
    }
}

// ---- blocks ----

static bool read_powers(GuWma *w, Bits *b, int c, int size)
{
    int last = 36, at = 0;
    w->most[c] = 0;
    for (int i = 0; i < T.bands[size]; i++) {
        last += symbol(b, k_powerTree) - 60;
        if (last < -60 || last > 95) return false;
        float v = T.power[last + 60];
        if (v > w->most[c]) w->most[c] = v;
        for (int k = 0; k < T.band[size][i]; k++) w->power[c][at++] = v;
    }
    w->powerSize[c] = size;
    return true;
}

static bool read_numbers(Bits *b, float *out, bool side, int count, int bigBits)
{
    const uint16_t *tree = side ? k_sideTree : k_midTree;
    const uint8_t *run = side ? k_sideRun : k_midRun, *level = side ? k_sideLevel : k_midLevel;
    for (int at = 0; at < count; at++) {
        int s = symbol(b, tree), v;
        if (s == 1) return true;                // no more
        if (s) { at += run[s]; v = level[s]; }
        else { v = (int)take(b, bigBits); at += (int)take(b, FRAME_BITS); }
        bool plus = take(b, 1);
        if (at >= count) return false;
        out[at] = (float)(plus ? v : -v);
    }
    return true;
}

// The end of the block before and the start of this one overlap over the smaller of the two
static void overlap(GuWma *w, float *half, const float *in, int size)
{
    int n = GU_WMA_FRAME >> size, before = 1 << w->prevBits, after = 1 << w->nextBits;
    int m = n < before ? n : before, flat = (n - m) / 2;
    const float *win = T.window[FRAME_BITS - (n < before ? w->sizeBits : w->prevBits)];
    for (int i = 0; i < m; i++) half[flat + i] += in[flat + i] * win[i];
    memcpy(half + flat + m, in + flat + m, (size_t)flat * sizeof(float));
    half += n;
    in += n;
    m = n < after ? n : after;
    flat = (n - m) / 2;
    win = T.window[FRAME_BITS - (n < after ? w->sizeBits : w->nextBits)];
    memcpy(half, in, (size_t)flat * sizeof(float));
    for (int i = 0; i < m; i++) half[flat + i] = in[flat + i] * win[m - 1 - i];
    memset(half + flat + m, 0, (size_t)flat * sizeof(float));
}

static int read_block(GuWma *w, Bits *b, int done)      // returns its length, 0 = damaged
{
    if (w->resetSizes) {
        w->resetSizes = false;
        w->prevBits = FRAME_BITS - (int)take(b, 3);
        w->sizeBits = FRAME_BITS - (int)take(b, 3);
    } else {
        w->prevBits = w->sizeBits;
        w->sizeBits = w->nextBits;
    }
    w->nextBits = FRAME_BITS - (int)take(b, 3);
    int size = FRAME_BITS - w->sizeBits, n = 1 << w->sizeBits;
    if (size >= SIZES || w->prevBits < 7 || w->nextBits < 7 || done + n > GU_WMA_FRAME) return 0;

    bool ms = take(b, 1), coded[2];
    coded[0] = take(b, 1);
    coded[1] = take(b, 1);
    if (coded[0] || coded[1]) {
        int gain = 1, part;
        do { part = (int)take(b, 7); gain += part; } while (part == 127 && b->at < b->end);
        int bigBits = gain < 15 ? 13 : gain < 32 ? 12 : gain < 40 ? 11 : gain < 45 ? 10 : 9;
        int count = (GU_WMA_FRAME - GU_WMA_FRAME * 9 / 100) >> size;
        if (size == 0 || take(b, 1))
            for (int c = 0; c < 2; c++) if (coded[c] && !read_powers(w, b, c, size)) return 0;
        for (int c = 0; c < 2; c++) {
            memset(w->coef[c], 0, (size_t)n * sizeof(float));
            if (!coded[c]) continue;
            if (w->powerSize[c] < 0 || !read_numbers(b, w->coef[c], ms && c, count, bigBits)) return 0;
            float scale = powf(10.0f, gain * 0.05f) / w->most[c] * -2.0f / n;
            for (int i = 0; i < count; i++) w->coef[c][i] *= w->power[c][i << size >> w->powerSize[c]] * scale;
        }
        if (ms && coded[1]) {
            coded[0] = true;
            for (int i = 0; i < count; i++) {
                float m = w->coef[0][i], s = w->coef[1][i];
                w->coef[0][i] = m + s;
                w->coef[1][i] = m - s;
            }
        }
    }
    float sound[2 * GU_WMA_FRAME];
    for (int c = 0; c < 2; c++) {
        if (coded[c]) transform(w->coef[c], sound, size);
        else if (!(ms && c)) memset(sound, 0, (size_t)n * 2 * sizeof(float));   // else: both sides are the same
        overlap(w, w->half[c] + GU_WMA_FRAME / 2 + done - n / 2, sound, size);
    }
    return n;
}

void gu_wma_rest(GuWma *w, float out[2][GU_WMA_FRAME])
{
    for (int c = 0; c < 2; c++) {
        memcpy(out[c], w->half[c], sizeof(out[c]));
        memmove(w->half[c], w->half[c] + GU_WMA_FRAME, sizeof(w->half[c]) - sizeof(out[c]));
        memset(w->half[c] + sizeof(w->half[c]) / sizeof(float) - GU_WMA_FRAME, 0, sizeof(out[c]));
    }
}

static bool read_frame(GuWma *w, Bits *b, float out[2][GU_WMA_FRAME])
{
    bool ok = true;
    for (int done = 0; done < GU_WMA_FRAME && ok; ) {
        int n = read_block(w, b, done);
        ok = n && b->at <= b->end;
        done += n;
    }
    gu_wma_rest(w, out);
    if (!ok) {                                  // the next packet starts clean
        memset(out, 0, 2 * sizeof(out[0]));
        memset(w->half, 0, sizeof(w->half));
        w->errors++;
    }
    return ok;
}

// ---- packets ----

static uint32_t le32(const uint8_t *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }

bool gu_wma_open(const void *head, size_t headSize, size_t fileSize, GuWmaInfo *info)
{
    static const uint8_t HEADER[16] = { 0x30,0x26,0xb2,0x75,0x8e,0x66,0xcf,0x11,0xa6,0xd9,0,0xaa,0,0x62,0xce,0x6c };
    static const uint8_t FILEINFO[16] = { 0xa1,0xdc,0xab,0x8c,0x47,0xa9,0xcf,0x11,0x8e,0xe4,0,0xc0,0x0c,0x20,0x53,0x65 };
    static const uint8_t STREAM[16] = { 0x91,0x07,0xdc,0xb7,0xb7,0xa9,0xcf,0x11,0x8e,0xe6,0,0xc0,0x0c,0x20,0x53,0x65 };
    static const uint8_t FORMAT[18] = { 0x61,1, 2,0, 0x44,0xac,0,0, 0x82,0x3e,0,0, 0x39,0x17, 16,0, 10,0 };
    const uint8_t *h = head;
    bool format = false, size = false;
    if (headSize < 30 || memcmp(h, HEADER, 16) || !wma_tables()) return false;     // no tables: no default.xbe
    size_t end = le32(h + 16);
    if (end < 30 || end > headSize || headSize - end < 50 || fileSize < end + 50) return false;
    memset(info, 0, sizeof(*info));
    for (size_t at = 30; end - at >= 24; ) {
        uint32_t n = le32(h + at + 16);
        if (n < 24 || n > end - at) return false;
        if (!memcmp(h + at, FILEINFO, 16) && n >= 104) {
            uint64_t time = le32(h + at + 64) | (uint64_t)le32(h + at + 68) << 32, early = le32(h + at + 80);     // 100 ns, ms
            size = le32(h + at + 92) == GU_WMA_PACKET;
            time = time > early * 10000 ? time - early * 10000 : 0;
            info->frames = (uint32_t)((time * 441 / 100000 + GU_WMA_FRAME - 1) / GU_WMA_FRAME);    // as Windows ends them
        }
        if (!memcmp(h + at, STREAM, 16) && n >= 106) format = !memcmp(h + at + 78, FORMAT, 18) && h[at + 100] == 15;
        at += n;
    }
    info->start = (uint32_t)end + 50;
    info->packets = le32(h + end + 40);
    uint32_t fit = (uint32_t)((fileSize - info->start) / GU_WMA_PACKET);
    if (info->packets > fit) info->packets = fit;
    return format && size && info->packets && info->frames;
}

void gu_wma_reset(GuWma *w)
{
    uint32_t errors = w->errors;
    memset(w, 0, sizeof(*w));
    w->errors = errors;
    w->resetSizes = true;
    w->sizeBits = w->prevBits = w->nextBits = FRAME_BITS;
    w->powerSize[0] = w->powerSize[1] = -1;
}

GuWma *gu_wma_new(void)
{
    GuWma *w = malloc(sizeof(*w));
    make_tables();
    if (w) { w->errors = 0; gu_wma_reset(w); }
    return w;
}

uint32_t gu_wma_errors(const GuWma *w) { return w->errors; }

void gu_wma_packet(GuWma *w, const uint8_t *p)
{
    static const uint8_t START[5] = { 0x82, 0, 0, 8, 0x5d };
    w->frames = 0;
    w->haveSplit = false;
    if (memcmp(p, START, 5)) { w->carry = 0; w->errors++; return; }     // a failed read
    memcpy(w->data, p + 27, SUPER);
    w->in = (Bits){ w->data, 4, SUPER * 8 };                            // 4 bits that count packets
    w->frames = (int)take(&w->in, 4);
    uint32_t split = take(&w->in, OFFSET_BITS);
    if (split > w->in.end - w->in.at) { w->frames = 0; w->carry = 0; w->errors++; return; }
    if (w->carry) {                             // its end is the first thing in this packet
        uint8_t *q = w->split + w->carry;
        Bits b = w->in;
        uint32_t left = split;
        for (; left >= 8; left -= 8) *q++ = (uint8_t)take(&b, 8);
        if (left) *q = (uint8_t)(take(&b, (int)left) << (8 - left));
        w->splitIn = (Bits){ w->split, w->carrySkip, w->carry * 8 + split };
        w->haveSplit = true;
    }
    w->frames--;                                // the split one is among them
    if (w->frames < 0) w->frames = 0;
    w->in.at += split;
    w->fresh = true;
}

bool gu_wma_frame(GuWma *w, float out[2][GU_WMA_FRAME])
{
    if (w->haveSplit) {
        w->haveSplit = false;
        read_frame(w, &w->splitIn, out);
        return true;
    }
    if (w->fresh) { w->fresh = false; w->resetSizes = true; }
    if (w->frames > 0) {
        w->frames--;
        if (!read_frame(w, &w->in, out)) { w->frames = 0; w->in.at = w->in.end; }
        if (!w->frames) {                       // what is left begins the next frame
            uint32_t from = w->in.at >> 3;
            w->carrySkip = w->in.at & 7;
            w->carry = from < SUPER ? SUPER - from : 0;
            memcpy(w->split, w->data + from, w->carry);
        }
        return true;
    }
    return false;
}
