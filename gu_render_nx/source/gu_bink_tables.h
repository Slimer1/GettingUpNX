// Tables of the Bink video format. The port does not carry them: they are read from the decoder inside the player's own
// default.xbe the first time a film is opened (gu_xbe.h). Addresses as the Xbox loads the game.
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "gu_xbe.h"

static uint8_t  s_codeBits[16];
static uint8_t  s_codes[1024];          // 1 << bits entries per tree: length of the code in the high half, value in the low half
static uint8_t  s_scan[64];
static uint8_t  s_patterns[16][64];
static uint32_t s_intra[16][64], s_inter[16][64];

static bool bink_tables(void)           // true once they are there
{
    static int state;                   // 0 not tried, 1 read, -1 not there
    if (state) return state > 0;
    size_t n = 0;
    bool ok = gu_xbe_read(0x6c44b8, s_codeBits, sizeof(s_codeBits));
    for (int i = 0; ok && i < 16; i++) { if (s_codeBits[i] > 8) ok = false; else n += (size_t)1 << s_codeBits[i]; }
    ok = ok && n <= sizeof(s_codes) && gu_xbe_read(0x6c40e0, s_codes, (uint32_t)n)
         && gu_xbe_read(0x6c6700, s_scan, sizeof(s_scan)) && gu_xbe_read(0x6c6748, s_patterns, sizeof(s_patterns))
         && gu_xbe_read(0x6c46c0, s_intra, sizeof(s_intra)) && gu_xbe_read(0x6c56e0, s_inter, sizeof(s_inter));
    for (int i = 0; ok && i < 64; i++) if (s_scan[i] > 63) ok = false;           // the right place in the right game
    for (int i = 0; ok && i < 16 * 64; i++) if (s_patterns[i / 64][i % 64] > 63) ok = false;
    state = ok ? 1 : -1;
    return ok;
}
