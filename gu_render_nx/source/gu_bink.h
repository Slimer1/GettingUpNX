// Bink video (.bik, "BIKi"), which all of the game's films are. Stands in for RAD's library inside default.xbe.
// Portable: reads through a callback, gives pictures as bytes and sound as samples.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef bool (*GuBinkRead)(void *user, uint32_t from, uint32_t size, void *to);

typedef struct GuBink GuBink;

typedef struct {
    int   width, height, frames;
    float rate;                 // pictures a second
    int   soundRate, channels;  // 0 = no sound
    int   tracks;               // the story films have five: one per language
} GuBinkInfo;

GuBink *gu_bink_open(GuBinkRead read, void *user, uint32_t fileSize, int track);    // NULL if it is not such a file
void    gu_bink_close(GuBink *b);
const GuBinkInfo *gu_bink_info(const GuBink *b);

// Works out the next picture and its sound. False at the end, or if the file is damaged.
bool gu_bink_next(GuBink *b);
int  gu_bink_frame(const GuBink *b);        // how many have been worked out
// The current picture as rows of R,G,B,A.
void gu_bink_picture(const GuBink *b, uint8_t *rgba, int stride);
// The sound that came with it: 16 bits, the channels taking turns. Valid until the next gu_bink_next.
const int16_t *gu_bink_sound(const GuBink *b, int *samplesPerChannel);
bool gu_bink_damaged(const GuBink *b);
