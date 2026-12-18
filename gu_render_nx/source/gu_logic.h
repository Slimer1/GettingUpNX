// What happens in a level: triggers, doors, trains and everything else that moves or can be used.
//   F:\Slayer\Standard: ITrigger*, ISequencer_x, IMovingBrush, IDoor, ISubwayCar*, IPushObject and others
// Every object of the level is a "thing" here. One thing triggers others, which may trigger more.
// People are in gu_people.h, painting in gu_graffiti.h.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_player.h"

typedef enum {
    GU_T_OTHER, GU_T_STATIC, GU_T_PLAYER, GU_T_PERSON, GU_T_MULTI, GU_T_BOUND, GU_T_ACTIVATE, GU_T_COUNTER, GU_T_OPENER, GU_T_SEQUENCER,
    GU_T_CUTSCENE, GU_T_DIRECTOR, GU_T_ENABLER, GU_T_DELETER, GU_T_TELEPORT, GU_T_CHECKPOINT, GU_T_SPAWN, GU_T_GOTO, GU_T_ANIMATE,
    GU_T_MOVING_BRUSH, GU_T_MOVING_PROP, GU_T_BRUSH, GU_T_DOOR, GU_T_CAR, GU_T_CAR_MASTER, GU_T_CAR_PROP, GU_T_PUSHED, GU_T_PUSHER, GU_T_BREAKABLE,
    GU_T_PAIN, GU_T_FALL, GU_T_CROUCH, GU_T_HEALTH, GU_T_GRATE, GU_T_GEAR, GU_T_SFX, GU_T_AMBIENCE, GU_T_MUSIC, GU_T_LINE, GU_T_TIP, GU_T_SHAKE, GU_T_NEXT, GU_T_MOVIE,
    GU_T_PATROL, GU_T_GUARD, GU_T_PAINTER, GU_T_HELPERS, GU_T_SET_ON, GU_T_SPAWNER, GU_T_CIVILIANS, GU_T_CIVIL_GHOST, GU_T_SCENERY, GU_T_TAG, GU_T_TAG_DONE, GU_T_OBJECTIVE,
    GU_T_FREE, GU_T_FREE_BOUND, GU_T_FREE_SKETCH, GU_T_CAMERA,      // in this order. number: which kinds. count: how many, or at most. target: of the last two, their challenge
    GU_T_EFFECT,                    // particles (gu_particles.h). text: the group. amount: how big. now.running: making them
    GU_T_SCREENFX,                  // switches screen effects (gu_screenfx.h). text: count names one after the other, "SFX_Bloom:TriggerBloom"
    GU_T_LEGEND,                    // when triggered: a legend for the black book. text: "Legend_<name>"
    GU_T_SONG, GU_T_RAT,            // picked up when he walks into them: an iPod song, a secret. text: what. objects: what is shown of it. after: what it sets off
} GuThingKind;

typedef enum { GU_B_CYLINDER, GU_B_SPHERE, GU_B_BOX } GuBoundShape;
typedef struct { uint8_t shape; float radius, length, width, height; } GuBound;    // stands on its thing's position; a sphere is around it

typedef struct { int first, count; } GuRange;

typedef struct { float time, ease, v[3], tension; bool step; } GuMoveKey;
typedef struct { float time; GuRange ids; bool untrigger; } GuTimed;
typedef struct { int name; GuRange places, turns, timed; float start, end; } GuPath;     // "cinematic sequence": one way a thing can move

typedef struct {                // sounds: as the level gives them
    float volume[2], pitch[2], near_, far_, fadeIn, fadeOut, pause[2];
    bool  loop, flat, bound, random;        // flat: not 3D. bound: plays while the player is near. random: again after a pause
} GuThingSound;

