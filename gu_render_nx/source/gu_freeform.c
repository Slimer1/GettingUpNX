// Freeform tags. See gu_freeform.h.
#include <math.h>
#include <stdio.h>
#include "gu_gpu.h"
#include "gu_graffiti_in.h"
#include "gu_people.h"
#include "gu_logic_in.h"

// Guesses
#define STANDS_OFF 34.0f        // how far from the wall he stands
#define BESIDE     20.0f        // he stands this far to the left of it, or nobody would see it
#define REACHES    80.0f        // how far away a wall can be when he begins
#define AIM_SPEED  110.0f
#define LOWEST     10.0f        // what he can reach, above his feet
#define HIGHEST    112.0f
#define PAUSE      0.45f        // seconds between two tags
#define FAR_AWAY   2500.0f
#define WORTH_IT   140.0f       // how near a sketch is when he is told what to press

static const char *const NAMES[GU_FREE_KINDS] = { "marker", "poster", "stencil", "sticker", "aerosol", "etching" };     // of the files, and of his animations
static const uint8_t COLORS[8][3] = { { 254, 244, 248 }, { 0, 0, 0 }, { 255, 128, 0 }, { 98, 185, 214 }, { 7, 2, 252 }, { 57, 181, 74 }, { 123, 97, 191 }, { 255, 232, 185 } };     // <FreeFormColors>
static const float WHOLE[4] = { 0, 0, 1, 1 };

