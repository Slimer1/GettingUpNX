// Scenes that are played in the level itself: the level takes over for a moment, shows things through cameras of its own
// and moves Trane to where it wants him. The cutscene files (gu_cutscene.h) are something else.
//   F:\SrcCore\GCore\GObjects: ICutscene.cpp, ICameraControl.cpp, IDirector.cpp
// Guesses: how a camera that follows someone keeps its distance, and what is seen when nothing says how wide.
// Not done: the cameras that take over while he plays (blows in slow motion and the like), fading from one camera to the next.
// Portable: no Switch calls.
#pragma once
#include "gu_logic.h"

typedef enum { GU_SHOT_POINT, GU_SHOT_POINT_TRACKING, GU_SHOT_RAIL_ANIM, GU_SHOT_RAIL_TRACKING, GU_SHOT_ORIENTATION, GU_SHOT_HORIZON, GU_SHOT_RAIL_ANIM_TRACKING, GU_SHOT_RAIL } GuShotKind;
typedef struct {                // an ICameraControl as the level has it
    int     thing;
    uint8_t kind;               // GuShotKind
    bool    tracks, player, level;      // tracks: it looks at someone. level: offset does not turn with them
    float   offset[3], nearest, farthest, lazy, lazyPlace, wide, blend;     // lazy: seconds it lags behind. wide: degrees, 0 = not said. blend: seconds from the camera before
    uint32_t focus, helper;     // the game's numbers, then things. GU_NOTHING = none
} GuShot;

#define GU_SHOTS_ON 8
typedef struct GuScene {
    GuShot *shots;
    int     count;
    int     on;                 // the ICutscene that runs, -1 = none
    int     on_[GU_SHOTS_ON], many;     // cameras that are switched on, the newest last
    int     shot;               // the one that is shown: number into shots, -1 = none yet
    float   time, shotTime, idle;       // idle: for how long nothing in it has gone on
    float   focus[3], eye[3], axis[9], wide;    // what is seen now. axis: right, up, ahead
    float   from[3], fromAxis[9], fromWide, mix;        // of the camera before. mix: seconds left of going from one to the other
    bool    ready;              // there is something to see
    // Trane plays his part
    int     runs[GU_SHOTS_ON], runCount;        // directors it has set off that use cameras
    bool    elapses;            // it is being skipped: nothing hurts him
    int     walks;              // an ICharacterGoto, -1
    float   walked, push[3];
    int     plays, playsAt;     // an ITriggerSequence, -1
    char    (*seen)[32];        // scenes that were played since the level was loaded: from a checkpoint they are not shown again
    int     seenCount;
    float   known;              // seconds left in which every scene that begins counts as seen
} GuScene;

// ---- loading ----
bool gu_scene_read(GuLogic *g, GuShot *out, const uint8_t *from, const uint8_t *to);      // the "Component" of one
void gu_scene_prepare(GuLogic *g);
void gu_scene_free(GuScene *s);

// ---- called by gu_logic.c ----
void gu_scene_start(GuLogic *g, int spot);
void gu_scene_camera(GuLogic *g, int thing, bool on);
void gu_scene_begin(GuLogic *g, int thing);
void gu_scene_end(GuLogic *g, int thing);
void gu_scene_direct(GuLogic *g, int thing);                    // a director begins
bool gu_scene_seen(GuLogic *g, const char *film);                // was it shown before? From now on it was
bool gu_scene_order(GuLogic *g, int thing);                     // something Trane is to do. False: no scene, or he cannot
void gu_scene_step(GuLogic *g, GuPlayer *p, const GuUse *u, float seconds);
void gu_scene_control(const GuLogic *g, GuControl *in);
// ---- for the program ----
// What is seen while a scene runs. False: the camera behind him, as always. axis: right, up, ahead. wide: degrees from left to right, 0 = as always
bool gu_scene_view(const GuLogic *g, float *eye, float *axis, float *wide);
bool gu_scene_runs(const GuLogic *g);                           // he cannot be moved
bool gu_scene_skips(const GuLogic *g);                          // whether it can be skipped
float gu_scene_bars(const GuLogic *g);                          // how much of the height the black bar above and the one below take
void gu_scene_known(GuLogic *g);                                // a saved game goes on: what the level opens with is over. Before gu_logic_start
void gu_scene_forget(GuLogic *g);                               // everything is shown again
