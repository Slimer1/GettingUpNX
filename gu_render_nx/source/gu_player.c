#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "gu_player.h"

// Measured from the game's animations
#define WALK        80.0f       // per second
#define RUN         173.0f
#define CREEP       116.0f
#define GUARDED     105.0f      // in a fight. A guess
#define SHIMMY      49.0f
#define SHIMMY_FREE 95.0f
#define HANG_LOW    128.0f      // how far his model's feet are below the ledge while hanging
#define GRAB_LOW    79.0f       // and when he catches it
#define HUG_BACK    10.0f       // how far his model's middle is from the wall while he hugs it
#define FACE        12.0f       // how far in front of his model's middle the wall is while hanging
#define HUG         52.0f       // sideways along a wall
// From the game's code. All but the last one are with twice the gravity
#define JUMP        300.0f      // this fast gets 59 units up
#define JUMP_RUN    315.0f      // 65
#define JUMP_FAR    215.0f      // and this fast ahead
#define HEAVY       2.0f
#define LEAP_UP     150.0f      // away from a ladder, a pole or a pipe
#define LEAP_AWAY   300.0f
#define LEDGE_UP    300.0f      // from a ledge
#define LEDGE_AWAY  250.0f
#define HUG_UP      350.0f      // from the wall he hugs
#define HUG_AWAY    225.0f
#define KICK_UP     250.0f      // off a wall, in the air
#define KICK_AWAY   200.0f
#define HUG_JUMP    225.0f      // straight up from a pipe, to the next one
// Guesses: these are somewhere in the game's code, and have not been found yet
#define SLIDE       130.0f      // down a ladder
#define REACH_LOW   62.0f       // a ledge this far above the feet can be caught in the air
#define REACH_HIGH  134.0f      // his hands are 129 above his feet while he hangs. Many ledges are 192 above a floor: so a jump gets him there
#define AGAIN       0.4f        // from the game, for ladders: this long after letting go he can hold on again
#define CARRY       95.0f       // with something heavy. A guess
#define FAST        300.0f      // not in the game at all: to get around while there is nothing else to do

static const struct { const char *name; bool once; } MOVES[GU_MOVES] = {
    { "tr_idle", false }, { "tr_walk", false }, { "tr_run", false }, { "tr_crouch_idle", false }, { "tr_crouch_walk", false }, { "tr_jump_inair", true }, { "tr_run_jump_inair", true }, { "tr_jump_land", true },
    { "tr_ledgegrab", true }, { "tr_ledgemount", true },
    { "tr_ledgeidle", false }, { "tr_ledge_left", false }, { "tr_ledge_right", false }, { "tr_ledge_climbup", true },
    { "tr_fledge_idle3", false }, { "tr_fledge_left", false }, { "tr_fledge_right", false }, { "tr_fledge_ledgeup", true },
    { "tr_ledge_mid", true }, { "tr_ledge_high", true }, { "tr_ledge_veryhigh", true },
    { "tr_ladderclimb_idle", false }, { "tr_ladderclimb_up", false }, { "tr_ladderclimb_down", false }, { "tr_ladderclimb_ontop", true },
    { "tr_upoleclimb_idle", false }, { "tr_upoleclimb_up", false }, { "tr_upoleclimb_down", false },
    { "tr_poleclimb_idle", false }, { "tr_poleclimb_up", false }, { "tr_poleclimb_down", false },
    { "tr_lhug_hangclimbup", true }, { "tr_lhug_climbup", true }, { "tr_lhug_idler", false }, { "tr_lhug_step_l", false }, { "tr_lhug_step_r", false }, { "tr_lhug_toledgehang", true }, { "tr_lhug_jumpup", true }, { "tr_lhug_jumpup_inair", true },
    { "tr_fledge_turnaround", true }, { "tr_fledge_turnidle", false }, { "tr_ladder_turnaround", true }, { "tr_ladder_turnidle", false }, { "tr_upole_turnaround", true }, { "tr_upole_turnidle", false },
    { "tr_pipe_turnaround", true }, { "tr_pipe_turnidle", false }, { "tr_lhug_turnaround", true }, { "tr_lhug_turnidle", false },
    { "tr_vault", true },
    { "tr_combat_idle", false }, { "tr_stalkf", false }, { "tr_stalkr", false },
};

static const float STILL[3] = { 0, 0, 0 };

