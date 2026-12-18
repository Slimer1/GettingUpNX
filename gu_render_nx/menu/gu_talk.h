// What is said in a level and in its cutscenes, from its dialogue\m??_dialogue.ddb. The cutscene's own .wma has only music and effects.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef struct {
    char  film[32];             // in capitals, such as CIN_M01_020
    char  line[16];             // its name in all_dialogue.rpx and in the texts
    float time;                 // seconds into the cutscene
} GuTalk;

// Returns how many there are, in order of film and time. They go to *out, for free(); NULL if there are none.
int gu_talk_read(const void *ddb, size_t size, GuTalk **out);

typedef struct {                // a line that is no part of a conversation: someone calls it out when it fits
    char what[4];               // the occasion, such as TNT for a taunt
    char who[4];                // whose it is, such as VL3
    char line[12];
    char only[24];              // only about one of these people, such as SecGuardJacket. Empty = anyone
} GuShout;
int gu_talk_shouts(const void *ddb, size_t size, GuShout **out);        // as above
