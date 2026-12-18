// Things Trane can pick up: bats, pipes, lids, buckets, crates to throw, bolt cutters and golden cans.
//   F:\SrcRhapsody\GGame_Rhapsody: IThrownObject.cpp, IMeleeWeapon.cpp, gameinfo\weaponproperties.pin, gameinfo\reactions\r_weapon.csv
// How hard they hit, when, how often before they break and how far they fly are the game's own.
// Other people hit with them, too: what the level puts into their hands, and what lies about. Not done: bullets and shock batons.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_logic.h"
#include "gu_fight.h"

typedef enum { GU_GEAR_LIES, GU_GEAR_HELD, GU_GEAR_FLIES, GU_GEAR_GONE } GuGearState;
typedef struct {
    int     thing;              // number into GuLogic.things. Its number says which kind it is
    uint8_t state;              // GuGearState
    float   hits;               // how many more before it breaks
    float   at[3], speed[3];
    float   rest[9], lift;      // how it lies, and how far over the ground its middle is then
    float   spin, time;
    bool    struck;             // it has already hit someone on this flight
    int     to;                 // the person it is meant for: number into GuPeople.all, -1 = nobody
    int     by, owner;          // by: who holds it, the same number, -1 = Trane or nobody. owner: who has it from the start, -1 = nobody
    bool    shown, drops;       // of an owner: it is in his hand, not in his pocket; it stays behind when he is beaten
} GuGearPiece;

typedef struct GuGear {
    GuGearPiece *all;
    int   count, held;          // held: number into all, -1 = nothing
    int   near_;                // the one he could pick up
    bool  needsCutters, cutters;        // needsCutters: there are some in this level. cutters: he has them
    int   boosts;               // golden cans: the paint lasts longer
    bool  busy;                 // an animation of picking up or cutting runs. gu_gear_step ends it
    bool  away;                 // not in his hand, because he is painting
} GuGear;

// ---- loading ----
int  gu_gear_kind(const char *type, size_t length);             // "Pickup Type". -1 = not one of them
const char *gu_gear_mesh(int kind);                            // the file of one that somebody brings along. NULL = not one of those
void gu_gear_prepare(GuLogic *g);
void gu_gear_free(GuGear *a);

// ---- playing: called by gu_logic.c and gu_people.c ----
void gu_gear_start(GuLogic *g, int spot);
void gu_gear_step(GuLogic *g, GuPlayer *p, float seconds);
int  gu_gear_look(GuLogic *g, const GuPlayer *p);               // is there something before him? Number into all, -1 = no
void gu_gear_take(GuLogic *g, GuPlayer *p, int piece);
void gu_gear_act(GuLogic *g, GuPlayer *p, const char *anim, float rate);        // something he does with both hands
void gu_gear_drop(GuLogic *g, const GuPlayer *p);
bool gu_gear_heavy(const GuLogic *g);                           // he needs both hands for it

// Fighting with it. Moves are numbers from GU_GEAR_MOVES on
#define GU_GEAR_MOVES 1000
const GuAttack *gu_gear_attack(int move);
int  gu_gear_begin(const GuLogic *g, int button, bool held);    // button: 1 punch, 2 kick. -1 = not with this, -2 = wait whether the button is held
int  gu_gear_next(const GuLogic *g, int move, int button);      // what follows it. -1 = nothing
bool gu_gear_throws(int move);
void gu_gear_release(GuLogic *g, GuPlayer *p, int to);          // to: at whom, a number into GuPeople.all, or -1
void gu_gear_struck(GuLogic *g, const GuPlayer *p);             // it has hit someone
const char *gu_gear_block(const GuLogic *g);                    // the animation of holding it before him, without the side. NULL = with his arms

// The others
void gu_gear_arm(GuLogic *g, int person);                      // he is there: with what the level gives him
int  gu_gear_spot(const GuLogic *g, const float *at, float reach);      // what lies there to hit with. Number into all, -1 = nothing
bool gu_gear_lies(const GuLogic *g, int piece);
void gu_gear_grab(GuLogic *g, int person, int piece);
void gu_gear_lose(GuLogic *g, int person, bool beaten);
int  gu_gear_swing(GuLogic *g, int person, int after);         // his next move with it. after: the one before, -1 = none. -1 = not with this
void gu_gear_landed(GuLogic *g, int person);
const char *gu_gear_guard(const GuLogic *g, int person);       // as gu_gear_block

// For drawing: puts it into his hand. hand: where that is, as rows right, up, forward, position. NULL = he is not seen
void gu_gear_hold(GuLogic *g, int piece, const float *hand);
