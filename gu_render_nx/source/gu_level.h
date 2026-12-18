// Getting Up's levels: the .slp record in pak\res_<level>.pak, and the pak\res_<level>_segNN.pak files that
// hold parts of the bigger ones.
//   F:\Slayer\Engine\EWorld, F:\Slayer\Engine\EInstance
// Read here: what can be seen and what is solid. Skipped: portals and the objects' logic.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_mesh.h"
#include "gu_collide.h"
#include "gu_seen.h"

typedef struct { const void *data; size_t size; } GuBytes;

typedef struct {                // one thing standing in the level
    char     name[48];          // the designers' name for it. Cutscenes use it
    char     mesh[160];         // the pak record, e.g. meshes\props\static\street\lamp.msh. Empty if it is a brush
    int      part;              // a brush (door, moving wall): its shape is this one of world->parts. -1 = none
    float    matrix[12];        // rows: right, up, forward, position. Scale included
    int      light;             // number into GuLevel.lights, -1 = none: it is lit while playing
    bool     hidden;            // never seen. What is only not there at the start is a matter for gu_logic.h
    float    faded;             // 0 = as solid as its surfaces say, 1 = invisible
    int      order;             // parts of the sky are painted over each other in this order
    bool     alpha, add;        // draw even the solid surfaces like this
    bool     solid;             // its model can be bumped into: the box in its .xbl_gin file if it has one,
    bool     boxed;             // or with this a box around the whole model
    int      thing;             // number into GuLogic.things, -1 = it never does anything
} GuLevelObject;

typedef struct {                // light worked out by the artists' tools: one colour per corner of an object
    uint32_t       id;
    uint32_t       count;
    const uint8_t *colors;      // B,G,R,A. NULL if its segment was not given
} GuLevelLight;

typedef enum { GU_CLIMB_LADDER, GU_CLIMB_POLE, GU_CLIMB_GIRDER, GU_CLIMB_PIPE } GuClimbKind;

typedef struct {                // something to climb
    GuClimbKind kind;
    float       top[3];         // its upper end. It goes straight down from there
    float       way[3];         // level, length 1: which way someone on it looks
    float       height;
    bool        off;            // not there now
} GuClimb;

typedef enum { GU_PART_GROUND, GU_PART_SKY, GU_PART_BRUSH } GuPartUse;

typedef struct { bool on; float from, to, amount, color[3]; } GuLevelFog;

typedef struct GuLogic GuLogic;

typedef struct {
    GuMesh        *world;       // streets, buildings: every section as a part, light in the corners or in light maps
    uint8_t       *partUse;     // GuPartUse of each world->parts. Brushes are drawn only where an object puts them
    bool           hasSky;
    float          skyMiddle[3];    // the sky stands far away from the level, as a small scene around this point,
    float          skyMin[3], skyMax[3];    // inside this box. It is drawn as if the camera were at the point
    GuLevelObject *objects;
    int            objectCount;
    GuLevelLight  *lights;
    int            lightCount;
    float          ambient[3], staticAmbient[3], dynamicAmbient[3];    // added to the light: world, lit objects, others
    float          farClip;
    GuCollide     *collide;     // the world and the brushes. Boxes around models are added by gu_level_add_model
    int            hasStart;    // 2 = the player's own start, 1 = a checkpoint, 0 = none
    float          start[12];   // where the player begins, like an object's matrix
    bool           walks;       // the game at once walks him to walk[]. One level begins in a window, high over nothing
    float          walk[12];
    char         (*films)[32];  // the cutscenes it begins with, such as CIN_M01_000
    int            filmCount;
    float        (*checkpoints)[12];    // where the game can be continued from
    int            checkpointCount;
    GuClimb       *climbs;
    int            climbCount;
    GuLogic       *logic;       // what the objects do
    GuSeen         seen;        // what is drawn of its walls, for painting on them. Filled by gu_world.h
} GuLevel;

// segments: the _seg00, _seg01... paks, in order. NULL if the data is damaged.
// Light colours and the world's built-in pictures point into the data given here: keep it until they are used.
GuLevel *gu_level_load(const void *slp, size_t size, const GuBytes *segments, int segmentCount);
void     gu_level_free(GuLevel *l);
// Makes objects[i] solid if it should be. min, max: around its model; file: its .xbl_gin, or NULL.
void     gu_level_add_model(GuLevel *l, int i, const float *min, const float *max, const void *file, size_t fileSize);

// levels\sfx\<level>_sfx.xbl_xml: the fog the level starts with
void     gu_level_fog(const void *sfx, size_t size, GuLevelFog *fog);
