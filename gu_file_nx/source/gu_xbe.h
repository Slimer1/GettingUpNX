// Reads bytes out of the player's own default.xbe, by the address they have once the game is loaded on the Xbox.
// The port keeps no part of the game: decoder tables and the like are read from the player's copy when first needed.
#pragma once
#include <stdbool.h>
#include <stdint.h>

// Copies size bytes from Xbox address va into out. False if default.xbe is missing, is not an XBE, or has no such bytes
bool gu_xbe_read(uint32_t va, void *out, uint32_t size);