typedef struct {
    uint32_t id;
    uint8_t  kind;              // GuThingKind
    uint8_t  flags;             // "Trigger Flags", GU_TF_...
    uint8_t  action, behavior;
    uint16_t start, stop;       // moving things: what a trigger and an untrigger do
    int      name, unit, text;  // numbers into GuLogic.text, 0 = none
    int      object;            // number into GuLevel.objects, -1 = cannot be seen
    int      climb;             // number into GuLevel.climbs, -1 = none
    GuRange  solids, ledges;
    GuRange  objects, pass, after, skipped, timed, paths;      // links: numbers into ids. after: "trigger when finished", "when dead", "when unlocked"...
    int      enabler, target, broken, parent;       // things, -1 = none. parent: what it moves with
    int      openedBy;          // doors: the bound that opens them for people, + 1. 0 = none
    int      next, foe;         // places for people: the one after it, whom to look at
    int      anim;              // what they do there. Number into GuLogic.text
    GuRange  spots;             // numbers into keys: where people come from (v: place, time: turn), or which passers-by (v[0])
    int      number;            // checkpoints: which. The first spawn is 0
    GuBound  bound;
    float    matrix[12], relative[12], pivot[3];        // pivot: what it turns about
    float    wait, interval, amount, seconds, speed, speedBack, hits;
    int      count;
    bool     ghost, once, player, onExit, unOnExit, quiet, again, single, loop, bounce, moving, enabled, toggles, locked, key, neverClose, kills, automatic, repeats, oneWay, overNothing, facing, byPeople;     // facing: people turn the way it does. byPeople: they set it off. overNothing: only when there is no floor under him
    int      sound;             // number into sounds, -1
    struct { int text; float near_, far_; } moves[3];  // moving things: heard when they start, while they move, when they stop
} GuThing;

typedef struct {                // of one thing, as it is now
    bool    ghost, dead, triggered, done, busy, inside, running, enabled, unlocked, looping, moved;
    uint8_t door, next;
    int     path;               // -1 = has not moved yet
    float   time, speed, wait, hits;
    float   change[12];         // what moved it: from where it stood at the start to where it is
    int     source;             // who set it off
    uint32_t seen;              // counters: which sources have been counted
    int     count;
} GuThingNow;

typedef struct { bool seen; float matrix[12]; } GuObjectNow;

typedef enum {
    GU_DO_SOUND, GU_DO_SOUND_STOP,          // thing: of kind SFX, AMBIENCE, MUSIC or LINE. text: the file or the line. STOP of -1: whatever is being said
    GU_DO_TIP,                              // text, seconds
    GU_DO_FILM,                             // text: the cutscene. Answer with gu_logic_film
    GU_DO_MOVED,                            // the player was put somewhere else
    GU_DO_CHECKPOINT,                       // thing: the number to start from
    GU_DO_HURT, GU_DO_DIED,                 // amount. thing: what did it, -1 = nothing in particular
    GU_DO_SHAKE,                            // amount, seconds
    GU_DO_BROKE,                            // thing
    GU_DO_NEXT,                             // the level is over: on to the next one
    GU_DO_NOISE,                            // text: the file. at, amount: how loud, 0 to 1
    GU_DO_OBJECTIVE,                        // text, seconds. thing. amount: 1 = it is done
    GU_DO_SCREENFX,                         // text: a screen effect to switch, "SFX_<kind>:<name>" (gu_screenfx.h)
    GU_DO_SAY,                              // text: the occasion, in the game's own three letters. thing: who, a number into GuPeople.all or GU_TRANE
    GU_DO_UNLOCK,                           // text: what he has found or met, kept with the saved game ("Legend_Seen", "IPod_Song_6_...", "BanksyRat_TKid")
} GuDoKind;
typedef struct { GuDoKind kind; int thing; const char *text; float amount, seconds, at[3]; } GuDo;
#define GU_MAX_DO 64

