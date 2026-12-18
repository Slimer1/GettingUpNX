// The people of a level. See gu_people.h.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_people.h"
#include "gu_graffiti.h"
#include "gu_logic_in.h"
#include "gu_gear.h"
#include "gu_particles.h"

#define SEES        400.0f      // how far away Trane is noticed, and within which part of what is ahead: the game's numbers
#define SEES_WIDE   0.5f        // cosine of half of 120 degrees
#define HEARS       70.0f       // nearer than this he is noticed from behind, too. A guess
#define ALARMED     600.0f      // friends this near join in: the game's number
#define FORGETS     12.0f       // seconds without seeing him
#define ENGAGED     170.0f      // nearer than this they stop running and take up their stance
#define KEEPS       115.0f      // where those wait whose turn it is not
#define ATTACKERS   2           // at once: the game's number
#define BODY_STAYS  10.0f
#define EYES        66.0f
#define AROUND(a)   ((a) - 6.2831853f * floorf((a) / 6.2831853f + 0.5f))

typedef struct {
    const char *name, *mesh, *choice[3][2];     // choice: "Mesh Choice" and the model for it
    float       health, block, aggression;
    uint8_t     side, fight;
    bool        fierce;                         // fights on sight, whatever the level says
    const char *move[GU_PM_COUNT];              // standing, walking, running, then in a fight: standing, ahead, to his left (or right, with side < 0)
    float       rate[GU_PM_COUNT];              // of those. 0 = 1
} Kind;

#define US   GU_SIDE_TRANE
#define THEM GU_SIDE_THEM
#define GUARD_MOVES { "cck_idle_stand", "tr_walk", "tr_run", "cck_idle", "cck_stalkf", "cck_stalkl" }, { 0.5f }
#define VANR_MOVES  { "npc_life_idle", "tr_walk", "tr_run", "vanr_stalk_idle", "vanr_stalkf", "vanr_stalkl" }, { 1 }
#define TRANE_MOVES { "npc_life_idle", "tr_walk", "tr_run", "tr_combat_idle", "tr_stalkf", "tr_stalkr" }, { 1, 1, 1, 1, 1, -1 }

static const Kind KINDS[] = {
    { "IVanR", "vanrs_01", { { "VanR2", "vanrs_02" } }, 150, 0.4f, 0.8f, THEM, GU_FIGHT_VANR, false, VANR_MOVES },
    { "IVanRHeavy", "vanr_l_01", { { 0 } }, 400, 0.2f, 0.8f, THEM, GU_FIGHT_VANR_HEAVY, false, VANR_MOVES },
    { "IVanRMiniBoss", "vanr_miniboss_01", { { 0 } }, 300, 0.7f, 0.8f, THEM, GU_FIGHT_VANR_BOSS, true, VANR_MOVES },
    { "IOrangeGuardLight", "ccklt_s01", { { 0 } }, 250, 0.6f, 0.6f, THEM, GU_FIGHT_GUARD, true, GUARD_MOVES },
    { "IOrangeGuardLightHead", "ccklt_s01_heads", { { 0 } }, 250, 0.6f, 0.6f, THEM, GU_FIGHT_GUARD, true, GUARD_MOVES },
    { "IOrangeGuardHeavy", "cckhvy_s01", { { 0 } }, 250, 0.8f, 0.8f, THEM, GU_FIGHT_GUARD_HEAVY, true, GUARD_MOVES },
    { "ISilverGuardLight", "ccklt_slvg01_s01", { { 0 } }, 300, 0.7f, 1, THEM, GU_FIGHT_SILVER, true, GUARD_MOVES },
    { "ISilverGuardLightHead", "ccklt_slvg01_heads", { { 0 } }, 300, 0.7f, 1, THEM, GU_FIGHT_SILVER, true, GUARD_MOVES },
    { "ISilverGuardHeavy", "cckhvy_slvg01", { { 0 } }, 350, 0.8f, 1, THEM, GU_FIGHT_SILVER_HEAVY, true, GUARD_MOVES },
    { "IManfredsArmy", "mpa_01", { { 0 } }, 500, 0.5f, 0.8f, THEM, GU_FIGHT_MANFRED, true, GUARD_MOVES },
    { "IVandalSquad", "vansq_01", { { 0 } }, 300, 0.8f, 0.9f, THEM, GU_FIGHT_VANDAL_SQUAD, true, { "vs_idle", "tr_walk", "tr_run", "cck_idle", "cck_stalkf", "vs_stalkl" }, { 1 } },
    { "IVandalSquadBoss", "vansqboss_01", { { 0 } }, 1000, 0.6f, 0.9f, THEM, GU_FIGHT_VS_BOSS, true, { "vsb_idle", "tr_walk", "tr_run", "vsb_idle", "vsb_stalkf", "vsb_stalkr" }, { 1, 1, 1, 1, 1, -1 } },
    { "ISecurityGuard", "securityguard_shirt", { { "SecGuardJacket", "securityguard_jacket" } }, 200, 0.5f, 0.4f, THEM, GU_FIGHT_SECURITY, true,
      { "cck_idle_stand", "tr_walk", "tr_run", "scy_stalk_idle", "scy_stalkf", "scy_stalkl" }, { 1 } },
    { "IWorkBum", "workbumv01", { { "NNRTech", "nnr_tech" }, { "NNRGrunt", "nnr_grunt" } }, 200, 0.5f, 0.8f, THEM, GU_FIGHT_WORKBUM, false, VANR_MOVES },
    { "IConWorker", "cnstwrkr_01", { { 0 } }, 250, 0.4f, 0.6f, THEM, GU_FIGHT_CONWORKER, false, TRANE_MOVES },
    { "IMeatWorker", "mwl_01", { { 0 } }, 250, 0.6f, 0.8f, THEM, GU_FIGHT_MEAT, true, TRANE_MOVES },
    { "IMeatWorkerLight", "mws_01", { { 0 } }, 175, 0.6f, 0.8f, THEM, GU_FIGHT_MEAT, true, TRANE_MOVES },
    { "IJanitor", "jan_01", { { 0 } }, 200, 0.3f, 0.5f, THEM, GU_FIGHT_JANITOR, false, { "npc_life_idle", "tr_walk", "tr_run", "tr_combat_idle", "jan_stalkf", "jan_stalkl" }, { 1 } },
    { "IWelder", "welder_01", { { 0 } }, 300, 0.5f, 0.7f, THEM, GU_FIGHT_WELDER, true, TRANE_MOVES },
    { "IDog", "dog_01", { { "Dog2", "dog_02" }, { "Dog3", "dog_03" } }, 100, 0, 0.9f, THEM, GU_FIGHT_DOG, true, { "dg_idlestand", "dg_pace", "dg_run", "dg_stalkidle", "dg_pace", "dg_pace" }, { 1 } },
    { "IGabe", "gabe_01", { { "GabeJacket", "gabe_02" } }, 400, 0.5f, 0.5f, THEM, GU_FIGHT_GABE, false, { "gab_idle", "gab_walkf", "gab_run", "gab_stalki", "gab_stalkf", "gab_stalkl" }, { 1, 1.15f } },
    { "IGabe_Turret", "gabe_02", { { 0 } }, 100, 0, 0, GU_SIDE_NONE, GU_FIGHT_NONE, false, { "gab_idle", "gab_walkf", "gab_run", "gab_idle", "gab_walkf", "gab_walkf" }, { 1 } },
    { "IKry1", "kry_01", { { 0 } }, 450, 0.5f, 0.6f, US, GU_FIGHT_KRY, false, { "gab_idle", "tr_walk", "tr_run", "gab_stalki", "gab_stalkf", "gab_stalkl" }, { 1 } },
    { "IWhiteMike", "whitemike_01", { { "Dom", "dom_01" } }, 500, 0.6f, 0.7f, THEM, GU_FIGHT_MIKE, false, { "wm_idle", "wm_walk", "wm_run", "wm_stalkidle", "wm_stalkf", "wm_stalkr" }, { 1, 1, 1, 1, 1, -1 } },
    { "IDip", "dip_01", { { 0 } }, 1000, 0.5f, 0.8f, THEM, GU_FIGHT_DIP, true, VANR_MOVES },
    { "ISpleen", "spleen_01", { { 0 } }, 700, 0.5f, 0.8f, THEM, GU_FIGHT_SPLEEN, true, { "sp_idle", "sp_walkf", "sp_run", "sp_combatidle", "sp_walkf", "sp_walkl" }, { 1 } },
    { "IShannaRay", "shannaray_01", { { 0 } }, 800, 0.5f, 0.7f, THEM, GU_FIGHT_SHANNA, false, { "sr_idle", "sr_walk", "sr_run", "sr_idle", "sr_stalkf", "sr_stalkr" }, { 1, 1, 1, 1, 1, -1 } },
    { "IPoliceChief", "chiefwmhunt_01", { { 0 } }, 900, 0.5f, 0.8f, THEM, GU_FIGHT_CHIEF, true, { "pc_idle", "tr_walk", "tr_run", "pc_idle", "cck_stalkf", "cck_stalkl" }, { 1 } },
    { "IMidgroundCharacter", "", { { 0 } }, 100, 0, 0, GU_SIDE_NONE, GU_FIGHT_NONE, false, { "npc_life_idle", "tr_walk", "tr_run", "npc_life_idle", "tr_walk", "tr_walk" }, { 1 } },
};
#define KIND_COUNT (int)(sizeof(KINDS) / sizeof(KINDS[0]))

// Passers-by. Their kind is KIND_COUNT + the number in here
static const struct { const char *type, *mesh, *idle, *walk; char voice[4]; } CIVILS[] = {
    { "KidMaleW1", "kidm_w01", "ped_male_urban_idle", "ped_male_urban_walk", "YM1" }, { "KidMaleW2", "kidm_w02", "ped_male_urban_idle", "ped_male_urban_walk", "YM2" },
    { "KidMaleS1", "kidm_s01", "ped_male_urban_idle", "ped_male_urban_walk", "YM1" }, { "KidMaleS2", "kidm_s02", "ped_male_urban_idle", "ped_male_urban_walk", "YM2" },
    { "KidFemaleW1", "kidf_w01", "ped_female_std_idle", "ped_female_std_walk", "YF1" }, { "KidFemaleW2", "kidf_w02", "ped_female_std_idle", "ped_female_std_walk", "YF2" },
    { "KidFemaleS1", "kidf_s01", "ped_female_std_idle", "ped_female_std_walk", "YF1" }, { "KidFemaleS2", "kidf_s02", "ped_female_std_idle", "ped_female_std_walk", "YF2" },
    { "OldLady01", "oldlady_01", "ped_oldwom_discussriots", "ped_female_std_walk", "OF1" }, { "Bum", "bum_01", "ped_bum_idle_stand_cold1", "ped_bum_walk_shuffle", "HM1" },
    { "Bum2", "bum_01", "ped_bum_idle_stand_cold2", "ped_bum_walk_shuffle", "HM2" }, { "BusinessMan", "bizm_01", "ped_male_std_idle", "ped_male_std_walk", "BM1" },
    { "BusinessWoman", "bizf_01", "ped_female_std_idle", "ped_female_std_walk", "BF1" },
};
#define CIVIL_COUNT (int)(sizeof(CIVILS) / sizeof(CIVILS[0]))

static bool called(const char *name, const char *s, size_t n) { return strlen(name) == n && !memcmp(name, s, n); }
static float clamp(float v, float low, float high) { return v < low ? low : v > high ? high : v; }
static bool is_civil(const GuPerson *a) { return a->kind >= KIND_COUNT; }
static const Kind *kind_of(const GuPerson *a) { return is_civil(a) ? &KINDS[KIND_COUNT - 1] : &KINDS[a->kind]; }

// ---- loading ----

int gu_people_kind(const char *name, size_t n)
{
    for (int i = 0; i < KIND_COUNT; i++) if (called(KINDS[i].name, name, n)) return i;
    return -1;
}

int gu_people_civil_kind(const char *type, size_t n)
{
    for (int i = 0; i < CIVIL_COUNT; i++) if (called(CIVILS[i].type, type, n)) return KIND_COUNT + i;
    return -1;
}

const char *gu_people_mesh(int kind, const char *choice)
{
    if (kind >= KIND_COUNT) return CIVILS[kind - KIND_COUNT].mesh;
    for (int i = 0; i < 3; i++) if (KINDS[kind].choice[i][0] && !strcmp(KINDS[kind].choice[i][0], choice)) return KINDS[kind].choice[i][1];
    return KINDS[kind].mesh;
}

static const char *voice_of(int fight)          // for those the level gives none
{
    switch (fight) {
    case GU_FIGHT_VANR: return "VL2"; case GU_FIGHT_VANR_HEAVY: case GU_FIGHT_VANR_BOSS: return "VH1"; case GU_FIGHT_GUARD: return "KL1"; case GU_FIGHT_GUARD_HEAVY: return "KH2";
    case GU_FIGHT_SILVER: return "KL3"; case GU_FIGHT_SILVER_HEAVY: return "KH3"; case GU_FIGHT_MANFRED: return "MA1"; case GU_FIGHT_GABE: return "GAB"; case GU_FIGHT_SHANNA: return "SHR";
    case GU_FIGHT_VS_BOSS: return "VSB"; case GU_FIGHT_MIKE: return "WMK"; case GU_FIGHT_SPLEEN: return "SPL"; case GU_FIGHT_KRY: return "KRY"; case GU_FIGHT_JANITOR: return "JN1"; case GU_FIGHT_DIP: return "DIP";
    case GU_FIGHT_MEAT: return "MH1"; case GU_FIGHT_WELDER: return "WLD"; case GU_FIGHT_CHIEF: return "HNT"; case GU_FIGHT_VANDAL_SQUAD: return "VN1"; case GU_FIGHT_SECURITY: return "SO1";
    case GU_FIGHT_WORKBUM: return "WL1"; case GU_FIGHT_CONWORKER: return "CL2"; default: return "\0\0\0";
    }
}

