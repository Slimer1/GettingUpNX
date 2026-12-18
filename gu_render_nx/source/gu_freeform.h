// Freeform tags: markers, stickers, posters, stencils, spray cans and etchings, put on any wall, and the challenges about them.
//   F:\SrcRhapsody\GGame_Rhapsody: FreeFormChallenge.cpp, ITagManager.cpp, gameinfo\tagareas.xml
// A challenge is an IFreeFormController with its IFreeFormBounds. It begins with the first tag of the right kind in one of them,
// is won with so many, and lost when its time is over. IFreeFormSketch shows a place worth it.
// Part of GuGraffiti: gu_graffiti.c calls everything here but the last two.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_logic.h"

typedef enum { GU_FREE_MARKER, GU_FREE_POSTER, GU_FREE_STENCIL, GU_FREE_STICKER, GU_FREE_AEROSOL, GU_FREE_ETCHING, GU_FREE_KINDS } GuFreeKind;    // the first five are the game's bits

typedef struct {
    uint8_t kind;               // GuFreeKind
    char    name[32];
    int     texture, sketch;    // on the GPU. sketch: shown before it is there; for a stencil the card he holds. 0 = none
    float   width, height;
} GuFreeArt;

typedef struct {
    int     art, thing;         // thing: what it moves with, -1 = the world
    float   m[12], age;         // m: as a GuThing's, where that thing stood at the start
    uint8_t color;
} GuFreeMark;
#define GU_FREE_MARKS 256       // the oldest go first
#define GU_FREE_DESIGNS 8       // of each kind

typedef struct GuFreeform {
    GuFreeArt  art[GU_FREE_KINDS * GU_FREE_DESIGNS];
    int        artCount, first[GU_FREE_KINDS], many[GU_FREE_KINDS];     // numbers into art. many 0 = he does not have that kind yet
    int       *things;          // challenges, their bounds and sketches: numbers into GuLogic.things
    int        thingCount;
    GuFreeMark mark[GU_FREE_MARKS];
    int        marks, next;
    // What he has in his hand
    int        kind, design[GU_FREE_KINDS], color;
    bool       on, hangs, fits; // on: he is at it. fits: there is room where he points
    bool       glued;           // posters: the glue is on the wall
    float      wall[12], aim[2];        // aim: on the wall, from where it was before him
    float      spot[12];        // where the tag would go
    int        thing;           // what that is part of
    int        height;          // of his pose: 0 to 2, from below
    float      wait, spray, time;
    // Challenges
    int        challenge;       // the one that runs, or ran last. Number into GuLogic.things, -1 = none
    float      news;            // seconds since it was won or lost
    bool       won;
} GuFreeform;

void gu_freeform_prepare(GuLogic *g);
void gu_freeform_load(GuLogic *g, int mission, const GuPakRecord *records, int count, const char *xml, const char *xmlEnd);
void gu_freeform_free(GuFreeform *f);
void gu_freeform_start(GuLogic *g);
void gu_freeform_clock(GuLogic *g, float seconds);                      // challenges go on whatever he does
bool gu_freeform_step(GuLogic *g, GuPlayer *p, const GuUse *u, bool can, float seconds);       // can: he is free to begin. False if he is not at it
void gu_freeform_view(const GuLogic *g, float *middle, float *away, float *turn);
void gu_freeform_draw(const GuLogic *g, const float *eye);
bool gu_freeform_offers(const GuLogic *g, int types);                   // has he any of these kinds?

int  gu_freeform_bits(int kind);                                        // for "Free Form Type"
bool gu_freeform_put(GuLogic *g, int kind, const float *m, int thing);  // places one of that kind and counts it. For trying things out, too
