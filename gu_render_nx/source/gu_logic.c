// The things of a level at work. See gu_logic.h.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_people.h"
#include "gu_graffiti.h"
#include "gu_gear.h"
#include "gu_scene.h"
#include "gu_logic_in.h"

#define TF_TOGGLES 1            // "Trigger Flags": as a source, the second time it untriggers
#define TF_ONCE    2            // can be triggered only once
#define TF_DEAF    4            // ignores being untriggered
#define TF_UNDO    8            // as a source, untriggers
#define TF_START   0x20         // triggered when the level begins
#define REACH      70.0f        // how near the use button works. A guess
#define SENSES     6.0f         // seconds that intuition lasts after a short press. A guess
#define HEAL       8.0f         // per second, after a while. A guess, as nothing shows his health yet

static const float NOWHERE[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0 };

static float dot(const float *a, const float *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static float clamp(float v, float low, float high) { return v < low ? low : v > high ? high : v; }

static void times(const float *a, const float *b, float *out)           // 4 rows of 3. out is neither of them
{
    for (int i = 0; i < 4; i++) for (int k = 0; k < 3; k++)
        out[3 * i + k] = a[3 * i] * b[k] + a[3 * i + 1] * b[3 + k] + a[3 * i + 2] * b[6 + k] + (i == 3 ? b[9 + k] : 0);
}
static void turn_point(const float *p, const float *m, float *out)      // without moving it
{
    float r[3];
    for (int k = 0; k < 3; k++) r[k] = p[0] * m[k] + p[1] * m[3 + k] + p[2] * m[6 + k];
    memcpy(out, r, 12);
}
static void move_point(const float *p, const float *m, float *out)
{
    turn_point(p, m, out);
    for (int k = 0; k < 3; k++) out[k] += m[9 + k];
}
static void back(const float *m, float *out)                            // of a matrix that only turns and moves
{
    for (int i = 0; i < 3; i++) for (int k = 0; k < 3; k++) out[3 * i + k] = m[3 * k + i];
    for (int k = 0; k < 3; k++) out[9 + k] = -(m[9] * out[k] + m[10] * out[3 + k] + m[11] * out[6 + k]);
}

static float chance(GuLogic *g) { g->random = g->random * 1103515245u + 12345u; return (float)(g->random >> 16) / 65536.0f; }

static void tell(GuLogic *g, GuDoKind kind, int thing, const char *text, float amount, float seconds)
{
    if (g->todoCount < GU_MAX_DO) g->todo[g->todoCount++] = (GuDo){ .kind = kind, .thing = thing, .text = text, .amount = amount, .seconds = seconds };
}

bool gu_logic_next(GuLogic *g, GuDo *out)
{
    if (g->todoNext >= g->todoCount) { g->todoNext = g->todoCount = 0; return false; }
    *out = g->todo[g->todoNext++];
    return true;
}

// ---- showing, hiding and moving ----

static bool there(const GuLogic *g, int t) { return !g->now[t].ghost && !g->now[t].dead; }

static void show(GuLogic *g, int i)             // after it has come or gone
{
    const GuThing *t = &g->things[i];
    bool on = there(g, i);
    if (t->object >= 0) g->objects[t->object].seen = on;
    if (t->climb >= 0) g->level->climbs[t->climb].off = !on;
    for (int k = 0; k < t->solids.count; k++) g->level->collide->solids[t->solids.first + k].off = !on;
    for (int k = 0; k < t->ledges.count; k++) g->held->all[t->ledges.first + k].off = !on;
    if (t->sound >= 0 && !on) tell(g, GU_DO_SOUND_STOP, i, NULL, 0, -1);
}

static void ghost(GuLogic *g, int i, bool on) { if (g->now[i].ghost != on) { g->now[i].ghost = on; show(g, i); } }
static void kill(GuLogic *g, int i) { if (!g->now[i].dead) { g->now[i].dead = true; show(g, i); } }
static void take_away(GuLogic *g, int i)        // a pickup and what is shown of it
{
    const GuThing *t = &g->things[i];
    for (int k = 0; k < t->objects.count; k++) if (g->ids[t->objects.first + k] != GU_NOTHING) kill(g, (int)g->ids[t->objects.first + k]);
    kill(g, i);
}

static void put(GuLogic *g, int i, const float *change)                 // change: from where everything stood at the start
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    GuCollide *c = g->level->collide;
    if (!memcmp(n->change, change, 48)) return;
    memcpy(n->change, change, 48);
    n->moved = true;
    if (t->object >= 0) times(g->level->objects[t->object].matrix, change, g->objects[t->object].matrix);
    for (int k = t->solids.first; k < t->solids.first + t->solids.count; k++) {
        const GuSolid *a = &g->solids[k];
        GuSolid *b = &c->solids[k];
        for (int q = a->firstPlane; q < a->firstPlane + a->planeCount; q++) {
            const GuPlane *p = &g->planes[q];
            GuPlane *o = &c->planes[q];
            float v[3] = { p->x, p->y, p->z };
            turn_point(v, change, v);
            o->x = v[0]; o->y = v[1]; o->z = v[2];
            o->d = p->d + dot(v, change + 9);
            o->side = sqrtf(v[0] * v[0] + v[2] * v[2]);
        }
        for (int r = 0; r < 3; r++) {           // the box around its turned box
            b->min[r] = b->max[r] = change[9 + r];
            for (int s = 0; s < 3; s++) {
                float x = a->min[s] * change[3 * s + r], y = a->max[s] * change[3 * s + r];
                b->min[r] += x < y ? x : y;
                b->max[r] += x < y ? y : x;
            }
        }
        turn_point(a->way, change, b->way);
    }
    for (int k = t->ledges.first; k < t->ledges.first + t->ledges.count; k++) {
        const GuLedge *a = &g->ledges[k];
        GuLedge *b = &g->held->all[k];
        move_point(a->a, change, b->a);
        move_point(a->b, change, b->b);
        turn_point(a->out, change, b->out);
        b->out[1] = 0;
        float l = sqrtf(dot(b->out, b->out));
        bool flat = l > 0.5f && fabsf(b->a[1] - b->b[1]) < 0.5f * hypotf(b->a[0] - b->b[0], b->a[2] - b->b[2]);
        if (flat) for (int r = 0; r < 3; r++) b->out[r] /= l;
        b->off = !there(g, i) || !flat;
    }
}

void gu_logic_place(const GuLogic *g, int i, float *out) { times(g->things[i].matrix, g->now[i].change, out); }

// ---- ways to move ----

static float eased(float t, float e) { return t * (1 - e) + (sinf((t * 180 - 90) * 0.017453292f) + 1) / 2 * e; }

// Which two keys the time is between, and how far from one to the other
static int between(const GuMoveKey *k, int count, float time, float *part)
{
    int i = 0;
    *part = 0;
    while (i + 1 < count && k[i + 1].time <= time) i++;
    if (i + 1 >= count || time <= k[0].time || k[i].step) return i;
    float t = (time - k[i].time) / (k[i + 1].time - k[i].time);
    *part = eased(t, t < 0.5f ? k[i].ease : k[i + 1].ease);
    return i;
}