GuPerson *gu_people_add(GuPeople *a, int kind, int thing, const float *matrix)
{
    if (a->count % 32 == 0) {
        GuPerson *more = realloc(a->all, (size_t)(a->count + 32) * sizeof(GuPerson));
        if (!more) return NULL;
        a->all = more;
    }
    GuPerson *p = &a->all[a->count++];
    memset(p, 0, sizeof(*p));
    p->thing = thing;
    p->kind = (uint8_t)kind;
    p->side = kind_of(p)->side;
    memcpy(p->voice, kind >= KIND_COUNT ? CIVILS[kind - KIND_COUNT].voice : voice_of(KINDS[kind].fight), 4);
    p->civil = p->node = p->helpers = p->parent = p->model = p->order = p->sequence = p->gear = p->gearThing = p->holds = p->wants = -1;
    p->scenery = kind == KIND_COUNT - 1;
    if (kind >= KIND_COUNT) p->side = GU_SIDE_NONE;
    memcpy(p->start, matrix, 48);
    return p;
}

void gu_people_dress(GuPeople *a, int person, int model, GuSkin *skin)
{
    static const char *const ELSE[GU_PM_COUNT][3] = { { "npc_life_idle", "tr_combatidle", "ped_male_std_idle" }, { "tr_walk", "ped_male_std_walk", 0 }, { "tr_run", "ped_male_run", 0 },
                                                      { "tr_combat_idle", 0, 0 }, { "tr_stalkf", "tr_walk", 0 }, { "tr_stalkr", "tr_walk", 0 } };
    GuPerson *p = &a->all[person];
    const Kind *k = kind_of(p);
    p->model = model;
    p->skin = skin;
    for (int i = 0; i < GU_PM_COUNT; i++) {
        const char *name = !is_civil(p) ? k->move[i] : i == GU_PM_IDLE || i == GU_PM_STANCE ? CIVILS[p->kind - KIND_COUNT].idle : i == GU_PM_RUN ? "ped_male_run" : CIVILS[p->kind - KIND_COUNT].walk;
        p->moves[i] = gu_bank_find(&a->bank, name);
        for (int e = 0; e < 3 && !gu_skin_bind(skin, p->moves[i]); e++) p->moves[i] = gu_bank_find(&a->bank, ELSE[i][e]);
        p->speeds[i] = gu_skin_speed(skin, p->moves[i]);
    }
    p->attacks = gu_fight_attacks((GuFightKind)k->fight, &p->attackCount);
}

void gu_people_free(GuPeople *a)
{
    if (!a) return;
    for (int i = 0; i < a->skinCount; i++) gu_skin_free(&a->skins[i]);
    gu_skin_free(&a->trane);
    gu_bank_free(&a->bank);
    free(a->skins); free(a->all);
    gu_path_free(a->finder);
    memset(a, 0, sizeof(*a));
}

int gu_people_of(const GuLogic *g, int thing)
{
    const GuPeople *w = g->people;
    for (int i = 0; i < w->count; i++) if (w->all[i].thing == thing && w->all[i].civil < 0) return i;
    return -1;
}

// ---- small things ----

static float turn_of(float x, float z) { return atan2f(-x, z); }       // forward for turn t is (-sin t, 0, cos t)
static float flat(const float *a, const float *b) { return hypotf(a[0] - b[0], a[2] - b[2]); }

static void turn_to(float *turn, float want, float most)
{
    *turn += clamp(AROUND(want - *turn), -most, most);
}

static void settle(GuPerson *a);

static void play(GuPerson *a, int anim, float rate, bool once)
{
    if (!gu_skin_bind(a->skin, anim)) { if (once) { a->ended = true; a->once = true; } return; }
    if (a->anim != anim || once || a->once) { settle(a); a->anim = anim; a->frame = rate < 0 ? (float)(a->skin->bank->all[anim].anim.frames - 1) : 0; a->pose.changed = true; }
    a->rate = rate;
    a->once = once;
    a->ended = false;
}

static bool play_named(GuPerson *a, const char *name, float rate, bool once)
{
    int n = a->skin ? gu_bank_find(a->skin->bank, name) : -1;
    if (!gu_skin_bind(a->skin, n)) return false;
    play(a, n, rate, once);
    return true;
}

static void move_by(GuPerson *a, int which, float speed)        // one of his own ways to move, as fast as he goes
{
    float own = a->speeds[which], r = kind_of(a)->rate[which];
    if (which == GU_PM_IDLE || which == GU_PM_STANCE) { play(a, a->moves[which], r > 0 && which == GU_PM_IDLE ? r : 1, false); return; }
    play(a, a->moves[which], own > 10 ? clamp(speed / own, -2.5f, 2.5f) : 1, false);
}

static void animate(GuPerson *a, float dt, float *way)          // way: how far the animation itself goes, in the world
{
    way[0] = way[1] = way[2] = 0;
    if (!gu_skin_bind(a->skin, a->anim)) { a->ended = a->once; return; }
    float last = (float)(a->skin->bank->all[a->anim].anim.frames - 1), before = a->frame;
    a->frame += dt * GU_ANIM_FPS * a->rate;
    if (last < 1) { a->frame = 0; a->ended = a->once; return; }
    if (a->frame >= last || a->frame < 0) {
        if (a->once) { a->frame = a->rate < 0 ? 0 : last; a->ended = true; }
        else a->frame -= last * floorf(a->frame / last);
    }
    if (a->once && a->frame > before) {
        float m[3], s = sinf(a->turn), c = cosf(a->turn);
        gu_skin_way(a->skin, a->anim, before, a->frame, m);
        way[0] = m[0] * c - m[2] * s;
        way[2] = m[0] * s + m[2] * c;
    }
}

static void set_matrix(GuPerson *a)
{
    float s = sinf(a->turn), c = cosf(a->turn), m[12] = { c, 0, s, 0, 1, 0, -s, 0, c, a->body.pos[0], a->body.pos[1], a->body.pos[2] };
    memcpy(a->matrix, m, 48);
}

// What they do while it is not their turn, or while he lies there: their own ways to mock him
static const struct { uint8_t fight; const char *anim; float rate; const char *say; } TAUNTS[] = {
    { GU_FIGHT_GUARD, "cck_taunt01", 1, "THT" }, { GU_FIGHT_GUARD, "cck_taunt02", 1, "THT" }, { GU_FIGHT_GUARD, "c1_taunt_what", 1, "TNT" },
    { GU_FIGHT_GUARD_HEAVY, "cck_taunt01", 1, "THT" }, { GU_FIGHT_GUARD_HEAVY, "c1_taunt_what", 1, "TNT" }, { GU_FIGHT_SILVER, "pc_taunt", 1.6f, "TNT" }, { GU_FIGHT_SILVER_HEAVY, "pc_taunt", 1.6f, "TNT" },
    { GU_FIGHT_MANFRED, "cck_taunt02", 1, "TNT" }, { GU_FIGHT_CHIEF, "pc_taunt", 1, "TNT" }, { GU_FIGHT_CHIEF, "npc_e_arguing_a", 0.8f, "TNT" },
    { GU_FIGHT_VANR, "npc_e_arguing_a", 1, "TNT" }, { GU_FIGHT_VANR, "npc_b_laugh", 1, "TNT" }, { GU_FIGHT_VANR_HEAVY, "npc_e_arguing_a", 1, "TNT" },
    { GU_FIGHT_GABE, "kry_taunt", 1, "TNT" }, { GU_FIGHT_GABE, "npc_e_arguing_a", 1, "TNT" }, { GU_FIGHT_GABE, "npc_b_laugh", 1, "TNT" }, { GU_FIGHT_KRY, "kry_taunt", 1, "VCM" },
    { GU_FIGHT_VS_BOSS, "vsb_taunt", 1, "TNT" }, { GU_FIGHT_MEAT, "mw_idle_hookwipe", 1, "TNT" }, { GU_FIGHT_SHANNA, "sr_idle_taunt_lookback", 1, "TNT" },
    { GU_FIGHT_CONWORKER, "c1_taunt_what", 1, "TNT" }, { GU_FIGHT_CONWORKER, "npc_e_arguing_a", 0.8f, "TNT" }, { GU_FIGHT_CONWORKER, "npc_e_arguing_b", 0.8f, "TNT" }, { GU_FIGHT_DOG, "dg_idlestand_bark", 1, NULL },
};

static void barks(GuLogic *g, const GuPerson *a)
{
    static const char *const BARKS[] = { "dog_bark1", "dog_bark2", "dog_bark3", "dog_bark4" };
    gu_logic_noise(g, BARKS[(int)(gu_logic_chance(g) * 4) & 3], a->body.pos, 1);
}

static bool is_dog(const GuPerson *a) { return !strcmp(kind_of(a)->name, "IDog"); }

// A dog stays where it is also under something low
static bool find_room(const GuCollide *c, GuPerson *a, const float *at)
{
    static const float none[3] = { 0 };
    GuHit h = { 0 };
    if (is_dog(a)) gu_collide_trace(c, at, none, GU_TRANE_RADIUS, GU_TRANE_LOW, &h);
    if (is_dog(a) && !h.inside) { a->body = (GuWalker){ .pos = { at[0], at[1], at[2] }, .height = GU_TRANE_LOW }; return true; }
    if (!gu_walk_start(c, &a->body, at)) return false;
    if (is_dog(a)) a->body.height = GU_TRANE_LOW;
    return true;
}

static bool sees(const GuLogic *g, const GuPerson *a, const float *to)          // from his eyes to the other's chest
{
    const float *from = a->body.pos;
    float eyes[3] = { from[0], from[1] + (is_dog(a) ? 34 : EYES), from[2] }, way[3] = { to[0] - from[0], to[1] + 50 - eyes[1], to[2] - from[2] };
    GuHit h;
    gu_collide_look(g->level->collide, eyes, way, 2, 4, &h);
    return h.part >= 1;
}

static bool alive(const GuPerson *a) { return a->here && a->doing < GU_P_DIES; }

typedef struct { float pos[3], turn; bool there, down, low; GuPerson *person; } Foe;

static void let_loose(GuLogic *g, GuPlayer *p);
static bool seize(GuLogic *g, GuPlayer *p, int who, bool grabber);

static Foe foe_of(const GuLogic *g, int who, const GuPlayer *p)
{
    Foe f = { .there = false };
    GuPeople *w = g->people;
    if (who == GU_TRANE) {
        memcpy(f.pos, p->body.pos, 12);
        f.turn = p->turn;
        f.there = g->health > 0;
        f.down = w->down >= 2;
        f.low = p->body.height < GU_TRANE_HEIGHT - 5;
    } else if (who >= 0 && who < w->count) {
        GuPerson *a = &w->all[who];
        memcpy(f.pos, a->body.pos, 12);
        f.turn = a->turn;
        f.there = alive(a);
        f.down = a->doing == GU_P_FALLS || a->doing == GU_P_LIES;
        f.person = a;
    }
    return f;
}

// ---- being hit ----

// How it looks: where it comes from, and how hard it is. hands: high, else in the middle
static void reaction_name(char *out, size_t size, int level, uint8_t limbs, float from, bool *front)
{
    bool hands = !limbs || limbs & (GU_LEFT_HAND | GU_RIGHT_HAND);
    char side = fabsf(from) < 0.9f ? 'f' : fabsf(from) > 2.3f ? 'b' : from < 0 ? 'l' : 'r';
    *front = fabsf(from) < 1.5707963f;
    if (level >= 4) side = *front ? 'f' : 'b';
    else if (side == 'f' && limbs == GU_LEFT_HAND) side = 'r';          // a left hand comes from his right
    else if (side == 'f' && limbs == GU_RIGHT_HAND) side = 'l';
    snprintf(out, size, "r%d_%s%c", level >= 4 ? 4 : level == 3 ? 3 : 2, hands ? "high" : "mid", side);
}

static void thud(GuLogic *g, const float *at, uint8_t limbs, bool blocked)
{
    bool hands = !limbs || limbs & (GU_LEFT_HAND | GU_RIGHT_HAND);
    char name[32];
    if (blocked) snprintf(name, sizeof(name), "block_%s_1", hands ? "high" : "mid");
    else snprintf(name, sizeof(name), "hit_%s_%c_%d", hands ? "high" : "mid", gu_logic_chance(g) < 0.5f ? 'a' : 'b', gu_logic_chance(g) < 0.5f ? 1 : 2);
    gu_logic_noise(g, name, at, 1);
    float chest[3] = { at[0], at[1] + (hands ? 60.0f : 40.0f), at[2] };
    if (blocked) gu_particles_burst("block_impact", chest, NULL, 1);
    else { static int n; gu_particles_burst(n++ & 1 ? "impact_hit02" : "impact_hit01", chest, NULL, 1); }      // not gu_logic_chance: the fights stay as they were
}

static bool taunt(GuLogic *g, int me)
{
    GuPerson *a = &g->people->all[me];
    int fit[8], count = 0;
    for (size_t i = 0; i < sizeof(TAUNTS) / sizeof(TAUNTS[0]) && count < 8; i++)
        if (TAUNTS[i].fight == kind_of(a)->fight && gu_skin_bind(a->skin, gu_bank_find(a->skin->bank, TAUNTS[i].anim))) fit[count++] = (int)i;
    if (!count) { gu_logic_say(g, me, "TNT"); return false; }
    int n = fit[(int)(gu_logic_chance(g) * count) % count];
    play_named(a, TAUNTS[n].anim, TAUNTS[n].rate, true);
    a->doing = GU_P_REELS;
    a->time = 0;
    if (TAUNTS[n].say) gu_logic_say(g, me, TAUNTS[n].say); else barks(g, a);
    return true;
}

static void dies(GuLogic *g, GuPerson *a, bool front)
{
    settle(a);
    gu_logic_say(g, (int)(a - g->people->all), "DIE");
    bool lay = a->doing == GU_P_LIES || a->doing == GU_P_FALLS;
    a->health = 0;
    a->doing = GU_P_DIES;
    gu_gear_lose(g, (int)(a - g->people->all), true);
    a->time = 0;
    a->order = a->sequence = -1;
    if (a->side == GU_SIDE_THEM) g->people->beaten++;
    if (!lay && !play_named(a, front ? "r_deathf" : "r_deathb", 1, true)) play_named(a, front ? "r4_highf" : "r4_highb", 1, true);
    if (lay) a->once = true;
    gu_logic_send_all(g, a->dying, a->thing, false);
    gu_logic_send_all(g, a->empty, a->thing, false);
}