static float dot(const float *a, const float *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static float clamp(float v, float low, float high) { return v < low ? low : v > high ? high : v; }
static void facing(float turn, float *out) { out[0] = -sinf(turn); out[1] = 0; out[2] = cosf(turn); }
static float turn_of(float x, float z) { return atan2f(-x, z); }

// ---- animations ----

static bool named(const char *record, const char *move)         // animation\trane\<move>.bnm
{
    const char *s = strrchr(record, '\\');
    size_t n = strlen(move);
    s = s ? s + 1 : record;
    for (size_t i = 0; i < n; i++) if (!s[i] || (s[i] | 32) != (move[i] | 32)) return false;
    return s[n] == '.' && (s[n + 1] | 32) == 'b';
}

static float hips_at(const GuMoves *m, int i, float frame, float *where)
{
    float out[GU_MAX_BONES][12], rest[3];                       // rest: where the bone is in the model
    const float *b = m->mesh->bones[1].matrix;
    for (int c = 0; c < 3; c++) rest[c] = -(b[9] * b[3 * c] + b[10] * b[3 * c + 1] + b[11] * b[3 * c + 2]);
    gu_anim_pose(&m->anim[i], &m->bind[i], m->mesh, frame, out, where);
    return rest[0] * out[1][1] + rest[1] * out[1][4] + rest[2] * out[1][7] + out[1][10];
}

bool gu_moves_load(GuMoves *m, const GuPakRecord *records, int count, GuMesh *mesh)
{
    const GuPakRecord *found[GU_MOVES] = { 0 };
    GuBoneNames names = { 0 };
    size_t size = 0, at = 0;
    memset(m, 0, sizeof(*m));
    if (!mesh || mesh->boneCount < 2 || mesh->boneCount > GU_MAX_BONES) return false;
    for (int r = 0; r < count; r++) {
        const char *s = records[r].name;
        if (!records[r].size) continue;
        if (!names.count && strstr(s, "bonename.txt")) gu_bone_names_load(records[r].data, records[r].size, &names);
        if (!strstr(s, "\\trane\\")) continue;
        for (int i = 0; i < GU_MOVES; i++)
            if (!found[i] && named(s, MOVES[i].name)) { found[i] = &records[r]; size += (records[r].size + 15) & ~(size_t)15; }
    }
    m->mesh = mesh;
    m->data = malloc(size + 1);
    for (int i = 0; m->data && names.count && i < GU_MOVES; i++) {
        if (!found[i]) continue;
        uint8_t *p = (uint8_t *)m->data + at;
        memcpy(p, found[i]->data, found[i]->size);
        at += (found[i]->size + 15) & ~(size_t)15;
        if (!gu_anim_parse(p, found[i]->size, &m->anim[i]) || !gu_anim_bind(&m->anim[i], &names, mesh, &m->bind[i])) { m->anim[i].frames = 0; continue; }
        float a[3], b[3];
        m->hips[i] = hips_at(m, i, 0, a);
        m->rise[i] = hips_at(m, i, (float)(m->anim[i].frames - 1), b) - m->hips[i];
        m->gone[i][0] = a[2];
        m->gone[i][1] = b[2];
    }
    gu_bone_names_free(&names);
    if (m->anim[GU_MOVE_IDLE].frames) return true;
    gu_moves_free(m);
    return false;
}

const char *gu_move_name(GuMove move) { return move < GU_MOVES ? MOVES[move].name : "-"; }

void gu_moves_free(GuMoves *m) { free(m->data); memset(m, 0, sizeof(*m)); }

static void set_move(GuPlayer *p, const GuMoves *m, GuMove move)
{
    if (p->move == move) return;
    p->move = move;
    p->frame = 0;
    p->rate = 1;
    p->ended = !m->anim[move].frames;           // not in this level: nothing to wait for
    p->pose.changed = true;
}

static void play(GuPlayer *p, const GuMoves *m, float seconds)
{
    float last = (float)(m->anim[p->move].frames - 1);
    if (last < 1) { p->frame = 0; p->ended = true; return; }
    p->frame += seconds * GU_ANIM_FPS * p->rate;
    if (p->frame < 0) p->frame = fmodf(p->frame, last) + last;
    if (p->frame < last) return;
    if (MOVES[p->move].once) { p->frame = last; p->ended = true; }
    else p->frame = fmodf(p->frame, last);
}

static float forward_at(const GuPlayer *p, const GuMoves *m)    // how far the animation has gone
{
    GuAnimKey k;
    if (!m->anim[p->move].frames || m->bind[p->move].origin < 0) return 0;
    gu_anim_sample(&m->anim[p->move], m->bind[p->move].origin, p->frame, &k);
    return k.pos[2];
}

// ---- ledges ----

bool gu_ledges_find(const GuCollide *c, GuLedges *out)
{
    int room = 0;
    memset(out, 0, sizeof(*out));
    for (int i = 0; i < c->solidCount; i++)
        for (int f = 0; f < c->solids[i].faceCount && !(c->solids[i].lets & GU_LETS_PLAYER); f++) {
            const GuPlane *q = &c->planes[c->solids[i].firstPlane + f];
            float p[32][3], high = -1e9f;
            int n, best = -1;
            if (!(q->surface & (GU_CAN_HANG | GU_CAN_STEP_UP | GU_CAN_VAULT)) || fabsf(q->y) > 0.3f) continue;
            if ((n = gu_collide_face(c, i, f, p, 32)) < 3) continue;
            for (int k = 0; k < n; k++) {       // the highest of the face's edges
                const float *a = p[k], *b = p[(k + 1) % n];
                float y = (a[1] + b[1]) / 2, l = hypotf(a[0] - b[0], a[2] - b[2]);
                if (l > 2 && fabsf(a[1] - b[1]) < l * 0.5f && y > high) { high = y; best = k; }
            }
            if (best < 0) continue;
            if (out->count == room) {
                GuLedge *more = realloc(out->all, (size_t)(room = room * 2 + 64) * sizeof(GuLedge));
                if (!more) { gu_ledges_free(out); return false; }
                out->all = more;
            }
            GuLedge *l = &out->all[out->count++];
            const float *a = p[best], *b = p[(best + 1) % n];
            *l = (GuLedge){ .out = { q->x / q->side, 0, q->z / q->side }, .surface = q->surface, .solid = i };
            bool swap = (b[0] - a[0]) * -l->out[2] + (b[2] - a[2]) * l->out[0] < 0;
            memcpy(l->a, swap ? b : a, 12);
            memcpy(l->b, swap ? a : b, 12);
        }
    return true;
}

void gu_ledges_free(GuLedges *l) { free(l->all); memset(l, 0, sizeof(*l)); }

static float length(const GuLedge *l) { return hypotf(l->b[0] - l->a[0], l->b[2] - l->a[2]); }

static void ledge_at(const GuLedge *l, float along, float *out)
{
    float f = along / length(l);
    for (int k = 0; k < 3; k++) out[k] = l->a[k] + (l->b[k] - l->a[k]) * f;
}

static float ledge_near(const GuLedge *l, const float *pos, float *out)         // returns how far along
{
    float n = length(l), f = ((pos[0] - l->a[0]) * (l->b[0] - l->a[0]) + (pos[2] - l->a[2]) * (l->b[2] - l->a[2])) / n;
    f = clamp(f, 0, n);
    ledge_at(l, f, out);
    return f;
}

static float ledge_beside(const GuLedge *l, const float *pos)           // the same, also before its begin and past its end
{
    return ((pos[0] - l->a[0]) * (l->b[0] - l->a[0]) + (pos[2] - l->a[2]) * (l->b[2] - l->a[2])) / length(l);
}

static bool taken(const GuCollide *c, float x, float y, float z, float radius, float height)
{
    float at[3] = { x, y, z };
    GuHit h;
    gu_collide_trace(c, at, STILL, radius, height, &h);
    return h.inside;
}

// Is there air above and in front of it, and room for the head and shoulders of someone hanging there? His legs do not
// count: in the first level the way on is a ledge over a heap of debris, and they go through the top of it.
static bool ledge_open(const GuCollide *c, const GuLedge *l, const float *at)          // enough to go along it
{
    return !taken(c, at[0] + l->out[0] * 5, at[1] + 1, at[2] + l->out[2] * 5, 3, 5)
        && !taken(c, at[0] + l->out[0] * 16, at[1] - 36, at[2] + l->out[2] * 16, 7, 34);
}

static bool ledge_free(const GuCollide *c, const GuLedge *l, const float *at)          // and to take hold of it
{
    return ledge_open(c, l, at) && !taken(c, at[0] - l->out[0] * 3, at[1] + 1, at[2] - l->out[2] * 3, 2, 5);
}

// The same for someone who stands on it, face to the wall: a pipe, or a ledge too narrow to walk on. The level says of
// which walls he can do that. Returns how far the wall is behind the edge, 0 = he cannot.
static bool hug_clear(const GuCollide *c, const GuLedge *l, const float *at)
{
    return !taken(c, at[0] + l->out[0], at[1] + 1, at[2] + l->out[2], 6, 72);
}

static float hug_wall(const GuCollide *c, const GuLedge *l, const float *at)
{
    float from[3] = { at[0] + l->out[0], at[1] + 12, at[2] + l->out[2] }, in[3] = { -l->out[0] * 18, 0, -l->out[2] * 18 };
    GuHit h;
    if (!hug_clear(c, l, at)) return 0;
    gu_collide_trace(c, from, in, 1, 40, &h);
    if (h.solid < 0 || h.inside) return 0;
    const GuSolid *s = &c->solids[h.solid];
    for (int f = 0; f < s->faceCount; f++) {
        const GuPlane *q = &c->planes[s->firstPlane + f];
        if (q->surface & GU_CAN_HUG && q->x * h.normal[0] + q->y * h.normal[1] + q->z * h.normal[2] > 0.99f) return h.part * 18 > 2 ? h.part * 18 : 0;
    }
    return 0;
}

static bool open_at(const GuCollide *c, const GuLedge *l, const float *at, bool hug) { return hug ? hug_wall(c, l, at) > 0 : ledge_open(c, l, at); }

// Another pipe that goes off here, a bracket or a post, but not a wall: he gets past it
static bool slim(const GuCollide *c, int solid, const GuLedge *l, const float *at)
{
    const GuSolid *s = &c->solids[solid];
    const float go[3] = { -l->out[2], 0, l->out[0] };
    float p[32][3], low = 1e9f, high = -1e9f, wide = -1e9f, narrow = 1e9f, off = -1e9f;
    for (int f = 0; f < s->faceCount; f++)
        for (int n = gu_collide_face(c, solid, f, p, 32), k = 0; k < n; k++) {
            float d[3] = { p[k][0] - at[0], p[k][1] - at[1], p[k][2] - at[2] }, x = dot(d, go), o = dot(d, l->out);
            if (d[1] < low) low = d[1];
            if (d[1] > high) high = d[1];
            if (x > wide) wide = x;
            if (x < narrow) narrow = x;
            if (o > off) off = o;
        }
    return wide - narrow <= 26 && (high - low <= 26 || off <= 30);
}

static bool passable(const GuCollide *c, const GuLedge *l, const float *from, const float *to, bool hug)
{
    float far = hypotf(to[0] - from[0], to[2] - from[2]);
    int steps = (int)(far / 5) + 2;
    for (int i = 0; i < c->solidCount; i++) {
        const GuSolid *s = &c->solids[i];
        if (s->off || s->min[1] > fmaxf(from[1], to[1]) + (hug ? 74 : 8) || s->max[1] < fminf(from[1], to[1]) - 38) continue;
        if (s->min[0] > fmaxf(from[0], to[0]) + 30 || s->max[0] < fminf(from[0], to[0]) - 30 || s->min[2] > fmaxf(from[2], to[2]) + 30 || s->max[2] < fminf(from[2], to[2]) - 30) continue;
        GuCollide one = *c;
        one.solids += i;
        one.solidCount = 1;
        for (int k = 0; k <= steps; k++) {
            float at[3];
            for (int n = 0; n < 3; n++) at[n] = from[n] + (to[n] - from[n]) * k / steps;
            if (hug ? hug_clear(&one, l, at) : ledge_open(&one, l, at)) continue;
            if (!slim(c, i, l, from)) return false;
            break;
        }
    }
    return true;
}

// The nearest free place to a spot of a ledge
static bool room_near(const GuCollide *c, const GuLedge *l, float *along, float most)
{
    float n = length(l), edge = n < 24 ? n / 2 : 12, from = clamp(*along, edge, n - edge), at[3];
    for (float d = 0; d <= most; d += 4)
        for (int way = -1; way <= (d > 0); way += 2) {
            float f = from + way * d;
            if (f < edge || f > n - edge) continue;
            ledge_at(l, f, at);
            if (ledge_free(c, l, at)) { *along = f; return true; }
        }
    return false;
}

bool gu_ledge_free(const GuCollide *c, const GuLedge *l, const float *at) { return ledge_free(c, l, at); }

// Room to stand or crouch behind the edge. out: where his feet will be.
static bool room_behind(const GuCollide *c, const GuLedge *l, const float *at, float *out, float *height)
{
    for (int low = 0; low < 2; low++)
        for (int near_ = 0; near_ < 2; near_++) {
            float in = near_ ? 8.0f : 18.0f;    // near, for walls too narrow for both feet
            out[0] = at[0] - l->out[0] * in;
            out[1] = at[1] + 1;
            out[2] = at[2] - l->out[2] * in;
            *height = low ? GU_TRANE_LOW : GU_TRANE_HEIGHT;
            if (taken(c, out[0], out[1], out[2], GU_TRANE_RADIUS, *height)) continue;
            float down[3] = { 0, -24, 0 };
            GuHit h;
            gu_collide_trace(c, out, down, GU_TRANE_RADIUS, *height, &h);
            if (h.solid < 0 || h.normal[1] < GU_STEEPEST) continue;
            out[1] -= 24 * h.part;
            return true;
        }
    return false;
}

// A ledge in front that can be reached now, or -1. low, high: its height above the feet.
static int find_ledge(const GuPlayer *p, const GuPlace *w, uint32_t surface, float low, float high, float away, float *along)
{
    const GuCollide *c = w->level->collide;
    const float *pos = p->body.pos;
    float ahead[3], best = 1e9f;
    int found = -1;
    facing(p->turn, ahead);
    for (int i = 0; i < w->ledges->count; i++) {
        const GuLedge *l = &w->ledges->all[i];
        float at[3];
        if (l->off || !(l->surface & surface) || dot(l->out, ahead) > -0.5f || length(l) < 12) continue;
        float f = ledge_near(l, pos, at), to[3] = { at[0] - pos[0], at[1] - pos[1], at[2] - pos[2] };
        float off = -dot(to, l->out), side = hypotf(to[0] + l->out[0] * off, to[2] + l->out[2] * off);
        bool hangs = surface == GU_CAN_HANG;
        if (to[1] < low || to[1] > high || off < (hangs ? -10 : 0) || off > GU_TRANE_RADIUS + away || side > (hangs ? 14 : 10) || fabsf(off) + side > best) continue;
        float from[3] = { pos[0], at[1] + 1, pos[2] }, move[3] = { to[0], 0, to[2] };
        GuHit h;
        gu_collide_trace(c, from, move, 2, 6, &h);              // nothing may be in between
        if (h.part < 0.7f && off > 0) continue;
        if (hangs ? !room_near(c, l, &f, 24) : !ledge_free(c, l, at)) continue;
        best = fabsf(off) + side;
        found = i;
        *along = f;
    }
    return found;
}

// ---- poles, pipes and ladders ----

static float climb_low(const GuClimb *c) { return c->top[1] - c->height; }
static float climb_high(const GuClimb *c) { return c->height > 92 ? c->top[1] - 90 : climb_low(c); }    // his hands stay on it

static int find_climb(const GuPlayer *p, const GuPlace *w, const float *push)
{
    const float *pos = p->body.pos;
    for (int i = 0; i < w->level->climbCount; i++) {
        const GuClimb *c = &w->level->climbs[i];
        float to[3] = { c->top[0] - pos[0], 0, c->top[2] - pos[2] }, away = hypotf(to[0], to[2]);
        if (c->off || away > 36 || dot(to, c->way) < -4 || pos[1] < climb_low(c) - 24 || pos[1] > climb_high(c) + 10) continue;   // not from behind
        if (p->body.ground && dot(to, push) < 0.6f * away) continue;
        return i;
    }
    return -1;
}

static GuMove climb_move(const GuPlace *w, int climb)           // holding still; the next two go up and down
{
    GuClimbKind k = w->level->climbs[climb].kind;
    return k == GU_CLIMB_PIPE ? GU_MOVE_PIPE : k == GU_CLIMB_LADDER ? GU_MOVE_LADDER : GU_MOVE_POLE;
}

// ---- from one thing to another ----

static void hang(GuPlayer *p, const GuPlace *w, int ledge, float along, GuMove move)
{
    const GuLedge *l = &w->ledges->all[ledge];
    float n = length(l), edge = n < 24 ? n / 2 : 12;
    p->doing = GU_HANGING;
    p->ledge = ledge;
    p->along = clamp(along, edge, n - edge);
    p->glide = -1;
    memset(p->body.speed, 0, 12);
    p->body.ground = p->looks = false;
    p->body.heavy = p->thrown = 0;
    p->body.height = GU_TRANE_HEIGHT;
    p->turn = turn_of(-l->out[0], -l->out[2]);
    p->pushed = -0.2f;
    p->roundWay = 0;
    set_move(p, w->moves, move);
}

static void begin_climb(GuPlayer *p, const GuPlace *w, int i)
{
    const GuClimb *c = &w->level->climbs[i];
    p->doing = GU_CLIMBING;
    p->climb = i;
    p->body.pos[0] = c->top[0] - c->way[0] * 20;
    p->body.pos[1] = clamp(p->body.pos[1], climb_low(c), climb_high(c));
    p->body.pos[2] = c->top[2] - c->way[2] * 20;
    memset(p->body.speed, 0, 12);
    p->body.ground = p->looks = false;
    p->body.heavy = p->thrown = 0;
    p->body.height = GU_TRANE_HEIGHT;
    p->turn = turn_of(c->way[0], c->way[2]);
    set_move(p, w->moves, climb_move(w, i));
}

// from: where the model is when the animation begins. lift: how far the animation takes the feet up
static void get_up(GuPlayer *p, const GuPlace *w, GuMove move, const float *from, const float *to, float lift, float height)
{
    p->doing = GU_GETTING_UP;
    memmove(p->from, from, 12);
    memcpy(p->to, to, 12);
    p->lift = lift;
    p->body.height = height;
    p->body.ground = false;
    memset(p->body.speed, 0, 12);
    set_move(p, w->moves, move);
}

// He was put where he is, and did not walk there: this finds a place with room. Without one he does not let go.
static bool let_go(GuPlayer *p, const GuPlace *w, const float *speed, GuMove move)
{
    const GuCollide *c = w->level->collide;
    float a[3];
    facing(p->turn, a);
    for (int i = 0; i < 12; i++) {
        float x = p->body.pos[0] - a[0] * i * 2, y = p->body.pos[1], z = p->body.pos[2] - a[2] * i * 2;
        if (taken(c, x, y, z, GU_TRANE_RADIUS, p->body.height)) continue;
        p->body.pos[0] = x;
        p->body.pos[2] = z;
        p->doing = GU_ON_FOOT;
        p->wait = AGAIN;
        p->looks = p->kicked = false;
        p->thrown = hypotf(speed[0], speed[2]);
        set_move(p, w->moves, move);
        memcpy(p->body.speed, speed, 12);
        return true;
    }
    return false;
}

static bool leap(GuPlayer *p, const GuPlace *w, float up, float away)       // away from what he holds
{
    float a[3];
    facing(p->turn, a);
    if (!let_go(p, w, (float[3]){ -a[0] * away, up, -a[2] * away }, GU_MOVE_RUN_JUMP)) return false;
    p->turn = turn_of(-a[0], -a[2]);
    p->body.heavy = HEAVY;
    return true;
}

// The first jump only makes him look over his shoulder, the second one is the leap. Returns whether he is looking.
static bool look(GuPlayer *p, const GuPlace *w, const GuControl *in, bool first, bool back, GuMove move, float up, float away)
{
    if (first && in->jump) { if (p->looks && leap(p, w, up, away)) return true; p->looks = true; p->pushed = 0; }
    else if (back || (first && in->drop)) p->looks = false;
    if (!p->looks) return false;
    if (p->move != move && p->move != move + 1) set_move(p, w->moves, move);
    else if (p->move == move && p->ended) set_move(p, w->moves, (GuMove)(move + 1));
    return true;
}

static void hug(GuPlayer *p, const GuPlace *w, int ledge, float along, GuMove move)
{
    const GuLedge *l = &w->ledges->all[ledge];
    p->doing = GU_HUGGING;
    p->ledge = ledge;
    p->along = clamp(along, 0, length(l));
    p->glide = -1;
    memset(p->body.speed, 0, 12);
    p->body.ground = p->looks = false;
    p->body.heavy = p->thrown = 0;
    p->body.height = GU_TRANE_HEIGHT;
    p->turn = turn_of(-l->out[0], -l->out[2]);
    p->pushed = 0;
    p->roundWay = 0;
    set_move(p, w->moves, move);
}

// On the ground, but there is only a pipe or a narrow ledge under him: he holds on to the wall
static bool hugs_here(GuPlayer *p, const GuPlace *w)
{
    const GuCollide *c = w->level->collide;
    const float *pos = p->body.pos;
    float above[3] = { pos[0], pos[1] + 2, pos[2] }, down[3] = { 0, -22, 0 };
    GuHit h;
    gu_collide_trace(c, above, down, 2, 20, &h);
    if (h.solid >= 0 || h.inside) return false;
    for (int i = 0; i < w->ledges->count; i++) {
        const GuLedge *l = &w->ledges->all[i];
        float at[3];
        if (l->off || fabsf(l->a[1] - pos[1]) > 4 || length(l) < 12) continue;
        float f = ledge_near(l, pos, at), to[3] = { pos[0] - at[0], 0, pos[2] - at[2] }, off = dot(to, l->out);
        if (off < -2 || off > GU_TRANE_RADIUS + 2 || hypotf(to[0] - l->out[0] * off, to[2] - l->out[2] * off) > 4 || hug_wall(c, l, at) <= 0) continue;
        hug(p, w, i, f, GU_MOVE_HUG);
        return true;
    }
    return false;
}

// ---- over a railing ----
// The level says which ones. Behind it is a floor not far below, or only its other side to hold on to.
static bool vault(GuPlayer *p, const GuPlace *w)
{
    const GuCollide *c = w->level->collide;
    float along, at[3], over[3], wide;
    int i = find_ledge(p, w, GU_CAN_VAULT, GU_STEP, 72, 6, &along);
    if (i < 0) return false;
    const GuLedge *l = &w->ledges->all[i];
    ledge_at(l, along, at);
    for (wide = 8; wide <= 32; wide += 8) {     // how thick is it?
        float top[3] = { at[0] - l->out[0] * wide, at[1] + 2, at[2] - l->out[2] * wide }, down[3] = { 0, -10, 0 };
        GuHit h;
        gu_collide_trace(c, top, down, 1, 2, &h);
        if (h.inside) return false;
        if (h.solid < 0) break;
    }
    if (wide > 32) return false;
    for (int k = 0; k < 3; k++) over[k] = at[k] - l->out[k] * (wide + GU_TRANE_RADIUS + 10);
    if (taken(c, over[0], at[1] + 1, over[2], GU_TRANE_RADIUS, 60)) return false;
    float down[3] = { 0, p->body.pos[1] - at[1] - 110, 0 }, from[3] = { over[0], at[1] + 1, over[2] };
    GuHit h;
    gu_collide_trace(c, from, down, GU_TRANE_RADIUS, 60, &h);
    p->turn = turn_of(-l->out[0], -l->out[2]);
    if (h.solid >= 0 && h.normal[1] >= GU_STEEPEST) {
        over[1] = fmaxf(from[1] + down[1] * h.part, p->body.pos[1]);       // lower down: he falls the rest
        get_up(p, w, GU_MOVE_VAULT, p->body.pos, over, 0, GU_TRANE_HEIGHT);
        return true;
    }
    for (int k = 0; k < w->ledges->count; k++) {
        const GuLedge *n = &w->ledges->all[k];
        float there[3], f;
        if (n->off || !(n->surface & GU_CAN_HANG) || dot(n->out, l->out) > -0.9f || length(n) < 12 || fabsf(n->a[1] - at[1]) > 12) continue;
        f = ledge_near(n, at, there);
        if (hypotf(there[0] - at[0], there[2] - at[2]) > 36 || !room_near(c, n, &f, 24)) continue;
        hang(p, w, k, f, GU_MOVE_LET_DOWN);
        return true;
    }
    return false;
}

// ---- animations from outside: fights and painting ----

bool gu_player_act(GuPlayer *p, GuSkin *skin, int anim, float rate)
{
    if ((p->doing != GU_ON_FOOT && p->doing != GU_ACTING) || !gu_skin_bind(skin, anim)) return false;
    p->doing = GU_ACTING;
    p->act = anim;
    p->actRate = rate;
    p->frame = p->actFrom = 0;
    p->ended = p->loops = p->steered = false;
    p->pose.changed = true;
    return true;
}

void gu_player_stop(GuPlayer *p, const GuMoves *m)
{
    if (p->doing != GU_ACTING) return;
    p->move = GU_MOVES;                         // none, so that the next one counts as new
    if (p->ledgeAct) { p->ledgeAct = false; p->doing = GU_HUGGING; set_move(p, m, GU_MOVE_HUG); return; }
    p->doing = GU_ON_FOOT;
    set_move(p, m, p->body.ground ? GU_MOVE_IDLE : GU_MOVE_JUMP);
}

static void acting(GuPlayer *p, const GuPlace *w, float t)
{
    const GuAnim *a = w->skin && gu_skin_bind(w->skin, p->act) ? &w->skin->bank->all[p->act].anim : NULL;
    float last = a ? (float)(a->frames - 1) : 0, wish[3] = { 0 }, way[3], before = p->frame;
    if (last < 1) { p->ended = true; gu_player_stop(p, w->moves); return; }
    p->actFrom = before;
    p->frame += t * GU_ANIM_FPS * p->actRate;
    if (p->frame >= last) { p->ended = !p->loops; p->frame = p->loops ? fmodf(p->frame, last) : last; }
    if (p->ledgeAct) return;                    // on the ledge: the animation, but his feet stay where they are
    if (p->steered) memcpy(wish, p->drive, 12);
    else if (p->frame > before && t > 0) {
        gu_skin_way(w->skin, p->act, before, p->frame, way);
        wish[0] = (way[0] * cosf(p->turn) - way[2] * sinf(p->turn)) / t;
        wish[2] = (way[0] * sinf(p->turn) + way[2] * cosf(p->turn)) / t;
    }
    if (p->body.ground) for (int k = 0; k < 3; k += 2) p->body.speed[k] = wish[k];      // at once: the animation says how fast
    gu_walk(w->level->collide, &p->body, wish, 0, t);
    memcpy(p->root, p->body.pos, 12);
}

// ---- each thing he can be doing ----

static void on_foot(GuPlayer *p, const GuPlace *w, const GuControl *in, bool first, float t)
{
    static const GuControl NOTHING = { 0 };
    if (p->move == GU_MOVE_HUG_AIR && !p->body.ground) in = &NOTHING;       // straight up
    const GuCollide *c = w->level->collide;
    const GuMoves *m = w->moves;
    GuWalker *b = &p->body;
    float size = hypotf(in->push[0], in->push[2]), along, before[3], to[3], height, jump = 0, wish[3] = { 0, 0, 0 };
    bool guard = in->guard && b->ground, stood = b->ground, low = gu_walk_crouch(c, b, in->crouch && !guard && b->ground);
    memcpy(before, b->pos, 12);
    if (b->ground) { p->thrown = 0; p->kicked = false; }
    else if (p->thrown > 0) {                   // a jump goes where it goes; the stick changes it a little
        for (int k = 0; k < 3; k += 2) wish[k] = b->speed[k] + in->push[k] * 7;
        float now = hypotf(wish[0], wish[2]), most = fmaxf(p->thrown, 80);
        if (now > most) for (int k = 0; k < 3; k += 2) wish[k] *= most / now;
    }
    if (guard && !low) {
        float d = turn_of(in->face[0] - b->pos[0], in->face[2] - b->pos[2]) - p->turn, most = 10 * t;
        d -= 6.2831853f * floorf(d / 6.2831853f + 0.5f);
        p->turn += clamp(d, -most, most);
        for (int k = 0; k < 3; k += 2) wish[k] = in->push[k] * GUARDED;
    } else if (size > 0.1f) {
        float d = turn_of(in->push[0], in->push[2]) - p->turn, most = (b->ground ? 12.0f : 4.0f) * t;
        d -= 6.2831853f * floorf(d / 6.2831853f + 0.5f);
        p->turn += clamp(d, -most, most);
        float speed = low ? CREEP * size : in->fast ? FAST * size : size < 0.6f ? WALK * size / 0.6f : RUN;
        if (p->carry && speed > CARRY) speed = CARRY;
        if (b->ground || p->thrown <= 0) {
            wish[0] = in->push[0] / size * speed;
            wish[2] = in->push[2] / size * speed;
        }
    }
    if (p->wait <= 0 && !guard && (size > 0.3f || !b->ground)) {
        int i = find_climb(p, w, in->push);
        if (i >= 0) { begin_climb(p, w, i); return; }
    }
    if (b->ground && size > 0.5f && !low && !guard && hypotf(b->speed[0], b->speed[2]) < 40) p->against += t; else p->against = 0;
    if (b->ground && p->wait <= 0 && !low && !guard && ((first && in->jump) || p->against > 0.15f)) {
        p->against = 0;
        if (vault(p, w)) return;
    }
    if (first && in->jump && b->ground) {
        int i = find_ledge(p, w, GU_CAN_HANG | GU_CAN_STEP_UP | GU_CAN_VAULT, GU_STEP, 112, 18, &along);
        if (i >= 0) {
            const GuLedge *l = &w->ledges->all[i];
            float at[3];
            ledge_at(l, along, at);
            if (room_behind(c, l, at, to, &height)) {
                float up = at[1] - b->pos[1];
                GuMove move = up < 48 ? GU_MOVE_UP_LOW : up < 76 ? GU_MOVE_UP_MIDDLE : GU_MOVE_UP_HIGH;
                p->turn = turn_of(-l->out[0], -l->out[2]);
                get_up(p, w, move, b->pos, to, up < 48 ? 40.0f : up < 76 ? 56.0f : 96.0f, height);
                return;
            }
        }
        bool runs = size > 0.5f && !low;
        jump = runs ? JUMP_RUN : JUMP;
        p->thrown = runs ? fmaxf(JUMP_FAR, in->fast ? FAST : 0) : 80;
        b->heavy = HEAVY;
        if (runs) for (int k = 0; k < 3; k += 2) wish[k] = b->speed[k] = in->push[k] / size * p->thrown;
    } else if (first && in->jump && !b->ground && p->thrown > 0 && !p->kicked) {        // in the air: off the wall ahead
        float a[3], on[3];
        GuHit h;
        facing(p->turn, a);
        for (int k = 0; k < 3; k++) on[k] = a[k] * 16;
        gu_collide_trace(c, b->pos, on, GU_TRANE_RADIUS, 60, &h);
        if (h.solid >= 0 && !h.inside && fabsf(h.normal[1]) < 0.3f) {
            float l = hypotf(h.normal[0], h.normal[2]);
            b->speed[0] = wish[0] = h.normal[0] / l * KICK_AWAY;
            b->speed[2] = wish[2] = h.normal[2] / l * KICK_AWAY;
            b->speed[1] = KICK_UP;
            b->heavy = HEAVY;
            p->thrown = KICK_AWAY;
            p->kicked = true;
            p->wait = 0.15f;
            p->turn = turn_of(h.normal[0], h.normal[2]);
            p->move = GU_MOVES;
            set_move(p, m, GU_MOVE_RUN_JUMP);
        }
    }
    gu_walk(c, b, wish, jump, t);
    if (b->ground && hugs_here(p, w)) return;

    if (!b->ground && p->wait <= 0) {
        for (int i = 0; stood && !jump && in->crouch && i < w->ledges->count; i++) {    // over the edge while crouching: hang on to it
            const GuLedge *l = &w->ledges->all[i];
            float at[3];
            if (l->off || !(l->surface & GU_CAN_HANG) || (l->surface & GU_NO_HANG_DOWN) || length(l) < 12 || dot(l->out, b->speed) <= 0) continue;
            float f = ledge_near(l, b->pos, at);
            if (fabsf(at[1] - before[1]) > 6 || hypotf(at[0] - b->pos[0], at[2] - b->pos[2]) > 24 || !room_near(c, l, &f, 24)) continue;
            hang(p, w, i, f, GU_MOVE_LET_DOWN);
            return;
        }
        if (b->speed[1] < 80) {
            int i = find_ledge(p, w, GU_CAN_HANG, REACH_LOW, REACH_HIGH, 10, &along);
            if (i >= 0 && dot(w->ledges->all[i].out, b->speed) < 30) { hang(p, w, i, along, w->ledges->all[i].a[1] - b->pos[1] > 104 ? GU_MOVE_HANG : GU_MOVE_GRAB); return; }
        }
    }

    float now = hypotf(b->speed[0], b->speed[2]);
    if (!b->ground) {
        if (stood || (p->move != GU_MOVE_JUMP && p->move != GU_MOVE_RUN_JUMP && p->move != GU_MOVE_HUG_AIR)) set_move(p, m, now > WALK ? GU_MOVE_RUN_JUMP : GU_MOVE_JUMP);
    } else if (!stood && now < 40 && !low && p->move != GU_MOVE_LAND) {
        set_move(p, m, GU_MOVE_LAND);
        p->frame = 8;
    } else if (p->move != GU_MOVE_LAND || p->ended || size > 0.1f || low) {
        if (guard && !low) {
            float a[3], ahead, right;
            facing(p->turn, a);
            ahead = dot(a, b->speed);
            right = b->speed[0] * a[2] - b->speed[2] * a[0];
            set_move(p, m, now < 8 ? GU_MOVE_GUARD : fabsf(ahead) > fabsf(right) ? GU_MOVE_GUARD_AHEAD : GU_MOVE_GUARD_RIGHT);
            p->rate = now < 8 ? 0.5f : (fabsf(ahead) > fabsf(right) ? ahead : right) / GUARDED * 1.5f;
            play(p, m, t);
            memcpy(p->root, b->pos, 12);
            return;
        }
        GuMove move = low ? (now < 8 ? GU_MOVE_CROUCH : GU_MOVE_CREEP) : now < 8 ? GU_MOVE_IDLE : now < (WALK + RUN) / 2 ? GU_MOVE_WALK : GU_MOVE_RUN;
        set_move(p, m, move);
        p->rate = clamp(move == GU_MOVE_WALK ? now / WALK : move == GU_MOVE_RUN ? now / RUN : move == GU_MOVE_CREEP ? now / CREEP : 1, 0.4f, 1.8f);
    }
    play(p, m, t);
    memcpy(p->root, b->pos, 12);
}

// Where a ledge goes on past its end: straight on, or around a corner. -1 = it does not
static int next_ledge(const GuPlace *w, int now, bool right, const float *hand, float *along, bool hug)
{
    const GuCollide *c = w->level->collide;
    float nearest = 1e9f;
    int found = -1;
    const GuLedge *l = &w->ledges->all[now];
    const float *end = right ? l->b : l->a;
    float go[3] = { right ? -l->out[2] : l->out[2], 0, right ? l->out[0] : -l->out[0] };
    for (int corner = 0; corner < 2 && found < 0; corner++)
        for (int i = 0; i < w->ledges->count; i++) {
            const GuLedge *n = &w->ledges->all[i];
            float at[3], there[3], size = length(n), same = dot(n->out, l->out);
            if (i == now || n->off || !(n->surface & GU_CAN_HANG) || size < 12 || (corner ? fabsf(same) > 0.8f : same <= 0.8f)) continue;
            float f = ledge_near(n, end, at);
            if (fabsf(at[1] - end[1]) > 8) continue;
            if (corner) {
                if (hypotf(at[0] - end[0], at[2] - end[2]) > 14) continue;
                f += right ? 14 : -14;
                if (f < 0 || f > size) continue;
                ledge_at(n, f, there);
                if (hug ? hug_wall(c, n, there) <= 0 : !ledge_free(c, n, there)) continue;
                *along = f;
                return i;
            }
            // straight on: the first place with room, over a small gap or past something slim
            float d[3] = { at[0] - end[0], 0, at[2] - end[2] }, ahead = dot(d, go), edge = size < 24 ? size / 2 : 12;
            if (ahead > 26 || hypotf(d[0] - go[0] * ahead, d[2] - go[2] * ahead) > 14) continue;
            float from = clamp(ledge_beside(n, hand), edge, size - edge);
            for (int k = 0; k <= 12; k++) {
                float q = from + (right ? 4 : -4) * k, past;
                if (q < edge || q > size - edge) break;
                ledge_at(n, q, there);
                past = (there[0] - hand[0]) * go[0] + (there[2] - hand[2]) * go[2];
                if (past > 56 || past >= nearest) break;
                if ((there[0] - end[0]) * go[0] + (there[2] - end[2]) * go[2] < 2 || !open_at(c, n, there, hug) || !passable(c, l, hand, there, hug)) continue;
                *along = q;
                nearest = past;
                found = i;
                break;
            }
        }
    return found;
}

// The stick as it is meant on this ledge: side is to his right, toward is to the wall
static void stick_on(GuPlayer *p, const GuLedge *l, const GuControl *in, float *side, float *toward)
{
    *side = in->push[0] * -l->out[2] + in->push[2] * l->out[0];
    *toward = -dot(in->push, l->out);
    if (!p->roundWay) { p->round[0] = in->push[0]; p->round[1] = in->push[2]; return; }
    float a = hypotf(in->push[0], in->push[2]), b = hypotf(p->round[0], p->round[1]);
    if (a < 0.3f || b < 0.3f || in->push[0] * p->round[0] + in->push[2] * p->round[1] < 0.8f * a * b) { p->roundWay = 0; return; }
    *side = (float)p->roundWay * a;
    *toward = 0;
}

// Goes on along the ledge, or around its corner. Returns which way: -1, 0 or 1
static int sidle(GuPlayer *p, const GuPlace *w, float side, float speed, bool hug, float t)
{
    const GuCollide *c = w->level->collide;
    const GuLedge *l = &w->ledges->all[p->ledge];
    if (p->glide >= 0) {
        float left = p->glide - p->along, most = speed * t;
        p->along += clamp(left, -most, most);
        if (fabsf(left) <= most) p->glide = -1;
        return left > 0 ? 1 : -1;
    }
    if (fabsf(side) < 0.35f) return 0;
    int way = side > 0 ? 1 : -1;
    float n = length(l), edge = n < 24 ? n / 2 : 12, want = p->along + way * speed * t, most = n - edge, f = 0, at[3], there[3];
    bool ends = want < edge || want > most, goes = false;
    ledge_at(l, p->along, at);
    if (!ends) {
        ledge_at(l, want, there);
        goes = open_at(c, l, there, hug);
        if (goes) { p->along = want; return way; }
        for (int k = 2; k <= 12 && !goes && !ends; k++) {       // something is in the way
            f = p->along + way * 4 * k;
            if ((ends = f < edge || f > most)) break;
            ledge_at(l, f, there);
            if (!open_at(c, l, there, hug)) continue;
            if (!passable(c, l, at, there, hug)) break;
            p->glide = f;
            goes = true;
        }
    }
    if (goes || !ends) return 0;
    int next = next_ledge(w, p->ledge, side > 0, at, &f, hug);
    if (next < 0) return 0;
    const GuLedge *now = &w->ledges->all[next];
    if (dot(now->out, l->out) < 0.8f) {
        p->pose.changed = true;                 // around a corner: the blending hides it
        p->pushed = hug ? 0 : -0.2f;
        p->roundWay = way;
        p->along = f;
    } else {
        p->along = ledge_beside(now, at);
        p->glide = f;
    }
    p->ledge = next;
    p->turn = turn_of(-now->out[0], -now->out[2]);
    return way;
}

// From a pipe or ledge he hangs on or stands on, up onto a pipe or ladder that goes up from right there: his hands reach it
static int climb_above(const GuPlayer *p, const GuPlace *w)
{
    const float *pos = p->body.pos;
    int best = -1;
    float nearest = 40;
    for (int i = 0; i < w->level->climbCount; i++) {
        const GuClimb *k = &w->level->climbs[i];
        float away = hypotf(k->top[0] - pos[0], k->top[2] - pos[2]);
        if (k->off || away >= nearest || climb_low(k) > pos[1] + 140 || k->top[1] < pos[1] + 100) continue;    // its foot within reach, its top above his hands
        nearest = away;
        best = i;
    }
    return best;
}

static void hanging(GuPlayer *p, const GuPlace *w, const GuControl *in, bool first, float t)
{
    const GuCollide *c = w->level->collide;
    const GuLedge *l = &w->ledges->all[p->ledge];
    const GuMoves *m = w->moves;
    GuHit h;
    float at[3], to[3], height, side, toward;
    stick_on(p, l, in, &side, &toward);
    bool busy = (p->move == GU_MOVE_GRAB || p->move == GU_MOVE_LET_DOWN) && !p->ended;
    p->pushed = toward > 0.7f ? p->pushed + t : p->pushed < 0 ? p->pushed : 0;
    if (l->off) { if (!let_go(p, w, STILL, GU_MOVE_JUMP)) p->doing = GU_ON_FOOT; return; }      // it has gone
    if (first && in->drop && !p->looks && let_go(p, w, STILL, GU_MOVE_JUMP)) return;
    p->turn = turn_of(-l->out[0], -l->out[2]);
    ledge_at(l, p->along, at);
    float below[3] = { at[0] + l->out[0] * 4, at[1] - 96, at[2] + l->out[2] * 4 }, inward[3] = { -l->out[0] * 16, 0, -l->out[2] * 16 };
    gu_collide_trace(c, below, inward, 2, 30, &h);
    bool open = h.solid < 0 && !h.inside;       // nothing to put his feet on
    if (!busy && p->glide < 0 && toward < 0.5f && look(p, w, in, first, fabsf(side) > 0.6f, GU_MOVE_LOOK_LEDGE, LEDGE_UP, LEDGE_AWAY)) {
        if (p->doing != GU_HANGING) return;
    } else if (!busy) {
        p->looks = false;
        if (p->glide < 0 && ((first && in->jump) || p->pushed > 0.25f)) {
            int up = climb_above(p, w);
            if (up >= 0) { begin_climb(p, w, up); return; }
            if (room_behind(c, l, at, to, &height)) {
                GuMove move = open ? GU_MOVE_FREE_UP : GU_MOVE_HANG_UP;
                float off = (open ? 2 : FACE) - m->gone[move][0], lift = open ? 108 : HANG_LOW;
                get_up(p, w, move, (float[3]){ at[0] + l->out[0] * off, at[1] - lift, at[2] + l->out[2] * off }, to, lift, height);
                return;
            }
            if (hug_wall(c, l, at) > 0) { hug(p, w, p->ledge, p->along, GU_MOVE_HUG_PULL); return; }
        }
        for (int i = 0; p->glide < 0 && toward < -0.7f && i < w->level->climbCount; i++) {      // down onto a ladder or pole that is right here
            const GuClimb *k = &w->level->climbs[i];
            if (k->off || hypotf(k->top[0] - p->body.pos[0], k->top[2] - p->body.pos[2]) > 44 || dot(k->way, l->out) > -0.5f || fabsf(climb_high(k) - p->body.pos[1]) > 60) continue;
            begin_climb(p, w, i);
            return;
        }
        int way = sidle(p, w, side, open ? SHIMMY_FREE : SHIMMY, false, t);
        set_move(p, m, (GuMove)((open ? GU_MOVE_FREE : GU_MOVE_HANG) + (way > 0 ? 2 : way < 0 ? 1 : 0)));
        l = &w->ledges->all[p->ledge];
    }
    play(p, m, t);
    ledge_at(l, p->along, at);
    float off = FACE - forward_at(p, m);
    for (int k = 0; k < 3; k++) {
        p->body.pos[k] = at[k] + l->out[k] * (GU_TRANE_RADIUS + 1);
        p->root[k] = at[k] + l->out[k] * off;
    }
    p->body.pos[1] = at[1] - HANG_LOW;
    p->root[1] = at[1] - (p->move == GU_MOVE_GRAB ? GRAB_LOW : HANG_LOW);
}

// Is there something above him that a jump straight up gets him to?
static bool ledge_above(const GuPlayer *p, const GuPlace *w, const GuLedge *l, const float *at)
{
    for (int i = 0; i < w->ledges->count; i++) {
        const GuLedge *n = &w->ledges->all[i];
        float there[3], f;
        if (i == p->ledge || n->off || !(n->surface & GU_CAN_HANG) || length(n) < 12 || dot(n->out, l->out) < 0.8f) continue;
        f = ledge_near(n, at, there);
        float high = there[1] - at[1];
        if (high > REACH_LOW && high < 60 + REACH_HIGH && hypotf(there[0] - at[0], there[2] - at[2]) < 24 && room_near(w->level->collide, n, &f, 24)) return true;
    }
    return false;
}

static bool steps_off(GuPlayer *p, const GuPlace *w, int way)       // past the end of the ledge, onto a floor
{
    const GuLedge *l = &w->ledges->all[p->ledge];
    const float *end = way > 0 ? l->b : l->a;
    if (fabsf(p->along - (way > 0 ? length(l) : 0)) > 16) return false;
    for (int i = 0; i < 4; i++) {
        float go = 18 + 6 * (i & 1), out = i & 2 ? 12.0f : 2.0f, down[3] = { 0, -14, 0 };
        float to[3] = { end[0] - way * l->out[2] * go + l->out[0] * out, end[1] + 6, end[2] + way * l->out[0] * go + l->out[2] * out }, low[3] = { to[0], to[1], to[2] };
        GuHit h;
        if (taken(w->level->collide, to[0], to[1], to[2], GU_TRANE_RADIUS, GU_TRANE_HEIGHT)) continue;
        gu_collide_trace(w->level->collide, low, down, 2, 20, &h);      // under his middle: not only another pipe
        if (h.solid < 0 || h.normal[1] < GU_STEEPEST) continue;
        gu_collide_trace(w->level->collide, to, down, GU_TRANE_RADIUS, GU_TRANE_HEIGHT, &h);
        to[1] += down[1] * h.part;
        memcpy(p->body.pos, to, 12);
        p->doing = GU_ON_FOOT;
        p->body.ground = true;
        p->turn = turn_of(-l->out[2] * way, l->out[0] * way);
        p->pose.changed = true;
        set_move(p, w->moves, GU_MOVE_WALK);
        return true;
    }
    return false;
}

static void hugging(GuPlayer *p, const GuPlace *w, const GuControl *in, bool first, float t)
{
    const GuCollide *c = w->level->collide;
    const GuLedge *l = &w->ledges->all[p->ledge];
    const GuMoves *m = w->moves;
    float at[3], side, toward;
    stick_on(p, l, in, &side, &toward);
    ledge_at(l, p->along, at);
    if (l->off) { if (!let_go(p, w, STILL, GU_MOVE_JUMP)) p->doing = GU_ON_FOOT; return; }
    if (p->move == GU_MOVE_HUG_PULL || p->move == GU_MOVE_HUG_ON || p->move == GU_MOVE_HUG_DOWN || p->move == GU_MOVE_HUG_JUMP) {
        if (p->ended) switch (p->move) {
        case GU_MOVE_HUG_PULL: set_move(p, m, GU_MOVE_HUG_ON); if (!p->ended) p->frame = 22; break;    // that one begins lower than the first ends
        case GU_MOVE_HUG_DOWN: hang(p, w, p->ledge, p->along, GU_MOVE_HANG); return;
        case GU_MOVE_HUG_JUMP: if (let_go(p, w, (float[3]){ 0, HUG_JUMP, 0 }, GU_MOVE_HUG_AIR)) return;     // falls through
        default: set_move(p, m, GU_MOVE_HUG);
        }
    } else if (!look(p, w, in, first && !(in->jump && !p->looks && ledge_above(p, w, l, at)), fabsf(side) > 0.6f || toward > 0.6f, GU_MOVE_LOOK_HUG, HUG_UP, HUG_AWAY)) {
        p->pushed = toward < -0.7f ? fminf(p->pushed, 0) - t : toward > 0.7f ? fmaxf(p->pushed, 0) + t : 0;
        bool hangs = l->surface & GU_CAN_HANG && ledge_free(c, l, at);
        int up = (first && in->jump) || p->pushed > 0.25f ? climb_above(p, w) : -1;
        if (up >= 0) { p->pushed = 0; begin_climb(p, w, up); return; }
        if (((first && in->jump) || p->pushed > 0.25f) && ledge_above(p, w, l, at)) { p->pushed = 0; set_move(p, m, GU_MOVE_HUG_JUMP); }
        else if ((p->pushed < -0.25f && hangs) || (first && in->drop)) {
            if (hangs) set_move(p, m, GU_MOVE_HUG_DOWN);
            else if (let_go(p, w, STILL, GU_MOVE_JUMP)) return;
        } else {
            int way = sidle(p, w, side, HUG, true, t);
            if (!way && fabsf(side) > 0.6f && p->glide < 0 && steps_off(p, w, side > 0 ? 1 : -1)) return;
            set_move(p, m, (GuMove)(GU_MOVE_HUG + (way > 0 ? 2 : way < 0 ? 1 : 0)));
            l = &w->ledges->all[p->ledge];
        }
    } else if (p->doing != GU_HUGGING) return;
    play(p, m, t);
    ledge_at(l, p->along, at);
    float wide = hug_wall(c, l, at), back = p->move == GU_MOVE_HUG_PULL || p->move == GU_MOVE_HUG_ON || p->move == GU_MOVE_HUG_DOWN || p->move == GU_MOVE_HUG_JUMP ? -forward_at(p, m) : HUG_BACK;
    if (wide <= 0) wide = 8;                    // on the way past something
    float last = (float)(m->anim[p->move].frames - 1), part = last > 1 ? p->frame / last : 1;
    bool below = p->move == GU_MOVE_HUG_PULL || p->move == GU_MOVE_HUG_ON;         // these begin hanging, and the animation takes his feet up
    for (int k = 0; k < 3; k++) {
        p->root[k] = at[k] + l->out[k] * (back - wide);
        p->body.pos[k] = at[k] + l->out[k] * (GU_TRANE_RADIUS + 1 - wide);
    }
    if (below) {
        p->root[1] = at[1] - HANG_LOW;
        p->body.pos[1] = at[1] - HANG_LOW * (p->move == GU_MOVE_HUG_PULL ? 1 - part * 0.35f : 0.65f * (1 - part));
    }
    if (p->move == GU_MOVE_HUG_DOWN) {          // the first half of it is where he goes down
        part = clamp(part * 2, 0, 1);
        p->root[1] = p->body.pos[1] = at[1] - HANG_LOW * part * part * (3 - 2 * part);
    }
    p->body.pos[1] += 0.05f;
}

// At the upper end: on to a ledge or a floor, if there is one
static bool climb_off(GuPlayer *p, const GuPlace *w)
{
    static const float WAY[4][2] = { { 1, 0 }, { 0, 1 }, { 0, -1 }, { -1, 0 } };        // a floor ahead, else to a side, else behind
    const GuCollide *c = w->level->collide;
    const GuClimb *k = &w->level->climbs[p->climb];
    const float *pos = p->body.pos, *gone = w->moves->gone[GU_MOVE_LADDER_OFF];
    for (int i = 0; i < w->ledges->count; i++) {
        const GuLedge *l = &w->ledges->all[i];
        float at[3];
        if (l->off || !(l->surface & GU_CAN_HANG) || dot(l->out, k->way) > -0.5f || length(l) < 12) continue;
        float f = ledge_near(l, pos, at), high = at[1] - pos[1];
        if (high < 60 || high > 150 || hypotf(at[0] - pos[0], at[2] - pos[2]) > 40 || !ledge_free(c, l, at)) continue;
        hang(p, w, i, f, GU_MOVE_HANG);
        return true;
    }
    for (int i = 0; i < 4; i++) {
        float x = k->way[0] * WAY[i][0] + k->way[2] * WAY[i][1], z = k->way[2] * WAY[i][0] - k->way[0] * WAY[i][1], away = i ? 34.0f : 26.0f;
        float to[3] = { k->top[0] + x * away, k->top[1] + 24, k->top[2] + z * away }, down[3] = { 0, -60, 0 };
        GuHit h;
        if (taken(c, to[0], to[1], to[2], GU_TRANE_RADIUS, GU_TRANE_HEIGHT)) continue;
        gu_collide_trace(c, to, down, GU_TRANE_RADIUS, GU_TRANE_HEIGHT, &h);
        if (h.solid < 0 || h.normal[1] < GU_STEEPEST) continue;
        to[1] -= 60 * h.part;
        get_up(p, w, GU_MOVE_LADDER_OFF, (float[3]){ k->top[0] + k->way[0] * gone[0], pos[1], k->top[2] + k->way[2] * gone[0] }, to, 108, GU_TRANE_HEIGHT);
        return true;
    }
    return false;
}

static void climbing(GuPlayer *p, const GuPlace *w, const GuControl *in, bool first, float t)
{
    const GuClimb *k = &w->level->climbs[p->climb];
    const GuMoves *m = w->moves;
    GuMove still = climb_move(w, p->climb), up = (GuMove)(still + 1), move = still;
    float *y = &p->body.pos[1], last = (float)(m->anim[up].frames - 1);
    if (k->off) { if (!let_go(p, w, STILL, GU_MOVE_JUMP)) p->doing = GU_ON_FOOT; return; }
    if (first && in->drop && !p->looks && let_go(p, w, STILL, GU_MOVE_JUMP)) return;
    if (look(p, w, in, first, fabsf(in->up) > 0.6f, (GuMove)(still == GU_MOVE_PIPE ? GU_MOVE_LOOK_PIPE : still == GU_MOVE_LADDER ? GU_MOVE_LOOK_LADDER : GU_MOVE_LOOK_POLE), LEAP_UP, LEAP_AWAY)) {
        if (p->doing != GU_CLIMBING) return;
        move = p->move;
    } else if (in->up > 0.4f) {
        if (*y < climb_high(k) - 0.01f) {
            move = up;
            *y = fminf(*y + (last > 1 && m->rise[up] > 1 ? m->rise[up] * GU_ANIM_FPS / last : 60) * t, climb_high(k));
        } else if (climb_off(p, w)) return;
    } else if (in->up < -0.4f) {
        float down[3] = { 0, -SLIDE * t, 0 };
        GuHit h;
        move = (GuMove)(still + 2);
        gu_collide_trace(w->level->collide, p->body.pos, down, 8, 40, &h);
        *y += down[1] * h.part;
        if (h.part < 1 || *y <= climb_low(k)) {
            if (*y < climb_low(k)) *y = climb_low(k);
            if (let_go(p, w, STILL, GU_MOVE_JUMP)) return;
            move = still;
        }
    }
    set_move(p, m, move);
    play(p, m, t);
    float off = forward_at(p, m);
    for (int i = 0; i < 3; i++) p->root[i] = k->top[i] + k->way[i] * off;
    p->root[1] = *y;
    if (move == up && last > 1) p->root[1] -= m->hips[up] - m->hips[still] + m->rise[up] * p->frame / last;     // it goes up by itself
}

static void getting_up(GuPlayer *p, const GuPlace *w, float t)
{
    const GuMoves *m = w->moves;
    play(p, m, t);
    const float *gone = m->gone[p->move];
    float last = (float)(m->anim[p->move].frames - 1), part = last > 1 ? p->frame / last : 1;
    float ahead = fabsf(gone[1] - gone[0]) > 1 ? clamp((forward_at(p, m) - gone[0]) / (gone[1] - gone[0]), 0, 1) : part;
    part = part * part * (3 - 2 * part);
    p->root[0] = p->from[0] + (p->to[0] - p->from[0]) * ahead;
    p->root[1] = p->from[1] + (p->to[1] - p->lift - p->from[1]) * part;
    p->root[2] = p->from[2] + (p->to[2] - p->from[2]) * ahead;
    memcpy(p->body.pos, p->root, 12);           // for the camera. Nothing is in the way: that was checked before
    p->body.pos[1] += p->lift * part;
    if (!p->ended) return;
    memcpy(p->body.pos, p->to, 12);
    memcpy(p->root, p->to, 12);
    p->doing = GU_ON_FOOT;
    p->body.ground = true;
    set_move(p, m, p->body.height < GU_TRANE_HEIGHT ? GU_MOVE_CROUCH : GU_MOVE_IDLE);
}

bool gu_player_start(GuPlayer *p, const GuPlace *w, const float *pos, float turn)
{
    memset(p, 0, sizeof(*p));
    p->turn = turn;
    p->rate = 1;
    bool ok = gu_walk_start(w->level->collide, &p->body, pos);
    float down[3] = { 0, -40, 0 };
    GuHit h;
    gu_collide_trace(w->level->collide, p->body.pos, down, GU_TRANE_RADIUS, p->body.height, &h);
    if (ok && h.solid >= 0 && h.normal[1] > 0.7f) { p->body.pos[1] += down[1] * h.part + 0.05f; p->body.ground = true; }     // it may be a train that leaves at once
    memcpy(p->root, p->body.pos, 12);
    return ok;
}

static void step(GuPlayer *p, const GuPlace *w, const GuControl *in, bool first, float t)
{
    switch (p->doing) {
    case GU_ON_FOOT:    on_foot(p, w, in, first, t); break;
    case GU_HANGING:    hanging(p, w, in, first, t); break;
    case GU_CLIMBING:   climbing(p, w, in, first, t); break;
    case GU_GETTING_UP: getting_up(p, w, t); break;
    case GU_ACTING:     acting(p, w, t); break;
    case GU_HUGGING:    hugging(p, w, in, first, t); break;
    }
}

void gu_player_step(GuPlayer *p, const GuPlace *w, const GuControl *in, float seconds)
{
    static const GuControl NOTHING = { 0 };
    for (int i = 0; i < 12 && seconds > 1e-5f; i++) {
        float t = seconds < 1 / 60.0f ? seconds : 1 / 60.0f;
        GuDoing was = p->doing;
        if (p->wait > 0) p->wait -= t;
        step(p, w, in, !i, t);
        if (p->doing != was) {                  // put the model where the new thing wants it, before it is drawn
            if (p->doing == GU_ON_FOOT) memcpy(p->root, p->body.pos, 12);
            else step(p, w, &NOTHING, false, 0);
        }
        seconds -= t;
    }
}

// ---- drawing ----

void gu_player_pose(GuPlayer *p, const GuPlace *w, float seconds, float *matrix)
{
    const GuMoves *m = w->moves;
    GuMove move = p->move < GU_MOVES && m->anim[p->move].frames ? p->move : GU_MOVE_IDLE;
    const GuAnimBinding *own = p->doing == GU_ACTING ? gu_skin_bind(w->skin, p->act) : NULL, *heavy = NULL, *grip = NULL;
    int carried = 0;
    if (!own && p->carry && p->doing == GU_ON_FOOT && p->body.ground) {
        carried = hypotf(p->body.speed[0], p->body.speed[2]) > 15 ? p->carryMove : p->carry;
        heavy = gu_skin_bind(w->skin, carried - 1);
    }
    if (carried != p->carried) { p->carried = carried; p->carryFrame = 0; p->pose.changed = true; }
    if (!own && p->grip && p->doing == GU_ON_FOOT) grip = gu_skin_bind(w->skin, p->grip - 1);
    p->pose.held = grip ? &w->skin->bank->all[p->grip - 1].anim : NULL;
    p->pose.heldBind = grip;
    float a[3];
    facing(p->turn, a);
    float root[12] = { a[2], 0, -a[0], 0, 1, 0, a[0], 0, a[2], p->root[0], p->root[1], p->root[2] };
    if (own) gu_pose(&p->pose, &w->skin->bank->all[p->act].anim, own, m->mesh, p->frame, root, seconds);
    else if (heavy) {
        const GuAnim *q = &w->skin->bank->all[carried - 1].anim;
        p->carryFrame = fmodf(p->carryFrame + seconds * GU_ANIM_FPS, fmaxf((float)(q->frames - 1), 1));
        gu_pose(&p->pose, q, heavy, m->mesh, p->carryFrame, root, seconds);
    } else gu_pose(&p->pose, &m->anim[move], &m->bind[move], m->mesh, move == p->move ? p->frame : 0, root, seconds);
    memcpy(matrix, root, sizeof(root));
}
