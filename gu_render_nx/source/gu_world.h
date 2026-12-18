// A whole level on the GPU, ready to draw.
#pragma once
#include "gu_level.h"
#include "gu_model.h"
#include "gu_player.h"
#include "gu_cutscene.h"
#include "gu_logic.h"

typedef struct {
    int      source;            // number into level->objects
    int      model;             // number into GuWorld.models, -1 = a brush: part of the ground's model
    int      firstBatch, batchCount;
    bool     sky, twoSided, seen;
    uint32_t color;             // its own baked light, as GuGeometry.color
    bool     baked, alpha, add;
    int      order;
    float    faded;
    float    matrix[12];        // rows: right, up, forward, position
    float    middle[3], radius;
    float    low[3], high[3];   // around its shape, before the matrix
} GuWorldObject;

typedef struct { float middle[3], radius; } GuBall;

typedef struct {
    GuCutscene     film;
    int           *model;       // of each actor: number into GuWorld.models, -1 = not found
    GuAnimBinding *bind;        // of each clip. matched 0 = the thing moves as one piece
    int           *object;      // of each actor, then of each event: the one of GuWorld.objects it is about, -1 = none
    int            missing;     // actors without a model
    int           *fxActor;     // of each GuCutscene.fx: the actor it goes with, -1 = none
    int           *fxGroup;     // its particle group (gu_particles_find), -1 = none
    int           *fxRun;       // its particles now (gu_particles_start), -1 = none
} GuWorldCutscene;

typedef struct {                // a film on a screen in the level: "IMovieBillboard"
    int      thing;             // the one of GuLogic it was opened for, -1 = none
    void    *file, *film;       // the whole .bik, and what reads it
    uint32_t size;
    uint8_t *picture;
    int      texture;           // 0 = this level has none
    float    time;              // until the next picture
    bool     on;                // there is a picture
} GuWorldMovie;

typedef struct {
    GuLevel       *level;       // the objects and the player's start. Its lights and pictures are no longer there
    GuModel        ground;      // streets and buildings
    GuBall        *groundBall;  // around each of its surfaces
    GuModel       *models;      // what the objects are copies of, and who plays in the cutscenes
    int            modelCount;
    GuWorldObject *objects;
    int            objectCount;
    GuLevelFog     fog;
    GuModel        trane;       // his model and animations, if hasTrane
    GuMoves        moves;
    GuLedges       ledges;      // of the level
    bool           hasTrane;
    int            tools[3];    // what he paints with: can, shoe-polish mop, marker. Numbers into models, -1 = not in this level
    GuWorldCutscene *cutscenes; // all those of this level
    int            cutsceneCount;
    int             filmsNotFound;      // cutscenes whose file in the cinematics folder is not there
    int            showing;     // which of them is drawn, -1 = none
    int            fxOf;        // whose particles are running, -1 = none
    float          showTime;    // the frame of it
    int            missing;     // objects without a model, and those that did not fit in memory
    void          *sorted;      // see-through surfaces, farthest first
    int            sortedRoom;
    GuWorldMovie   movie;
    int           *effects;     // per thing of the logic: its particles (gu_particles_start), -1 = none
    bool          *effectOn;
} GuWorld;

typedef struct { int surfaces, triangles, objects, haze; } GuWorldStats;     // haze: hot things seen (gu_haze.h)

// pak: res_<level>.pak, from the game's pak folder. Replaces everything on the GPU except the textures made before mark.
// False if it holds no level that can be read. The files are not kept: extra (or NULL) is called while they are
// there. By then w has its cutscenes, but no models or pictures.
bool gu_world_load(const char *pak, int mark, GuWorld *w, void (*extra)(const GuPakRecord *records, int count));
int  gu_world_find_cutscene(const GuWorld *w, const char *name);        // -1 = not in this level
void gu_world_free(GuWorld *w);
// Goes on with the film on a screen, if one plays. Right after gu_gpu_begin, before anything is drawn.
void gu_world_movie(GuWorld *w, float seconds);
// Starts and stops the level's fires, steam and drips as its logic says, and moves all particles on.
void gu_world_particles(GuWorld *w, float seconds);
// Both matrices are 16 numbers, column by column; eye is where the camera is. trane: from gu_player_pose, or NULL.
typedef struct { const float *matrix; const float (*bones)[12]; } GuWorldPerson;
void gu_world_draw(GuWorld *w, const float *toScreen, const float *toView, const float *eye, const GuWorldPerson *trane, GuWorldStats *stats);