static void lose_health(GuLogic *g, GuPerson *a, float amount)
{
    float was = a->health, full = kind_of(a)->health;
    gu_logic_send_all(g, a->struck, a->thing, false);
    if (a->tough) amount = 0;
    a->health -= amount;
    if (a->lowAt > 0 && was > a->lowAt * full && a->health <= a->lowAt * full) {
        gu_logic_send_all(g, a->low, a->thing, false);
        bool aims = false;                      // the level often says -1 there: no target of its own
        for (int k = 0; k < a->low.count; k++) if (g->ids[a->low.first + k] != GU_NOTHING) aims = true;
        if (!aims) gu_logic_send_all(g, a->script, a->thing, false);  // its target is -1: his script goes on, as the first Vandal Squad in Hood 1a calling the second
    }
}

static void set_foe(GuLogic *g, int me, int who)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[me];
    if (a->foe == who || !a->attackCount) return;
    bool calm = a->foe == GU_NOBODY;
    a->foe = who;
    a->unseen = 0;
    a->cool = 0.4f + gu_logic_chance(g);
    if (!calm || who != GU_TRANE) return;
    gu_logic_send_all(g, a->noticed, a->thing, false);
    gu_logic_say(g, me, "FSE");
    if (is_dog(a)) barks(g, a);
    if (gu_logic_chance(g) < 0.3f) gu_logic_say(g, GU_TRANE, "FSE");
    if (a->helpers >= 0 && !a->called) { gu_logic_say(g, me, "VCM"); a->called = true; gu_people_call(g, a->helpers); }
    for (int i = 0; i < w->count; i++) {
        GuPerson *b = &w->all[i];
        if (i == me || !alive(b) || b->side != a->side || b->foe != GU_NOBODY || !b->attackCount || flat(a->body.pos, b->body.pos) > ALARMED || fabsf(a->body.pos[1] - b->body.pos[1]) > 150) continue;
        b->foe = who;
        b->unseen = 0;
        gu_logic_say(g, i, "FHE");
        b->cool = 0.8f + 1.5f * gu_logic_chance(g);
    }
}

// by: who did it, GU_TRANE or a person. True if it was not blocked
static bool hit_person(GuLogic *g, int me, const GuAttack *t, const float *from, int by)
{
    GuPerson *a = &g->people->all[me];
    char name[32];
    bool front, down = a->doing == GU_P_FALLS || a->doing == GU_P_LIES;
    if (!alive(a) || a->doing == GU_P_RISES || a->doing == GU_P_HELD) return false;
    settle(a);
    float way = AROUND(turn_of(from[0] - a->body.pos[0], from[2] - a->body.pos[2]) - a->turn);          // positive: from his left
    const Kind *k = kind_of(a);
    if (a->doing == GU_P_FIGHTS && fabsf(way) < 1 && t->level < 4 && a->foe == by && gu_logic_chance(g) < k->block * 0.7f) {
        const char *with = gu_gear_guard(g, me);
        snprintf(name, sizeof(name), "bl_1_%sf", t->limbs & (GU_LEFT_FOOT | GU_RIGHT_FOOT) ? "mid" : "high");
        a->doing = GU_P_REELS;
        a->time = 0;
        char other[32];
        snprintf(other, sizeof(other), "%sf", with ? with : "");
        if (!with || !play_named(a, other, 1.2f, true)) play_named(a, name, 1.2f, true);
        thud(g, a->body.pos, t->limbs, true);
        a->cool *= 0.4f;
        return false;
    }
    thud(g, a->body.pos, t->limbs, false);
    lose_health(g, a, t->damage);
    if (by == GU_TRANE) gu_logic_say(g, GU_TRANE, a->health <= 0 && !a->tough ? "KIL" : "HIT"); else if (by >= 0 && a->foe == by) gu_logic_say(g, by, "HIT");
    if (a->health > 0 || a->tough) gu_logic_say(g, me, down ? "PGR" : t->level >= 3 ? "PHH" : "PHR");
    a->cool -= 0.3f;                            // the longer he is beaten, the sooner he hits back
    if (a->side != GU_SIDE_NONE || a->attackCount) { if (by == GU_TRANE ? a->side != GU_SIDE_TRANE : true) set_foe(g, me, by); }
    reaction_name(name, sizeof(name), t->level, t->limbs, -way, &front);
    if (a->health <= 0 && !a->tough) { dies(g, a, front); return true; }
    a->time = 0;
    if (down) { a->doing = GU_P_LIES; play_named(a, a->hit ? "r_groundhit_back" : "r_ground_onfront", 1, true); return true; }
    turn_to(&a->turn, front ? a->turn + way : a->turn + way + 3.1415927f, 0.6f);
    a->doing = t->level >= 4 ? GU_P_FALLS : GU_P_REELS;
    if (t->level >= 4) gu_gear_lose(g, me, false);
    a->wants = -1;
    a->hit = front;                             // which side he will lie on
    if (!play_named(a, name, 1, true)) play_named(a, t->level >= 4 ? "r4_highf" : "r2_highf", 1, true);
    return true;
}

static void player_does(GuLogic *g, GuPlayer *p, const char *name, float rate, int down)
{
    GuPeople *w = g->people;
    if (down >= 2) gu_gear_drop(g, p);
    w->down = down;
    w->attack = -1;
    w->evading = false;
    w->want = 0;
    w->time = 0;
    if (!gu_player_act(p, &w->trane, gu_bank_find(&w->bank, name), rate)) w->down = down == 5 ? 5 : 0;
}

static void hit_player(GuLogic *g, GuPlayer *p, const GuAttack *t, const float *from, int thing)
{
    GuPeople *w = g->people;
    char name[32];
    bool front;
    if (g->health <= 0 || w->safe > 0 || w->down >= 2) return;
    if (w->grab == GU_GRAB_SPECIAL) return;
    if (w->grab) let_loose(g, p);
    float way = AROUND(turn_of(from[0] - p->body.pos[0], from[2] - p->body.pos[2]) - p->turn);
    if (w->guarding && w->attack < 0 && !w->down && fabsf(way) < 1.2f && t->level < 4) {
        snprintf(name, sizeof(name), "bl_1_%sf", t->limbs & (GU_LEFT_FOOT | GU_RIGHT_FOOT) ? "mid" : "high");
        const char *with = gu_gear_block(g);
        char other[32];
        if (with) {
            snprintf(other, sizeof(other), "%s%c", with, fabsf(way) < 0.4f ? 'f' : way > 0 ? 'l' : 'r');
            if (gu_bank_find(&w->bank, other) >= 0) snprintf(name, sizeof(name), "%s", other);
        }
        thud(g, p->body.pos, t->limbs, true);
        player_does(g, p, name, 1.3f, 1);
        return;
    }
    thud(g, p->body.pos, t->limbs, false);
    gu_logic_hurt_player(g, t->damage, thing);
    reaction_name(name, sizeof(name), t->level, t->limbs, -way, &front);
    w->front = front;
    int who = gu_people_of(g, thing);
    if (who >= 0) gu_logic_say(g, who, g->health <= 0 ? "KIL" : "HIT");
    gu_logic_say(g, GU_TRANE, g->health <= 0 ? "DIE" : t->level >= 3 ? "PHH" : "PHR");
    if (g->health <= 0) { player_does(g, p, front ? "r_deathf" : "r_deathb", 1, 5); return; }
    if (p->doing != GU_ON_FOOT && p->doing != GU_ACTING) return;
    player_does(g, p, name, 1.1f, t->level >= 4 ? 2 : 1);
}

void gu_people_hurt(GuLogic *g, int thing, float amount)
{
    int i = gu_people_of(g, thing);
    if (i < 0 || !alive(&g->people->all[i])) return;
    lose_health(g, &g->people->all[i], amount);
    if (g->people->all[i].health <= 0 && !g->people->all[i].tough) dies(g, &g->people->all[i], true);
}

// ---- striking ----

// Frames in which it hits. Some are not known: then about the middle of the animation
static void hits_at(const GuAttack *t, float last, float *from, float *to)
{
    *from = (float)t->from;
    *to = (float)t->to;
    if (t->to <= 0 || t->from >= last) { *from = last * 0.45f; *to = last * 0.55f; }
    else if (t->from <= 0) *from = fmaxf(0, *to - 10);
}

#define GRABS 2000              // in place of a number of an attack: he tries to get hold of Trane
static const GuAttack GRAB = { "Grab", "tr_grabf_attempt", 1.0f, 15, 24, GU_LEFT_HAND | GU_RIGHT_HAND, 4, 0, 0, 100, 52, 1, GU_AT_STANDING, 0, 0, { -1, -1, -1, -1 } };

static void go(GuLogic *g, GuPerson *a, const float *wish, float dt);
#include "gu_special.h"

static const GuAttack *attack_of(const GuPerson *a, int n) { return n >= MOVE_SPECIALS ? &SPECIALS[n - MOVE_SPECIALS].begins : n == GRABS ? &GRAB : n >= GU_GEAR_MOVES ? gu_gear_attack(n) : &a->attacks[n]; }

static void begin_attack(GuLogic *g, GuPerson *a, int n)
{
    const GuAttack *t = attack_of(a, n);
    a->doing = GU_P_ATTACKS;
    a->attack = n;
    a->hit = false;
    a->time = 0;
    if (n >= MOVE_SPECIALS) play_scene(a, t->anim, t->rate); else play_named(a, t->anim, t->rate, true);
    if (is_dog(a)) barks(g, a); else gu_logic_say(g, (int)(a - g->people->all), t->level >= 4 ? "ESP" : t->limbs & (GU_LEFT_FOOT | GU_RIGHT_FOOT) ? "EKK" : "EPH");
    gu_logic_noise(g, t->limbs & (GU_LEFT_FOOT | GU_RIGHT_FOOT) ? "kick_swish" : gu_logic_chance(g) < 0.5f ? "punch_swish" : "punch_swish_2", a->body.pos, 0.6f);
}

static bool fits(const GuPerson *a, const GuAttack *t, float away, const Foe *f)
{
    if (away < t->near_ - 5 || away > t->far_ + 10 || gu_bank_find(a->skin->bank, t->anim) < 0) return false;
    return f->down ? t->at == GU_AT_LYING : t->at == GU_AT_STANDING;
}

static int choose_attack(GuLogic *g, const GuPerson *a, float away, const Foe *f)
{
    int all = 0;
    for (int i = 0; i < a->attackCount; i++) if (a->attacks[i].opens && fits(a, &a->attacks[i], away, f)) all += a->attacks[i].bias;
    int n = (int)(gu_logic_chance(g) * all);
    for (int i = 0; i < a->attackCount; i++) if (a->attacks[i].opens && fits(a, &a->attacks[i], away, f) && (n -= a->attacks[i].bias) < 0) return i;
    return -1;
}

// ---- walking ----

static void go(GuLogic *g, GuPerson *a, const float *wish, float dt)           // also falls, and keeps off the others
{
    GuPeople *w = g->people;
    float v[3] = { wish[0], 0, wish[2] };
    if (a->fixed) {
        if (wish[0] == 0 && wish[2] == 0 && a->doing < GU_P_FALLS) { a->body.ground = true; return; }
        float at[3] = { a->body.pos[0], a->body.pos[1] + 4, a->body.pos[2] };
        a->fixed = false;
        g->level->collide->who = GU_LETS_PEOPLE;
        find_room(g->level->collide, a, at);
        g->level->collide->who = 0;
    }
    if (a->doing < GU_P_FALLS) for (int i = 0; i < w->count; i++) {
        const GuPerson *b = &w->all[i];
        float d;
        if (b == a || b->scenery || !alive(b) || (d = flat(a->body.pos, b->body.pos)) > 34 || fabsf(a->body.pos[1] - b->body.pos[1]) > 70) continue;
        if (d < 0.1f) { v[0] += 30; continue; }
        for (int k = 0; k < 3; k += 2) v[k] += (a->body.pos[k] - b->body.pos[k]) / d * (34 - d) * 6;
    }
    if (a->body.ground) for (int k = 0; k < 3; k += 2) a->body.speed[k] = v[k];
    g->level->collide->who = GU_LETS_PEOPLE;
    gu_walk(g->level->collide, &a->body, v, 0, dt);
    g->level->collide->who = 0;
}

static void stand_still(GuLogic *g, GuPerson *a, float dt)
{
    static const float none[3] = { 0 };
    if (a->body.ground && (a->waitGround -= dt) > 0) return;    // who stands need not be looked at every frame
    go(g, a, none, dt);
    if (a->body.ground) a->waitGround = 0.25f;
}

static void find_way(GuLogic *g)                // the search goes on, for whoever asked for it
{
    GuPeople *w = g->people;
    if (w->finding < 0 || !w->finder) return;
    GuPerson *a = &w->all[w->finding];
    int found = gu_path_step(w->finder, 45);
    if (!found) return;
    w->finding = -1;
    a->wayAt = a->wayCount = 0;
    a->wayWait = found > 0 ? 1 : 4;
    a->lost = found < 0;
    if (found > 0) a->wayCount = (uint8_t)gu_path_points(w->finder, a->way);
}

static void ask_way(GuLogic *g, GuPerson *a, const float *to)
{
    GuPeople *w = g->people;
    if (!w->finder && !(w->finder = gu_path_new())) return;
    if (w->finding >= 0 || a->wayWait > 0 || !a->body.ground) return;
    w->finding = (int)(a - w->all);
    a->wayCount = a->wayAt = 0;
    memcpy(a->wayTo, to, 12);
    memcpy(a->wayFrom, a->body.pos, 12);
    gu_path_begin(w->finder, g->level, a->body.pos, to, is_dog(a) ? GU_TRANE_LOW : GU_TRANE_HEIGHT, !is_dog(a));
}

// ---- up, down and over ----
// In the game they climb as Trane does. Here the way that was found says where (gu_path.h), and they go up a pipe or ladder
// to its end, and over the edge with a jump.