static void place_at(const GuLogic *g, const GuPath *p, float time, float *out)
{
    const GuMoveKey *k = g->keys + p->places.first;
    int n = p->places.count;
    float u;
    memset(out, 0, 12);
    if (!n) return;
    int i = between(k, n, time, &u);
    // The points are not evenly spread in time: how fast it passes one depends on the time between its neighbours
    float step = i + 1 < n ? k[i + 1].time - k[i].time : 1;
    float before = i && i + 1 < n ? step / (k[i + 1].time - k[i - 1].time) : 1, after = i + 2 < n ? step / (k[i + 2].time - k[i].time) : 1;
    for (int c = 0; c < 3; c++) {
        if (i + 1 >= n || u <= 0) { out[c] = k[i].v[c]; continue; }
        float a = k[i].v[c], b = k[i + 1].v[c], u2 = u * u, u3 = u2 * u;
        float leave = (1 - k[i].tension) * (i ? (b - k[i - 1].v[c]) * before : b - a);
        float arrive = (1 - k[i + 1].tension) * (i + 2 < n ? (k[i + 2].v[c] - a) * after : b - a);
        out[c] = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * leave + (3 * u2 - 2 * u3) * b + (u3 - u2) * arrive;
    }
}

static void turn(int axis, float degrees, float *m)                     // m = m x a turn
{
    float s = sinf(degrees * 0.017453292f), c = cosf(degrees * 0.017453292f), r[12], a[12];
    int j = (axis + 1) % 3, k = (axis + 2) % 3;
    memcpy(r, NOWHERE, 48);
    r[3 * j + j] = r[3 * k + k] = c;
    r[3 * j + k] = -s;
    r[3 * k + j] = s;
    times(m, r, a);
    memcpy(m, a, 48);
}

// Where a path has taken something that stood at pivot
static void path_at(const GuLogic *g, const GuPath *p, float time, const float *pivot, float *change)
{
    float place[3], r[3] = { 0 }, u;
    const GuMoveKey *k = g->keys + p->turns.first;
    place_at(g, p, time, place);
    if (p->turns.count) {
        int i = between(k, p->turns.count, time, &u);
        for (int c = 0; c < 3; c++) r[c] = k[i].v[c] + (i + 1 < p->turns.count ? (k[i + 1].v[c] - k[i].v[c]) * u : 0);
    }
    memcpy(change, NOWHERE, 48);
    for (int c = 0; c < 3; c++) if (fabsf(r[c]) > 1e-4f) turn(c, r[c], change);
    float at[3];
    turn_point(pivot, change, at);
    for (int c = 0; c < 3; c++) change[9 + c] = pivot[c] + place[c] - at[c];
}

static const GuPath *path_of(const GuLogic *g, int i)
{
    const GuThing *t = &g->things[i];
    int n = g->now[i].path;
    if (!t->paths.count) return NULL;
    return &g->paths[t->paths.first + (n < 0 || n >= t->paths.count ? 0 : n)];
}

static void set_running(GuLogic *g, int i, bool on)
{
    if (on && !path_of(g, i)) return;
    if (on && g->now[i].path < 0) g->now[i].path = 0;
    g->now[i].running = on;
}

// ---- triggering ----

static void send(GuLogic *g, int i, int source, bool untrigger);
static void hurt_thing(GuLogic *g, int i, float amount, int source);

static void send_all(GuLogic *g, GuRange r, int source, bool untrigger)
{
    for (int k = 0; k < r.count; k++) if (g->ids[r.first + k] != GU_NOTHING) send(g, (int)g->ids[r.first + k], source, untrigger);
}

static void act(GuLogic *g, int i)              // what a trigger does to its objects
{
    const GuThing *t = &g->things[i];
    for (int k = 0; k < t->objects.count; k++) {
        uint32_t o = g->ids[t->objects.first + k];
        if (o == GU_NOTHING) continue;
        switch (t->action) {
        case 0: send(g, (int)o, i, false); break;
        case 1: ghost(g, (int)o, true); break;
        case 2: ghost(g, (int)o, false); break;
        case 3: kill(g, (int)o); break;
        case 4: hurt_thing(g, (int)o, t->amount, i); break;
        }
    }
}

static void fire(GuLogic *g, int i, int source)         // ITrigger
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    if ((n->done && t->once) || n->wait > 0) return;
    if (t->kind == GU_T_COUNTER) {
        uint32_t mark = 1u << ((uint32_t)(source + 1) % 32);            // each source counts once
        if (!t->repeats && n->seen & mark) return;
        n->seen |= mark;
        if (++n->count < t->count) return;
        n->count = 0;
        n->seen = 0;
    }
    n->done = true;
    n->wait = t->kind == GU_T_ACTIVATE ? 0 : t->wait;
    if (t->behavior == 5) { n->running = true; n->time = 0; }
    act(g, i);
}

static void hurt_player(GuLogic *g, float amount, int by)
{
    if (g->health <= 0) return;
    if (gu_scene_runs(g)) {                     // what happens to him there does not kill him, and nobody else can harm him meanwhile
        if (g->scene->elapses || (by >= 0 && g->things[by].kind == GU_T_PERSON)) return;
        if (amount > g->health - 20) amount = fmaxf(g->health - 20, 0);
    }
    g->health -= amount;
    g->hurt = 0;
    if (g->health > 0) tell(g, GU_DO_HURT, by, NULL, amount, 0);
    else { g->health = 0; tell(g, GU_DO_DIED, by, NULL, amount, 0); }
}

static void hurt_thing(GuLogic *g, int i, float amount, int source)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    if (t->kind == GU_T_PERSON) { gu_people_hurt(g, i, amount); return; }
    if (t->kind == GU_T_PLAYER || t->kind == GU_T_SPAWN) { hurt_player(g, amount, source); return; }
    if (t->kind != GU_T_BREAKABLE || n->dead || n->hits <= 0) return;
    n->hits -= amount;
    if (n->hits > 0) return;
    kill(g, i);
    if (t->broken >= 0) ghost(g, t->broken, false);
    tell(g, GU_DO_BROKE, i, NULL, 0, 0);
    send_all(g, t->after, i, false);
}

static void brush_does(GuLogic *g, int i, int what)     // "Trigger Action" of things that move
{
    GuThingNow *n = &g->now[i];
    const GuPath *p = path_of(g, i);
    if (!p) return;
    if (what & 2) n->speed = fabsf(n->speed);
    if (what & 32) n->speed = -n->speed;
    if (what & 64) n->looping = !n->looping;
    if (what & 128) { n->looping = false; n->speed = fabsf(n->speed); }
    if (what & 256) { n->looping = false; n->speed = -fabsf(n->speed); }
    if (what & 1 || n->path < 0) n->time = n->speed < 0 && what & 1 ? p->end : p->start;
    if (n->path < 0) n->path = 0;
    if (what & 4) n->running = true;
    if (what & 8) n->running = false;
    if (what & 16) n->running = !n->running;
}

static bool is_player(const GuLogic *g, int who) { return who == -1 || (who >= 0 && (g->things[who].kind == GU_T_PLAYER || g->things[who].kind == GU_T_SPAWN)); }

static bool film_seen(GuLogic *g, const char *name)
{
    for (int i = 0; i < g->seenCount; i++) if (!strcmp(g->seenFilms[i], name)) { g->seenFilms[i][0] = 0; return true; }
    return false;
}

static const char *other_film(const GuLogic *g, const GuThing *t, int k) { return g->text + (int)g->timed[t->skipped.first + k].time; }

static void direct(GuLogic *g, int i, int source)       // a director begins
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    if (n->running) return;
    n->running = true;
    n->time = -1e-3f;
    n->source = source;
    n->count = 0;
    gu_scene_direct(g, i);
    if (!t->text) return;
    if (film_seen(g, g->text + t->text) || gu_scene_seen(g, g->text + t->text)) {
        for (int k = 0; k < t->skipped.count; k++) film_seen(g, other_film(g, t, k));
        gu_logic_film(g, i, GU_FILM_OVER);
        return;
    }
    n->count = 1;                               // waits for the film. amount: 1 = it is the last one
    tell(g, GU_DO_FILM, i, g->text + t->text, t->skipped.count ? 0.0f : 1.0f, 0);
    for (int k = 0; k < t->skipped.count; k++) tell(g, GU_DO_FILM, i, other_film(g, t, k), k == t->skipped.count - 1 ? 1.0f : 0.0f, 0);
}

