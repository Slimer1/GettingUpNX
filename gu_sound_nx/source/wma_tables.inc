// Code tables of WMA 2 at 128 kbit/s. The port does not carry them: they are read from the decoder inside the player's own
// default.xbe the first time music is opened (gu_xbe.h). Addresses as the Xbox loads the game.
// Trees: take two bits (one bit once 16 are taken) and add them to the position. An entry with the top bit set is an answer:
// bits 10 to 14 = the length of the code, 0 to 9 = the symbol. Otherwise add the entry to the position and go on.
#include "gu_xbe.h"

static uint16_t k_powerTree[226], k_midTree[872], k_sideTree[848];
static uint8_t  k_midRun[476], k_midLevel[476], k_sideRun[435], k_sideLevel[435];

static bool narrow(uint32_t va, uint8_t *out, int count)        // the game keeps these as 16 bits each
{
    uint16_t v[476];
    if (count > 476 || !gu_xbe_read(va, v, (uint32_t)count * 2)) return false;
    for (int i = 0; i < count; i++) { if (v[i] > 255) return false; out[i] = (uint8_t)v[i]; }
    return true;
}

static bool wma_tables(void)            // true once they are there
{
    static int state;                   // 0 not tried, 1 read, -1 not there
    if (state) return state > 0;
    bool ok = gu_xbe_read(0x5e7038, k_powerTree, sizeof(k_powerTree)) && gu_xbe_read(0x5e7298, k_midTree, sizeof(k_midTree))
              && gu_xbe_read(0x5e8fa8, k_sideTree, sizeof(k_sideTree))
              && narrow(0x5eff14, k_midRun, 476) && narrow(0x5f02cc, k_midLevel, 476)
              && narrow(0x5f0684, k_sideRun, 435) && narrow(0x5f09ec, k_sideLevel, 435);
    state = ok ? 1 : -1;
    return ok;
}