static void hop(GuPerson *a, const float *to)
{
    float far_ = hypotf(flat(a->body.pos, to), to[1] - a->body.pos[1]), high = to[1] - a->body.pos[1];
    a->climbs = 3;
    a->hopTime = 0;
    a->hopFull = clamp(far_ / 240, 0.45f, 1.3f);
    memcpy(a->hopFrom, a->body.pos, 12);
    memcpy(a->hop, to, 12);
    a->rise = 0;
    if (flat(a->body.pos, to) > 5) a->turn = turn_of(to[0] - a->body.pos[0], to[2] - a->body.pos[2]);
    if (fabsf(high) < 30 && far_ < 90 && play_named(a, "tr_vault", 1, true)) { a->hopFull = 0.7f; return; }
    if (high > 30 && high < 130 && play_named(a, "tr_ledge_climbup_tocrouch", 1.3f, true)) { a->hopFull = 0.8f; return; }
    if (!play_named(a, "tr_run_jump_inair", 1, true)) play_named(a, "tr_jump_inair", 1, true);
}

static void grab(GuLogic *g, GuPerson *a, bool down)            // takes hold of the pipe or ladder a->climb
{
    const GuClimb *k = &g->level->climbs[a->climb];
    const char *const NAMES[3][2] = { { "cck_ladder_up", "cck_ladder_up" }, { "tr_upoleclimb_up", "tr_upoleclimb_down" }, { "tr_ladderclimb_up", "tr_ladderclimb_down" } };
    bool ladder = k->kind == GU_CLIMB_LADDER;
    a->climbs = down ? 4 : 2;
    memcpy(a->hopFrom, a->body.pos, 12);
    a->hopTime = a->rise = 0;
    a->turn = turn_of(k->way[0], k->way[2]);
    a->waitGround = 0;
    for (int i = 0; i < 3; i++) if (play_named(a, NAMES[ladder ? (i + 2) % 3 : (i + 1) % 3][down], 1, false)) {
        float way[3];
        gu_skin_way(a->skin, a->anim, 0, (float)(a->skin->bank->all[a->anim].anim.frames - 1), way);
        if (fabsf(way[1]) > 1) a->rise = way[1];
        break;
    }
}

static void lets_go(GuPerson *a)                // knocked off it
{
    if (a->climbs > 1) { a->fixed = a->body.ground = false; a->waitGround = 0; }
    a->climbs = 0;
}

static bool takes(GuLogic *g, GuPerson *a)      // the next part of his way is not walked. True if that begins
{
    const GuWay *q = &a->way[a->wayAt];
    if (a->wayAt >= a->wayCount || q->how == GU_WAY_WALK) return false;
    if (q->how == GU_WAY_HOP) { hop(a, q->at); return true; }
    if (q->climb < 0 || q->climb >= g->level->climbCount) return false;
    a->climb = q->climb;
    memcpy(a->hop, q->at, 12);
    grab(g, a, q->how == GU_WAY_DOWN);
    return true;
}

static bool w_free(const GuLogic *g) { return g->people->finding < 0; }

// Towards a place. Straight, and if something is in the way, around it as soon as a way has been found
static void walk_to(GuLogic *g, GuPerson *a, const float *to, float speed, float dt)
{
    const float *aim = to;
    bool asks = g->people->finding == (int)(a - g->people->all);
    a->wayWait -= dt;
    if ((flat(a->wayTo, to) > 60 || (fabsf(a->wayTo[1] - to[1]) > 60 && a->foe == GU_NOBODY)) && !asks) {     // somewhere else
        bool fights = a->foe != GU_NOBODY;
        a->lost = a->waits = false;
        if (!fights || a->wayAt >= a->wayCount || (flat(a->wayTo, to) > 300 && a->wayWait <= 0)) {
            a->wayAt = a->wayCount = 0;
            if (a->wayWait <= 0 && a->body.ground) {
                if (gu_path_straight(g->level->collide, a->body.pos, to, is_dog(a) ? GU_TRANE_LOW : GU_TRANE_HEIGHT)) memcpy(a->wayTo, to, 12), a->wayWait = 0.5f;
                else { ask_way(g, a, to); if (g->people->finding != (int)(a - g->people->all)) a->wayWait = 0.4f; }
            }
        }
    }
    bool back = false;                          // what is climbed begins where the last part of the way ended
    if (a->wayAt < a->wayCount && a->way[a->wayAt].how != GU_WAY_WALK && a->body.ground) {
        const float *q = a->wayAt ? a->way[a->wayAt - 1].at : a->wayFrom;
        if (flat(q, a->body.pos) < 14) { if (takes(g, a)) return; } else { aim = q; back = true; }
    }
    while (!back && a->wayAt < a->wayCount && flat(a->way[a->wayAt].at, a->body.pos) < 12 && fabsf(a->way[a->wayAt].at[1] - a->body.pos[1]) < 50) {
        a->wayAt++;
        if (a->body.ground && takes(g, a)) return;
    }
    if (!back && a->wayAt < a->wayCount) aim = a->way[a->wayAt].at;
    float want = turn_of(aim[0] - a->body.pos[0], aim[2] - a->body.pos[2]), wish[3] = { 0 };
    if ((asks || a->lost || a->waits) && a->foe == GU_NOBODY && a->stuck < 0) {        // he thinks about it, or there is no way
        turn_to(&a->turn, want, dt * 6);
        move_by(a, GU_PM_IDLE, 0);
        stand_still(g, a, dt);
        a->stuck += dt;
        if (!asks && g->people->finding < 0 && a->wayWait <= 0) { a->waits = false; a->stuck = -3; ask_way(g, a, to); }
        return;
    }
    if ((a->stuck += dt) > 0.5f) {
        if (flat(a->from, a->body.pos) < speed * 0.12f) {
            bool had = a->wayAt < a->wayCount;
            a->wayAt = a->wayCount = 0;
            if (!had) {
                a->waits = g->people->finding >= 0 || a->wayWait > 0;
                ask_way(g, a, to);
                if (a->foe == GU_NOBODY) a->stuck = -3;
            }
            a->aside = (a->aside >= 0 ? -1.0f : 1.0f) * (0.9f + 0.6f * gu_logic_chance(g)); a->asideTime = had || a->stuck < 0 ? 0.3f : 0.6f + 0.6f * gu_logic_chance(g);
        }
        memcpy(a->from, a->body.pos, 12);
        if (a->stuck > 0) a->stuck = 0;
    }
    if (a->asideTime > 0) { a->asideTime -= dt; want += a->aside; }
    turn_to(&a->turn, want, dt * 9);
    if (a->body.ground && !back && a->wayAt >= a->wayCount && !a->lost && (asks || a->waits || fabsf(to[1] - a->body.pos[1]) > 75)) {     // not over an edge before he knows the way
        float l = flat(to, a->body.pos) + 0.01f, at[3] = { a->body.pos[0] + (to[0] - a->body.pos[0]) / l * 26, a->body.pos[1] + 20, a->body.pos[2] + (to[2] - a->body.pos[2]) / l * 26 }, down[3] = { 0, -110, 0 };
        GuHit h;
        g->level->collide->who = GU_LETS_PEOPLE;
        gu_collide_trace(g->level->collide, at, down, 6, 30, &h);
        g->level->collide->who = 0;
        if (h.part >= 1 || l < 12) {
            if (!asks && w_free(g)) { a->wayWait = fminf(a->wayWait, 0.3f); ask_way(g, a, to); }
            move_by(a, GU_PM_IDLE, 0);
            stand_still(g, a, dt);
            return;
        }
    }
    speed *= clamp(1.3f * cosf(AROUND(want - a->turn)), 0.12f, 1);             // turns first: else he runs in circles around a place next to him
    wish[0] = -sinf(a->turn) * speed;
    wish[2] = cosf(a->turn) * speed;
    a->waitGround = 0;
    go(g, a, wish, dt);
    move_by(a, speed > 115 ? GU_PM_RUN : GU_PM_WALK, speed);
}

static void put_at(GuLogic *g, GuPerson *a, const float *m)
{
    memset(&a->body, 0, sizeof(a->body));
    a->fixed = false;
    memcpy(a->body.pos, m + 9, 12);
    a->body.height = GU_TRANE_HEIGHT;
    a->turn = atan2f(-m[6], m[8]);
    if (!a->scenery && a->civil < 0) {
        float at[3] = { m[9], m[10] + 4, m[11] };
        g->level->collide->who = GU_LETS_PEOPLE;
        bool room = find_room(g->level->collide, a, at);
        float down[3] = { 0, -100, 0 };
        GuHit h = { .part = 1 };
        if (room) gu_collide_trace(g->level->collide, a->body.pos, down, GU_TRANE_RADIUS, a->body.height, &h);
        if (room && (h.part == 1 || flat(a->body.pos, m + 9) > 3 || fabsf(a->body.pos[1] - m[10]) > 15)) {      // close to a wall, behind a table, on something that cannot be stood on
            float ground = a->body.pos[1] + down[1] * h.part;
            a->fixed = true;
            a->body.pos[1] = h.part < 1 && fabsf(ground - m[10]) < 30 ? ground : m[10];
            a->body.height = is_dog(a) ? GU_TRANE_LOW : GU_TRANE_HEIGHT;
            a->body.ground = true;
        } else if (!room) { a->fixed = a->body.ground = true; a->body.pos[1] = m[10]; }
        if (a->fixed || !room) { a->body.pos[0] = m[9]; a->body.pos[2] = m[11]; }
        g->level->collide->who = 0;
    }
    memcpy(a->from, a->body.pos, 12);
    a->waitGround = 0;
    a->pose.posed = false;
    set_matrix(a);
}

// When no way was found to a place the level sends them to: up a ladder or a pole next to it, if there is one, and the rest
// with a jump. Also up one that is closed to the player for now.

#define HOPS 620.0f             // no farther than this with one jump

// Is the place above or below him, and can he get there like that?
static bool begins_climb(GuLogic *g, GuPerson *a, const float *to)
{
    float high = to[1] - a->body.pos[1], best = 1e9f;
    const GuLevel *l = g->level;
    if (is_dog(a) || !a->body.ground || fabsf(high) < 60) return false;
    if (high > 0) for (int i = 0; i < l->climbCount; i++) {
        const GuClimb *k = &l->climbs[i];
        float foot = k->top[1] - k->height - a->body.pos[1], there = flat(k->top, to), up = to[1] - k->top[1], away = flat(k->top, a->body.pos);
        if (foot > 40 || foot < -60 || there > 380 || up > 220 || up < -k->height + 30 || away > 900 || there + away * 0.3f > best) continue;
        best = there + away * 0.3f;
        a->climb = i;
    }
    if (best < 1e9f) {
        a->climbs = 1;
        a->hopTime = 0;
        return true;
    }
    if (flat(to, a->body.pos) > HOPS || high > 220 || !(a->fixed || high < 0)) return false;
    hop(a, to);
    return true;
}

static void step_climb(GuLogic *g, GuPerson *a, float dt)
{
    const GuClimb *k = &g->level->climbs[a->climb];
    a->hopTime += dt;
    if (a->climbs == 1) {
        float foot[3] = { k->top[0] - k->way[0] * 20, k->top[1] - k->height, k->top[2] - k->way[2] * 20 };
        float away = flat(foot, a->body.pos);
        if (away > 26 && a->hopTime < 12) { walk_to(g, a, foot, fmaxf(a->speeds[GU_PM_RUN], 150), dt); return; }
        grab(g, a, false);
    }
    a->body.ground = true;
    a->fixed = true;                            // nothing is under him, and he goes through what is in the way
    memset(a->body.speed, 0, 12);
    if (a->climbs == 2) {
        float last = a->anim >= 0 ? (float)(a->skin->bank->all[a->anim].anim.frames - 1) : 1, speed = a->rise > 1 && last > 1 ? a->rise * GU_ANIM_FPS / last : 60;
        float top = fmaxf(k->height > 92 ? k->top[1] - 90 : k->top[1] - k->height, fminf(k->top[1], a->hop[1] - 20) - 60);
        for (int i = 0; i < 3; i += 2) a->body.pos[i] += (k->top[i] - k->way[i] * 20 - a->body.pos[i]) * fminf(1, dt * 10);
        a->body.pos[1] += speed * dt;
        if (a->body.pos[1] >= top) hop(a, (float[3]){ a->hop[0], a->hop[1], a->hop[2] });
        return;
    }
    if (a->climbs == 4) {
        float last = a->anim >= 0 ? (float)(a->skin->bank->all[a->anim].anim.frames - 1) : 1, speed = a->rise < -1 && last > 1 ? -a->rise * GU_ANIM_FPS / last : 80;
        for (int i = 0; i < 3; i += 2) a->body.pos[i] += (k->top[i] - k->way[i] * 20 - a->body.pos[i]) * fminf(1, dt * 8);
        a->body.pos[1] -= fmaxf(speed, 60) * dt;
        if (a->body.pos[1] > a->hop[1] + 2) return;
        hop(a, (float[3]){ a->hop[0], a->hop[1], a->hop[2] });
        return;
    }
    float part = fminf(a->hopTime / a->hopFull, 1), arc = a->hop[1] > a->hopFrom[1] + 60 ? 12 : 40;
    for (int i = 0; i < 3; i++) a->body.pos[i] = a->hopFrom[i] + (a->hop[i] - a->hopFrom[i]) * part;
    if (a->hop[1] > a->hopFrom[1] + 20) a->body.pos[1] = a->hopFrom[1] + (a->hop[1] - a->hopFrom[1]) * fminf(1, part * 1.7f);      // up first, then over the edge
    a->body.pos[1] += 4 * arc * part * (1 - part);
    if (part < 1) return;
    a->climbs = 0;
    a->body.pos[1] += 1;
    a->waitGround = a->stuck = 0;
    a->lost = 0;
    float down[3] = { 0, -14, 0 }, at[3];
    GuHit h;
    memcpy(at, a->body.pos, 12);
    g->level->collide->who = GU_LETS_PEOPLE;
    if (find_room(g->level->collide, a, at)) {
        gu_collide_trace(g->level->collide, a->body.pos, down, GU_TRANE_RADIUS, a->body.height, &h);
        if (h.part < 1) a->fixed = false;       // a floor: he is free to walk on. Else he stays where the level wants him
    }
    g->level->collide->who = 0;
    if (a->fixed) memcpy(a->body.pos, a->hop, 12);
    move_by(a, GU_PM_IDLE, 0);
}

// ---- what he was told to do ----