static void on_trigger(GuLogic *g, int i, int source)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    switch (t->kind) {
    case GU_T_MULTI: case GU_T_BOUND: case GU_T_COUNTER: case GU_T_ACTIVATE: fire(g, i, source); break;
    case GU_T_OPENER: n->unlocked = true; act(g, i); break;
    case GU_T_SEQUENCER:
        if (n->running) break;
        n->running = true;
        n->time = 0;
        n->next = (uint8_t)(t->single ? chance(g) * t->timed.count : 0);
        break;
    case GU_T_DIRECTOR: direct(g, i, source); break;
    case GU_T_ENABLER: case GU_T_PAIN: n->enabled = t->toggles ? !n->enabled : true; break;
    case GU_T_DELETER:
        for (int k = 0; k < t->objects.count; k++) {
            uint32_t o = g->ids[t->objects.first + k];
            if (o != GU_NOTHING && !is_player(g, (int)o)) kill(g, (int)o);
        }
        break;
    case GU_T_TELEPORT:
        if (is_player(g, t->target)) tell(g, GU_DO_MOVED, i, NULL, 0, 0);
        else if (t->target >= 0) { float m[12]; gu_logic_place(g, i, m); gu_people_put(g, t->target, m); }
        break;
    case GU_T_CHECKPOINT: if (t->number > 0) tell(g, GU_DO_CHECKPOINT, t->number, NULL, 0, 0); break;
    case GU_T_GOTO: case GU_T_ANIMATE: case GU_T_PATROL: case GU_T_GUARD: case GU_T_PAINTER:
        n->running = false;
        if (gu_scene_order(g, i) || gu_people_order(g, i) || t->kind == GU_T_PATROL || t->kind == GU_T_GUARD) break;
        if (t->kind == GU_T_PAINTER && t->foe >= 0) gu_graffiti_finish(g, t->foe);
        n->running = true;                      // nobody there to do it: taken as done after a moment
        n->time = 0;
        break;
    case GU_T_CUTSCENE: gu_scene_begin(g, i); break;
    case GU_T_CAMERA: gu_scene_camera(g, i, true); break;
    case GU_T_HELPERS: gu_people_call(g, i); break;
    case GU_T_SET_ON: gu_people_set_on(g, i); break;
    case GU_T_SPAWNER: if (!n->running) { n->running = true; n->count = 0; } break;
    case GU_T_CIVIL_GHOST: gu_people_civil(g, i); break;
    case GU_T_TAG_DONE: for (int k = 0; k < t->objects.count; k++) if (g->ids[t->objects.first + k] != GU_NOTHING) gu_graffiti_finish(g, (int)g->ids[t->objects.first + k]); break;
    case GU_T_OBJECTIVE: if (t->text) tell(g, GU_DO_OBJECTIVE, i, g->text + t->text, 0, t->seconds > 0 ? t->seconds : 5); break;
    case GU_T_LEGEND: if (t->text && !n->done) { n->done = true; tell(g, GU_DO_UNLOCK, i, g->text + t->text, 0, 0); } break;
    case GU_T_MOVING_BRUSH: case GU_T_CAR_MASTER: brush_does(g, i, t->start); break;
    case GU_T_MOVING_PROP: case GU_T_BRUSH: {
        const GuPath *p = path_of(g, i);
        if (p && !n->running) { if (n->path < 0 || n->time >= p->end) n->time = p->start; set_running(g, i, true); }
        break;
    }
    case GU_T_DOOR:
        if (n->door != 0 && n->door != 3) break;
        n->door = n->door || t->wait <= 0 ? 1 : 4;
        n->wait = t->wait;
        break;
    case GU_T_BREAKABLE: if (t->hits > 0) hurt_thing(g, i, n->hits, source); break;
    case GU_T_SFX: case GU_T_AMBIENCE: case GU_T_MUSIC: case GU_T_LINE: n->running = true; if (t->text) tell(g, GU_DO_SOUND, i, g->text + t->text, 0, 0); break;
    case GU_T_TIP: if (t->text) tell(g, GU_DO_TIP, i, g->text + t->text, 0, t->seconds); n->running = true; n->time = 0; break;
    case GU_T_NEXT: tell(g, GU_DO_NEXT, i, NULL, 0, 0); break;             // its "Require Objectives To Be Completed?" is taken as done
    case GU_T_MOVIE: g->movie = i; break;
    case GU_T_SHAKE: tell(g, GU_DO_SHAKE, i, NULL, t->amount, t->seconds); break;
    case GU_T_EFFECT: n->running = true; break;
    case GU_T_SCREENFX: for (int k = 0, at = t->text; k < t->count && at; k++, at += (int)strlen(g->text + at) + 1) tell(g, GU_DO_SCREENFX, i, g->text + at, 0, 0); break;
    default: break;
    }
}

static void on_untrigger(GuLogic *g, int i, int source)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    switch (t->kind) {
    case GU_T_MULTI: case GU_T_BOUND: case GU_T_COUNTER: case GU_T_ACTIVATE: n->running = false; if (!t->action) send_all(g, t->objects, i, true); break;
    case GU_T_SPAWNER: case GU_T_SEQUENCER: case GU_T_GOTO: case GU_T_ANIMATE: case GU_T_MOVING_PROP: case GU_T_BRUSH: n->running = false; break;
    case GU_T_CUTSCENE: gu_scene_end(g, i); break;
    case GU_T_CAMERA: gu_scene_camera(g, i, false); break;
    case GU_T_MOVIE: if (g->movie == i) g->movie = -1; break;
    case GU_T_ENABLER: case GU_T_PAIN: n->enabled = false; break;
    case GU_T_MOVING_BRUSH: case GU_T_CAR_MASTER: brush_does(g, i, t->stop); break;
    case GU_T_DOOR: if (n->door == 1 || n->door == 2) n->door = 3; break;
    case GU_T_EFFECT: n->running = false; break;
    case GU_T_SFX: case GU_T_AMBIENCE: case GU_T_MUSIC: case GU_T_LINE: n->running = false; tell(g, GU_DO_SOUND_STOP, i, NULL, 0, -1); break;
    default: break;
    }
}

// What every trigger goes through
static void send(GuLogic *g, int i, int source, bool untrigger)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    int flags = source < 0 ? 0 : g->things[source].flags;
    if (n->dead || n->busy || (t->enabler >= 0 && !g->now[t->enabler].enabled) || (t->flags & TF_ONCE && n->triggered)) return;
    n->busy = true;                             // things can trigger each other in circles
    if (untrigger) { if (!(t->flags & TF_DEAF)) { on_untrigger(g, i, source); n->triggered = true; } }
    else if ((flags & TF_TOGGLES && n->triggered) || flags & TF_UNDO) { on_untrigger(g, i, source); n->triggered = false; untrigger = true; }      // what it passes on is the same
    else {
        if (n->ghost) ghost(g, i, false);
        on_trigger(g, i, source);
        n->triggered = true;
    }
    send_all(g, t->pass, i, untrigger);
    n->busy = false;
}

void gu_logic_trigger(GuLogic *g, int thing, bool untrigger) { send(g, thing, -1, untrigger); }

