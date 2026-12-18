// The people of a level: guards, crews, workers, friends and passers-by. What they do, and fighting with them.
//   F:\SrcRhapsody\GGame_Rhapsody: ICharacterRhapsody.cpp, IVanR, IOrangeGuardLight and others
// Their animations, how hard they hit and how much they stand are the game's own. How they find their way and when they
// strike is simpler than in the game. Grabbing: gu_grab.h, the throws and holds of each kind of people: gu_special.h.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_logic.h"
#include "gu_fight.h"
#include "gu_path.h"

typedef enum { GU_SIDE_NONE, GU_SIDE_TRANE, GU_SIDE_THEM } GuSide;

typedef enum {
    GU_P_STANDS, GU_P_FIGHTS,
    GU_P_ATTACKS, GU_P_HELD /* he and Trane have hold of each other: GuPeople.grab */, GU_P_REELS, GU_P_FALLS, GU_P_LIES, GU_P_RISES, GU_P_DIES, GU_P_DEAD,
} GuPersonDoing;

enum { GU_PM_IDLE, GU_PM_WALK, GU_PM_RUN, GU_PM_STANCE, GU_PM_AHEAD, GU_PM_SIDE, GU_PM_COUNT };

typedef struct {
    // As the level has it. Texts are numbers into GuLogic.text, things numbers into GuLogic.things (-1 = none)
    int      thing;
    int      civil;             // a passer-by: his number in the list of thing, an ICivilianManager. -1 = not one
    uint8_t  kind, side;
    int      choice, head, set, headSet, idleText, meshText;
    int      node, helpers, parent;     // where his round begins, whom he calls, what he rides on
    GuRange  dying, empty, struck, low, noticed;        // what happens then: numbers into GuLogic.ids
    GuRange  script;            // "Triggered from script N": what a health trigger with no target of its own sets off
    float    lowAt;             // part of his health
    char     voice[4];          // whose lines he has, such as VL3
    bool     hidden;            // passers-by only: not there at the start
    bool     tough, follows, scenery;   // tough: cannot be hurt
    bool     agro, brains;      // attacks on sight; the level gives him a round to walk or the like
    int      firstNode;
    float    start[12];
    // What he looks like
    int      model;             // number into GuWorld.models, -1 = none
    GuSkin  *skin;
    int      moves[GU_PM_COUNT];
    float    speeds[GU_PM_COUNT];
    const GuAttack *attacks;
    int      attackCount;
    // Now
    bool     here, gone;
    uint8_t  doing;             // GuPersonDoing
    GuWalker body;
    float    turn, health;
    int      anim;
    float    frame, rate;
    bool     once, ended;
    int      order;             // the place he was told to go to, a thing. -1 = none
    bool     arrived, waited, fired;
    float    orderTime;
    int      sequence, sequenceAt;      // animations he was told to play
    int      foe;               // GU_NOBODY, GU_TRANE or a number into GuPeople.all
    bool     told;              // to fight him, whatever he sees
    float    unseen, cool, look, stuck, aside, asideTime, waitGround, time;
    float    from[3];           // where he was when stuck was last checked
    GuWay    way[GU_PATH_POINTS];
    float    wayTo[3], wayFrom[3], wayWait;     // around things, from wayFrom, to wayTo. wayWait: until it can be asked for again
    uint8_t  wayAt, wayCount;
    bool     fixed;             // he stands where the level has him, though something is in the way there. Until he walks
    bool     lost, waits;       // lost: there is none. waits: until the finder is free
    uint8_t  climbs;            // on his way up something: 1 = walks there, 2 = climbs, 3 = jumps to hop, 4 = climbs down to it. 0 = not
    int      climb;             // number into GuLevel.climbs
    float    hop[3], hopFrom[3], hopTime, hopFull, rise;        // rise: how far his animation goes up by itself
    int      gear, gearThing;   // what the level gives him: gu_gear.h's kind, -1 = nothing, and its thing
    bool     shows, drops;      // in his hand; he leaves it behind
    int      holds, wants;      // numbers into GuGear.all, -1 = nothing. wants: lies there, and he goes for it
    float    wantsTime;
    int      grip;              // how his arm holds it: an animation + 1
    bool     ready;             // posed for this picture already
    int      attack;            // from GU_GEAR_MOVES on: with what he holds
    bool     hit;               // this attack has already landed
    bool     backwards, flung;  // lies the other way round than he is turned; falls over others, who fall too
    bool     called;
    bool     scene;             // the animation itself has him turned another way
    float    chat;              // until he may say something for no reason
    GuPose   pose;
    float    matrix[12];
} GuPerson;
#define GU_NOBODY -2
#define GU_TRANE  -1