static void appear(GuLogic *g, GuPerson *a, const float *m)
{
    a->here = a->model >= 0;
    a->gone = false;
    a->doing = GU_P_STANDS;
    a->health = kind_of(a)->health;
    a->foe = GU_NOBODY;
    a->told = a->called = a->scene = false;
    a->chat = 1 + 6 * gu_logic_chance(g);
    a->order = a->sequence = -1;
    a->attack = -1;
    a->time = a->unseen = a->stuck = a->asideTime = a->wayWait = 0;
    a->wayAt = a->wayCount = 0;
    a->lost = a->waits = false;
    a->climbs = 0;
    a->backwards = a->flung = false;
    a->wayTo[0] = 1e9f;
    a->anim = -1;
    a->look = gu_logic_chance(g);
    put_at(g, a, m);
    if (!a->here) return;
    if (a->civil < 0) gu_gear_arm(g, (int)(a - g->people->all));
    move_by(a, GU_PM_IDLE, 0);
}

static void begin_order(GuPerson *a, int thing)
{
    a->order = thing;
    a->sequence = -1;
    a->arrived = a->waited = false;
    a->orderTime = 0;
    a->stuck = 0;
    memcpy(a->from, a->body.pos, 12);
}

static void next_of_sequence(GuLogic *g, GuPerson *a)
{
    const GuThing *t = &g->things[a->sequence];
    if (a->sequenceAt >= t->timed.count) {
        int was = a->sequence;
        a->sequence = -1;
        gu_logic_send_all(g, t->after, was, false);
        return;
    }
    const GuTimed *e = &g->timed[t->timed.first + a->sequenceAt];
    a->fired = false;
    if (!play_named(a, g->text + (int)e->time, 1, true)) a->ended = a->once = true;
}

bool gu_people_order(GuLogic *g, int thing)
{
    const GuThing *t = &g->things[thing];
    if (t->target < 0) return false;
    int i = gu_people_of(g, t->target);
    if (i < 0 || g->people->all[i].model < 0) return false;
    GuPerson *a = &g->people->all[i];
    if (g->now[t->target].dead || (a->here && !alive(a))) return false;
    if (g->now[t->target].ghost) gu_logic_ghost(g, t->target, false);
    if (!a->here) appear(g, a, a->start);
    if (t->kind == GU_T_ANIMATE) {
        a->sequence = thing;
        a->sequenceAt = 0;
        a->foe = GU_NOBODY;
        next_of_sequence(g, a);
        return true;
    }
    begin_order(a, thing);
    if (t->kind == GU_T_GOTO && a->foe != GU_NOBODY && !a->told) { a->foe = GU_NOBODY; a->look = 3; }    // the level's plans come first
    return true;
}

static void step_order(GuLogic *g, GuPlayer *p, GuPerson *a, float dt)
{
    const GuThing *t = &g->things[a->order];
    float m[12], away;
    int was = a->order;
    gu_logic_place(g, a->order, m);
    away = flat(m + 9, a->body.pos);
    if (fabsf(m[10] - a->body.pos[1]) > 75 && away < 76) away = 76;             // right above or below it is not there
    a->orderTime += dt;
    if (!a->arrived) {
        bool walks = t->kind == GU_T_PATROL || t->kind == GU_T_GUARD || t->kind == GU_T_PAINTER || t->speed < 0.75f;
        float speed = walks ? fmaxf(a->speeds[GU_PM_WALK], 60) : fmaxf(a->speeds[GU_PM_RUN], 150);
        float limit = 8 + 4 * flat(m + 9, a->start) / speed;
        bool gone = false;                      // there is no way for him. Where nobody looks he is there at once
        if (a->foe == GU_NOBODY && (a->lost || (a->orderTime > 6 && a->wayAt >= a->wayCount && g->people->finding != (int)(a - g->people->all))) && begins_climb(g, a, m + 9)) { if (a->climbs == 1) memcpy(a->hop, m + 9, 12); step_climb(g, a, dt); return; }
        if (a->lost && a->orderTime > 2 && a->foe == GU_NOBODY) {
            if (away < 150) {                   // or it is next to him
                for (int k = 0; k < 3; k += 2) a->body.pos[k] += (m[9 + k] - a->body.pos[k]) / away * fminf(away, speed * dt);
                turn_to(&a->turn, turn_of(m[9] - a->body.pos[0], m[11] - a->body.pos[2]), dt * 9);
                move_by(a, GU_PM_WALK, speed);
                if (away > 14) return;
            }
            gone = away > 14 && flat(a->body.pos, p->body.pos) > 600 && flat(m + 9, p->body.pos) > 600;
        }
        if (away > 14 && !gone && a->orderTime < fminf(limit, 45)) { walk_to(g, a, m + 9, away < 40 ? fminf(speed, 80) : speed, dt); return; }
        if (away > 14) { float turn = a->turn; put_at(g, a, m); a->turn = turn; }           // could not find the way: the level must go on
        a->arrived = true;
        a->time = 0;
        gu_logic_send_all(g, t->after, was, false);
        if (a->order != was || !alive(a)) return;
        if (t->anim) play_named(a, g->text + t->anim, 1, t->kind != GU_T_GUARD);
        if (t->kind == GU_T_PAINTER) { if (!play_named(a, "tr_tag_fillstand_r", 1, false) && !play_named(a, "tr_graff_stand_fill", 1, false)) move_by(a, GU_PM_IDLE, 0); }
    }
    if (t->kind == GU_T_PAINTER && t->foe >= 0) { float w[12]; gu_logic_place(g, t->foe, w); turn_to(&a->turn, turn_of(w[9] - a->body.pos[0], w[11] - a->body.pos[2]), dt * 6); }
    else if (t->foe >= 0) {
        float w[12];
        int who = gu_people_of(g, t->foe);
        if (who >= 0) memcpy(w + 9, g->people->all[who].body.pos, 12); else gu_logic_place(g, t->foe, w);
        if (g->things[t->foe].kind == GU_T_PLAYER || g->things[t->foe].kind == GU_T_SPAWN) memcpy(w + 9, p->body.pos, 12);
        turn_to(&a->turn, turn_of(w[9] - a->body.pos[0], w[11] - a->body.pos[2]), dt * 6);
    } else if (t->facing || t->kind == GU_T_GUARD) turn_to(&a->turn, atan2f(-m[6], m[8]), dt * 6);
    if (!(t->anim && !a->ended) && t->kind != GU_T_PAINTER) move_by(a, GU_PM_IDLE, 0);
    stand_still(g, a, dt);
    a->time += dt;
    if (t->kind == GU_T_GUARD) return;          // stays
    if (t->kind == GU_T_PAINTER) { if (!gu_graffiti_paint(g, t->foe, dt)) return; }
    else if (a->time < t->wait || (t->anim && !a->ended)) return;
    a->order = -1;
    gu_logic_send_all(g, t->skipped, was, false);
    if (t->kills) { gu_logic_kill(g, a->thing); a->here = false; return; }
    if (a->order >= 0 || a->sequence >= 0) return;              // that gave him something new to do
    int next = t->next;
    if (t->kind == GU_T_PATROL && t->objects.count) {
        uint32_t o = g->ids[t->objects.first + (int)(gu_logic_chance(g) * t->objects.count)];
        next = o == GU_NOTHING ? -1 : (int)o;
    }
    if (next >= 0 && (g->things[next].kind == GU_T_GOTO || g->things[next].kind == GU_T_PATROL || g->things[next].kind == GU_T_GUARD || g->things[next].kind == GU_T_PAINTER)) begin_order(a, next);
}

static void step_sequence(GuLogic *g, GuPerson *a, float dt)
{
    const GuThing *t = &g->things[a->sequence];
    const GuTimed *e = &g->timed[t->timed.first + a->sequenceAt];
    int was = a->sequence, at = a->sequenceAt;
    stand_still(g, a, dt);
    if (!a->ended) return;
    if (!a->fired) { a->fired = true; gu_logic_send_all(g, e->ids, was, false); }
    if (a->sequence != was || a->sequenceAt != at || !alive(a)) return;
    if (e->untrigger && a->sequenceAt == t->timed.count - 1) { if (!play_named(a, g->text + (int)e->time, 1, true)) a->sequence = -1; return; }     // the last one goes on and on
    a->sequenceAt++;
    next_of_sequence(g, a);
}

// Those in the background go from point to point, through everything
static void step_scenery(GuLogic *g, GuPerson *a, float dt)
{
    const GuThing *t = a->node >= 0 ? &g->things[a->node] : NULL;
    float m[12];
    if (!t) return;
    if (t->anim && a->anim != gu_bank_find(a->skin->bank, g->text + t->anim)) play_named(a, g->text + t->anim, 1, false);
    if (t->next < 0) return;
    gu_logic_place(g, t->next, m);
    float away = flat(m + 9, a->body.pos), speed = gu_skin_speed(a->skin, a->anim);
    if (speed < 20) speed = 80;
    if (away < speed * dt + 1) {
        a->node = t->next;
        memcpy(a->body.pos, m + 9, 12);
        gu_logic_send_all(g, g->things[a->node].after, a->node, false);
        if (g->things[a->node].next < 0) a->turn = atan2f(-m[6], m[8]);
        return;
    }
    turn_to(&a->turn, turn_of(m[9] - a->body.pos[0], m[11] - a->body.pos[2]), dt * 4);
    for (int k = 0; k < 3; k++) a->body.pos[k] += (m[9 + k] - a->body.pos[k]) / away * speed * dt;
}

// ---- fighting ----

static void look_around(GuLogic *g, GuPlayer *p, int me, float dt)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[me];
    if (!a->attackCount || a->side == GU_SIDE_NONE || (a->look -= dt) > 0) return;
    a->look = 0.25f;
    if (a->side == GU_SIDE_TRANE || !(a->agro || a->brains || kind_of(a)->fierce)) {            // helps only when there is a fight already
        if (a->side == GU_SIDE_TRANE) for (int i = 0; i < w->count; i++) {
            const GuPerson *b = &w->all[i];
            if (alive(b) && b->side == GU_SIDE_THEM && b->foe != GU_NOBODY && flat(a->body.pos, b->body.pos) < SEES) { set_foe(g, me, i); return; }
        }
        else for (int i = 0; i < w->count; i++) {      // one of his own fights Trane where he can see it: he joins in, as the second Vandal Squad in Hood 1a
            const GuPerson *b = &w->all[i];
            if (i != me && b->here && alive(b) && b->side == a->side && b->foe == GU_TRANE && flat(a->body.pos, b->body.pos) < SEES && fabsf(a->body.pos[1] - b->body.pos[1]) < 150) { set_foe(g, me, GU_TRANE); return; }
        }
        return;
    }
    Foe f = foe_of(g, GU_TRANE, p);
    float away = flat(a->body.pos, f.pos), far_ = f.low ? SEES * 0.5f : SEES;
    if (!f.there || away > far_ || fabsf(a->body.pos[1] - f.pos[1]) > 150) return;
    float way = AROUND(turn_of(f.pos[0] - a->body.pos[0], f.pos[2] - a->body.pos[2]) - a->turn);
    if ((away > (f.low ? 35 : HEARS) && cosf(way) < SEES_WIDE) || !sees(g, a, f.pos)) return;
    set_foe(g, me, GU_TRANE);
}

static bool grabs(const GuPerson *a)           // can he do his half of it?
{
    static const char *const HALVES[] = { "gb_grabf", "gr_grabf", "gb_grabf_struggle", "gr_grabf_struggle", "gr_grabf_idle" };
    if (is_dog(a) || a->side != GU_SIDE_THEM) return false;
    for (int i = 0; i < 5; i++) if (!gu_skin_bind(a->skin, gu_bank_find(a->skin->bank, HALVES[i]))) return false;
    return true;
}

// Somebody without anything in his hands picks up what lies near him, if Trane lets him
static bool goes_for_gear(GuLogic *g, GuPlayer *p, int me, float dt)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[me];
    if (a->holds >= 0 || a->side != GU_SIDE_THEM || is_dog(a) || kind_of(a)->health > 500) return false;
    a->wantsTime -= dt;
    if (a->wants < 0) {
        if (a->wantsTime > 0) return false;
        a->wantsTime = 1.5f;
        int i = gu_gear_spot(g, a->body.pos, 220);
        if (i < 0 || gu_logic_chance(g) > 0.45f) return false;
        const float *at = g->gear->all[i].at;
        if (a->foe == GU_TRANE && (flat(at, p->body.pos) < 70 || flat(a->body.pos, p->body.pos) < 60)) return false;
        for (int k = 0; k < w->count; k++) if (w->all[k].wants == i && alive(&w->all[k])) return false;
        a->wants = i;
        a->wantsTime = 4;
    }
    const float *at = g->gear->all[a->wants].at;
    if (!gu_gear_lies(g, a->wants) || a->wantsTime <= 0) { a->wants = -1; a->wantsTime = 6; return false; }
    if (flat(a->body.pos, at) > 34) { walk_to(g, a, at, fmaxf(a->speeds[GU_PM_RUN], 150), dt); return true; }
    int i = a->wants;
    a->wants = -1;
    gu_gear_grab(g, me, i);
    a->cool = fmaxf(a->cool, 0.3f);
    if (play_named(a, "tr_crouch_transtoidle", 1.2f, true)) { a->doing = GU_P_REELS; a->time = 0; }       // gets up with it
    return true;
}

