// Plays a level: its cutscenes, Trane, and the list that + opens.
#pragma once
#include "gu_stages.h"

typedef struct {
    bool  invertVertical, invertHorizontal, subtitles;
    float effects, voices, music;               // 0..1
    const char *(*string)(const char *name);    // the game's texts
    bool samePlaces;                            // A, B, X and Y where they are on an Xbox controller. Can be changed while playing
    void (*move)(void), (*choose)(void);        // sounds
    int  spot;                                  // where to begin: 0, or a checkpoint
    bool (*keep)(int spot, bool asked);         // saves the game. asked: he has chosen it himself. False: it was not. NULL = there is none
    void (*unlock)(const char *what);           // he has met a legend or picked up a song or a secret (GU_DO_UNLOCK)
    bool (*had)(const char *what);              // found before in this saved game: the level leaves it out
    bool screenEffects, showFps;                // the start-up screen's settings: glow and heat haze, the frame rate in a corner
} GuPlayOptions;

typedef enum {
    GU_PLAY_MENU,           // back to the menu
    GU_PLAY_NEXT,           // on to the next level
    GU_PLAY_FAILED,         // the level could not be read
    GU_PLAY_EXIT            // the program is being closed
} GuPlayEnd;

// Returns when the player leaves. next: the level after this one, or NULL. The menu's pictures must have been freed.
GuPlayEnd gu_play(const GuStage *stage, const GuStage *next, GuPlayOptions *options);