// For the other files: see gu_logic_in.h
void gu_logic_send(GuLogic *g, int i, int source, bool untrigger) { send(g, i, source, untrigger); }
void gu_logic_send_all(GuLogic *g, GuRange r, int source, bool untrigger) { send_all(g, r, source, untrigger); }
void gu_logic_hurt(GuLogic *g, int i, float amount) { hurt_thing(g, i, amount, -1); }
void gu_logic_hurt_player(GuLogic *g, float amount, int by) { hurt_player(g, amount, by); }
void gu_logic_kill(GuLogic *g, int i) { kill(g, i); }
void gu_logic_ghost(GuLogic *g, int i, bool on) { ghost(g, i, on); }
bool gu_logic_there(const GuLogic *g, int i) { return there(g, i); }
float gu_logic_chance(GuLogic *g) { return chance(g); }
void gu_logic_noise(GuLogic *g, const char *file, const float *at, float volume)
{
    GuDo *d = &g->todo[g->todoCount];
    if (g->todoCount > GU_MAX_DO / 2) return;                   // what matters must still fit
    snprintf(g->noise[g->noises = (g->noises + 1) % 16], 32, "%s", file);
    tell(g, GU_DO_NOISE, -1, g->noise[g->noises], volume, 0);
    memcpy(d->at, at, 12);
}

void gu_logic_say(GuLogic *g, int person, const char *what)
{
    if (g->todoCount <= GU_MAX_DO / 2) tell(g, GU_DO_SAY, person, what, 1, 0);
}

// ---- things that take time ----

static void run_timed(GuLogic *g, int i, GuRange r, float from, float to)       // what lies in this time. from itself does not
{
    for (int k = r.first; k < r.first + r.count; k++) {
        float at = g->timed[k].time;
        if (from < to ? at > from && at <= to : at < from && at >= to) send_all(g, g->timed[k].ids, i, g->timed[k].untrigger);
    }
}

static void finish_director(GuLogic *g, int i)
{
    const GuThing *t = &g->things[i];
    g->now[i].running = false;
    send_all(g, t->after, i, false);
    if (t->loop && !t->text && t->seconds > 0) direct(g, i, g->now[i].source);
}

void gu_logic_film(GuLogic *g, int i, GuFilmEnd how)
{
    if (i < 0 || i >= g->count || !g->now[i].running) return;
    GuThingNow *n = &g->now[i];
    int by = n->source;
    n->count = 0;
    if (how == GU_FILM_RUNS) return;
    run_timed(g, i, g->things[i].timed, n->time, 1e9f);
    if (how == GU_FILM_SKIPPED && by >= 0 && g->things[by].kind == GU_T_CUTSCENE) send_all(g, g->things[by].skipped, by, false);
    finish_director(g, i);
}

static void step_sequencer(GuLogic *g, int i, float dt)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    float was = n->time > 0 ? n->time : -1;
    n->time += dt;
    if (t->single) {
        if (!t->timed.count) { n->running = false; return; }
        const GuTimed *e = &g->timed[t->timed.first + n->next];
        if (n->time <= e->time) return;
        n->running = false;
        send_all(g, e->ids, i, e->untrigger);
        if (t->loop) { n->running = true; n->time = 0; n->next = (uint8_t)(chance(g) * t->timed.count); }
        return;
    }
    run_timed(g, i, t->timed, was, n->time);
    if (!n->running || n->time < t->seconds) return;
    n->running = t->loop && t->seconds > 0;
    n->time = 0;
}

static bool in_bound(const GuLogic *g, int i, const GuBound *b, const float *pos, float height)
{
    float m[12], d[3], x[3];
    gu_logic_place(g, i, m);
    for (int k = 0; k < 3; k++) d[k] = pos[k] - m[9 + k];
    if (b->shape == GU_B_SPHERE) { d[1] += height / 2; return dot(d, d) < (b->radius + height / 3) * (b->radius + height / 3); }
    for (int k = 0; k < 3; k++) { float l = dot(m + 3 * k, m + 3 * k); x[k] = l > 1e-9f ? dot(d, m + 3 * k) / l : 0; }
    if (x[1] > fabsf(b->height) || x[1] + height < 0) return false;
    if (b->shape == GU_B_CYLINDER) return hypotf(x[0], x[2]) < b->radius + GU_TRANE_RADIUS;
    return fabsf(x[0]) < fabsf(b->length) / 2 + GU_TRANE_RADIUS && fabsf(x[2]) < fabsf(b->width) / 2 + GU_TRANE_RADIUS;
}

bool gu_logic_moves(const GuLogic *g, int i)
{
    for (int k = 0; k < 3 && g->things[i].parent >= 0; k++) i = g->things[i].parent;      // a part of a car, the car, its leader
    const GuThingNow *n = &g->now[i];
    return there(g, i) && (g->things[i].kind == GU_T_DOOR ? n->door == 1 || n->door == 3 : n->running);
}

bool gu_logic_near(const GuLogic *g, int i, const float *pos, float height) { return there(g, i) && in_bound(g, i, &g->things[i].bound, pos, height); }

// Where it is too low to stand he ducks by himself. The level has places for that; some of them are only switched on when
// he reaches something beyond, so there it is also enough that he cannot go on standing up.
static bool ducks(const GuLogic *g, const GuPlayer *p, const GuControl *in)
{
    if (p->doing != GU_ON_FOOT || !p->body.ground) return false;
    for (int i = 0; i < g->count; i++) {
        const GuThing *t = &g->things[i];
        if (t->kind != GU_T_CROUCH || g->now[i].dead) continue;
        GuBound b = t->bound;
        float size = hypotf(in->push[0], in->push[2]);
        if (there(g, i) && in_bound(g, i, &b, p->body.pos, p->body.height)) return true;
        b.length = fabsf(b.length) + 48; b.width = fabsf(b.width) + 48; b.radius += 24;
        if (!in_bound(g, i, &b, p->body.pos, p->body.height)) continue;
        const GuCollide *c = g->level->collide;
        float up[3] = { 0, GU_TRANE_HEIGHT - p->body.height, 0 }, step[3] = { 0, 2, 0 }, at[3];
        GuHit h;
        if (up[1] > 1) { gu_collide_trace(c, p->body.pos, up, GU_TRANE_RADIUS - 1, p->body.height, &h); if (h.part < 1) return true; }
        if (size < 0.1f) { if (up[1] > 1) return true; continue; }
        float go[3] = { in->push[0] / size * 24, 0, in->push[2] / size * 24 };
        memcpy(at, p->body.pos, 12);
        gu_collide_trace(c, at, step, GU_TRANE_RADIUS, GU_TRANE_LOW, &h);
        at[1] += 2 * h.part;
        gu_collide_trace(c, at, go, GU_TRANE_RADIUS, GU_TRANE_HEIGHT - 3, &h);
        if (h.part == 1) continue;
        float high = h.part;
        gu_collide_trace(c, at, go, GU_TRANE_RADIUS, GU_TRANE_LOW, &h);
        if (h.part > high + 0.2f) return true;
    }
    return false;
}

void gu_logic_control(const GuLogic *g, const GuPlayer *p, GuControl *in)
{
    gu_people_control(g, in);
    gu_scene_control(g, in);
    if (ducks(g, p, in)) in->crouch = true;
}

static void step_bound(GuLogic *g, int i, const GuPlayer *p)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    if (!t->player && !t->byPeople) return;
    bool in = (t->player && in_bound(g, i, &t->bound, p->body.pos, p->body.height)) || (t->byPeople && gu_people_in(g, i)), was = n->inside;
    n->inside = in;
    if (in && (!was || (t->again && n->wait <= 0))) send(g, i, -1, false);
    if (!in && was) {
        if (t->onExit) send(g, i, -1, false);
        if (t->unOnExit) { n->busy = true; on_untrigger(g, i, -1); n->busy = false; }
    }
}