static void step_fight(GuLogic *g, GuPlayer *p, int me, float dt)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[me];
    const Kind *k = kind_of(a);
    Foe f = foe_of(g, a->foe, p);
    float away = flat(a->body.pos, f.pos), high = f.pos[1] - a->body.pos[1], wish[3] = { 0 };
    if (!f.there) { a->foe = GU_NOBODY; a->told = false; a->doing = GU_P_STANDS; a->look = 1; return; }
    if (a->foe == GU_TRANE && !a->told) {
        if ((a->look -= dt) <= 0) { a->look = 0.3f; if (away < 1500 && sees(g, a, f.pos)) a->unseen = 0; else { if (a->unseen < 3 && a->unseen + 0.3f >= 3) gu_logic_say(g, me, "LSE"); a->unseen += 0.3f; } }
        if (a->unseen > FORGETS) { gu_logic_say(g, me, "NEF"); a->foe = GU_NOBODY; a->doing = GU_P_STANDS; return; }
    }
    a->doing = GU_P_FIGHTS;
    a->cool -= dt;
    if (away > ENGAGED || fabsf(high) > 60) {
        float speed = fmaxf(a->speeds[GU_PM_RUN], 150);
        const float *to = f.pos;
        bool above = fabsf(high) > 60, asks = w->finding == me;
        if (above && !asks && a->wayAt >= a->wayCount && ((a->foe == GU_TRANE && !p->body.ground) || (a->lost && (a->wayWait -= dt) > 0))) {      // out of reach: he waits below, and looks again
            if (away > 190 && !a->lost) { walk_to(g, a, to, speed, dt); return; }
            turn_to(&a->turn, turn_of(f.pos[0] - a->body.pos[0], f.pos[2] - a->body.pos[2]), dt * 5);
            move_by(a, GU_PM_STANCE, 0);
            stand_still(g, a, dt);
            return;
        }
        if (a->foe == GU_TRANE && a->unseen > 0 && !above)      // along the way Trane took: to the last place that can be seen from here
            for (int i = 1; i <= w->trailCount; i++) {
                const float *q = w->trail[(w->trailAt - i + 64) % 64];
                if (flat(q, a->body.pos) > 20 && flat(q, a->body.pos) < 900 && (i == w->trailCount || sees(g, a, q))) { to = q; break; }
            }
        if (away < 40 && !above) { turn_to(&a->turn, turn_of(f.pos[0] - a->body.pos[0], f.pos[2] - a->body.pos[2]), dt * 5); move_by(a, GU_PM_STANCE, 0); stand_still(g, a, dt); return; }       // right above or below him
        walk_to(g, a, to, speed, dt);
        return;
    }
    if (goes_for_gear(g, p, me, dt)) return;
    int others = 0;                             // who are at him already
    for (int i = 0; i < w->count; i++) {
        const GuPerson *b = &w->all[i];
        if (b != a && alive(b) && b->foe == a->foe && (b->doing == GU_P_ATTACKS || (b->doing == GU_P_FIGHTS && i < me && b->cool < 0.5f && flat(b->body.pos, f.pos) < ENGAGED))) others++;
    }
    bool turn = others < ATTACKERS;
    float want = turn_of(f.pos[0] - a->body.pos[0], f.pos[2] - a->body.pos[2]);
    turn_to(&a->turn, want, dt * 8);
    if (turn && a->cool <= 0) {
        int n = f.down ? -1 : gu_gear_swing(g, me, -1);
        if (n >= 0 && (away > gu_gear_attack(n)->far_ - 40 || !gu_skin_bind(a->skin, gu_bank_find(&w->bank, gu_gear_attack(n)->anim)))) n = -1;
        if (n < 0 && a->foe == GU_TRANE && !f.down && !f.low && !w->grab && away < 100 && grabs(a) && gu_logic_chance(g) < 0.14f) n = GRABS;
        if (n < 0 && a->foe == GU_TRANE && !f.down && !f.low && !w->grab && w->safe <= 0 && room_for_two(g, p, a) && gu_logic_chance(g) < (k->health >= 400 ? 0.28f : 0.16f)) n = choose_special(g, p, a, away);
        if (n < 0) n = choose_attack(g, a, away, &f);
        if (n >= 0) {
            begin_attack(g, a, n);
            a->cool = (0.5f + 1.6f * gu_logic_chance(g)) * (1.5f - k->aggression * 0.7f);
            return;
        }
    }
    float nearest = turn && a->cool < 0.5f ? 70 : KEEPS, ahead = away > nearest + 12 ? 1 : away < nearest - 25 ? -1 : 0, speed = clamp(a->speeds[GU_PM_AHEAD], 60, 130);
    if ((a->asideTime -= dt) < 0) { float c = gu_logic_chance(g); a->aside = c < 0.35f ? -1.0f : c < 0.7f ? 1.0f : 0; a->asideTime = 0.8f + 1.4f * gu_logic_chance(g);
        float talk = gu_logic_chance(g);
        if (f.down ? talk < 0.35f : !turn && away > 95 && talk < 0.12f) { if (taunt(g, me)) return; }
        else if (talk > 0.7f) gu_logic_say(g, me, talk > 0.9f ? "VCM" : talk > 0.8f ? "TNT" : "BAT");
    }
    float side = ahead != 0 || turn ? 0 : a->aside;
    float s = sinf(a->turn), c = cosf(a->turn);
    wish[0] = (-s * ahead + c * side * 0.7f) * speed;           // his right is (cos t, 0, sin t)
    wish[2] = (c * ahead + s * side * 0.7f) * speed;
    if (ahead != 0) move_by(a, GU_PM_AHEAD, ahead * speed);
    else if (side != 0) move_by(a, GU_PM_SIDE, (k->rate[GU_PM_SIDE] < 0 ? side : -side) * speed * 0.7f);
    else move_by(a, GU_PM_STANCE, 0);
    if (ahead == 0 && side == 0) stand_still(g, a, dt);
    else { a->waitGround = 0; go(g, a, wish, dt); }
}

static bool near_enough(const float *from, float turn, const float *to, float reach)
{
    float away = flat(from, to);
    return away < reach && fabsf(to[1] - from[1]) < 55 && (away < 20 || fabsf(AROUND(turn_of(to[0] - from[0], to[2] - from[2]) - turn)) < 1);
}

static bool can_be_taken(const GuLogic *g, const GuPlayer *p, int me)
{
    const GuPeople *w = g->people;
    return w->safe <= 0 && !w->down && !w->evading && !w->grab && room_for_two(g, p, &w->all[me]);
}

static void step_attack(GuLogic *g, GuPlayer *p, int me, const float *way, float dt)
{
    GuPerson *a = &g->people->all[me];
    const GuAttack *t = attack_of(a, a->attack);
    Foe f = foe_of(g, a->foe, p);
    float from, to, last = a->anim >= 0 ? (float)(a->skin->bank->all[a->anim].anim.frames - 1) : 1, away = flat(a->body.pos, f.pos), wish[3] = { 0 };
    hits_at(t, last, &from, &to);
    bool special = a->attack >= MOVE_SPECIALS;
    float off = special ? yaw_in(a->skin, a->anim, a->frame, NULL) : 0;        // he does not look the way he is turned
    if (special && SPECIALS[a->attack - MOVE_SPECIALS].behind == 2 && a->frame < from && f.there) {        // in the animation Trane stands where everything is counted from
        float at[2], s = sinf(a->turn), c = cosf(a->turn);
        yaw_in(a->skin, a->anim, a->frame, at);
        if (dt > 0) wish[0] = clamp((f.pos[0] + at[0] * c - at[1] * s - a->body.pos[0]) / dt, -330, 330);
        if (dt > 0) wish[2] = clamp((f.pos[2] + at[0] * s + at[1] * c - a->body.pos[2]) / dt, -330, 330);
    }
    else if (a->frame < from && f.there && dt > 0) {            // closer, so that it reaches him
        float left = (from - a->frame) / (GU_ANIM_FPS * t->rate), speed = clamp((away - t->reach) / fmaxf(left, 0.05f), -80, 260);
        turn_to(&a->turn, turn_of(f.pos[0] - a->body.pos[0], f.pos[2] - a->body.pos[2]) - off, dt * 6);
        wish[0] = -sinf(a->turn + off) * speed;
        wish[2] = cosf(a->turn + off) * speed;
    } else if (dt > 0 && a->frame > to) for (int k = 0; k < 3; k += 2) wish[k] = clamp(way[k] / dt, -120, 120);
    go(g, a, wish, dt);
    if (!a->hit && a->frame >= from) {
        if (f.there && near_enough(a->body.pos, a->turn + off, f.pos, (float)t->reach + 26)) {
            a->hit = true;
            if (special) { if (a->foe == GU_TRANE && can_be_taken(g, p, me)) scene_begin(g, p, me, a->attack - MOVE_SPECIALS); return; }
            if (a->attack == GRABS) { if (a->foe != GU_TRANE || g->people->safe > 0 || g->people->down || g->people->evading || !seize(g, p, me, false)) a->hit = true; return; }
            if (a->foe == GU_TRANE) hit_player(g, p, t, a->body.pos, a->thing);
            else hit_person(g, a->foe, t, a->body.pos, me);
            if (a->attack >= GU_GEAR_MOVES) gu_gear_landed(g, me);
        } else if (a->frame > to + 2) a->hit = true;            // missed
    }
    if (t->after > 0 && a->frame >= t->after && a->time == 0) {
        a->time = 1;                            // decided once
        if (a->attack >= GU_GEAR_MOVES) {
            int more = f.there && !f.down && away < t->far_ && gu_logic_chance(g) < kind_of(a)->aggression * 0.6f ? gu_gear_swing(g, me, a->attack) : -1;
            if (more >= 0) { begin_attack(g, a, more); return; }
            if (a->ended) a->doing = GU_P_FIGHTS;
            return;
        }
        int n = t->next[(int)(gu_logic_chance(g) * 4) & 3];
        if (n < 0) n = t->next[0];
        if (n >= 0 && f.there && gu_logic_chance(g) < kind_of(a)->aggression * 0.8f && fits(a, &a->attacks[n], away, &f)) { begin_attack(g, a, n); return; }
    }
    if (a->ended) a->doing = GU_P_FIGHTS;
}

static const GuAttack FLUNG = { "Flung", NULL, 1, 0, 0, GU_LEFT_HAND | GU_RIGHT_HAND, 4, 15, 0, 0, 0, 0, GU_AT_STANDING, 0, 0, { -1, -1, -1, -1 } };
static void step_held(GuLogic *g, GuPlayer *p, int me, const float *way, float dt);

// ---- everyone, every frame ----

static void frighten(GuLogic *g, GuPlayer *p, GuPerson *a)      // passers-by, when there is a fight next to them
{
    GuPeople *w = g->people;
    bool near_ = w->attack >= 0 && flat(p->body.pos, a->body.pos) < 250;
    for (int i = 0; i < w->count && !near_; i++) near_ = w->all[i].doing == GU_P_ATTACKS && w->all[i].here && flat(w->all[i].body.pos, a->body.pos) < 250;
    if (a->doing == GU_P_STANDS && near_ && flat(p->body.pos, a->body.pos) < 900) {
        bool sits = a->anim >= 0 && !strncmp(a->skin->bank->all[a->anim].name, "ped_sit", 7);
        gu_logic_say(g, (int)(a - g->people->all), gu_logic_chance(g) < 0.5f ? "SCM" : "DFT");
        if (!play_named(a, sits ? "ped_sit_intocower" : "ped_male_intocower", 1, true)) return;
        a->doing = GU_P_FIGHTS;
        a->hit = sits;
        a->cool = 6;
    } else if (a->doing == GU_P_FIGHTS) {
        if (near_) a->cool = 6;
        if (a->once && a->ended) play_named(a, a->hit ? "ped_sit_cower" : "ped_male_cowering", 1, false);
    }
}

static void calm(GuLogic *g, GuPerson *a)
{
    a->doing = GU_P_STANDS;
    if (!a->idleText || !play_named(a, g->text + a->idleText, 1, false)) move_by(a, GU_PM_IDLE, 0);
}

static void step_civil(GuLogic *g, GuPlayer *p, GuPerson *a, float dt)
{
    float way[3];
    animate(a, dt, way);
    if (a->parent >= 0) {                       // on a train
        const float *c = g->now[a->parent].change;
        float m[12];
        for (int i = 0; i < 4; i++) for (int k = 0; k < 3; k++)
            m[3 * i + k] = a->start[3 * i] * c[k] + a->start[3 * i + 1] * c[3 + k] + a->start[3 * i + 2] * c[6 + k] + (i == 3 ? c[9 + k] : 0);
        memcpy(a->body.pos, m + 9, 12);
        a->turn = atan2f(-m[6], m[8]);
    }
    set_matrix(a);
    if ((a->look -= dt) > 0) return;
    a->look = 0.4f;
    frighten(g, p, a);
    if (a->doing == GU_P_STANDS && a->here) {
        int me = (int)(a - g->people->all);
        float away = flat(a->body.pos, p->body.pos);
        if (away < 400 && (g->graffiti->spraying || g->graffiti->free.on) && a->chat < 0) { float c = gu_logic_chance(g); gu_logic_say(g, me, c < 0.4f ? "FSE" : c < 0.8f ? "THT" : "VCM"); a->chat = 5; }
        else if (away < 40 && hypotf(p->body.speed[0], p->body.speed[2]) > 120 && a->chat < 0) { gu_logic_say(g, me, "PHR"); a->chat = 6; }
        else if (away < 130 && a->chat < 0) { gu_logic_say(g, me, "TTP"); a->chat = 15; }
    }
    if (a->doing == GU_P_FIGHTS && (a->cool -= 0.4f) < 0) calm(g, a);
}