struct GuLogic {
    GuThing     *things;
    GuThingNow  *now;
    int          count;
    uint32_t    *ids;           // while loading: the game's numbers. Then numbers into things, GU_NOTHING = not there
    int          idCount;
    char        *text;
    int          textCount;
    GuPath      *paths;
    int          pathCount;
    GuMoveKey   *keys;
    int          keyCount;
    GuTimed     *timed;
    int          timedCount;
    GuThingSound *sounds;
    int          soundCount;
    bool       (*had)(const char *what);   // set by whoever plays it: found before, in this saved game (GU_DO_UNLOCK). NULL = nothing yet
    int         *ticks;         // the things that need a look every frame
    int          tickCount;
    int         *parts;         // things that move with another: parts of subway cars, gates on their doors
    int          partCount;
    GuObjectNow *objects;       // one for each of GuLevel.objects
    GuPlane     *planes;        // as they were at the start
    GuSolid     *solids;
    GuLedge     *ledges;
    GuClimb     *climbs;
    GuLevel     *level;
    GuLedges    *held;
    GuDo         todo[GU_MAX_DO];
    int          todoCount, todoNext;
    uint32_t     random;
    bool         ready, started;
    char       (*seenFilms)[32];            // the ones played before it started: not again
    int          seenCount;
    float        health, hurt;  // GU_HEALTH = well. hurt: seconds since
    int          spawn;         // the player's own thing, -1
    int          under;         // what he stands on, or jumped from: he keeps its speed in the air. -1 = the ground
    const char  *prompt;        // what he could do now, or NULL. Names buttons as the game's own texts do: \\{COMMAND_USE}
    bool         bag;           // the inventory is open
    float        sense, senses; // intuition: how long it still lasts, and for how long the button has been held
    char         noise[16][32]; // names for GU_DO_NOISE
    int          noises;
    int          movie;         // the film that plays on a screen somewhere in the level, -1 = none: a thing of kind MOVIE, on its objects
    struct GuPeople   *people;
    struct GuGraffiti *graffiti;
    struct GuGear     *gear;
    struct GuScene    *scene;
};
#define GU_NOTHING 0xffffffffu
#define GU_HEALTH  200.0f     // the game's own number for him

// ---- loading: called by gu_level.c and gu_world.c ----
GuLogic *gu_logic_new(void);
void     gu_logic_free(GuLogic *g);
// gu_logic_load.h has the one that reads them
bool     gu_logic_prepare(GuLogic *g, GuLevel *l, GuLedges *ledges);        // once everything else is there

// ---- playing ----
// Everything as it was, then what happens when the player begins at spot: 0 = the start, then the checkpoints.
// films: cutscenes that were already shown. They are taken as over.
void gu_logic_start(GuLogic *g, int spot, char (*films)[32], int filmCount);
typedef struct {
    bool  use, hold;            // the use button: just pressed, held
    bool  punch, kick, punches, kicks;  // just pressed, held
    bool  jumps;                // held
    bool  guard;                // held
    bool  paint;                // held: graffiti mode
    bool  bag;                  // held: the inventory. side then chooses what he tags with
    bool  sense, senses;        // intuition: just pressed, held
    bool  skip;                 // just pressed: a scene of the level ends
    int8_t side, high;          // the directional pad, just pressed: -1 or 1. In graffiti mode another design, another colour
    float push[3], stick[2];    // push: as GuControl's. stick: right and up, as it is
} GuUse;
void gu_logic_step(GuLogic *g, GuPlayer *p, const GuUse *use, float seconds);
void gu_logic_control(const GuLogic *g, const GuPlayer *p, GuControl *in);      // after it, before gu_player_step: what the level and a fight change about what the player wants
bool gu_logic_next(GuLogic *g, GuDo *out);                      // what the program has to do, one after the other
typedef enum { GU_FILM_RUNS, GU_FILM_OVER, GU_FILM_SKIPPED } GuFilmEnd;     // RUNS: the level goes on while it plays
void gu_logic_film(GuLogic *g, int thing, GuFilmEnd how);
const char *gu_logic_text(const GuLogic *g, int at);
int  gu_logic_sensed(const GuLogic *g, int i, float *at, float *size);             // what intuition shows: number i. 1 = a place to paint, 2 = something to take, 0 = nothing, -1 = no more
bool gu_logic_near(const GuLogic *g, int thing, const float *pos, float height);    // is he inside its bound?
void gu_logic_place(const GuLogic *g, int thing, float *out);   // where it is now
bool gu_logic_moves(const GuLogic *g, int thing);               // is it on its way?
void gu_logic_trigger(GuLogic *g, int thing, bool untrigger);   // for trying things out