// The time on its path goes on
static void step_path(GuLogic *g, int i, float dt)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    const GuPath *p = path_of(g, i);
    float change[12], was = n->time, whole = p->end - p->start;
    if (n->speed > 0 && was <= p->start) was = p->start - 1;            // what happens at the very start, too
    n->time += n->speed * dt;
    run_timed(g, i, p->timed, was, n->time);
    if (n->speed > 0 ? n->time >= p->end : n->time <= p->start) {
        if (n->looping && whole > 0.01f) {
            if (t->bounce) n->speed = -n->speed;
            else n->time += n->speed > 0 ? -whole : whole;
        } else n->running = false;
        n->time = clamp(n->time, p->start, p->end);
    }
    path_at(g, p, n->time, t->matrix + 9, change);
    put(g, i, change);
}

void gu_logic_path(const GuLogic *g, int i, float time, float *out)
{
    const GuThing *t = &g->things[i];
    float change[12];
    if (!t->paths.count) { gu_logic_place(g, i, out); return; }
    path_at(g, &g->paths[t->paths.first], time, t->matrix + 9, change);
    times(t->matrix, change, out);
}
void gu_logic_path_events(GuLogic *g, int i, float from, float to)
{
    const GuThing *t = &g->things[i];
    if (!t->paths.count) return;
    const GuPath *p = &g->paths[t->paths.first];
    if (p->timed.count) run_timed(g, i, p->timed, p->start + from, p->start + to);
}

static void follow_master(GuLogic *g, int i)            // the cars of a train run ahead of the one that leads it, in the order of its list
{
    const GuThing *t = &g->things[i], *m = &g->things[t->parent];
    const GuPath *p = path_of(g, t->parent);
    float at[12], off[3];
    if (!p || g->now[t->parent].path < 0) return;
    float time = g->now[t->parent].time + t->number * m->interval, over = time > p->end ? time - p->end : 0;
    path_at(g, p, time - over, m->matrix + 9, at);
    if (over > 0) {                             // past the end of the rails: straight on
        float a[3], b[3];
        place_at(g, p, p->end, a);
        place_at(g, p, p->end - 0.1f, b);
        for (int k = 0; k < 3; k++) at[9 + k] += (a[k] - b[k]) * 10 * over;
    }
    for (int k = 0; k < 3; k++) off[k] = m->matrix[9 + k] - t->matrix[9 + k];           // as if it had stood where the leader did
    turn_point(off, at, off);
    for (int k = 0; k < 3; k++) at[9 + k] += off[k];
    put(g, i, at);
}

static void follow_car(GuLogic *g, int i)
{
    int car = g->things[i].parent;              // where a part stood on its car at the start is right. The offset the level gives
    if (car >= 0 && g->now[car].moved) put(g, i, g->now[car].change);   // ("ParentRelativeMtx") is wrong for trains that were turned round later
}

static void step_door(GuLogic *g, int i, const GuPlayer *p, float dt)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    const GuPath *q = path_of(g, i);
    float change[12], away[3];
    if (!q) return;
    if (n->path < 0) { n->path = 0; n->time = q->start; }
    for (int k = 0; k < 3; k++) away[k] = p->body.pos[k] - t->matrix[9 + k];
    switch (n->door) {
    case 4: if ((n->wait -= dt) <= 0) n->door = 1; return;
    case 2: if (!t->neverClose && (n->wait -= dt) <= 0 && dot(away, away) > 200 * 200) n->door = 3; return;
    case 1: n->time += t->speed * dt; break;
    case 3: n->time -= t->speedBack * dt; break;
    }
    if (n->door == 1 && n->time >= q->end) { n->door = 2; n->wait = t->interval; }
    if (n->door == 3 && n->time <= q->start) n->door = 0;
    n->time = clamp(n->time, q->start, q->end);
    path_at(g, q, n->time, t->pivot, change);
    put(g, i, change);
}

// ---- the player and what moves ----

// Takes him along if he stands on it, else out of its way
static void move_player(GuLogic *g, GuPlayer *p, int i, const float *before, bool on)
{
    const GuThing *t = &g->things[i];
    const GuThingNow *n = &g->now[i];
    GuCollide *c = g->level->collide;
    if (!there(g, i) || p->doing != GU_ON_FOOT) return;
    if (on) {
        float undo[12], at[3], way[3], look[3] = { -sinf(p->turn), 0, cosf(p->turn) };
        GuHit h;
        back(before, undo);
        move_point(p->body.pos, undo, at);
        move_point(at, n->change, at);
        turn_point(look, undo, look);
        turn_point(look, n->change, look);
        p->turn = atan2f(-look[0], look[2]);
        for (int k = 0; k < 3; k++) way[k] = at[k] - p->body.pos[k];
        for (int k = 0; k < t->solids.count; k++) c->solids[t->solids.first + k].off = true;
        bool train = t->kind == GU_T_CAR || t->kind == GU_T_CAR_MASTER;        // in bends the shapes of the tunnel walls reach over the rails
        for (int k = 0; k < 3 && train; k++) p->body.pos[k] += way[k];
        for (int again = 0; again < 4 && !train; again++) {
            gu_collide_trace(c, p->body.pos, way, GU_TRANE_RADIUS, p->body.height, &h);
            for (int k = 0; k < 3; k++) p->body.pos[k] += way[k] * h.part + (h.part < 1 ? h.normal[k] * 0.05f : 0);
            if (h.part >= 1) break;
            for (int k = 0; k < 3; k++) way[k] *= 1 - h.part;
            float into = dot(way, h.normal);
            for (int k = 0; k < 3; k++) way[k] -= into * h.normal[k];
        }
        for (int k = 0; k < t->solids.count; k++) c->solids[t->solids.first + k].off = false;
    }
    gu_collide_push(c, t->solids.first, t->solids.count, p->body.pos, p->body.height, 30);
    memcpy(p->root, p->body.pos, 12);
}

static int standing_on(const GuLogic *g, const GuPlayer *p)             // the thing under his feet, -1 = none
{
    float down[3] = { 0, -4, 0 };
    GuHit h;
    if (p->doing != GU_ON_FOOT || !p->body.ground) return -1;
    gu_collide_trace(g->level->collide, p->body.pos, down, GU_TRANE_RADIUS, p->body.height, &h);
    return h.solid < 0 ? -1 : g->level->collide->solids[h.solid].thing;
}

// ---- the use button ----

static float flat_away(const GuLogic *g, int i, const float *pos)       // to its middle, as doors have their place at the hinge
{
    const GuThing *t = &g->things[i];
    float m[12], best;
    gu_logic_place(g, i, m);
    best = fabsf(m[10] - pos[1]) > 130 ? 1e9f : hypotf(m[9] - pos[0], m[11] - pos[2]);
    for (int k = t->solids.first; k < t->solids.first + t->solids.count; k++) {
        const GuSolid *s = &g->level->collide->solids[k];
        if (s->min[1] > pos[1] + 80 || s->max[1] < pos[1]) continue;
        float d = hypotf(clamp(pos[0], s->min[0], s->max[0]) - pos[0], clamp(pos[2], s->min[2], s->max[2]) - pos[2]);
        if (d < best) best = d;
    }
    return best;
}

static bool in_front(const GuPlayer *p, const float *low, const float *high, float reach)      // of a box that does not turn
{
    float to[2], n;
    for (int k = 0; k < 2; k++) to[k] = clamp(p->body.pos[2 * k], low[2 * k], high[2 * k]) - p->body.pos[2 * k];
    n = hypotf(to[0], to[1]);
    if (n > reach || low[1] > p->body.pos[1] + 75 || high[1] < p->body.pos[1] + 10) return false;
    return n < 1 || (to[0] * -sinf(p->turn) + to[1] * cosf(p->turn)) / n > 0.6f;
}

static void take_along(GuLogic *g, int o)               // what belongs to the thing that is pushed
{
    for (int k = 0; k < g->partCount; k++) if (g->things[g->parts[k]].parent == o && g->things[g->parts[k]].solids.count) put(g, g->parts[k], g->now[o].change);
}

