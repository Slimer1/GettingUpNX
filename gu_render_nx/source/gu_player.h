// Trane as the player: walking, jumping, hanging on ledges and climbing, and which animation goes with it.
// The game does this in its player class (Physics_LedgeInteraction and the ladder, urban pole and pipe states).
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_level.h"
#include "gu_anim.h"
#include "gu_bank.h"

typedef enum {
    GU_MOVE_IDLE, GU_MOVE_WALK, GU_MOVE_RUN, GU_MOVE_CROUCH, GU_MOVE_CREEP, GU_MOVE_JUMP, GU_MOVE_RUN_JUMP, GU_MOVE_LAND,
    GU_MOVE_GRAB, GU_MOVE_LET_DOWN,                                             // how hanging begins: from the air, from above
    GU_MOVE_HANG, GU_MOVE_HANG_LEFT, GU_MOVE_HANG_RIGHT, GU_MOVE_HANG_UP,       // feet against a wall
    GU_MOVE_FREE, GU_MOVE_FREE_LEFT, GU_MOVE_FREE_RIGHT, GU_MOVE_FREE_UP,       // nothing under the ledge
    GU_MOVE_UP_LOW, GU_MOVE_UP_MIDDLE, GU_MOVE_UP_HIGH,                         // onto things from the ground
    GU_MOVE_LADDER, GU_MOVE_LADDER_UP, GU_MOVE_LADDER_DOWN, GU_MOVE_LADDER_OFF,
    GU_MOVE_POLE, GU_MOVE_POLE_UP, GU_MOVE_POLE_DOWN,
    GU_MOVE_PIPE, GU_MOVE_PIPE_UP, GU_MOVE_PIPE_DOWN,
    GU_MOVE_HUG_PULL, GU_MOVE_HUG_ON, GU_MOVE_HUG, GU_MOVE_HUG_LEFT, GU_MOVE_HUG_RIGHT, GU_MOVE_HUG_DOWN, GU_MOVE_HUG_JUMP, GU_MOVE_HUG_AIR,  // on a pipe or a narrow ledge, face to the wall
    GU_MOVE_LOOK_LEDGE, GU_MOVE_LOOKS_LEDGE, GU_MOVE_LOOK_LADDER, GU_MOVE_LOOKS_LADDER, GU_MOVE_LOOK_POLE, GU_MOVE_LOOKS_POLE,                // over his shoulder before a leap: turning, then waiting
    GU_MOVE_LOOK_PIPE, GU_MOVE_LOOKS_PIPE, GU_MOVE_LOOK_HUG, GU_MOVE_LOOKS_HUG,
    GU_MOVE_VAULT,              // over a railing
    GU_MOVE_GUARD, GU_MOVE_GUARD_AHEAD, GU_MOVE_GUARD_RIGHT,                    // facing someone in a fight. Back and left are the same, backwards
    GU_MOVES
} GuMove;

typedef struct {
    GuAnim        anim[GU_MOVES];       // frames 0 = this level does not have it
    GuAnimBinding bind[GU_MOVES];
    float         rise[GU_MOVES];       // how far the hips go up from the first frame to the last
    float         hips[GU_MOVES];       // how high they are in the first
    float         gone[GU_MOVES][2];    // how far forward the animation is at its first and its last frame
    void         *data;
    GuMesh       *mesh;                 // its bones. Not owned
} GuMoves;

// Copies Trane's animations out of the pak, for his model. False if even the simplest are not there.
bool gu_moves_load(GuMoves *m, const GuPakRecord *records, int count, GuMesh *mesh);
void gu_moves_free(GuMoves *m);
const char *gu_move_name(GuMove move);     // the animation

typedef struct {                // the upper edge of something to hang on
    float a[3], b[3];           // from left to right, seen by someone who faces it
    float out[3];               // level: away from the wall
    uint32_t surface;           // GU_CAN_...
    int      solid;             // number into GuCollide.solids
    bool     off;               // not there now
} GuLedge;

typedef struct { GuLedge *all; int count; } GuLedges;
bool gu_ledge_free(const GuCollide *c, const GuLedge *l, const float *at);       // room to hang there
bool gu_ledges_find(const GuCollide *c, GuLedges *out);
void gu_ledges_free(GuLedges *l);

typedef enum { GU_ON_FOOT, GU_HANGING, GU_CLIMBING, GU_GETTING_UP, GU_ACTING, GU_HUGGING } GuDoing;   // ACTING: an animation from the bank, see gu_player_act. HUGGING: stands on a pipe, face to the wall

typedef struct {
    float push[3];              // the stick, turned to the world: level, at most 1 long
    float up;                   // the stick as it is, for climbing
    bool  jump, drop;           // just pressed
    bool  crouch, fast;         // held
    bool  guard;                // held: he keeps looking towards face, and steps around
    float face[3];              // a place
} GuControl;

typedef struct {
    GuWalker body;              // where he is. While hanging: in front of the wall, 128 under the ledge
    GuDoing  doing;
    float    turn;              // he looks along -sin, 0, cos of it
    float    root[3];           // where his model stands
    GuMove   move;
    float    frame, rate;
    bool     ended;             // the last frame was reached
    int      ledge, climb;      // which, while doing that
    bool     ledgeAct;          // the action began on a narrow ledge, face to the wall (a tag): he stays there, and holds on again after it
    float    along;             // from the ledge's a
    float    glide;             // he goes on to here, past something that stands in the way. Below 0: not now
    float    wait;              // seconds until he can hold on to something again
    float    pushed;            // for how long the stick has been held towards the ledge
    float    round[2];          // how the stick was held when he went around a corner: until that changes he goes on the way he went
    int      roundWay;          // -1 or 1. 0 = he did not
    bool     looks;             // over his shoulder: the next jump is one away from the wall
    float    against;           // for how long he has walked against a railing
    bool     kicked;            // he has already jumped off a wall since he left the ground
    float    thrown;            // in the air after a jump: the fastest he goes. 0 = he only fell
    float    from[3], to[3], lift;      // getting up: between these; the animation itself takes his feet up by lift
    // ACTING
    int      act;               // number into the bank
    float    actRate, actFrom;  // actFrom: the frame before the last step
    bool     loops, steered;    // steered: goes along drive. Else as far as the animation does
    float    drive[3];
    // Something in his hands: animations of the bank + 1, 0 = none. gu_gear.h sets them
    int      grip;              // how his right arm holds it, whatever the rest of him does
    int      carry, carryMove;  // something heavy: how he stands and walks with it
    int      carried;           // the one of these that is shown
    float    carryFrame;
    GuPose   pose;
} GuPlayer;

typedef struct { const GuLevel *level; const GuLedges *ledges; const GuMoves *moves; GuSkin *skin; } GuPlace;      // skin: for ACTING, or NULL

bool gu_player_start(GuPlayer *p, const GuPlace *w, const float *pos, float turn);      // as gu_walk_start
void gu_player_step(GuPlayer *p, const GuPlace *w, const GuControl *in, float seconds);
// Plays an animation of the bank until it ends or he is stopped. False if he cannot: not on foot, or it is not there.
bool gu_player_act(GuPlayer *p, GuSkin *skin, int anim, float rate);
void gu_player_stop(GuPlayer *p, const GuMoves *m);        // back on foot
// For drawing: where the model is (rows: right, up, forward, position) and, in p->pose.shown, one matrix per bone.
void gu_player_pose(GuPlayer *p, const GuPlace *w, float seconds, float *matrix);