// Trane and someone else, each playing his half of the same scene: the one who grabs, and the one who is held.
// REACHES: hands out. TAKES: has him. PULLS: each of them wants to win. HOLDS: what now? HITS, ENDS: the last blow, or a throw. KNOCKS: from behind, with the spray can. SPECIAL: gu_special.h
typedef enum { GU_GRAB_NONE, GU_GRAB_REACHES, GU_GRAB_TAKES, GU_GRAB_PULLS, GU_GRAB_HOLDS, GU_GRAB_HITS, GU_GRAB_ENDS, GU_GRAB_KNOCKS, GU_GRAB_SPECIAL } GuGrab;

typedef struct GuPeople {
    GuPerson *all;
    int       count;
    GuBank    bank;
    GuSkin   *skins;            // one per model of GuWorld.models that someone wears
    int       skinCount;
    int       missing;          // people without a model
    GuSkin    trane;
    const GuMoves *moves;
    // The player in a fight
    int       attack;           // -1 = none
    bool      hit, evading;
    int       want, button;     // the button pressed meanwhile: 1 punch, 2 kick
    float     pressed;          // how long ago
    bool      front;            // he was hit from there, so he lies on his back
    int       down;             // 0 = on his feet, 1 = reels, 2 = falls, 3 = lies, 4 = gets up, 5 = dead
    float     time, safe;       // safe: cannot be hit that long
    int       foe;              // whom he faces, GU_NOBODY = none near
    bool      guarding;
    uint8_t   grab;             // GuGrab
    bool      grabber;          // Trane is the one who grabs
    int       grabbed;          // the other one: number into all
    float     pull;             // who wins: 1 = Trane, -1 = the other
    float     apart, off[2];    // how far apart they begin, and how far they are from where they ought to be
    float     grabTime, chord;  // chord: a jump waits that long whether the other button comes, too
    int       blow, blows, shaken;
    bool      landed, jumped, jumpLate;
    int       special, part, rounds;    // of gu_special.h
    uint8_t   struck;           // which of its blows have landed
    float     sceneAt[2], sceneTurn, goal[2], owed;
    int       turned;           // as GuPerson.scene: the animation + 1
    bool      flat;             // flat: which side he lies on is not known yet
    float     fell;             // how fast, the last time he was in the air
    int       did;              // GuDoing + 1, before
    float     trail[64][3];     // where he went. They follow it when they cannot see him
    int       trailAt, trailCount;
    int       beaten;           // how many, so far
    float     seconds;          // since the last picture: for gu_people_pose
    GuPathFinder *finder;
    int       finding;          // for whom, -1 = nobody
} GuPeople;

// ---- loading ----
int  gu_people_kind(const char *name, size_t length);          // of the level's class names. -1 = not a person
GuPerson *gu_people_add(GuPeople *a, int kind, int thing, const float *matrix);        // NULL = no memory
int  gu_people_civil_kind(const char *type, size_t length);
// The model someone wears: its file (no folder or ending). choice: "Mesh Choice", or ""
const char *gu_people_mesh(int kind, const char *choice);
void gu_people_dress(GuPeople *a, int person, int model, GuSkin *skin);
void gu_people_free(GuPeople *a);

// ---- playing: called by gu_logic.c ----
void gu_people_start(GuLogic *g);
void gu_people_step(GuLogic *g, GuPlayer *p, const GuUse *u, float seconds);
void gu_people_come(GuLogic *g, int thing);                    // someone who was not there is now
bool gu_people_order(GuLogic *g, int thing);                   // a goto, guard point or sequence begins. False: nobody is there to do it
void gu_people_hurt(GuLogic *g, int thing, float amount);
bool gu_people_struck(GuLogic *g, const float *at, float size, const GuAttack *t, const float *from);      // something thrown by Trane is at this place. True if it hit someone
void gu_people_call(GuLogic *g, int thing);                    // a backup manager
void gu_people_spawn(GuLogic *g, int thing);
void gu_people_set_on(GuLogic *g, int thing);                  // an IAITrigger
void gu_people_civil(GuLogic *g, int thing);                   // an ICivilianGhost
bool gu_people_in(const GuLogic *g, int thing);                // is any of them inside its bound?
void gu_people_put(GuLogic *g, int thing, const float *matrix);
void gu_people_control(const GuLogic *g, GuControl *in);        // keeps Trane facing who he fights. Use gu_logic_control
// What is drawn: pose.shown of one who is there, at his matrix. False if he has no animation.
float gu_people_health(const GuPerson *a);                     // when he is well
bool gu_people_pose(GuPeople *a, int person, const GuMesh *mesh);
int  gu_people_tool(const GuLogic *g);                          // in his hand now: 0 = the spray can, 1 = the shoe-polish mop, 2 = a marker pen, 3 = the sticker or poster, -1 = nothing
bool gu_people_called(const GuLogic *g, int person, const char *name);          // is he one of these? name: without the I, or a choice of model
int  gu_people_of(const GuLogic *g, int thing);                // number of the person this thing is, -1