static void push_out(GuLogic *g, GuPlayer *p, int o)
{
    for (int k = 0; k < g->partCount; k++) {
        const GuThing *r = &g->things[g->parts[k]];
        if (r->parent == o && r->solids.count && there(g, g->parts[k])) gu_collide_push(g->level->collide, r->solids.first, r->solids.count, p->body.pos, p->body.height, 30);
    }
    memcpy(p->root, p->body.pos, 12);
}

static void push(GuLogic *g, GuPlayer *p, int by, int o, const GuUse *u, float dt)
{
    const GuThing *t = &g->things[o];
    const GuPath *path = path_of(g, o);
    GuThingNow *n = &g->now[o];
    float first = path->start, last = path->end;                // events may lie before its first place
    if (path->places.count > 1) { first = g->keys[path->places.first].time; last = g->keys[path->places.first + path->places.count - 1].time; }
    if (n->path < 0) { n->path = 0; n->time = first; }
    float a[3], b[3], ahead = n->time + 0.05f < last ? 0.05f : -0.05f, change[12], before[12];
    place_at(g, path, n->time, a);
    place_at(g, path, n->time + ahead, b);
    for (int k = 0; k < 3; k++) b[k] = (b[k] - a[k]) / ahead;
    float fast = sqrtf(dot(b, b)), toward = fast > 1e-3f ? dot(b, u->push) / fast : 0;
    const float *m = g->things[by].matrix;     // the place to push from faces the way to push: into the thing, whichever way its path runs (the gate in Storefront Row runs across it)
    float l = hypotf(m[6], m[8]), into = l > 0.1f ? (m[6] * u->push[0] + m[8] * u->push[2]) / l : 0;
    if (fabsf(toward) < 0.5f && into > 0.5f) toward = into;
    if (fabsf(toward) < 0.5f || (toward < 0 && t->oneWay)) return;
    float now = clamp(n->time + (toward > 0 ? 1 : -1) * t->speed / fast * dt, first, last);
    if (now == n->time) return;
    if (!n->done) { n->done = true; send_all(g, t->after, o, false); }
    run_timed(g, o, path->timed, n->time <= first ? path->start - 1 : n->time, now >= last ? path->end : now);
    memcpy(before, n->change, 48);
    n->time = now;
    path_at(g, path, now, t->matrix + 9, change);
    put(g, o, change);
    take_along(g, o);
    move_player(g, p, o, before, true);         // he goes with it
    push_out(g, p, o);
}

// Something that can be pushed anywhere: away from the side he stands at, until it meets a wall or an edge
static void shove(GuLogic *g, GuPlayer *p, int by, const GuUse *u, float dt)
{
    int o = g->things[by].target;
    const GuThing *t = &g->things[o];
    GuThingNow *n = &g->now[o];
    GuCollide *c = g->level->collide;
    float m[12], way[3], low[3], high[3], from[3], move[3] = { 0 }, down[3] = { 0, -40, 0 }, before[12], change[12];
    if (!t->solids.count) return;
    gu_logic_place(g, by, m);
    float l = hypotf(m[6], m[8]);
    if (l < 0.1f) return;
    way[0] = m[6] / l; way[1] = 0; way[2] = m[8] / l;
    if (dot(way, u->push) < 0.5f) return;
    for (int k = 0; k < 3; k++) { low[k] = 1e9f; high[k] = -1e9f; }
    for (int k = t->solids.first; k < t->solids.first + t->solids.count; k++)
        for (int r = 0; r < 3; r++) { low[r] = fminf(low[r], c->solids[k].min[r]); high[r] = fmaxf(high[r], c->solids[k].max[r]); }
    float along = (fabsf(way[0]) * (high[0] - low[0]) + fabsf(way[2]) * (high[2] - low[2])) / 2, across = (fabsf(way[2]) * (high[0] - low[0]) + fabsf(way[0]) * (high[2] - low[2])) / 2;
    float far_ = t->speed * dt, radius = fmaxf(across - 3, 8), room = fmaxf(along - radius, 0);
    for (int k = 0; k < 3; k++) { from[k] = (low[k] + high[k]) / 2; move[k] = way[k] * (room + far_); }
    from[1] = low[1] + 6;
    GuHit h, floor_;
    for (int k = 0; k < t->solids.count; k++) c->solids[t->solids.first + k].off = true;
    gu_collide_trace(c, from, move, radius, fmaxf(high[1] - low[1] - 8, 10), &h);
    for (int k = 0; k < 3; k++) from[k] += way[k] * (along - 10);
    gu_collide_trace(c, from, down, 8, 20, &floor_);
    for (int k = 0; k < t->solids.count; k++) c->solids[t->solids.first + k].off = false;
    if (h.part < 1 || floor_.solid < 0) return;
    if (!n->done) { n->done = true; send_all(g, t->after, o, false); }
    memcpy(before, n->change, 48);
    memcpy(change, n->change, 48);
    for (int k = 0; k < 3; k++) change[9 + k] += way[k] * far_;
    put(g, o, change);
    take_along(g, o);
    move_player(g, p, o, before, true);
    push_out(g, p, o);
}

static bool enabled(const GuLogic *g, const GuThing *t) { return t->enabler < 0 || g->now[t->enabler].enabled; }

static int grate_of(const GuLogic *g, int i)            // the grate a place to use something is about: it stands right before it
{
    for (int k = 0; k < g->count; k++) {
        const float *a = g->things[k].matrix + 9, *b = g->things[i].matrix + 9;
        if (g->things[k].kind == GU_T_GRATE && there(g, k) && hypotf(a[0] - b[0], a[2] - b[2]) < 60 && fabsf(a[1] - b[1]) < 60) return k;
    }
    return -1;
}

static bool at_grate(const GuLogic *g, int i, const GuPlayer *p)         // some places are very small. He may stand on either side of it
{
    int k = grate_of(g, i);
    if (k < 0) return false;
    const float *m = g->things[k].matrix;
    float x = m[9] - p->body.pos[0], z = m[11] - p->body.pos[2], away = hypotf(x, z), up = m[10] - p->body.pos[1];
    return away < 58 && up > -10 && up < 70 && (away < 20 || (-sinf(p->turn) * x + cosf(p->turn) * z) / away > 0.3f);
}

static void take_off(GuLogic *g, int k, const GuPlayer *p)     // the grate. It leans beside the hole then
{
    int o = g->things[k].object;
    const float *m = g->things[k].matrix;
    ghost(g, k, true);
    gu_logic_noise(g, "open_drop_metal", m + 9, 0.8f);
    if (o < 0) return;
    float l = hypotf(m[9] - p->body.pos[0], m[11] - p->body.pos[2]) + 0.01f, x = (p->body.pos[0] - m[9]) / l, z = (p->body.pos[2] - m[11]) / l;
    GuHit h[2];
    if (fabsf(x) > fabsf(z)) { x = x > 0 ? 1 : -1; z = 0; } else { z = z > 0 ? 1 : -1; x = 0; }
    float from[3] = { m[9] + x * 18, m[10], m[11] + z * 18 };
    for (int s = 0; s < 2; s++) { float way[3] = { s ? -z * 54 : z * 54, 0, s ? x * 54 : -x * 54 }; gu_collide_trace(g->level->collide, from, way, 8, 10, &h[s]); }
    int s = h[1].part > h[0].part + 0.1f;
    if (h[s].part < 0.9f) return;               // no room there: out of sight
    g->objects[o].seen = true;
    memcpy(g->objects[o].matrix, g->level->objects[o].matrix, 48);
    g->objects[o].matrix[9] += x * 9 + (s ? -z * 54 : z * 54);
    g->objects[o].matrix[11] += z * 9 + (s ? x * 54 : -x * 54);
}