static void step_person(GuLogic *g, GuPlayer *p, int me, float dt)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[me];
    float way[3], wish[3] = { 0 };
    if (a->scenery) { animate(a, dt, way); step_scenery(g, a, dt); set_matrix(a); return; }
    animate(a, dt, way);
    if (a->doing >= GU_P_REELS && dt > 0) {     // thrown about as the animation says
        for (int k = 0; k < 3; k += 2) wish[k] = clamp(way[k] / dt, -400, 400);
        if (wish[0] != 0 || wish[2] != 0 || !a->body.ground) { go(g, a, wish, dt); a->waitGround = 0; } else stand_still(g, a, dt);
    }
    a->time += a->doing >= GU_P_REELS ? dt : 0;
    if (a->doing >= GU_P_REELS) lets_go(a);
    if (a->climbs > 1 && a->doing < GU_P_ATTACKS) { step_climb(g, a, dt); a->doing = a->foe == GU_NOBODY ? GU_P_STANDS : GU_P_FIGHTS; set_matrix(a); if ((a->climbs == 2 || a->climbs == 4) && fabsf(a->rise) > 1) a->matrix[10] -= a->rise * a->frame / (float)(a->skin->bank->all[a->anim].anim.frames - 1); return; }
    switch (a->doing) {
    case GU_P_STANDS:
        if (a->climbs && (a->climbs > 1 || (a->foe == GU_NOBODY && a->order >= 0))) { step_climb(g, a, dt); break; }
        a->climbs = 0;
        if (a->foe != GU_NOBODY) { step_fight(g, p, me, dt); break; }
        if (a->sequence >= 0) step_sequence(g, a, dt);
        else if (a->order >= 0) step_order(g, p, a, dt);
        else if (a->follows && a->side == GU_SIDE_TRANE && flat(a->body.pos, p->body.pos) > (a->hit ? 110 : 200)) { a->hit = true; walk_to(g, a, p->body.pos, flat(a->body.pos, p->body.pos) > 250 ? fmaxf(a->speeds[GU_PM_RUN], 150) : 80, dt); }
        else { a->hit = false; move_by(a, GU_PM_IDLE, 0); stand_still(g, a, dt); }
        if ((a->chat -= dt) < 0 && !is_civil(a)) { a->chat = 3 + 5 * gu_logic_chance(g); if (a->foe == GU_NOBODY && a->side == GU_SIDE_THEM && alive(a) && flat(a->body.pos, p->body.pos) < 800) { if (is_dog(a)) { if (gu_logic_chance(g) < 0.3f) barks(g, a); } else gu_logic_say(g, (int)(a - g->people->all), "AMB"); } }
        if (alive(a) && a->here && a->sequence < 0 && !(a->order >= 0 && g->things[a->order].kind == GU_T_GOTO)) look_around(g, p, me, dt);
        break;
    case GU_P_FIGHTS:  step_fight(g, p, me, dt); break;
    case GU_P_ATTACKS: step_attack(g, p, me, way, dt); break;
    case GU_P_HELD:    step_held(g, p, me, way, dt); break;
    case GU_P_REELS:   if (a->ended) a->doing = a->foe == GU_NOBODY ? GU_P_STANDS : GU_P_FIGHTS; break;
    case GU_P_FALLS:
        if (a->flung) for (int i = 0; i < w->count; i++) {          // thrown at the others
            const GuPerson *b = &w->all[i];
            if (i != me && alive(b) && !b->scenery && b->civil < 0 && b->side == GU_SIDE_THEM && b->doing < GU_P_FALLS && flat(a->body.pos, b->body.pos) < 48 && fabsf(a->body.pos[1] - b->body.pos[1]) < 60) hit_person(g, i, &FLUNG, a->body.pos, GU_TRANE);
        }
        if (a->ended && a->backwards) { a->turn = AROUND(a->turn + 3.1415927f); a->backwards = false; a->pose.changed = true; }
        if (a->ended) { a->flung = false; a->doing = GU_P_LIES; a->time = 0; gu_logic_noise(g, "body_fall_cement_1", a->body.pos, 0.7f); } break;
    case GU_P_LIES:    if (a->ended && a->time > 1.2f) { a->doing = GU_P_RISES; a->scene = true; play_scene(a, a->hit ? "r_onbacktostand" : "r_onfronttostand", 1); } break;
    case GU_P_RISES:   if (a->ended) a->doing = a->foe == GU_NOBODY ? GU_P_STANDS : GU_P_FIGHTS; break;
    case GU_P_DIES:
        if (!a->ended) break;
        a->doing = GU_P_DEAD;
        a->time = 0;
        gu_logic_send_all(g, g->things[a->thing].after, a->thing, false);
        break;
    case GU_P_DEAD:
        if (a->time < BODY_STAYS) break;
        a->here = false;
        a->gone = true;
        if (!g->now[a->thing].count) gu_logic_kill(g, a->thing);        // count: he is one that a manager may send again
        break;
    }
    if (a->body.pos[1] < g->level->collide->lowest - 300 && alive(a)) { dies(g, a, true); a->ended = true; }
    set_matrix(a);
    if (a->climbs == 2 && a->rise > 1 && a->doing == GU_P_STANDS) a->matrix[10] -= a->rise * a->frame / (float)(a->skin->bank->all[a->anim].anim.frames - 1);       // it goes up by itself
}

// ---- Trane ----

#include "gu_grab.h"

int gu_people_tool(const GuLogic *g)
{
    const GuFreeform *f = &g->graffiti->free;
    if (g->people->grab == GU_GRAB_KNOCKS || g->graffiti->at >= 0) return 0;
    if (!f->on) return -1;
    // The game's marker tags are made with a marker pen (the shoe-polish mop is its best one), etching with a pen on glass.
    // Stickers and posters: the picture itself, held up to the wall
    return f->kind == GU_FREE_AEROSOL || f->kind == GU_FREE_STENCIL ? 0 : f->kind == GU_FREE_MARKER || f->kind == GU_FREE_ETCHING ? 2 : 3;
}

static int attack_called(const char *name) { return gu_fight_find(GU_FIGHT_TRANE, name); }

// What follows what, by the button: the game's hints describe it, the table has the moves
static const GuAttack *move_of(int n)
{
    int count;
    return n >= GU_GEAR_MOVES ? gu_gear_attack(n) : &gu_fight_attacks(GU_FIGHT_TRANE, &count)[n];
}

static const char *combo(const char *now, int button, bool held)
{
    static const struct { const char *from, *punch, *kick, *heldPunch, *heldKick; } NEXT[] = {
        { "JabR", "HookL", "SideKickR", 0, 0 }, { "CrossR", "HookL", "SideKickR", 0, 0 }, { "SnapKickL", "HookL", "SideKickR", 0, 0 },
        { "HookL", "UppercutR", "KickEnder", "Power_SideAxeHandle", "Power_SpinKickL" }, { "SideKickR", "UppercutR", "KickEnder", "Power_UppercutR", "Power_FrontRoundhouseR" },
        { "BackKickR", "HookL", "SideKickR", 0, 0 }, { "BackBackhandR", "HookL", "SideKickR", 0, 0 }, { "GroundPunchR", "GroundPunchL", "GroundKickL", 0, 0 }, { "GroundPunchL", "GroundPunchR_2", "GroundKickL", 0, 0 },
        { "DogSlap", "DogCrossR", "SnapKickL", 0, 0 }, { "DogCrossR", "DogSlap", "SnapKickL", 0, 0 },
    };
    for (size_t i = 0; i < sizeof(NEXT) / sizeof(NEXT[0]); i++)
        if (!strcmp(NEXT[i].from, now)) return button == 1 ? (held && NEXT[i].heldPunch ? NEXT[i].heldPunch : NEXT[i].punch) : held && NEXT[i].heldKick ? NEXT[i].heldKick : NEXT[i].kick;
    return NULL;
}

static int nearest_foe(const GuLogic *g, const GuPlayer *p, const GuUse *u, float most)
{
    const GuPeople *w = g->people;
    float best = most, push = hypotf(u->push[0], u->push[2]);
    int found = GU_NOBODY;
    for (int i = 0; i < w->count; i++) {
        const GuPerson *a = &w->all[i];
        if (!alive(a) || a->scenery || a->civil >= 0 || a->side == GU_SIDE_TRANE || fabsf(a->body.pos[1] - p->body.pos[1]) > 70) continue;
        float d = flat(a->body.pos, p->body.pos), to[2] = { a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2] };
        if (d > most) continue;
        if (push > 0.4f && d > 1) d -= 50 * (to[0] * u->push[0] + to[1] * u->push[2]) / (d * push);       // who he is pushed towards comes first
        if (a->doing == GU_P_FALLS || a->doing == GU_P_LIES) d += 60;
        if (a->foe == GU_NOBODY) d += 40;
        if (d < best) { best = d; found = i; }
    }
    return found;
}

static void player_attack(GuLogic *g, GuPlayer *p, int n, int button)
{
    GuPeople *w = g->people;
    const GuAttack *t = n < 0 ? NULL : move_of(n);
    if (n < 0 || !gu_player_act(p, &w->trane, gu_bank_find(&w->bank, t->anim), t->rate)) { w->attack = -1; gu_player_stop(p, w->moves); return; }
    w->attack = n;
    w->hit = false;
    w->want = 0;
    w->button = button;
    gu_logic_say(g, GU_TRANE, t->level >= 4 ? "ESP" : t->limbs & (GU_LEFT_FOOT | GU_RIGHT_FOOT) ? "EKK" : "EPH");
    gu_logic_noise(g, t->level >= 4 ? "heavy_whoosh" : t->limbs & (GU_LEFT_FOOT | GU_RIGHT_FOOT) ? "kick_swish" : "punch_swish", p->body.pos, 0.7f);
}

static void step_player(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    GuPeople *w = g->people;
    w->safe -= dt;
    w->time += dt;
    if (w->did != (int)p->doing + 1) { if (p->doing == GU_HANGING && w->did) gu_logic_say(g, GU_TRANE, "EHG"); w->did = (int)p->doing + 1; }
    if (!p->body.ground) {
        if (w->fell == 0 && p->body.speed[1] > 100 && p->doing == GU_ON_FOOT) gu_logic_say(g, GU_TRANE, "EJP");
        if (w->fell < 900 && -p->body.speed[1] >= 900) gu_logic_say(g, GU_TRANE, "EFL");
        w->fell = fmaxf(-p->body.speed[1], 1);
    } else if (w->fell > 0) { if (w->fell > 420) gu_logic_say(g, GU_TRANE, w->fell > 620 ? "EBH" : "EBL"); w->fell = 0; }
    bool ours = w->down || w->attack >= 0 || w->evading;        // the animation is one of this file's
    if (ours && p->doing != GU_ACTING && w->down != 5) { w->down = 0; w->attack = -1; w->evading = ours = false; }
    w->foe = nearest_foe(g, p, u, 300);
    const GuPerson *a = w->foe >= 0 ? &w->all[w->foe] : NULL;
    float away = a ? flat(a->body.pos, p->body.pos) : 1e9f, toward = a ? turn_of(a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2]) : p->turn, way = AROUND(toward - p->turn);
    bool fight = a && a->foe != GU_NOBODY;      // before that he sneaks
    w->guarding = u->guard && fight && away < 260 && (p->doing == GU_ON_FOOT || p->doing == GU_ACTING) && p->body.ground;
    if (w->down) {
        p->steered = false;
        if (!p->ended && p->doing == GU_ACTING) return;
        if (w->down == 2) { if (w->flat) { w->flat = false; w->front = on_his_back(w, p); } w->down = 3; w->time = 0; gu_logic_noise(g, "body_fall_cement_2", p->body.pos, 0.8f); return; }
        if (w->down == 3) { if (w->time > (u->punch || u->kick ? 0.2f : 0.7f)) trane_goes_on(w, p, gu_bank_find(&w->bank, w->front ? "r_onbacktostand" : "r_onfronttostand")), player_does(g, p, w->front ? "r_onbacktostand" : "r_onfronttostand", 1.3f, 4); return; }
        w->safe = w->down == 4 ? 0.8f : 0.25f;
        w->down = 0;
        settle_trane(w, p);
        gu_player_stop(p, w->moves);
        return;
    }
    if (step_grab(g, p, u, dt)) return;
    if (u->punch) { w->want = 1; w->pressed = 0; }
    if (u->kick) { w->want = 2; w->pressed = 0; }
    w->pressed += dt;
    if (w->evading) {
        if (p->ended) { w->evading = false; gu_player_stop(p, w->moves); }
        else if (!(w->want && p->frame > 14)) return;
        w->evading = false;
    }
    if (w->attack >= 0) {
        const GuAttack *t = move_of(w->attack);
        bool throws = gu_gear_throws(w->attack);
        float from, to, last = (float)(w->bank.all[p->act].anim.frames - 1);
        hits_at(t, last, &from, &to);
        bool behind = w->attack < GU_GEAR_MOVES && !strncmp(t->name, "Back", 4);
        float look = behind ? AROUND(toward + 3.1415927f) : toward;
        p->steered = false;
        if (throws) {                           // at whom he faces. With the stick: whichever way that is
            int at = nearest_foe(g, p, u, 700);
            const GuPerson *b = at < 0 ? NULL : &w->all[at];
            float to_ = b ? turn_of(b->body.pos[0] - p->body.pos[0], b->body.pos[2] - p->body.pos[2]) : p->turn;
            if (b && fabsf(AROUND(to_ - p->turn)) > 1.1f) b = NULL;
            if (p->frame < from) {
                if (b) turn_to(&p->turn, to_, dt * 10);
                else if (hypotf(u->push[0], u->push[2]) > 0.4f) turn_to(&p->turn, turn_of(u->push[0], u->push[2]), dt * 6);
            } else if (!w->hit) { w->hit = true; gu_gear_release(g, p, b ? at : -1); }
        } else if (a && away < t->far_ + 60 && p->frame < from) {      // the same as everyone: a little closer, and round to him
            float left = (from - p->frame) / (GU_ANIM_FPS * t->rate), speed = clamp((away - t->reach) / fmaxf(left, 0.05f), -60, 320);
            turn_to(&p->turn, look, dt * 12);
            p->steered = true;
            p->drive[0] = -sinf(toward) * speed;
            p->drive[2] = cosf(toward) * speed;
        }
        if (!w->hit && !throws && p->frame >= from) {
            bool any = false;
            for (int i = 0; i < w->count; i++) {                // all who are in the way
                GuPerson *b = &w->all[i];
                bool lies = b->doing == GU_P_FALLS || b->doing == GU_P_LIES;
                if (!alive(b) || b->scenery || b->civil >= 0 || b->side == GU_SIDE_TRANE || lies != (t->at == GU_AT_LYING)) continue;
                if (!near_enough(p->body.pos, behind ? p->turn + 3.1415927f : p->turn, b->body.pos, (float)t->reach + 28)) continue;
                hit_person(g, i, t, p->body.pos, GU_TRANE);
                any = true;
            }
            if (any || p->frame > to + 2) w->hit = true;
            if (any && w->attack >= GU_GEAR_MOVES) gu_gear_struck(g, p);
        }
        int after = t->after ? t->after : (int)last;
        if (w->want && w->pressed < 0.9f && p->frame >= after) {
            bool held = w->pressed > 0.22f && (w->want == 1 ? u->punches : u->kicks);
            int more = w->attack >= GU_GEAR_MOVES ? gu_gear_next(g, w->attack, w->want) : -1;
            if (more >= 0) { player_attack(g, p, more, w->want); return; }
            const char *next = w->attack >= GU_GEAR_MOVES ? NULL : combo(t->name, w->want, held);
            if (next) { player_attack(g, p, attack_called(next), w->want); return; }
        }
        if (p->ended || (p->frame > to + 12 && !w->want && hypotf(u->push[0], u->push[2]) > 0.5f)) { w->attack = -1; p->steered = false; gu_player_stop(p, w->moves); }
        else return;
    }
    if (p->doing != GU_ON_FOOT || !p->body.ground) { w->want = 0; return; }
    if (p->body.height < GU_TRANE_HEIGHT) {     // ducking: is there room to get up?
        float up[3] = { 0, GU_TRANE_HEIGHT - p->body.height, 0 };
        GuHit h;
        if (w->want) gu_collide_trace(g->level->collide, p->body.pos, up, GU_TRANE_RADIUS - 1, p->body.height, &h);
        if (w->want && h.part < 1) { w->want = 0; return; }
    }
    if (w->want && w->pressed < 0.4f && g->gear->held >= 0) {       // with what he has in his hand
        bool held = w->want == 2 && u->kicks;
        if (held && w->pressed < 0.25f && !gu_gear_heavy(g)) return;        // a short press hits, a long one throws
        int n = gu_gear_begin(g, w->want, held);
        if (n >= 0) { player_attack(g, p, n, w->want); return; }
    }
    if (w->want && w->pressed < 0.4f) {
        bool lies = a && (a->doing == GU_P_FALLS || a->doing == GU_P_LIES), dog = a && !strcmp(kind_of(a)->name, "IDog"), back = a && fabsf(way) > 2.2f && away < 95;
        int b = w->want;
        const char *name = lies && away < 120 ? (b == 1 ? "GroundPunchR" : "GroundKickL") : dog && b == 1 ? (away < 90 ? "DogSlap" : "DogCrossR") : back ? (b == 1 ? "BackBackhandR" : "BackKickR")
                         : b == 1 ? (a && away > 75 && away < 200 ? "CrossR" : "JabR") : "SnapKickL";
        player_attack(g, p, attack_called(name), b);
        return;
    }
    if (u->use && !g->prompt && !g->bag && p->body.height > GU_TRANE_HEIGHT - 5 && hypotf(u->push[0], u->push[2]) > 0.4f) {
        float d = AROUND(turn_of(u->push[0], u->push[2]) - p->turn);
        if (!w->guarding) { p->turn += d; d = 0; }              // a roll, whichever way he runs
        const char *name = fabsf(d) < 0.8f ? "dip_lungef" : fabsf(d) > 2.3f ? "dip_dodgeb" : d > 0 ? "tr_dodgel" : "tr_dodger";
        if (gu_player_act(p, &w->trane, gu_bank_find(&w->bank, name), 1.1f)) { w->evading = true; w->safe = 0.4f; w->want = 0; }
    }
}

