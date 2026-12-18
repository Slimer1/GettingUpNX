// What is solid in a level, and a person walking in it.
//   F:\SrcCore\GPhysics\CollisionSystem.cpp, F:\Slayer\Standard\StdCollideHedron.cpp,
//   F:\SrcCore\GCore\GObjects\ICharacterPhysics.cpp
// Everything solid is made of convex shapes: the space behind a few planes. People are upright cylinders.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef enum { GU_SOLID_WORLD, GU_SOLID_BRUSH, GU_SOLID_BOX } GuSolidKind;      // streets and walls, doors and invisible walls, things

typedef struct {
    float    x, y, z, d, side;  // x,y,z points out of the shape; side is how much of that is level
    uint32_t surface;           // GU_CAN_... flags, for the planes that are faces
} GuPlane;

// What the artists marked a surface with. The names are the game editor's; the ones not used here are left out
#define GU_CAN_HANG    0x0002   // "Allow Ledge Grab"
#define GU_CAN_STEP_UP 0x0100   // "Allow Step Up"
#define GU_CAN_VAULT   0x1000   // "Vaultable"
#define GU_NO_HANG_DOWN 0x0800  // "No Ledge Down"

typedef struct {
    float    min[3], max[3];
    int      firstPlane;
    uint16_t planeCount, faceCount;     // the first faceCount planes are the shape; the others only round its corners off
    uint8_t  kind;              // GuSolidKind
    bool     oneWay;            // can be walked through in the direction way
    float    way[3];
    bool     unseen;            // only there to stop people: nothing is drawn
    int      object;            // number into GuLevel.objects, -1 = the world
    int      thing;             // number into GuLogic.things, -1 = the world
    bool     off;               // not there now
    uint8_t  lets;              // who can walk through it: GU_LETS_...
} GuSolid;
#define GU_CAN_HUG     0x0040   // "Allow Wall Hug": of the wall behind a ledge too narrow to stand on
#define GU_LETS_PLAYER 1        // "Block player?" 0
#define GU_LETS_PEOPLE 2        // "Block NPC?" 0

typedef struct {
    GuSolid *solids;
    int      solidCount, solidRoom;
    GuPlane *planes;
    int      planeCount, planeRoom;
    int      refused;           // shapes that enclose nothing
    float    lowest;            // nothing solid is below this
    uint8_t  who;               // who is moving now: GU_LETS_PLAYER (as 0) or GU_LETS_PEOPLE
} GuCollide;

GuCollide *gu_collide_new(void);
void       gu_collide_free(GuCollide *c);

#define GU_MAX_FACES 64
// faces: x, y, z pointing out and the distance from 0,0,0, as the levels store them. matrix: as a GuLevelObject's, NULL = none.
bool gu_collide_add(GuCollide *c, const float (*faces)[4], int count, const float *matrix, GuSolidKind kind, int object);
bool gu_collide_add_box(GuCollide *c, const float *min, const float *max, const float *matrix, int object);
// A model's .xbl_gin file: boxes drawn by the artists. Returns how many were added.
int  gu_collide_add_file(GuCollide *c, const void *data, size_t size, const float *matrix, int object);

typedef struct {
    float part;                 // how much of the way is free, 1 = all
    float normal[3];            // of what was hit
    int   solid;                // -1 = nothing
    bool  inside;               // began inside something. Such a shape does not stop it
} GuHit;

// Moves an upright cylinder; from is the middle of its lower end.
void gu_collide_trace(const GuCollide *c, const float *from, const float *move, float radius, float height, GuHit *hit);
// The same for the camera, which goes through what nobody can see.
void gu_collide_look(const GuCollide *c, const float *from, const float *move, float radius, float height, GuHit *hit);

// Out of the way of solids that have moved into him, if it is no more than this deep. False if he is still inside one.
bool gu_collide_push(const GuCollide *c, int first, int count, float *pos, float height, float deep);

// The corners of one face of a shape, in order, for drawing it. Returns how many.
int  gu_collide_face(const GuCollide *c, int solid, int face, float (*out)[3], int room);

// ---- walking ----

// The game's own numbers
#define GU_TRANE_HEIGHT 78.0f
#define GU_TRANE_RADIUS 16.0f
#define GU_TRANE_LOW    44.0f   // crouching. Not from the game, but its vents are 48 high and he fits
#define GU_GRAVITY      384.0f  // per second, per second
#define GU_STEP         18.0f   // what is this high can be walked onto
#define GU_STEEPEST     0.71f   // the y of a normal: 45 degrees

typedef struct {
    float pos[3];               // the middle of the feet
    float speed[3];             // per second
    bool  ground;               // stands on something
    float height;               // set by gu_walk_start and gu_walk_crouch
    float heavy;                // how many times GU_GRAVITY pulls at him in the air. 0 = once. The ground ends it
} GuWalker;

// Puts someone at the nearest free place: a few starts are partly in a wall. False if there is none, or no floor below.
bool gu_walk_start(const GuCollide *c, GuWalker *w, const float *pos);
// Returns whether it is crouching now: standing up needs room.
bool gu_walk_crouch(const GuCollide *c, GuWalker *w, bool crouch);
// wish is the speed asked for, level; jump is how fast to go up, 0 = not now.
void gu_walk(const GuCollide *c, GuWalker *w, const float *wish, float jump, float seconds);
