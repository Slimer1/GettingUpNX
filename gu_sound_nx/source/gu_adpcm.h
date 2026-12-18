// Xbox ADPCM (WAVE format 0x69): what every .wxb effect and every dialogue line is stored as.
// Mono blocks are 36 bytes: a 16-bit sample, a step index and a zero byte, then 64 four-bit codes, low
// half first. The header's sample is the first of the 64 and codes 1-63 give the rest; the last code is
// unused. Checked on every block of the game's effects and dialogue: after 63 codes the step index
// always equals the one in the next block's header.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

#define GU_ADPCM_BLOCK   36     // bytes per channel
#define GU_ADPCM_SAMPLES 64     // samples per block

// Decodes one mono block to 64 samples and returns the step index the next block should start with.
int gu_adpcm_decode(const uint8_t *block, int16_t *out);

typedef struct {
    const uint8_t *data;        // inside the file passed to gu_wav_parse
    uint32_t dataSize, rate, blocks, samples;   // samples and blocks are per channel
    int      channels;
} GuWav;

// Same walk through the RIFF chunks as 0x215a40. False unless it is mono Xbox ADPCM.
bool gu_wav_parse(const void *file, size_t size, GuWav *w);
// For streaming: reads just the start of a file (fileSize bytes long). Also accepts stereo, where each
// 72-byte block holds both channels, taking turns every 4 bytes.
bool gu_wav_parse_header(const void *head, size_t headSize, size_t fileSize, GuWav *w);
void gu_adpcm_decode_stereo(const uint8_t *block, int16_t *left, int16_t *right);