void gu_people_test_grab(GuLogic *g, int i) { begin_attack(g, &g->people->all[i], GRABS); }

const char *gu_people_test_special(GuLogic *g, int i, int n)
{
    GuPerson *a = &g->people->all[i];
    if (n >= SPECIAL_COUNT) return NULL;
    if (SPECIALS[n].fight != kind_of(a)->fight) return "";
    if (!knows(g->people, a, &SPECIALS[n])) return "?";
    begin_attack(g, a, MOVE_SPECIALS + n);
    return SPECIALS[n].begins.anim;
}

void gu_people_control(const GuLogic *g, GuControl *in)
{
    const GuPeople *w = g->people;
    if (g->graffiti->free.on || g->bag) { memset(in->push, 0, 12); in->up = 0; in->jump = in->drop = false; }        // the stick moves the tag
    if (gu_gear_heavy(g)) in->jump = in->crouch = false;
    if (w->chord > 0) in->jump = false;
    if (w->jumpLate) in->jump = true;
    if (w->grab) in->jump = false;
    if (!w->guarding || w->foe < 0) return;
    in->guard = true;
    in->crouch = in->jump = false;
    memcpy(in->face, w->all[w->foe].body.pos, 12);
}

bool gu_people_struck(GuLogic *g, const float *at, float size, const GuAttack *t, const float *from)
{
    GuPeople *w = g->people;
    for (int i = 0; i < w->count; i++) {
        const GuPerson *b = &w->all[i];
        if (!alive(b) || b->scenery || b->civil >= 0 || b->side == GU_SIDE_TRANE || b->doing == GU_P_FALLS || b->doing == GU_P_LIES) continue;
        if (flat(b->body.pos, at) > size || at[1] < b->body.pos[1] - 4 || at[1] > b->body.pos[1] + b->body.height + 6) continue;
        hit_person(g, i, t, from, GU_TRANE);
        return true;
    }
    return false;
}

// ---- what the level does with them ----

void gu_people_come(GuLogic *g, int thing)
{
    int i = gu_people_of(g, thing);
    if (i < 0 || g->people->all[i].here || g->people->all[i].gone || g->now[thing].dead) return;
    GuPerson *a = &g->people->all[i];
    appear(g, a, a->start);
    if (a->scenery) {
        if (a->node >= 0) { float m[12]; gu_logic_place(g, a->node, m); put_at(g, a, m); }
        return;
    }
    if (a->node >= 0) begin_order(a, a->node);
    for (int k = 0; k < g->count && a->order < 0; k++) {
        const GuThing *t = &g->things[k];
        if ((t->kind == GU_T_GUARD || t->kind == GU_T_PAINTER) && t->target == thing && t->enabled && gu_logic_there(g, k)) begin_order(a, k);
    }
}

void gu_people_call(GuLogic *g, int thing)
{
    const GuThing *t = &g->things[thing];
    if (g->now[thing].done) return;
    g->now[thing].done = true;
    gu_logic_send_all(g, t->after, thing, false);
    for (int k = 0; k + 1 < t->objects.count; k += 2) {
        uint32_t who = g->ids[t->objects.first + k], where = g->ids[t->objects.first + k + 1];
        int i = who == GU_NOTHING ? -1 : gu_people_of(g, (int)who);
        if (i < 0 || g->now[who].dead) continue;
        GuPerson *a = &g->people->all[i];
        bool came = !a->here;
        if (g->now[who].ghost) gu_logic_ghost(g, (int)who, false);
        if (!a->here) gu_people_come(g, (int)who);
        if (!alive(a)) continue;
        if (came && where != GU_NOTHING) { float m[12]; gu_logic_place(g, (int)where, m); put_at(g, a, m); }
        set_foe(g, i, GU_TRANE);
        a->told = true;
    }
}

void gu_people_set_on(GuLogic *g, int thing)
{
    const GuThing *t = &g->things[thing];
    GuPeople *w = g->people;
    for (int i = 0; i < w->count; i++) {        // one, or everyone of a group
        GuPerson *a = &w->all[i];
        if (a->civil >= 0 || !(a->thing == t->target || (t->target < 0 && t->unit && g->things[a->thing].unit == t->unit))) continue;
        if (g->now[a->thing].ghost) gu_logic_ghost(g, a->thing, false);
        if (!a->here) gu_people_come(g, a->thing);
        if (!alive(a)) continue;
        int who = t->foe < 0 ? GU_TRANE : gu_people_of(g, t->foe);
        if (who == -1) who = GU_TRANE;
        a->order = a->sequence = -1;
        set_foe(g, i, who);
        a->told = true;
        if (who >= 0 && w->all[who].foe == GU_NOBODY) set_foe(g, who, i);
    }
}

void gu_people_spawn(GuLogic *g, int thing)     // a character manager sends people, as long as it has some left
{
    const GuThing *t = &g->things[thing];
    GuThingNow *n = &g->now[thing];
    GuPeople *w = g->people;
    int now = 0, most = t->count > 0 ? t->count : t->objects.count;
    if (!n->running) return;
    for (int k = 0; k < t->objects.count; k++) {
        uint32_t o = g->ids[t->objects.first + k];
        int i = o == GU_NOTHING ? -1 : gu_people_of(g, (int)o);
        if (i >= 0 && alive(&w->all[i])) now++;
    }
    if (n->count >= most && !now) { n->running = false; gu_logic_send_all(g, t->skipped, thing, false); return; }
    for (int k = 0; k < t->objects.count && n->count < most && now < (t->amount > 0 ? (int)t->amount : 1); k++) {
        uint32_t o = g->ids[t->objects.first + (n->count + k) % t->objects.count];
        int i = o == GU_NOTHING ? -1 : gu_people_of(g, (int)o);
        if (i < 0 || w->all[i].here || w->all[i].model < 0) continue;
        GuPerson *a = &w->all[i];
        float m[12];
        memcpy(m, a->start, 48);
        if (t->spots.count) {
            const GuMoveKey *q = &g->keys[t->spots.first + n->count % t->spots.count];
            float turned[12] = { cosf(q->time), 0, sinf(q->time), 0, 1, 0, -sinf(q->time), 0, cosf(q->time), q->v[0], q->v[1], q->v[2] };
            memcpy(m, turned, 48);
        }
        g->now[o].dead = g->now[o].ghost = false;
        g->now[o].count = 1;
        appear(g, a, m);
        set_foe(g, i, GU_TRANE);
        a->told = true;
        n->count++;
        now++;
    }
    if (!now && n->count < most) n->count++;    // none of them can be shown: do not wait for ever
}

void gu_people_civil(GuLogic *g, int thing)
{
    const GuThing *t = &g->things[thing];
    for (int k = t->spots.first; k < t->spots.first + t->spots.count; k++)
        for (int i = 0; i < g->people->count; i++) {
            GuPerson *a = &g->people->all[i];
            if (a->civil != (int)g->keys[k].v[0] || a->model < 0) continue;
            if (t->toggles && !a->here) { appear(g, a, a->start); calm(g, a); }
            else if (!t->toggles) a->here = false;
        }
}

bool gu_people_in(const GuLogic *g, int thing)
{
    for (int i = 0; i < g->people->count; i++) {
        const GuPerson *a = &g->people->all[i];
        if (alive(a) && !a->scenery && a->civil < 0 && gu_logic_near(g, thing, a->body.pos, GU_TRANE_HEIGHT)) return true;
    }
    return false;
}

void gu_people_put(GuLogic *g, int thing, const float *matrix)
{
    int i = gu_people_of(g, thing);
    if (i >= 0 && g->people->all[i].here) put_at(g, &g->people->all[i], matrix);
}

void gu_people_start(GuLogic *g)
{
    GuPeople *w = g->people;
    w->attack = w->finding = -1;
    w->foe = GU_NOBODY;
    w->down = w->want = w->trailCount = w->trailAt = w->beaten = 0;
    w->safe = w->time = w->pressed = 0;
    w->hit = w->evading = w->guarding = w->jumped = w->jumpLate = false;
    w->grab = GU_GRAB_NONE;
    w->turned = 0;
    w->flat = false;
    w->owed = w->fell = 0;
    w->did = 0;
    w->chord = 0;
    for (int i = 0; i < w->count; i++) {
        GuPerson *a = &w->all[i];
        a->here = a->gone = false;
        if (a->scenery) a->node = a->firstNode;
        if (a->civil < 0 || a->hidden || a->model < 0) continue;
        appear(g, a, a->start);
        calm(g, a);
        a->frame = gu_logic_chance(g) * 60;     // not all in step
    }
}

void gu_people_step(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    GuPeople *w = g->people;
    w->seconds += dt;
    for (int i = 0; i < w->count; i++) {        // who has come, who has been taken away
        GuPerson *a = &w->all[i];
        if (a->civil >= 0 || a->model < 0) continue;
        bool there = gu_logic_there(g, a->thing);
        if (there && !a->here && !a->gone) gu_people_come(g, a->thing);
        if (!there && a->here) a->here = false;
    }
    const float *last = w->trail[(w->trailAt + 63) % 64];
    if (p->body.ground && (!w->trailCount || flat(last, p->body.pos) > 40 || fabsf(last[1] - p->body.pos[1]) > 30)) {
        memcpy(w->trail[w->trailAt], p->body.pos, 12);
        w->trailAt = (w->trailAt + 1) % 64;
        if (w->trailCount < 64) w->trailCount++;
    }
    find_way(g);
    step_player(g, p, u, dt);
    for (int i = 0; i < w->count; i++) {
        GuPerson *a = &w->all[i];
        if (!a->here) continue;
        if (a->civil >= 0) step_civil(g, p, a, dt); else step_person(g, p, i, dt);
    }
    if (!g->prompt && !w->grab && g->health > 0 && unaware(g, p) >= 0) g->prompt = "\\{COMMAND_JUMP} + \\{COMMAND_PUNCH}   Knock him out";
    if (p->doing == GU_ON_FOOT || p->doing == GU_ACTING)        // nobody stands where he stands
        for (int i = 0; i < w->count; i++) {
            GuPerson *a = &w->all[i];
            float d, push[3] = { 0 };
            GuHit h;
            if (!alive(a) || a->scenery || a->doing >= GU_P_FALLS || (d = flat(a->body.pos, p->body.pos)) > 28 || d < 0.01f || fabsf(a->body.pos[1] - p->body.pos[1]) > 70) continue;
            for (int k = 0; k < 3; k += 2) push[k] = (p->body.pos[k] - a->body.pos[k]) / d * (28 - d);
            gu_collide_trace(g->level->collide, p->body.pos, push, GU_TRANE_RADIUS, p->body.height, &h);
            for (int k = 0; k < 3; k += 2) { p->body.pos[k] += push[k] * h.part; p->root[k] = p->body.pos[k]; }
        }
}

bool gu_people_pose(GuPeople *w, int i, const GuMesh *mesh)
{
    GuPerson *a = &w->all[i];
    const GuAnimBinding *b = gu_skin_bind(a->skin, a->anim);
    if (!b) return false;
    const GuAnimBinding *grip = a->grip ? gu_skin_bind(a->skin, a->grip - 1) : NULL;
    a->pose.held = grip ? &w->bank.all[a->grip - 1].anim : NULL;
    a->pose.heldBind = grip;
    gu_pose(&a->pose, &w->bank.all[a->anim].anim, b, mesh, a->frame, a->matrix, w->seconds);
    return true;
}

float gu_people_health(const GuPerson *a) { return kind_of(a)->health; }

bool gu_people_called(const GuLogic *g, int person, const char *name)
{
    if (person < 0 || person >= g->people->count) return false;
    const GuPerson *a = &g->people->all[person];
    if (is_civil(a)) return false;
    return !strcmp(kind_of(a)->name + 1, name) || (a->choice && !strcmp(g->text + a->choice, name));
}