static float dot(const float *a, const float *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static float clamp(float v, float low, float high) { return v < low ? low : v > high ? high : v; }
static bool one_color(int kind) { return kind == GU_FREE_MARKER || kind == GU_FREE_AEROSOL || kind == GU_FREE_STENCIL; }        // white in the files

int gu_freeform_bits(int kind) { return kind == GU_FREE_ETCHING ? 1 : 1 << kind; }      // the game has it as a marker for glass

// ---- loading ----

static const char *animation(int kind) { return NAMES[kind == GU_FREE_ETCHING ? GU_FREE_MARKER : kind]; }

static int anim_of(const GuLogic *g, int height, const char *what)
{
    static const char *const HIGH[3] = { "crouch", "stand", "reach" };
    char name[32];
    snprintf(name, sizeof(name), "tr_ff_%s_%s", HIGH[height], what);
    return gu_bank_find(&g->people->bank, name);
}

static void add_design(GuLogic *g, const Files *files, int kind, const Xml *t, const char *name)
{
    GuFreeform *f = &g->graffiti->free;
    if (f->many[kind] >= GU_FREE_DESIGNS) return;
    for (int i = 0; i < f->many[kind]; i++) if (!strcmp(f->art[f->first[kind] + i].name, name)) return;
    GuFreeArt *a = &f->art[f->artCount];
    *a = (GuFreeArt){ .kind = (uint8_t)kind, .width = (float)number_of(t, "Width", 30), .height = (float)number_of(t, "Height", 30) };
    snprintf(a->name, sizeof(a->name), "%s", name);
    if (a->width < 4 || a->width > 100 || a->height < 4 || a->height > 100) a->width = a->height = 30;
    a->texture = gu_graffiti_picture(g->graffiti, files, name, kind == GU_FREE_STENCIL ? "_a" : "", 0, 0, NULL);
    if (!a->texture) return;
    if (kind == GU_FREE_STENCIL) a->sketch = gu_graffiti_picture(g->graffiti, files, name, "_c", 0, 0, NULL);
    if (kind == GU_FREE_STICKER || kind == GU_FREE_POSTER) a->sketch = gu_graffiti_picture(g->graffiti, files, name, "_s", 0, 0, NULL);
    f->artCount++;
    f->many[kind]++;
}

// Those he has chosen in his black book. A stencil has _a behind its name there
static void add_chosen(GuLogic *g, const Files *files, int kind, const char *xml, const char *xmlEnd)
{
    char want[24], name[40];
    snprintf(want, sizeof(want), "ff_%s", NAMES[kind]);
    for (int i = 0; i < GU_BOOK_PIECES * GU_BOOK_PICKS; i++) {
        const char *pick = gu_book.pick[i / GU_BOOK_PICKS][i % GU_BOOK_PICKS];
        size_t n = strlen(pick);
        if (strncmp(pick, want, strlen(want))) continue;
        if (n > 2 && !strcmp(pick + n - 2, "_a")) n -= 2;
        Xml x = { xml, xmlEnd }, t;
        while (next_tag(&x, "Freeform", &t))
            if (value_of(&t, "TextureFile", name, sizeof(name)) && strlen(name) == n && !strncmp(name, pick, n)) { add_design(g, files, kind, &t, name); break; }
    }
}

// A level has his animations for the kinds he can use there. Of each he gets what he has chosen, and then the newest designs
void gu_freeform_load(GuLogic *g, int mission, const GuPakRecord *records, int count, const char *xml, const char *xmlEnd)
{
    GuFreeform *f = &g->graffiti->free;
    const Files files = { records, count };
    if (mission < 1 || mission > 11) mission = mission < 1 ? 1 : 11;
    for (int kind = 0; kind < GU_FREE_KINDS; kind++) {
        f->first[kind] = f->artCount;
        if (anim_of(g, 1, animation(kind)) < 0) continue;
        add_chosen(g, &files, kind, xml, xmlEnd);
        for (int step = 0; step < 22 && f->many[kind] < GU_FREE_DESIGNS; step++) {
            int of = step < mission ? mission - step : step + 1;        // then, if there are none, the first that come later
            if (step >= mission && (f->many[kind] || of > 11)) break;
            if (step >= mission && kind == GU_FREE_ETCHING) break;
            Xml x = { xml, xmlEnd }, t;
            char want[24], name[40];
            snprintf(want, sizeof(want), "ff_%sm%02d_", NAMES[kind], of);
            while (f->many[kind] < GU_FREE_DESIGNS && next_tag(&x, "Freeform", &t)) {
                if (!value_of(&t, "TextureFile", name, sizeof(name)) || strncmp(name, want, strlen(want))) continue;
                add_design(g, &files, kind, &t, name);
            }
        }
    }
    if (!f->artCount && anim_of(g, 1, "marker") >= 0) g->graffiti->missing++;
}

void gu_freeform_prepare(GuLogic *g)
{
    GuFreeform *f = &g->graffiti->free;
    int n = 0;
    for (int i = 0; i < g->count; i++) n += g->things[i].kind >= GU_T_FREE && g->things[i].kind <= GU_T_FREE_SKETCH;
    f->things = n ? malloc((size_t)n * sizeof(int)) : NULL;
    for (int i = 0; i < g->count && f->things; i++) if (g->things[i].kind >= GU_T_FREE && g->things[i].kind <= GU_T_FREE_SKETCH) f->things[f->thingCount++] = i;
    f->challenge = -1;
}

void gu_freeform_free(GuFreeform *f) { free(f->things); }

bool gu_freeform_offers(const GuLogic *g, int types)
{
    for (int k = 0; k < GU_FREE_KINDS; k++) if (types & gu_freeform_bits(k) && g->graffiti->free.many[k]) return true;
    return false;
}

void gu_freeform_start(GuLogic *g)
{
    GuFreeform *f = &g->graffiti->free;
    f->on = false;
    f->marks = f->next = 0;
    f->challenge = -1;
    f->news = 1e6f;
    f->wait = f->spray = 0;
    if (!f->many[f->kind]) for (int k = GU_FREE_KINDS - 1; k >= 0; k--) if (f->many[k]) f->kind = k;
}

// ---- challenges ----

static bool open_(const GuLogic *g, int challenge) { return challenge >= 0 && gu_logic_there(g, challenge) && !g->now[challenge].done; }

static void into(const float *m, const float *pos, float *out)          // as the matrix has it
{
    float d[3] = { pos[0] - m[9], pos[1] - m[10], pos[2] - m[11] };
    for (int i = 0; i < 3; i++) { float l = dot(m + 3 * i, m + 3 * i); out[i] = l > 1e-9f ? dot(d, m + 3 * i) / l : 0; }
}

static bool within(const GuLogic *g, int bound, const float *pos)
{
    const GuBound *b = &g->things[bound].bound;
    float m[12], at[3];
    gu_logic_place(g, bound, m);
    into(m, pos, at);
    return fabsf(at[0]) < b->length / 2 + 12 && at[1] > -12 && at[1] < b->height + 12 && fabsf(at[2]) < b->width / 2 + 16;
}

static void reached(GuLogic *g, int i, int was, int now)                // "Status Trigger"
{
    GuRange r = g->things[i].timed;
    for (int k = r.first; k < r.first + r.count; k++) if (g->timed[k].time > was && g->timed[k].time <= now) gu_logic_send_all(g, g->timed[k].ids, i, false);
}

static void over(GuLogic *g, int c, bool won)
{
    GuFreeform *f = &g->graffiti->free;
    g->now[c].done = true;
    g->now[c].running = false;
    f->challenge = c;
    f->news = 0;
    f->won = won;
    gu_logic_send_all(g, won ? g->things[c].after : g->things[c].skipped, c, false);
}

void gu_freeform_clock(GuLogic *g, float dt)
{
    GuFreeform *f = &g->graffiti->free;
    f->news += dt;
    f->time += dt;
    for (int i = 0; i < f->marks; i++) f->mark[i].age += dt;
    for (int i = 0; i < f->thingCount; i++) {
        int c = f->things[i];
        if (g->things[c].kind != GU_T_FREE || !g->now[c].running) continue;
        g->now[c].time += dt;
        if (g->things[c].seconds > 0 && g->now[c].time >= g->things[c].seconds) over(g, c, false);
    }
}

static void count(GuLogic *g, int kind, const float *pos)
{
    GuFreeform *f = &g->graffiti->free;
    for (int i = 0; i < f->thingCount; i++) {
        int b = f->things[i], c = g->things[b].target;
        if (g->things[b].kind != GU_T_FREE_BOUND || !gu_logic_there(g, b) || !open_(g, c)) continue;
        if (!(g->things[c].number & gu_freeform_bits(kind)) || !within(g, b, pos)) continue;
        GuThingNow *n = &g->now[c], *q = &g->now[b];
        if (g->things[b].count > 0 && q->count >= g->things[b].count) continue;
        if (!n->running) {
            n->running = true;
            n->time = 0;
            f->challenge = c;
            gu_logic_send_all(g, g->things[c].objects, c, false);
        }
        q->count++;
        reached(g, b, q->count - 1, q->count);
        if (!q->done) gu_logic_send_all(g, g->things[b].after, b, false);
        q->done = true;
        n->count++;
        reached(g, c, n->count - 1, n->count);
        if (g->things[c].count > 0 && n->count >= g->things[c].count) over(g, c, true);
    }
}

bool gu_freeform_put(GuLogic *g, int kind, const float *m, int thing)
{
    GuFreeform *f = &g->graffiti->free;
    if (kind < 0 || kind >= GU_FREE_KINDS || !f->many[kind]) return false;
    GuFreeMark *k = &f->mark[f->next];
    *k = (GuFreeMark){ .art = f->first[kind] + f->design[kind], .thing = thing, .color = (uint8_t)f->color };
    memcpy(k->m, m, 48);
    if (thing >= 0) {                           // back to where that stood at the start
        const float *c = g->now[thing].change;
        float d[3] = { m[9] - c[9], m[10] - c[10], m[11] - c[11] };
        for (int r = 0; r < 4; r++) for (int i = 0; i < 3; i++) k->m[3 * r + i] = dot(r < 3 ? m + 3 * r : d, c + 3 * i);
    }
    f->next = (f->next + 1) % GU_FREE_MARKS;
    if (f->marks < GU_FREE_MARKS) f->marks++;
    count(g, kind, m + 9);
    return true;
}

// ---- at the wall ----

static void frame(const float *at, const float *out, float *m)          // upright on a wall that faces out
{
    float up[3] = { -out[0] * out[1], 1 - out[1] * out[1], -out[2] * out[1] }, l = sqrtf(dot(up, up));
    for (int k = 0; k < 3; k++) { up[k] /= l; m[3 + k] = up[k]; m[6 + k] = out[k]; m[9 + k] = at[k]; }
    m[0] = up[1] * out[2] - up[2] * out[1];
    m[1] = up[2] * out[0] - up[0] * out[2];
    m[2] = up[0] * out[1] - up[1] * out[0];
}

// What is there along a line. at: the place on it
static bool look(const GuLogic *g, const float *from, const float *move, float *at, float *out, int *thing)
{
    const GuCollide *c = g->level->collide;
    const float low[3] = { from[0], from[1] - 1, from[2] };
    GuHit h;
    gu_collide_look(c, low, move, 1, 2, &h);
    if (h.solid < 0 || h.inside) return false;
    for (int k = 0; k < 3; k++) { out[k] = h.normal[k]; at[k] = from[k] + move[k] * h.part - out[k]; }
    *thing = c->solids[h.solid].thing;
    return true;
}

// The same, but only if something can be seen there. at is then on what is drawn, which is not always where it is solid
static bool look_seen(const GuLogic *g, const float *from, const float *move, float *at, float *out, int *thing)
{
    float off;
    if (!look(g, from, move, at, out, thing)) return false;
    if (*thing >= 0) return true;               // a door or the like: what is not drawn of those is known
    if (!gu_seen_at(&g->level->seen, at, out, 14, &off)) return false;
    for (int k = 0; k < 3; k++) at[k] += out[k] * off;
    return true;
}

static bool wall_at(const GuLogic *g, const GuPlayer *p, float height, float *wall)
{
    static const float TURN[9] = { 0, 0.35f, -0.35f, 0.7f, -0.7f, 1.1f, -1.1f, 1.57f, -1.57f };
    float best = 1e9f, from[3] = { p->body.pos[0], p->body.pos[1] + height, p->body.pos[2] };
    for (int i = 0; i < 9; i++) {
        float a = p->turn + TURN[i], move[3] = { -sinf(a) * REACHES, 0, cosf(a) * REACHES }, at[3], out[3], d[3];
        int thing;
        if (!look(g, from, move, at, out, &thing) || fabsf(out[1]) > 0.4f) continue;
        for (int k = 0; k < 3; k++) { d[k] = at[k] - from[k]; move[k] = -out[k] * (REACHES + 10); }
        float far = dot(d, out), q[3], n[3];
        float before[3];                        // the spot on the wall: right before him
        for (int k = 0; k < 3; k++) before[k] = from[k] + out[k] * far;
        if (!look(g, from, move, q, n, &thing) || dot(n, out) < 0.9f || fabsf(dot(q, out) - dot(at, out)) > 3) {
            if (fabsf(TURN[i]) > 0.8f) continue;                // only its edge is there: a step further in, if he looks at it
            float in[3] = { at[0] - before[0], 0, at[2] - before[2] }, l = hypotf(in[0], in[2]);
            if (l < 1 || l > 45) continue;
            for (int k = 0; k < 3; k += 2) { before[k] += in[k] / l * (l + 16); q[k] = before[k] + out[k] * fminf(-far, 30); }
            q[1] = from[1];
            float spot[3];
            if (!look(g, q, move, spot, n, &thing) || dot(n, out) < 0.9f || fabsf(dot(spot, out) - dot(at, out)) > 3) continue;
            far -= 20;
        }
        memcpy(q, before, 12);
        if (thing < 0 && !gu_seen_at(&g->level->seen, q, out, 14, NULL)) continue;
        float away = -far + fabsf(TURN[i]) * 25;                // rather the one he looks at
        if (away >= best) continue;
        best = away;
        memcpy(d, before, 12);
        d[1] = p->body.pos[1];
        frame(d, out, wall);
    }
    return best < 1e8f;
}

static bool find_wall(const GuLogic *g, const GuPlayer *p, float *wall)        // as high as he tags, so that a barrel before it is not taken for it
{
    if (p->doing == GU_HANGING) return wall_at(g, p, 92, wall) || wall_at(g, p, 60, wall);
    return wall_at(g, p, 62, wall) || wall_at(g, p, 46, wall) || wall_at(g, p, 30, wall);
}

static bool on_it(const GuLogic *g, const float *m, float x, float y)           // does this corner lie on the wall as well?
{
    float from[3], move[3], at[3], out[3], d[3];
    int thing;
    for (int k = 0; k < 3; k++) { from[k] = m[9 + k] + m[k] * x + m[3 + k] * y + m[6 + k] * 10; move[k] = -m[6 + k] * 20; }
    if (!look_seen(g, from, move, at, out, &thing)) return false;
    for (int k = 0; k < 3; k++) d[k] = at[k] - m[9 + k];
    return fabsf(dot(d, m + 6)) < 4;
}

static void point_at(GuLogic *g)                // where the tag would go, and whether there is room
{
    GuFreeform *f = &g->graffiti->free;
    const GuFreeArt *a = &f->art[f->first[f->kind] + f->design[f->kind]];
    const float *w = f->wall;
    float from[3], move[3], at[3], out[3];
    f->fits = false;
    for (int k = 0; k < 3; k++) { at[k] = w[9 + k] + w[k] * f->aim[0] + w[3 + k] * f->aim[1]; from[k] = at[k] + w[6 + k] * 24; move[k] = -w[6 + k] * 48; }
    frame(at, w + 6, f->spot);
    if (!look_seen(g, from, move, at, out, &f->thing) || dot(out, w + 6) < 0.6f) return;
    frame(at, out, f->spot);
    for (int size = 4; size > 1 && !f->fits; size--) {          // whole, or smaller where there is little room
        int c = 0;
        for (; c < 4 && on_it(g, f->spot, (c & 1 ? 0.11f : -0.11f) * size * a->width, (c & 2 ? 0.11f : -0.11f) * size * a->height); c++) ;
        f->fits = c == 4;
        for (int k = 0; k < 6 && f->fits; k++) f->spot[k] *= size / 4.0f;
    }
}

static void pick_kind(GuFreeform *f, int way)
{
    for (int i = 0; i < GU_FREE_KINDS; i++) { f->kind = (f->kind + way + GU_FREE_KINDS) % GU_FREE_KINDS; if (f->many[f->kind]) return; }
}

// A place worth it that he can reach: he points there first, with what it asks for
static void begin_at(GuLogic *g)
{
    GuFreeform *f = &g->graffiti->free;
    float best = 70;
    int types = 0;
    f->aim[0] = 0;
    f->aim[1] = f->hangs ? 92.0f : 62.0f;
    for (int i = 0; i < f->thingCount; i++) {
        int s = f->things[i], c = g->things[s].target;
        float m[12], at[3];
        if (!open_(g, c) || !gu_logic_there(g, s)) continue;
        gu_logic_place(g, s, m);
        if (g->things[s].kind == GU_T_FREE_BOUND) {
            float mid[3];
            for (int k = 0; k < 3; k++) mid[k] = f->wall[9 + k] + f->wall[3 + k] * f->aim[1];
            if (!types && within(g, s, mid)) types = g->things[c].number;
            continue;
        }
        if (g->things[s].kind != GU_T_FREE_SKETCH) continue;
        bool taken = false;
        for (int k = 0; k < f->marks; k++) taken |= hypotf(f->mark[k].m[9] - m[9], f->mark[k].m[11] - m[11]) < 20 && fabsf(f->mark[k].m[10] - m[10]) < 30;
        into(f->wall, m + 9, at);
        if (taken || fabsf(at[2]) > 12 || fabsf(at[0]) > best || at[1] < LOWEST || at[1] > HIGHEST || dot(m + 6, f->wall + 6) < 0.5f) continue;
        best = fabsf(at[0]);
        f->aim[0] = at[0];
        f->aim[1] = at[1];
        types = g->things[s].number ? g->things[s].number : g->things[c].number;
    }
    for (int i = 0; best == 70 && i < 5; i++) {         // where there is wall: a railing is lower than he
        static const float HIGH[5] = { 0, 14, 26, 36, 46 };
        f->aim[1] = (f->hangs ? 92.0f : 62.0f) - HIGH[i];
        point_at(g);
        if (f->fits) break;
        if (i == 4) f->aim[1] = f->hangs ? 92.0f : 62.0f;
    }
    if (types && !(types & gu_freeform_bits(f->kind))) for (int k = 0; k < GU_FREE_KINDS; k++) if (types & gu_freeform_bits(k) && f->many[k]) { f->kind = k; break; }
}

static bool sketch_near(const GuLogic *g, const float *pos)
{
    const GuFreeform *f = &g->graffiti->free;
    for (int i = 0; i < f->thingCount; i++) {
        const GuThing *t = &g->things[f->things[i]];
        float m[12];
        if (t->kind != GU_T_FREE_SKETCH || !gu_logic_there(g, f->things[i]) || !open_(g, t->target) || !gu_freeform_offers(g, g->things[t->target].number)) continue;
        gu_logic_place(g, f->things[i], m);
        if (hypotf(m[9] - pos[0], m[11] - pos[2]) < WORTH_IT && m[10] > pos[1] && m[10] < pos[1] + 130) return true;
    }
    return false;
}

static bool pose(GuLogic *g, GuPlayer *p, const char *what, float rate)
{
    int n = anim_of(g, g->graffiti->free.height, what);
    if (n < 0) n = anim_of(g, 1, what);
    return n >= 0 && gu_player_act(p, &g->people->trane, n, rate);
}

static void leave(GuLogic *g, GuPlayer *p)
{
    GuFreeform *f = &g->graffiti->free;
    f->on = false;
    f->spray = 0;
    if (f->hangs) return;
    p->steered = p->loops = false;
    if (!g->people->down) gu_player_stop(p, g->people->moves);
}

static void place(GuLogic *g, GuPlayer *p)
{
    static const char *const SOUND[GU_FREE_KINDS] = { "marker_apply_1", "wheat_paste_apply_poster", "stencil_apply", "sticker_apply", NULL, "marker_apply_2" };
    GuFreeform *f = &g->graffiti->free;
    if (!gu_freeform_put(g, f->kind, f->spot, f->thing)) return;
    f->wait = PAUSE;
    if (SOUND[f->kind]) gu_logic_noise(g, SOUND[f->kind], p->body.pos, 1);
    if (f->kind == GU_FREE_AEROSOL || f->kind == GU_FREE_STENCIL) f->spray = 0.5f;
    if (!f->hangs) pose(g, p, animation(f->kind), 1.4f);
}

bool gu_freeform_step(GuLogic *g, GuPlayer *p, const GuUse *u, bool can, float dt)
{
    GuFreeform *f = &g->graffiti->free;
    GuPeople *w = g->people;
    float at[3];
    if (!f->artCount) return false;
    if (g->bag && u->side) { pick_kind(f, u->side); gu_logic_noise(g, "spray_can_shake_1", p->body.pos, 0.4f); }
    if (!f->on) {
        bool hangs = p->doing == GU_HANGING && (p->move == GU_MOVE_HANG || p->move == GU_MOVE_FREE);
        if (!can && !hangs) return false;
        if (!u->paint) { if (!g->prompt && sketch_near(g, p->body.pos)) g->prompt = "Hold \\{COMMAND_RELOAD}   Tag"; return false; }
        if (!find_wall(g, p, f->wall)) { if (!g->prompt) g->prompt = "Stand at a wall to tag it"; return false; }
        f->hangs = hangs;
        f->height = 1;
        if (!hangs && !pose(g, p, "idle", 1)) return false;
        f->on = true;
        f->glued = false;
        f->wait = 0.15f;
        begin_at(g);
    }
    if (!u->paint || w->down || p->doing != (f->hangs ? GU_HANGING : GU_ACTING)) { leave(g, p); return false; }
    g->prompt = NULL;
    f->wait -= dt;
    f->spray -= dt;
    if (u->side) { f->design[f->kind] = (f->design[f->kind] + u->side + f->many[f->kind]) % f->many[f->kind]; f->glued = false; }
    if (u->high) f->color = (f->color + u->high + 8) % 8;
    // Seen from in front of the wall, its x goes to the left
    into(f->wall, p->body.pos, at);
    if (!f->glued) {                            // a poster stays where the glue is
        f->aim[0] -= u->stick[0] * AIM_SPEED * dt;
        f->aim[1] = clamp(f->aim[1] + u->stick[1] * AIM_SPEED * dt, LOWEST, f->hangs ? 124.0f : HIGHEST);
    }
    float most = f->hangs ? 34.0f : 44.0f;
    f->aim[0] = clamp(f->aim[0], at[0] - most, at[0] + most);
    point_at(g);
    if (!f->hangs) {                            // he goes along
        float off = f->aim[0] + BESIDE - at[0], go = fabsf(off) > 8 ? off - (off > 0 ? 8 : -8) : 0, in = STANDS_OFF - at[2], l = hypotf(f->wall[0], f->wall[2]), o = hypotf(f->wall[6], f->wall[8]);
        p->steered = true;
        for (int k = 0; k < 3; k += 2) p->drive[k] = clamp(go * 8, -120, 120) * f->wall[k] / l + clamp(in * 5, -90, 90) * f->wall[6 + k] / o;
        p->turn = atan2f(f->wall[6], -f->wall[8]);
        int height = f->aim[1] < 38 ? 0 : f->aim[1] < 80 ? 1 : 2;
        if (p->ended || (p->loops && height != f->height)) { f->height = height; pose(g, p, "idle", 1); p->loops = p->steered = true; }
        else if (f->wait <= 0 && !p->loops && p->frame < 1) p->loops = true;
    }
    if (f->glued && u->kick) { f->glued = false; place(g, p); if (!f->hangs) p->steered = true; }       // with the squeegee
    else if (u->punch && f->wait <= 0) {
        if (f->fits && f->kind == GU_FREE_POSTER) { if (!f->glued) gu_logic_noise(g, "wheat_paste_apply", p->body.pos, 1); f->glued = true; }
        else if (f->fits) place(g, p); else gu_logic_noise(g, "spray_can_shake_2", p->body.pos, 0.6f);
        if (!f->hangs) p->steered = true;
    }
    g->graffiti->spraying = f->spray > 0;
    return true;
}

void gu_freeform_view(const GuLogic *g, float *middle, float *away, float *turn)
{
    const GuFreeform *f = &g->graffiti->free;
    const float *w = f->wall;
    for (int k = 0; k < 3; k++) middle[k] = w[9 + k] + w[k] * (f->aim[0] + 4) + w[3 + k] * (f->aim[1] * 0.6f + 26);
    *away = 130;
    *turn = atan2f(w[6], -w[8]) + 0.45f;           // from the side he does not stand at
}

// ---- drawing ----

static void draw(const float *m, const GuFreeArt *a, int texture, float part, float out, const uint8_t *rgb, float alpha)        // part: how much of it is there, from the left
{
    const float k[4] = { alpha, alpha, alpha, alpha }, uv[4] = { 0, 0, part, 1 };
    float w = a->width, h = a->height;
    gu_graffiti_quad(m, texture, w / 2, w / 2 - w * part, h / 2, -h / 2, out, part < 1 ? uv : WHOLE, rgb, k);
}

static bool seen(const float *m, const float *eye, float *out)          // out: how far before the wall it must be drawn
{
    float d[3] = { eye[0] - m[9], eye[1] - m[10], eye[2] - m[11] }, away = sqrtf(dot(d, d));
    *out = 0.5f + away / 900;
    return away < FAR_AWAY && dot(d, m + 6) > 0;
}

void gu_freeform_draw(const GuLogic *g, const float *eye)
{
    const GuFreeform *f = &g->graffiti->free;
    uint8_t lit[3], rgb[3], glow[3] = { 255, 168, 75 };
    float m[12], out;
    if (!f->artCount) return;
    lit[0] = lit[1] = lit[2] = (uint8_t)(255 * g->graffiti->light);
    for (int i = 0; i < f->thingCount; i++) {   // the places worth it
        const GuThing *t = &g->things[f->things[i]];
        if (t->kind != GU_T_FREE_SKETCH || !gu_logic_there(g, f->things[i]) || !open_(g, t->target)) continue;
        int types = t->number ? t->number : g->things[t->target].number, kind = 0;
        while (kind < GU_FREE_KINDS && !(types & gu_freeform_bits(kind) && f->many[kind])) kind++;
        if (kind == GU_FREE_KINDS) continue;
        gu_logic_place(g, f->things[i], m);
        bool taken = false;
        for (int k = 0; k < f->marks; k++) taken |= hypotf(f->mark[k].m[9] - m[9], f->mark[k].m[11] - m[11]) < 20 && fabsf(f->mark[k].m[10] - m[10]) < 30;
        if (taken || !seen(m, eye, &out)) continue;
        const GuFreeArt *a = &f->art[f->first[kind]];
        draw(m, a, a->sketch && kind != GU_FREE_STENCIL ? a->sketch : a->texture, 1, out, glow, 0.5f + 0.25f * sinf(f->time * 4));
    }
    for (int n = 0; n < f->marks; n++) {        // the oldest first
        const GuFreeMark *k = &f->mark[(f->next - f->marks + n + GU_FREE_MARKS) % GU_FREE_MARKS];
        const GuFreeArt *a = &f->art[k->art];
        memcpy(m, k->m, 48);
        if (k->thing >= 0) {
            const float *c = g->now[k->thing].change;
            if (!gu_logic_there(g, k->thing)) continue;
            for (int r = 0; r < 4; r++) for (int e = 0; e < 3; e++) m[3 * r + e] = k->m[3 * r] * c[e] + k->m[3 * r + 1] * c[3 + e] + k->m[3 * r + 2] * c[6 + e] + (r == 3 ? c[9 + e] : 0);
        }
        if (!seen(m, eye, &out)) continue;
        for (int e = 0; e < 3; e++) rgb[e] = one_color(a->kind) ? (uint8_t)(COLORS[k->color][e] * g->graffiti->light) : lit[e];
        bool grows = a->kind == GU_FREE_MARKER || a->kind == GU_FREE_AEROSOL || a->kind == GU_FREE_ETCHING;
        draw(m, a, a->texture, grows && k->age < 0.5f ? k->age * 2 : 1, out + 0.2f + 0.3f * n / GU_FREE_MARKS, rgb, 1);
        if (a->kind == GU_FREE_STENCIL && a->sketch && k->age < 0.7f) draw(m, a, a->sketch, 1, out + 1, lit, k->age < 0.5f ? 1 : (0.7f - k->age) * 5);      // he holds the card
    }
    if (f->on && f->wait <= 0.1f && seen(f->spot, eye, &out)) {
        const GuFreeArt *a = &f->art[f->first[f->kind] + f->design[f->kind]];
        const uint8_t no[3] = { 230, 40, 30 };
        bool own = a->sketch && f->fits;        // the sketches are white lines; a card or a sticker is shown as it is
        draw(f->spot, a, own && a->kind != GU_FREE_STENCIL ? a->texture : own ? a->sketch : a->texture, 1, out + 2, !f->fits ? no : one_color(a->kind) && !own ? COLORS[f->color] : lit, f->fits ? 0.65f + 0.15f * sinf(f->time * 6) : 0.5f);
    }
    gu_graffiti_flush();
}