static void use(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    g->prompt = NULL;
    if (p->doing != GU_ON_FOOT || g->health <= 0) return;
#define USE "\\{COMMAND_USE}   "
    int best = -1;
    float nearest = REACH;
    for (int k = 0; k < g->tickCount; k++) {
        int i = g->ticks[k];
        const GuThing *t = &g->things[i];
        const GuThingNow *n = &g->now[i];
        if (!there(g, i) || !enabled(g, t)) continue;
        if (t->kind == GU_T_ACTIVATE) {
            if ((t->once && n->done) || n->running || (!in_bound(g, i, &t->bound, p->body.pos, p->body.height) && !at_grate(g, i, p))) continue;
            best = i;
            g->prompt = grate_of(g, i) >= 0 ? USE "Take off the grate" : USE "Use";
            break;
        }
        if (t->kind == GU_T_OPENER) {
            float d = flat_away(g, i, p->body.pos);
            bool shut = !t->objects.count;
            for (int q = 0; q < t->objects.count; q++) {
                uint32_t o = g->ids[t->objects.first + q];
                if (o == GU_NOTHING || g->things[o].kind != GU_T_DOOR || !there(g, (int)o)) continue;
                if (g->now[o].door == 0 || g->now[o].door == 3) shut = true;
                float e = flat_away(g, (int)o, p->body.pos);
                if (e < d) d = e;
            }
            if (!shut || d > nearest) continue;
            nearest = d;
            best = i;
            g->prompt = t->locked && !n->unlocked ? (!t->key ? "Locked" : g->gear->cutters ? USE "Cut the lock" : "Locked. Bolt cutters would do it") : USE "Open";
        }
        if (t->kind == GU_T_PUSHER && t->target >= 0 && there(g, t->target) && best < 0) {
            GuBound b = t->bound;
            b.radius += 8; b.length += 16; b.width += 16;
            if (!in_bound(g, i, &b, p->body.pos, p->body.height)) continue;
            best = i;
            g->prompt = "Hold " USE "Push";
        }
    }
    int piece = best < 0 ? gu_gear_look(g, p) : -1;
    if (piece >= 0) {
        g->prompt = USE "Pick up";
        if (u->use) gu_gear_take(g, p, piece);
        return;
    }
    const GuCollide *c = g->level->collide;
    for (int k = 0; best < 0 && k < c->solidCount; k++) {               // something to break
        const GuSolid *s = &c->solids[k];
        if (s->off || s->thing < 0 || g->things[s->thing].kind != GU_T_BREAKABLE || g->things[s->thing].hits <= 0 || g->things[s->thing].hits > 60) continue;
        if (!in_front(p, s->min, s->max, 34)) continue;
        best = s->thing;
        g->prompt = USE "Break";
    }
    if (best < 0 && gu_gear_heavy(g)) { g->prompt = USE "Put down      \\{COMMAND_PUNCH}   Throw"; if (u->use) gu_gear_drop(g, p); }
    if (best < 0) return;
    const GuThing *t = &g->things[best];
    GuThingNow *n = &g->now[best];
    if (t->kind == GU_T_PUSHER) { if (u->hold && path_of(g, t->target)) push(g, p, best, t->target, u, dt); else if (u->hold) shove(g, p, best, u, dt); return; }
    if (!u->use) return;
    if (t->kind == GU_T_BREAKABLE) { hurt_thing(g, best, n->hits, -1); return; }
    if (t->kind == GU_T_OPENER) {
        if (t->locked && !n->unlocked) {
            if (!t->key || !g->gear->cutters) return;
            n->unlocked = true;
            float m[12];
            gu_logic_place(g, best, m);
            gu_logic_noise(g, "locker_pry", m + 9, 1);
            p->turn = atan2f(-(m[9] - p->body.pos[0]), m[11] - p->body.pos[2]);
            gu_gear_act(g, p, "tr_cutlock", 1.5f);
            send_all(g, t->after, best, false);
        }
        act(g, best);
        return;
    }
    n->running = true;                          // ITriggerActivate: the effect comes after a while
    n->time = 0;
    if ((best = grate_of(g, best)) >= 0) { take_off(g, best, p); gu_gear_act(g, p, "tr_heft_settle", 1.6f); }
}

// ---- every frame ----

static void step_mover(GuLogic *g, int i, GuPlayer *p, float dt, int under)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    float before[12];
    memcpy(before, n->change, 48);
    n->moved = false;
    if (t->kind == GU_T_DOOR) step_door(g, i, p, dt); else step_path(g, i, dt);
    for (int k = 0; n->moved && k < g->partCount; k++) {
        const GuThing *r = &g->things[g->parts[k]];
        if (r->parent != i || r->kind == GU_T_CAR_PROP) continue;
        follow_car(g, g->parts[k]);
        if (there(g, g->parts[k]) && under != i && r->solids.count) gu_collide_push(g->level->collide, r->solids.first, r->solids.count, p->body.pos, p->body.height, 30);
    }
    if (n->moved && t->solids.count) move_player(g, p, i, before, under == i);
    if (t->kind != GU_T_CAR_MASTER) return;
    for (int k = 0; k < t->objects.count; k++) {
        uint32_t o = g->ids[t->objects.first + k];
        if (o == GU_NOTHING || g->things[o].kind != GU_T_CAR || g->things[o].parent != i) continue;
        memcpy(before, g->now[o].change, 48);
        follow_master(g, (int)o);
        if (g->things[o].solids.count) move_player(g, p, (int)o, before, under == (int)o);
    }
}

static bool floor_below(const GuLogic *g, int i, const GuPlayer *p)     // within the bound of thing i
{
    float m[12], down[3] = { 0 };
    GuHit h;
    if (p->body.ground || p->doing != GU_ON_FOOT) return true;
    gu_logic_place(g, i, m);
    down[1] = m[10] - p->body.pos[1] - 10;
    if (down[1] >= 0) return false;
    gu_collide_trace(g->level->collide, p->body.pos, down, GU_TRANE_RADIUS, p->body.height, &h);
    return h.solid >= 0;
}

