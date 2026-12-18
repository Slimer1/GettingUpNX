// Painting: the places where graffiti can go, what is there already, and Trane's own.
//   F:\SrcRhapsody\GGame_Rhapsody: ITaggingArea.cpp, TTaggingAreaManager.cpp, gameinfo\tagareas.xml
// Sizes, colours, how fast it fills, when it drips and when it counts as done are the game's own.
// Tags on any other wall are in gu_freeform.h.
// Not done: choosing in the black book, rollers and posters of their own (they all work like a spray can), scores.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_freeform.h"
#include "gu_book.h"

#define GU_QUAD       36.0f     // tags are so many of these wide and high
#define GU_QUAD_CELLS 4         // paint is kept in squares of a quarter of that

typedef struct {                // a picture, or several side by side
    char     name[40];
    int      width, height;     // in quads, each panel
    int      across, down;      // panels
    int      fill[8], sketch[8];        // textures on the GPU, 0 = not there
    uint8_t *weight;            // of each cell: how much of the picture is in it
    float    whole;
    uint8_t  color[3];
    bool     slow;              // "complex": fills slower
} GuTagArt;

typedef struct {
    // As the level has it
    int      thing, width, height, base;        // the most there is room for. base: "Base Position"
    int      presetText, enemyText, kindText;
    bool     npc, objective, noEnemy;           // npc: others paint it
    float    seconds;
    GuRange  attach, detach, big, little, fast, slow, clean, messy;      // what happens then: numbers into GuLogic.ids
    // What goes there
    int      art, enemy;        // numbers into GuGraffiti.art, -1 = none
    // Now
    uint8_t *paint;             // of each cell
    float    done, time, shown; // done: 0 to 1. shown: the sketch
    int      drips;
    bool     begun, finished;
} GuTag;

typedef struct { float x, y, length, full; int tag; uint8_t color[3]; } GuDrip;
#define GU_MAX_DRIPS 64

typedef struct GuGraffiti {
    GuTag    *tags;
    int       count;
    GuTagArt *art;
    int       artCount;
    int       missing;          // pictures whose file is not there
    GuDrip    drip[GU_MAX_DRIPS];
    int       dripCount;
    // Trane at work
    int       at, near_;        // number into tags, -1 = none. near_: he could begin
    float     can[2];           // where he points, as on the wall
    bool      spraying;
    float     pressure, still;  // pressure: 0 to 1. still: how long the can has hung over paint that is already done
    float     lastCan[2];       // where it pointed the frame before: how fast it moves
    bool      dripWarn;         // about to run
    int       mist;             // the spray in the air: gu_particles_start, -1 = none
    int       pose;
    float     news;             // seconds since he finished one
    bool      newsFast, newsClean;
    int       finished;         // how many by him
    float     light;            // how bright they are in this level
    GuFreeform free;
} GuGraffiti;

// ---- loading ----
void gu_graffiti_prepare(GuLogic *g);
void gu_graffiti_load(GuLogic *g, const char *pak, const GuPakRecord *records, int count);    // the pictures. Not between gu_gpu_begin and gu_gpu_end
void gu_graffiti_free(GuGraffiti *a);

// ---- playing: called by gu_logic.c ----
void gu_graffiti_start(GuLogic *g);
void gu_graffiti_step(GuLogic *g, GuPlayer *p, const GuUse *u, float seconds);
bool gu_graffiti_paint(GuLogic *g, int thing, float seconds);  // someone else does. True when it is done
void gu_graffiti_finish(GuLogic *g, int thing);
// Where the camera looks while he paints. False if he does not.
bool gu_graffiti_view(const GuLogic *g, float *middle, float *away, float *turn);

void gu_graffiti_draw(const GuLogic *g, const float *toScreen, const float *eye);
