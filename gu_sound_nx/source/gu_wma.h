// Decoder for the game's music, music\*.wma: WMA 2, 44,100 Hz stereo, 128 kbit/s. All 251 tracks are made the same way
// and packed the same way, so this knows just that kind.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

#define GU_WMA_FRAME  2048      // samples per channel in a frame
#define GU_WMA_SKIP   2
#define GU_WMA_PACKET 5976      // bytes the file is made of
#define GU_WMA_HEAD   5120      // enough of the start of a file for gu_wma_open

typedef struct {
    uint32_t start;             // where the packets begin in the file
    uint32_t packets, frames;   // frames: how many to play of the track
} GuWmaInfo;

typedef struct GuWma GuWma;

// Reads the start of a file that is fileSize bytes long. False if it is another kind.
bool   gu_wma_open(const void *head, size_t headSize, size_t fileSize, GuWmaInfo *info);
GuWma *gu_wma_new(void);        // NULL if there is no memory. free() it
void   gu_wma_reset(GuWma *w);  // before the first packet of a track
// Takes the next packet. Then gu_wma_frame gives its frames, one at a time, until it returns false.
// The first GU_WMA_SKIP frames of a track are not part of it, and one is still held back when the packets run out.
void   gu_wma_packet(GuWma *w, const uint8_t *packet);
bool   gu_wma_frame(GuWma *w, float out[2][GU_WMA_FRAME]);      // full scale is 32768. Damaged data gives silence
void   gu_wma_rest(GuWma *w, float out[2][GU_WMA_FRAME]);       // that last one, then silence
uint32_t gu_wma_errors(const GuWma *w);
