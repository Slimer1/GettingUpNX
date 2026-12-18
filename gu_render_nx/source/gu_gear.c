// Things to pick up, hit with and throw. See gu_gear.h.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "gu_gear.h"
#include "gu_people.h"
#include "gu_graffiti.h"
#include "gu_logic_in.h"
#include "gu_particles.h"

#define REACH  52.0f            // how near he has to be. A guess
#define SPEED  500.0f           // of what is thrown, the game's
#define STAYS  15.0f            // "FadeAfterLaunch": after so long nobody counts as hit any more

typedef enum { BAT, DISC, BATTERY, BUCKET, SMALL, HEAVY, CUTTERS, BOOSTER } Use;

static const struct {
    const char *type;
    uint8_t use, hits;          // hits: before it breaks. 0 = never
    uint8_t more;               // damage on top of the move's
    float   far_, bounce, pull, spin;   // far_: as thrown at nobody. pull: how much heavier than everything else it falls
    const char *take, *hit, *drop, *breaks;     // sounds
} KINDS[] = {
    { "TwoByFour", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "wood", "2x4_drop", "break_2x4" },
    { "LeadPipe", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal", "open_drop_metal", "break_pipe" },
    { "GlassBat", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "glass_bat_impact", "drop_wood", "glass_bat_break" },
    { "Rebar", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal", "open_drop_metal", "break_pipe" },
    { "Shovel", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal", "open_drop_metal", "break_generic_metal" },
    { "PushBroom", BAT, 4, 0, 400, 0.25f, 1, 800, "2x4_pickup", "wood", "2x4_drop", "break_2x4" },
    { "Trophy1", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal_2", "thud_drop_metal", "break_generic_metal" },
    { "Trophy2", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal_2", "thud_drop_metal", "break_generic_metal" },
    { "Trophy3", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal_2", "thud_drop_metal", "break_generic_metal" },
    { "TrashCanLid", DISC, 4, 0, 400, 0.3f, 1.3f, 900, "trash_can_lid_pickup", "trash_can_lid_impact", "trash_can_lid_drop", "break_lid" },
    { "SawBlade", DISC, 4, 0, 400, 0.3f, 1.3f, 900, "trash_can_lid_pickup", "trash_can_lid_impact", "trash_can_lid_drop", "break_lid" },
    { "Cymbal", DISC, 4, 0, 400, 0.3f, 1.3f, 900, "cymbal_pickup", "cymbal_block", "cymbal_drop", "break_lid" },
    { "CarBattery", BATTERY, 4, 0, 400, 0.2f, 1, 300, "trash_can_pickup", "thud_metal", "car_battery_drop", "break_generic_metal" },
    { "PaintBucket", BUCKET, 2, 0, 400, 0.25f, 1, 800, "paint_bucket_pickup", "paint_can_impact", "paint_bucket_drop", "break_generic_metal" },
    { "TrashBag", BUCKET, 4, 0, 400, 0.1f, 1, 300, "trash_bag_pickup", "trash_bag_impact", "trash_bag_drop", "break_generic" },
    { "Basketball", SMALL, 0, 0, 400, 0.8f, 1.3f, 800, "basket_ball_pickup", "basket_ball_drop", "basket_ball_drop", "basket_ball_break" },
    { "Brick", SMALL, 2, 0, 600, 0.2f, 1.3f, 800, "2x4_pickup", "block_mid_1", "drop_wood", "break_generic" },
    { "Cinderblock", HEAVY, 1, 0, 200, 0.1f, 1, 300, "2x4_pickup", "block_mid_1", "drop_wood", "break_generic" },
    { "MilkCrate", HEAVY, 1, 0, 150, 0.1f, 1, 300, "2x4_pickup", "break_wall_2", "2x4_drop", "break_wood1" },
    { "WoodCrate", HEAVY, 1, 0, 150, 0.1f, 1, 300, "2x4_pickup", "wood", "2x4_drop", "break_wood2" },
    { "TV", HEAVY, 1, 0, 150, 0.1f, 1, 300, "trash_can_pickup", "fire_extinguisher_impact", "fire_extinguisher_drop", "break_window_1" },
    { "Microwave", HEAVY, 1, 0, 150, 0.1f, 1, 300, "trash_can_pickup", "fire_extinguisher_impact", "fire_extinguisher_drop", "break_generic_metal" },
    { "ACUnit", HEAVY, 1, 0, 100, 0.1f, 1, 300, "trash_can_pickup", "fire_extinguisher_impact", "fire_extinguisher_drop", "break_generic_metal" },
    { "TarBarrel", HEAVY, 2, 0, 200, 0.1f, 1, 300, "trash_can_pickup", "fire_extinguisher_impact", "trash_can_drop", "break_generic_metal" },
    { "FreewayBarrel", HEAVY, 1, 0, 200, 0.1f, 1, 300, "trash_can_pickup", "fire_extinguisher_impact", "trash_can_drop", "break_generic" },
    { "TrashCan", HEAVY, 4, 0, 200, 0.1f, 1, 300, "trash_can_pickup", "trash_can_impact", "trash_can_drop", "break_generic_metal" },
    { "Sink", HEAVY, 1, 0, 150, 0.1f, 1, 300, "trash_can_pickup", "fire_extinguisher_impact", "fire_extinguisher_drop", "break_dish" },
    { "10GalBucket", HEAVY, 1, 0, 200, 0.1f, 1, 300, "paint_bucket_pickup", "paint_can_impact", "paint_bucket_drop", "break_generic" },
    { "Wrench", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal", "open_drop_metal", "break_generic_metal" },         // only workers bring these
    { "Maglight", BAT, 4, 10, 400, 0.25f, 1, 800, "2x4_pickup", "thud_metal", "open_drop_metal", "break_generic_metal" },
    { "Squeegee", BAT, 4, 0, 400, 0.25f, 1, 800, "2x4_pickup", "wood", "2x4_drop", "break_2x4" },
    { "BoltCutter", CUTTERS, 0, 0, 0, 0, 1, 0, "meat_hook_pickup", NULL, NULL, NULL },
    { "BoosterCan", BOOSTER, 0, 0, 0, 0, 1, 0, "boostercan", NULL, NULL, NULL },
};

enum { SWING, SMASH, ENDER, DISC_STUN, DISC_DOWN, SPIN, UPPER, THROW_DISC, THROW_SMALL, THROW_HEAVY, HIT_BY, MOVES };
static const GuAttack MOVE[MOVES] = {           // throwing: from is when it leaves his hand
    [SWING]       = { "Swing", "tr_twohand_swing", 1.0f, 25, 30, GU_RIGHT_HAND, 3, 15, 0, 170, 72, 1, GU_AT_STANDING, 1, 32 },
    [SMASH]       = { "Smash", "tr_twohand_smash", 0.9f, 25, 29, GU_RIGHT_HAND, 3, 15, 0, 170, 72, 1, GU_AT_STANDING, 1, 32 },
    [ENDER]       = { "Knockdown", "tr_twohand_ender", 0.9f, 25, 35, GU_RIGHT_HAND, 4, 25, 0, 170, 72, 1, GU_AT_STANDING, 0, 0 },
    [DISC_STUN]   = { "Stun", "tr_disc_headsmashr", 0.9f, 24, 30, GU_RIGHT_HAND, 3, 25, 0, 150, 60, 1, GU_AT_STANDING, 1, 34 },
    [DISC_DOWN]   = { "Backhand", "tr_disc_backhandr", 1.0f, 28, 34, GU_RIGHT_HAND, 4, 50, 0, 150, 60, 1, GU_AT_STANDING, 0, 0 },
    [SPIN]        = { "Spin", "tr_carbat_spincrossr", 0.8f, 24, 28, GU_RIGHT_HAND, 4, 35, 0, 150, 60, 1, GU_AT_STANDING, 0, 0 },
    [UPPER]       = { "Upper", "tr_paintbucket_upperr", 0.9f, 20, 24, GU_RIGHT_HAND, 4, 30, 0, 150, 60, 1, GU_AT_STANDING, 0, 0 },
    [THROW_DISC]  = { "ThrowDisc", "tr_trashlid_throw", 1.2f, 39, 41, GU_RIGHT_HAND, 4, 25 },
    [THROW_SMALL] = { "ThrowSmall", "gab_throwr", 1.1f, 31, 33, GU_RIGHT_HAND, 3, 20 },
    [THROW_HEAVY] = { "ThrowHeavy", "tr_heft_toss", 1.2f, 41, 43, GU_RIGHT_HAND, 4, 50 },
    [HIT_BY]      = { "HitBy", NULL, 1, 0, 0, GU_RIGHT_HAND, 4, 25 },
};

static int kind_of(const GuLogic *g, int piece) { return g->things[g->gear->all[piece].thing].number; }
static int held_use(const GuLogic *g) { return g->gear->held < 0 ? -1 : KINDS[kind_of(g, g->gear->held)].use; }
bool gu_gear_heavy(const GuLogic *g) { return held_use(g) == HEAVY; }

int gu_gear_kind(const char *type, size_t n)
{
    for (size_t i = 0; i < sizeof(KINDS) / sizeof(KINDS[0]); i++) if (strlen(KINDS[i].type) == n && !memcmp(KINDS[i].type, type, n)) return (int)i;
    return -1;
}

// ---- loading ----

const char *gu_gear_mesh(int kind)
{
    static const char *const MESH[][2] = {
        { "TwoByFour", "2x4\\2x4" }, { "LeadPipe", "leadpipe\\hef_leadpipe01" }, { "GlassBat", "glassbat\\glassbat01" }, { "Wrench", "wrench\\wrench01_s" }, { "Maglight", "maglight\\maglight" },
        { "Squeegee", "squeegee\\squeegee01" }, { "PushBroom", "pushbroom\\pushbroom01_s" }, { "CarBattery", "carbattery\\carbattery01" }, { "Basketball", "basketball\\basketball01" },
    };
    for (size_t i = 0; kind >= 0 && i < sizeof(MESH) / sizeof(MESH[0]); i++) if (!strcmp(MESH[i][0], KINDS[kind].type)) return MESH[i][1];
    return NULL;
}

void gu_gear_prepare(GuLogic *g)
{
    GuGear *a = g->gear;
    int n = 0;
    for (int i = 0; i < g->count; i++) n += g->things[i].kind == GU_T_GEAR;
    a->held = a->near_ = -1;
    a->all = calloc((size_t)n + 1, sizeof(GuGearPiece));
    if (!a->all) return;
    for (int i = 0; i < g->count; i++) {
        if (g->things[i].kind != GU_T_GEAR) continue;
        if (KINDS[g->things[i].number].use == CUTTERS) a->needsCutters = true;
        GuGearPiece *q = &a->all[a->count++];
        q->thing = i;
        q->owner = -1;
        for (int k = 0; k < g->people->count; k++) {
            const GuPerson *p = &g->people->all[k];
            if (p->gearThing == i) { q->owner = k; q->shown = p->shows; q->drops = p->drops; }
        }
    }
}

void gu_gear_free(GuGear *a) { free(a->all); a->all = NULL; a->count = 0; }

// ---- where they are ----

static void turned(const float *rest, float angle, const float *axis, float *out)       // rest, turned around an axis of the world
{
    float s = sinf(angle), c = cosf(angle);
    for (int i = 0; i < 3; i++) {
        const float *v = rest + 3 * i;
        float d = (v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2]) * (1 - c);
        out[3 * i] = v[0] * c + (axis[1] * v[2] - axis[2] * v[1]) * s + axis[0] * d;
        out[3 * i + 1] = v[1] * c + (axis[2] * v[0] - axis[0] * v[2]) * s + axis[1] * d;
        out[3 * i + 2] = v[2] * c + (axis[0] * v[1] - axis[1] * v[0]) * s + axis[2] * d;
    }
}

static void place(GuLogic *g, const GuGearPiece *q, const float *turn)
{
    int o = g->things[q->thing].object;
    if (o < 0) return;
    memcpy(g->objects[o].matrix, turn, 36);
    memcpy(g->objects[o].matrix + 9, q->at, 12);
}

static bool takes(const GuLogic *g, const GuGearPiece *q) { return q->state == GU_GEAR_LIES && gu_logic_there(g, q->thing) && g->things[q->thing].enabled; }

void gu_gear_start(GuLogic *g, int spot)
{
    GuGear *a = g->gear;
    a->held = a->near_ = -1;
    a->boosts = 0;
    a->away = a->busy = false;
    for (int i = 0; i < g->people->count; i++) g->people->all[i].holds = g->people->all[i].wants = -1;
    a->cutters = !a->needsCutters || spot > 0;                  // a checkpoint does not say whether he had them
    for (int i = 0; i < a->count; i++) {
        GuGearPiece *q = &a->all[i];
        const GuThing *t = &g->things[q->thing];
        float down[3] = { 0, -60, 0 }, from[3] = { t->matrix[9], t->matrix[10] + 8, t->matrix[11] };
        GuHit h;
        *q = (GuGearPiece){ .thing = q->thing, .hits = KINDS[t->number].hits, .by = -1, .owner = q->owner, .shown = q->shown, .drops = q->drops };
        memcpy(q->at, t->matrix + 9, 12);
        memcpy(q->rest, t->object >= 0 ? g->level->objects[t->object].matrix : t->matrix, 36);
        if (q->owner >= 0) { q->state = GU_GEAR_GONE; q->lift = 3; if (t->object >= 0) g->objects[t->object].seen = false; continue; }      // until he comes
        gu_collide_trace(g->level->collide, from, down, 1, 2, &h);
        q->lift = t->matrix[10] - (from[1] - 60 * h.part);
        if (h.solid < 0 || q->lift < 0 || q->lift > 30) q->lift = 3;
    }
}

// ---- picking up and putting down ----

int gu_gear_look(GuLogic *g, const GuPlayer *p)
{
    GuGear *a = g->gear;
    float best = REACH;
    int found = -1;
    for (int i = 0; i < a->count; i++) {
        const GuGearPiece *q = &a->all[i];
        if (!takes(g, q)) continue;
        const float *at = q->at;
        float d = hypotf(at[0] - p->body.pos[0], at[2] - p->body.pos[2]), up = at[1] - p->body.pos[1];
        if (up < -25 || up > 65) continue;
        float way = d > 1 ? (-sinf(p->turn) * (at[0] - p->body.pos[0]) + cosf(p->turn) * (at[2] - p->body.pos[2])) / d : 1;
        d -= 12 * way;                          // rather what he looks at
        if (d < best) { best = d; found = i; }
    }
    return a->near_ = found;
}

void gu_gear_act(GuLogic *g, GuPlayer *p, const char *anim, float rate)
{
    if (gu_player_act(p, &g->people->trane, gu_bank_find(&g->people->bank, anim), rate)) g->gear->busy = true;
}

static void falls(GuLogic *g, int i, const GuWalker *body, float turn)
{
    GuGearPiece *q = &g->gear->all[i];
    int o = g->things[q->thing].object;
    if (o >= 0) g->objects[o].seen = true;
    q->by = -1;
    q->state = GU_GEAR_FLIES;
    q->struck = true;                           // only falls
    q->time = 0;
    q->spin = 0;
    for (int k = 0; k < 3; k++) q->at[k] = body->pos[k];
    q->at[1] += body->height * 0.55f;
    q->speed[0] = -sinf(turn) * 40;
    q->speed[1] = 0;
    q->speed[2] = cosf(turn) * 40;
}

void gu_gear_drop(GuLogic *g, const GuPlayer *p)
{
    int i = g->gear->held;
    g->gear->held = -1;
    if (i >= 0) falls(g, i, &p->body, p->turn);
}

void gu_gear_take(GuLogic *g, GuPlayer *p, int i)
{
    GuGear *a = g->gear;
    GuGearPiece *q = &a->all[i];
    const GuThing *t = &g->things[q->thing];
    int use = KINDS[t->number].use;
    gu_logic_noise(g, KINDS[t->number].take, p->body.pos, 0.9f);
    gu_logic_say(g, GU_TRANE, "GOT");
    gu_logic_send_all(g, t->after, q->thing, false);
    if (use == CUTTERS || use == BOOSTER) {
        if (use == CUTTERS) a->cutters = true; else a->boosts++;
        q->state = GU_GEAR_GONE;
        gu_logic_kill(g, q->thing);
        return;
    }
    gu_gear_drop(g, p);
    a->held = i;
    q->state = GU_GEAR_HELD;
    if (use == HEAVY) gu_gear_act(g, p, "tr_heft_settle", 1.4f);
}

// ---- in a fight ----

const GuAttack *gu_gear_attack(int move) { return &MOVE[move - GU_GEAR_MOVES]; }
bool gu_gear_throws(int move) { return move >= GU_GEAR_MOVES + THROW_DISC && move <= GU_GEAR_MOVES + THROW_HEAVY; }

static int can(const GuLogic *g, int move, int otherwise)       // not every level has every animation
{
    if (gu_bank_find(&g->people->bank, MOVE[move].anim) >= 0) return GU_GEAR_MOVES + move;
    return otherwise >= 0 && gu_bank_find(&g->people->bank, MOVE[otherwise].anim) >= 0 ? GU_GEAR_MOVES + otherwise : -1;
}

int gu_gear_begin(const GuLogic *g, int button, bool held)
{
    int use = held_use(g);
    if (use < 0 || g->gear->away) return -1;
    if (use == HEAVY) return can(g, THROW_HEAVY, THROW_DISC);
    if (use == SMALL) return can(g, THROW_SMALL, THROW_DISC);
    if (button == 2 && held) return can(g, THROW_DISC, THROW_SMALL);
    switch (use) {
    case BAT: return button == 1 ? can(g, SWING, SMASH) : can(g, SMASH, SWING);
    case DISC: return button == 1 ? can(g, DISC_STUN, THROW_DISC) : can(g, DISC_DOWN, THROW_DISC);
    case BATTERY: return can(g, button == 1 ? SPIN : UPPER, button == 1 ? UPPER : SPIN);
    default: return can(g, UPPER, THROW_DISC);
    }
}

int gu_gear_next(const GuLogic *g, int move, int button)
{
    (void)button;
    if (g->gear->held < 0) return -1;
    switch (move - GU_GEAR_MOVES) {
    case SWING: return can(g, SMASH, -1);
    case SMASH: return can(g, ENDER, SWING);
    case DISC_STUN: return can(g, DISC_DOWN, -1);
    default: return -1;
    }
}

const char *gu_gear_block(const GuLogic *g)
{
    int use = held_use(g);
    return g->gear->away ? NULL : use == BAT ? "bl_2hand_high" : use == DISC ? "bl_disc_high" : NULL;
}

static void breaks(GuLogic *g, int i)
{
    GuGear *a = g->gear;
    GuGearPiece *q = &a->all[i];
    gu_logic_noise(g, KINDS[kind_of(g, i)].breaks, q->at, 1);
    gu_particles_burst("destruction_2x4", q->at, NULL, 1);
    if (a->held == i) a->held = -1;
    if (q->by >= 0) g->people->all[q->by].holds = -1;
    q->by = -1;
    q->state = GU_GEAR_GONE;
    gu_logic_kill(g, q->thing);
}

static void wears(GuLogic *g, int i) { if (g->gear->all[i].hits > 0 && --g->gear->all[i].hits <= 0) breaks(g, i); }

void gu_gear_struck(GuLogic *g, const GuPlayer *p)
{
    GuGear *a = g->gear;
    if (a->held < 0) return;
    memcpy(a->all[a->held].at, p->body.pos, 12);
    gu_logic_noise(g, KINDS[kind_of(g, a->held)].hit, p->body.pos, 1);
    wears(g, a->held);
}

void gu_gear_release(GuLogic *g, GuPlayer *p, int at)
{
    GuGear *a = g->gear;
    const float *to = at < 0 ? NULL : g->people->all[at].body.pos;
    if (a->held < 0) return;
    int kind = kind_of(g, a->held);
    GuGearPiece *q = &a->all[a->held];
    float ahead[3] = { -sinf(p->turn), 0, cosf(p->turn) }, from[3], far_ = KINDS[kind].far_, rise = -30;
    GuHit h;
    for (int k = 0; k < 3; k++) from[k] = p->body.pos[k];
    from[1] += p->body.height * 0.72f;
    if (to) {
        far_ = hypotf(to[0] - from[0], to[2] - from[2]);
        if (far_ > 5) { ahead[0] = (to[0] - from[0]) / far_; ahead[2] = (to[2] - from[2]) / far_; }
        rise = to[1] + 42 - from[1];            // at his chest
    }
    float out[3] = { ahead[0] * 22, 0, ahead[2] * 22 };         // not behind a wall he stands at
    gu_collide_trace(g->level->collide, from, out, 4, 6, &h);
    for (int k = 0; k < 3; k++) q->at[k] = from[k] + out[k] * h.part;
    float time = fmaxf(far_ - 22, 1) / SPEED, pull = GU_GRAVITY * KINDS[kind].pull;
    q->speed[0] = ahead[0] * SPEED;
    q->speed[2] = ahead[2] * SPEED;
    q->speed[1] = fminf(rise / time + pull * time / 2, 400);
    q->state = GU_GEAR_FLIES;
    q->struck = false;
    q->to = at;
    q->time = 0;
    q->spin = 0;
    a->held = -1;
    gu_logic_noise(g, "heavy_whoosh", p->body.pos, 0.8f);
}

// ---- every frame ----

static void fly(GuLogic *g, int i, float dt)
{
    GuGearPiece *q = &g->gear->all[i];
    int kind = kind_of(g, i);
    q->time += dt;
    for (float left = dt > 0.1f ? 0.1f : dt; left > 0; left -= 1 / 60.0f) {
        float t = left < 1 / 60.0f ? left : 1 / 60.0f, move[3];
        GuHit h;
        q->speed[1] -= GU_GRAVITY * KINDS[kind].pull * t;
        if (!q->struck && q->to >= 0 && q->time < 1.2f) {       // it follows him a little, as in the game
            const float *to = g->people->all[q->to].body.pos;
            float fast = hypotf(q->speed[0], q->speed[2]), x = to[0] - q->at[0], z = to[2] - q->at[2], l = hypotf(x, z) + 0.01f;
            if ((x * q->speed[0] + z * q->speed[2]) / l > 0.3f * fast) {
                float a = fminf(5 * t, 1), vx = q->speed[0] + (x / l * fast - q->speed[0]) * a, vz = q->speed[2] + (z / l * fast - q->speed[2]) * a, now = hypotf(vx, vz) + 0.01f;
                q->speed[0] = vx * fast / now;
                q->speed[2] = vz * fast / now;
            }
        }
        for (int k = 0; k < 3; k++) move[k] = q->speed[k] * t;
        gu_collide_trace(g->level->collide, q->at, move, 3, 4, &h);
        for (int k = 0; k < 3; k++) q->at[k] += move[k] * h.part;
        q->spin += KINDS[kind].spin * 0.017453292f * t * fminf(hypotf(q->speed[0], q->speed[2]) / SPEED, 1);
        if (!q->struck && q->time < STAYS) {
            GuAttack by = MOVE[HIT_BY];
            by.damage = KINDS[kind].use == HEAVY ? 50 : KINDS[kind].use == DISC ? 50 : KINDS[kind].use == SMALL ? 20 : 25;
            by.level = KINDS[kind].use == SMALL && !KINDS[kind].hits ? 3 : 4;
            float from[3] = { q->at[0] - q->speed[0] * 0.2f, q->at[1], q->at[2] - q->speed[2] * 0.2f };
            if (gu_people_struck(g, q->at, 26, &by, from)) {
                q->struck = true;
                gu_logic_noise(g, KINDS[kind].hit, q->at, 1);
                for (int k = 0; k < 3; k += 2) q->speed[k] *= -0.15f;
                q->speed[1] = 60;
                wears(g, i);
                if (q->state != GU_GEAR_FLIES) return;
            }
        }
        if (h.part >= 1) {
            if (q->at[1] < -20000) { q->state = GU_GEAR_GONE; gu_logic_kill(g, q->thing); return; }
            continue;
        }
        float into = q->speed[0] * h.normal[0] + q->speed[1] * h.normal[1] + q->speed[2] * h.normal[2], b = KINDS[kind].bounce;
        if (into > -1) into = -1;
        if (into < -90) {
            gu_logic_noise(g, KINDS[kind].drop, q->at, fminf(-into / 400, 1));
            if (h.solid >= 0 && !q->struck && into < -200) {
                int t2 = g->level->collide->solids[h.solid].thing;
                if (t2 >= 0 && g->things[t2].kind == GU_T_BREAKABLE) gu_logic_hurt(g, t2, 40);
                if (KINDS[kind].use == HEAVY) { breaks(g, i); return; }
            }
        }
        for (int k = 0; k < 3; k++) q->speed[k] = (q->speed[k] - into * h.normal[k]) * (0.45f + b / 2) - into * h.normal[k] * b;
        if (h.normal[1] > 0.6f && -into * b < 45) {             // it stays
            q->state = GU_GEAR_LIES;
            q->at[1] += q->lift - 1;
            float yaw[3] = { 0, 1, 0 }, m[9];
            turned(q->rest, q->spin, yaw, m);
            memcpy(q->rest, m, 36);
            place(g, q, q->rest);
            return;
        }
        if (q->time > STAYS) { q->state = GU_GEAR_GONE; gu_logic_kill(g, q->thing); return; }
    }
    float level = hypotf(q->speed[0], q->speed[2]), axis[3] = { 0, 1, 0 }, m[9];
    if (KINDS[kind].use != DISC && level > 60) { axis[0] = q->speed[2] / level; axis[1] = 0; axis[2] = -q->speed[0] / level; }
    turned(q->rest, q->spin, axis, m);
    place(g, q, m);
}

void gu_gear_step(GuLogic *g, GuPlayer *p, float dt)
{
    GuGear *a = g->gear;
    const GuPeople *w = g->people;
    for (int i = 0; i < a->count; i++) if (a->all[i].state == GU_GEAR_FLIES) fly(g, i, dt);
    bool paints = g->graffiti->free.on || g->graffiti->at >= 0;
    if (a->held >= 0 && ((p->doing != GU_ON_FOOT && p->doing != GU_ACTING) || w->down >= 2 || (paints && gu_gear_heavy(g)))) gu_gear_drop(g, p);
    a->away = paints;
    if (w->attack >= 0 || w->down || p->doing != GU_ACTING) a->busy = false;
    if (a->busy && p->ended) { a->busy = false; gu_player_stop(p, w->moves); }
    for (int i = 0; i < w->count; i++) {
        GuPerson *q = &w->all[i];
        int kind = q->holds < 0 ? -1 : KINDS[kind_of(g, q->holds)].use;
        q->grip = kind == BAT && q->doing != GU_P_ATTACKS && q->doing < GU_P_FALLS && q->climbs < 2 ? gu_bank_find(&w->bank, "l_tr_glassbat") + 1 : 0;
    }
    int use = held_use(g);
    const GuBank *b = &w->bank;
    const char *grip = use < 0 || a->away ? NULL : use == BAT ? "l_tr_glassbat" : use == DISC ? "l_tr_trashlid" : NULL;      // l_tr_paintbucket lifts it beside his head: only right before a blow
    p->grip = grip ? gu_bank_find(b, grip) + 1 : 0;
    p->carry = use == HEAVY ? gu_bank_find(b, "tr_heft_idle") + 1 : 0;
    p->carryMove = use == HEAVY ? gu_bank_find(b, "tr_heft_move") + 1 : 0;
}

// ---- the others ----

void gu_gear_arm(GuLogic *g, int who)
{
    GuGear *a = g->gear;
    GuPerson *p = &g->people->all[who];
    p->wants = -1;
    for (int i = 0; i < a->count; i++) {
        GuGearPiece *q = &a->all[i];
        if (q->owner != who || (q->state == GU_GEAR_HELD && q->by != who)) continue;
        g->now[q->thing].dead = false;          // one that comes again has a new one
        q->state = GU_GEAR_HELD;
        q->by = who;
        q->hits = KINDS[kind_of(g, i)].hits;
        p->holds = i;
    }
}

bool gu_gear_lies(const GuLogic *g, int i) { return takes(g, &g->gear->all[i]); }

int gu_gear_spot(const GuLogic *g, const float *at, float reach)
{
    const GuGear *a = g->gear;
    int found = -1;
    for (int i = 0; i < a->count; i++) {
        const GuGearPiece *q = &a->all[i];
        float d = hypotf(q->at[0] - at[0], q->at[2] - at[2]);
        if (d > reach || fabsf(q->at[1] - at[1]) > 25 || !takes(g, q) || KINDS[kind_of(g, i)].use != BAT) continue;
        reach = d;
        found = i;
    }
    return found;
}

void gu_gear_grab(GuLogic *g, int who, int i)
{
    GuGearPiece *q = &g->gear->all[i];
    gu_logic_noise(g, KINDS[kind_of(g, i)].take, q->at, 0.9f);
    q->state = GU_GEAR_HELD;
    q->by = who;
    q->shown = q->drops = true;
    g->people->all[who].holds = i;
}

void gu_gear_lose(GuLogic *g, int who, bool beaten)
{
    GuPerson *p = &g->people->all[who];
    int i = p->holds;
    p->wants = -1;
    if (i < 0 || (!beaten && (!g->gear->all[i].drops || !g->gear->all[i].shown))) return;
    p->holds = -1;
    if (g->gear->all[i].drops) { falls(g, i, &p->body, p->turn); return; }
    g->gear->all[i].state = GU_GEAR_GONE;
    g->gear->all[i].by = -1;
    gu_logic_kill(g, g->gear->all[i].thing);
}

int gu_gear_swing(GuLogic *g, int who, int after)
{
    const GuPerson *p = &g->people->all[who];
    if (p->holds < 0 || !g->gear->all[p->holds].shown) return -1;
    int use = KINDS[kind_of(g, p->holds)].use;
    if (use == BATTERY) return after < 0 ? can(g, SPIN, UPPER) : -1;
    if (use != BAT) return -1;
    if (after < 0) return gu_logic_chance(g) < 0.6f ? can(g, SWING, SMASH) : can(g, SMASH, SWING);
    return after == GU_GEAR_MOVES + SWING ? can(g, SMASH, -1) : after == GU_GEAR_MOVES + SMASH ? can(g, ENDER, -1) : -1;
}

void gu_gear_landed(GuLogic *g, int who)
{
    const GuPerson *p = &g->people->all[who];
    if (p->holds < 0) return;
    memcpy(g->gear->all[p->holds].at, p->body.pos, 12);
    gu_logic_noise(g, KINDS[kind_of(g, p->holds)].hit, p->body.pos, 1);
    wears(g, p->holds);
}

const char *gu_gear_guard(const GuLogic *g, int who)
{
    int i = g->people->all[who].holds;
    return i >= 0 && g->gear->all[i].shown && KINDS[kind_of(g, i)].use == BAT ? "bl_2hand_high" : NULL;
}

void gu_gear_hold(GuLogic *g, int piece, const float *hand)
{
    GuGear *a = g->gear;
    const GuGearPiece *q = &a->all[piece];
    int o = g->things[q->thing].object;
    if (o < 0) return;
    g->objects[o].seen = hand && (q->by >= 0 ? q->shown : !a->away);
    if (!hand) return;
    const float *r = g->level->objects[o].matrix;
    float size = sqrtf(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]);
    for (int k = 0; k < 9; k++) g->objects[o].matrix[k] = hand[k] * size;
    memcpy(g->objects[o].matrix + 9, hand + 9, 12);
}