static void step_thing(GuLogic *g, int i, GuPlayer *p, float dt, int under)
{
    const GuThing *t = &g->things[i];
    GuThingNow *n = &g->now[i];
    if (n->wait > 0 && t->kind != GU_T_DOOR) n->wait -= dt;
    switch (t->kind) {
    case GU_T_BOUND: step_bound(g, i, p); break;
    case GU_T_ACTIVATE:
        if (t->automatic && !n->running && !n->done && enabled(g, t) && in_bound(g, i, &t->bound, p->body.pos, p->body.height)) { n->running = true; n->time = 0; }
        if (n->running && (n->time += dt) >= t->wait) { n->running = false; send(g, i, -1, false); }
        break;
    case GU_T_SEQUENCER: if (n->running) step_sequencer(g, i, dt); break;
    case GU_T_DIRECTOR:
        if (!n->running || n->count) break;
        run_timed(g, i, t->timed, n->time, n->time + dt);
        if ((n->time += dt) >= t->seconds) finish_director(g, i);
        break;
    case GU_T_SPAWNER: gu_people_spawn(g, i); break;
    case GU_T_PAINTER: case GU_T_GOTO: case GU_T_ANIMATE: case GU_T_TIP:
        if (n->running && (n->time += dt) > (t->kind == GU_T_TIP ? t->seconds : 1.5f)) { n->running = false; send_all(g, t->after, i, false); if (t->kind != GU_T_TIP) send_all(g, t->skipped, i, false); }
        break;
    case GU_T_MOVING_BRUSH: case GU_T_MOVING_PROP: case GU_T_BRUSH: case GU_T_CAR_MASTER: if (n->running) step_mover(g, i, p, dt, under); break;
    case GU_T_DOOR: if (n->door) step_mover(g, i, p, dt, under); break;
    case GU_T_PAIN:
        if (!n->enabled || !t->player) break;
        if (!in_bound(g, i, &t->bound, p->body.pos, p->body.height)) { n->inside = false; break; }
        if (!n->inside) { n->inside = true; n->wait = 0; send_all(g, t->after, i, false); }
        if (n->wait <= 0) { n->wait = t->interval > 0.1f ? t->interval : 0.1f; hurt_player(g, t->kills ? GU_HEALTH : t->amount, i); }
        break;
    case GU_T_FALL: if (t->player && !(t->overNothing && floor_below(g, i, p)) && in_bound(g, i, &t->bound, p->body.pos, p->body.height)) hurt_player(g, GU_HEALTH, i); break;
    case GU_T_SONG: case GU_T_RAT:
        if (!t->text || (g->had && g->had(g->text + t->text))) { take_away(g, i); break; }      // found in an earlier visit
        if (flat_away(g, i, p->body.pos) < 45 && fabsf(g->things[i].matrix[10] - p->body.pos[1]) < 120) {
            gu_logic_noise(g, "health", p->body.pos, 0.8f);
            tell(g, GU_DO_UNLOCK, i, g->text + t->text, 0, 0);
            send_all(g, t->after, i, false);
            take_away(g, i);
        }
        break;
    case GU_T_HEALTH: if (g->health < GU_HEALTH && flat_away(g, i, p->body.pos) < 40) { g->health = fminf(g->health + GU_HEALTH / 2, GU_HEALTH); gu_logic_noise(g, "health", p->body.pos, 0.8f); send_all(g, t->after, i, false); kill(g, i); } break;
    default: break;
    }
}

void gu_logic_hush(GuLogic *g) { tell(g, GU_DO_SOUND_STOP, -1, NULL, 0, 0); }

void gu_logic_step(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    if (!g->started || g->health <= 0 || !(dt > 0)) return;
    if (p->doing != GU_ON_FOOT || p->body.ground) g->under = standing_on(g, p);
    static const GuUse NOTHING;
    gu_scene_step(g, p, u, dt);
    if (gu_scene_runs(g)) u = &NOTHING;
    int under = g->under;
    if (under >= 0 && g->things[under].parent >= 0 && (g->things[under].kind == GU_T_MOVING_PROP || g->things[under].kind == GU_T_CAR_PROP)) under = g->things[under].parent;
    g->bag = u->bag && !u->paint;
    if (u->sense) g->sense = SENSES;
    g->sense = u->senses ? fmaxf(g->sense, 1) : g->sense - dt;
    g->senses = u->senses ? g->senses + dt : 0;
    use(g, p, u, dt);
    for (int k = 0; k < g->tickCount && g->health > 0; k++) if (there(g, g->ticks[k])) step_thing(g, g->ticks[k], p, dt, under);
    for (int k = 0; k < g->partCount; k++) follow_car(g, g->parts[k]);
    if (g->health > 0) gu_people_step(g, p, u, dt);
    gu_gear_step(g, p, dt);
    if (g->health > 0) gu_graffiti_step(g, p, u, dt);
    g->hurt += dt;
    if (g->hurt > 5 && g->health > 0 && g->health < GU_HEALTH) g->health = fminf(g->health + HEAL * dt, GU_HEALTH);
}

int gu_logic_sensed(const GuLogic *g, int i, float *at, float *size)
{
    const GuGraffiti *a = g->graffiti;
    float m[12];
    if (i < a->count) {                         // places to paint
        const GuTag *t = &a->tags[i];
        if (t->finished || t->npc || t->thing < 0 || !there(g, t->thing)) return 0;
        gu_logic_place(g, t->thing, m);
        memcpy(at, m + 9, 12);
        *size = fmaxf(t->width, t->height) * GU_QUAD * 0.6f;
        return 1;
    }
    if ((i -= a->count) >= g->count) return -1;
    const GuThing *t = &g->things[i];
    if ((t->kind != GU_T_FREE_SKETCH && t->kind != GU_T_HEALTH && t->kind != GU_T_GEAR) || !there(g, i)) return 0;
    if (t->kind == GU_T_FREE_SKETCH && g->now[i].done) return 0;
    gu_logic_place(g, i, m);
    memcpy(at, m + 9, 12);
    if (t->kind == GU_T_GEAR) {
        int k = 0;
        while (k < g->gear->count && g->gear->all[k].thing != i) k++;
        if (k == g->gear->count || k == g->gear->held) return 0;
        memcpy(at, g->gear->all[k].at, 12);
    }
    *size = t->kind == GU_T_FREE_SKETCH ? 40 : 14;
    return t->kind == GU_T_FREE_SKETCH ? 1 : 2;
}

void gu_logic_start(GuLogic *g, int spot, char (*films)[32], int filmCount)
{
    GuLevel *l = g->level;
    if (!g->ready) return;
    g->started = false;
    g->health = GU_HEALTH;
    g->hurt = 0;
    g->prompt = NULL;
    g->bag = false;
    g->sense = g->senses = 0;
    g->under = -1;
    g->movie = -1;
    memset(g->now, 0, (size_t)g->count * sizeof(GuThingNow));
    if (l->collide->planeCount) memcpy(l->collide->planes, g->planes, (size_t)l->collide->planeCount * sizeof(GuPlane));
    if (l->collide->solidCount) memcpy(l->collide->solids, g->solids, (size_t)l->collide->solidCount * sizeof(GuSolid));
    if (g->held->count) memcpy(g->held->all, g->ledges, (size_t)g->held->count * sizeof(GuLedge));
    if (l->climbCount) memcpy(l->climbs, g->climbs, (size_t)l->climbCount * sizeof(GuClimb));
    for (int i = 0; i < l->objectCount; i++) { g->objects[i].seen = true; memcpy(g->objects[i].matrix, l->objects[i].matrix, 48); }
    for (int i = 0; i < g->count; i++) {
        const GuThing *t = &g->things[i];
        GuThingNow *n = &g->now[i];
        n->ghost = t->ghost;
        n->enabled = t->enabled;
        n->running = t->kind == GU_T_EFFECT;       // burning from the start, unless ghosted. Untriggers put them out
        n->hits = t->hits;
        n->path = n->source = -1;
        n->speed = 1;
        n->looping = t->loop;
        memcpy(n->change, NOWHERE, 48);
        if (t->ghost) show(g, i);
    }
    g->todoCount = g->todoNext = 0;
    gu_people_start(g);
    gu_graffiti_start(g);
    gu_gear_start(g, spot);
    gu_scene_start(g, spot);
    for (int i = 0; i < g->count; i++) if (g->things[i].kind == GU_T_MOVIE && g->things[i].flags & TF_START && !g->things[i].ghost) g->movie = i;     // also behind the films a level opens with
    if (spot < 0) return;
    g->started = true;
    free(g->seenFilms);
    g->seenFilms = filmCount ? malloc((size_t)filmCount * 32) : NULL;
    g->seenCount = g->seenFilms ? filmCount : 0;
    if (g->seenCount) memcpy(g->seenFilms, films, (size_t)filmCount * 32);
    for (int i = 0; i < g->count; i++) {
        const GuThing *t = &g->things[i];
        if (t->moving && t->paths.count) { g->now[i].time = g->paths[t->paths.first].start; set_running(g, i, true); }
        if (t->flags & TF_START) send(g, i, -1, false);
    }
    for (int i = 0; i < g->count; i++) {
        const GuThing *t = &g->things[i];
        if (spot ? t->kind == GU_T_CHECKPOINT && t->number == spot : i == g->spawn) { send_all(g, t->objects, i, false); break; }
    }
}
