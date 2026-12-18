#include <string.h>
#include "gu_adpcm.h"

static const int16_t k_step[89] = {
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97,
    107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796,
    876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871,
    5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623,
    27086, 29794, 32767
};
static const int8_t k_index[8] = { -1, -1, -1, -1, 2, 4, 6, 8 };

static uint32_t u32(const uint8_t *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }
static uint32_t u16(const uint8_t *p) { return p[0] | p[1] << 8; }

int gu_adpcm_decode(const uint8_t *b, int16_t *out)
{
    int s = (int16_t)u16(b), idx = b[2] > 88 ? 88 : b[2];
    out[0] = (int16_t)s;
    for (int i = 1; i < GU_ADPCM_SAMPLES; i++) {
        int c = b[4 + (i - 1) / 2] >> (i & 1 ? 0 : 4) & 15;
        int step = k_step[idx], d = step >> 3;
        if (c & 1) d += step >> 2;
        if (c & 2) d += step >> 1;
        if (c & 4) d += step;
        s += c & 8 ? -d : d;
        s = s > 32767 ? 32767 : s < -32768 ? -32768 : s;
        idx += k_index[c & 7];
        idx = idx < 0 ? 0 : idx > 88 ? 88 : idx;
        out[i] = (int16_t)s;
    }
    return idx;
}

void gu_adpcm_decode_stereo(const uint8_t *block, int16_t *left, int16_t *right)
{
    uint8_t b[2][GU_ADPCM_BLOCK];
    for (int i = 0; i < GU_ADPCM_BLOCK; i += 4) {
        memcpy(b[0] + i, block + 2 * i, 4);
        memcpy(b[1] + i, block + 2 * i + 4, 4);
    }
    gu_adpcm_decode(b[0], left);
    gu_adpcm_decode(b[1], right);
}

bool gu_wav_parse(const void *file, size_t size, GuWav *w)
{
    return gu_wav_parse_header(file, size, size, w) && w->channels == 1;
}

bool gu_wav_parse_header(const void *file, size_t have, size_t size, GuWav *w)
{
    const uint8_t *p = file;
    uint32_t exact = 0;
    memset(w, 0, sizeof(*w));
    if (have < 12 || memcmp(p, "RIFF", 4) || memcmp(p + 8, "WAVE", 4)) return false;
    bool fmt = false;
    for (size_t at = 12; at + 8 <= have; ) {
        uint32_t n = u32(p + at + 4);
        const uint8_t *c = p + at + 8;
        if (n > size - at - 8) n = (uint32_t)(size - at - 8);
        if (!memcmp(p + at, "fmt ", 4) && n >= 16 && at + 24 <= have) {
            w->channels = (int)u16(c + 2);
            fmt = u16(c) == 0x69 && (w->channels == 1 || w->channels == 2) &&
                  (int)u16(c + 12) == GU_ADPCM_BLOCK * w->channels;
            w->rate = u32(c + 4);
        } else if (!memcmp(p + at, "fact", 4) && n >= 4 && at + 12 <= have) {
            exact = u32(c);
        } else if (!memcmp(p + at, "data", 4)) {
            w->data = c;
            w->dataSize = n;
        }
        at += 8 + (size_t)n + (n & 1);
    }
    if (!fmt || !w->data || !w->rate) return false;
    w->blocks = w->dataSize / (uint32_t)(GU_ADPCM_BLOCK * w->channels);
    w->samples = w->blocks * GU_ADPCM_SAMPLES;
    // The converted music says where the last block really ends, so it can loop without a gap
    if (exact && exact <= w->samples && w->samples - exact < GU_ADPCM_SAMPLES) w->samples = exact;
    return w->blocks != 0;
}
