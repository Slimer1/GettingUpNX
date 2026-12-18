// Scenes in a level. See gu_scene.h.
#include <math.h>
#include <stdio.h>
#include "gu_scene.h"
#include "gu_people.h"
#include "gu_gear.h"
#include "gu_logic_in.h"
#include "gu_read.h"

#define LONGEST 60.0f           // a scene that nothing ends is over after this. None in the game is as long
#define QUIET   0.4f            // or when nothing of it has gone on for this long

static float dot(const float *a, const float *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static float clamp(float v, float low, float high) { return v < low ? low : v > high ? high : v; }
static float apart(const float *a, const float *b) { float d[3] = { a[0] - b[0], a[1] - b[1], a[2] - b[2] }; return sqrtf(dot(d, d)); }

// ---- loading ----

static void read_focal(GuShot *s, In v, int deep);

// "Focus Object" is a list: how many (0 or 1), then each one's properties
static void read_focus_list(GuShot *s, In v, int deep)
{
    if (u32(&v) && v.ok) read_focal(s, v, deep);
}

static void read_focal(GuShot *s, In v, int deep)
{
    for (uint32_t n = u32(&v); n && v.ok && deep < 4; n--) {
        Text p = text(&v);
        In w = inside(&v);
        if (!v.ok) return;
        if (is(p, "Focus Object")) read_focus_list(s, w, deep + 1);
        else if (is(p, "Focal Point") || is(p, "Offset")) read_focal(s, w, deep + 1);
        else if (is(p, "Use Player?")) s->player = yes(w);
        else if (is(p, "Object") && number(w)) s->focus = u32(&w);
        else if (is(p, "X")) s->offset[0] = real(w);
        else if (is(p, "Y")) s->offset[1] = real(w);
        else if (is(p, "Z")) s->offset[2] = real(w);
        else if (is(p, "Offset Type")) s->level = !is(text(&w), "Object Relative");
    }
}

static void read_blend(GuShot *s, In v)         // how it begins: only the first kind that is for any other camera
{
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        bool in = false, any = false, snaps = false;
        float seconds = 0;
        for (uint32_t k = u32(&v); k && v.ok; k--) {
            Text p = text(&v);
            In w = inside(&v);
            if (!v.ok) return;
            if (is(p, "Direction")) in = !is(text(&w), "Out");
            else if (is(p, "Specific Camera")) any = number(w) && u32(&w) == GU_NOTHING;
            else if (is(p, "Interpolation Mode")) snaps = is(text(&w), "No Interpolation (snap)");
            else if (is(p, "Interpolation Duration")) seconds = real(w);
        }
        if (in && any) { s->blend = snaps ? 0 : clamp(seconds, 0, 5); return; }
    }
}

bool gu_scene_read(GuLogic *g, GuShot *s, const uint8_t *from, const uint8_t *to)
{
    static const struct { const char *name; uint8_t kind; bool tracks; } KIND[] = { { "Point", GU_SHOT_POINT, false }, { "Point Tracking", GU_SHOT_POINT_TRACKING, true }, { "Rail Anim", GU_SHOT_RAIL_ANIM, false },
        { "Rail Tracking", GU_SHOT_RAIL_TRACKING, true }, { "Orientation Tracking", GU_SHOT_ORIENTATION, true }, { "Horizon Tracking", GU_SHOT_HORIZON, true }, { "Rail Anim Tracking", GU_SHOT_RAIL_ANIM_TRACKING, true }, { "Rail", GU_SHOT_RAIL, false } };
    In v = { from, to, true };
    bool known = false;
    (void)g;
    *s = (GuShot){ .focus = GU_NOTHING, .helper = GU_NOTHING, .nearest = 100, .farthest = 200 };
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        Text group = text(&v);
        In w = inside(&v);
        if (!v.ok) return false;
        for (uint32_t k = u32(&w); k && w.ok; k--) {
            Text p = text(&w);
            In q = inside(&w);
            if (!w.ok) break;
            if (is(group, "Focus Primary") && is(p, "Focus Object")) read_focus_list(s, q, 0);
            else if (is(p, "Type") && is(group, "Positioning")) {
                Text t = text(&q);
                for (size_t i = 0; i < sizeof(KIND) / sizeof(KIND[0]); i++) if (is(t, KIND[i].name)) { s->kind = KIND[i].kind; s->tracks = KIND[i].tracks; known = true; }
            }
            else if (is(p, "Helper Object") && is(group, "Positioning") && number(q)) s->helper = u32(&q);
            else if (is(p, "Minimum Distance")) s->nearest = real(q);
            else if (is(p, "Maximum Distance")) s->farthest = real(q);
            else if (is(p, "Focus Smoothing")) s->lazy = real(q);
            else if (is(p, "Position Smoothing")) s->lazyPlace = real(q);
            else if (is(p, "Maximum FOV")) s->wide = real(q);
            else if (is(p, "Blenders")) read_blend(s, q);
        }
    }
    s->lazy = clamp(s->lazy, 0, 1);
    s->lazyPlace = clamp(s->lazyPlace, 0, 1);
    if (!(s->wide >= 10 && s->wide <= 150)) s->wide = 0;
    if (!(s->nearest > 0 && s->nearest < 1e5f)) s->nearest = 0;
    if (!(s->farthest >= s->nearest && s->farthest < 1e5f)) s->farthest = s->nearest;
    for (int i = 0; i < 3; i++) if (!(fabsf(s->offset[i]) < 1e4f)) s->offset[i] = 0;
    return known;
}

void gu_scene_free(GuScene *s) { if (s) { free(s->shots); free(s->seen); s->shots = NULL; s->seen = NULL; } }

// ---- the camera ----

static const GuPath *path(const GuLogic *g, uint32_t thing)
{
    return thing < (uint32_t)g->count && g->things[thing].paths.count ? &g->paths[g->things[thing].paths.first] : NULL;
}

static bool focus_of(const GuLogic *g, const GuPlayer *p, const GuShot *s, float *out)
{
    float m[12];
    if (s->player) {
        float c = cosf(p->turn), n = sinf(p->turn);
        memcpy(m, (float[12]){ c, 0, n, 0, 1, 0, -n, 0, c, p->body.pos[0], p->body.pos[1], p->body.pos[2] }, 48);
        if (p->doing == GU_HANGING || p->doing == GU_CLIMBING) memcpy(m + 9, p->root, 12);
    } else {
        if (s->focus == GU_NOTHING) return false;
        const GuThing *t = &g->things[s->focus];
        int i = t->kind == GU_T_PERSON ? gu_people_of(g, (int)s->focus) : -1;
        if (i >= 0 && g->people->all[i].here) {
            const GuPerson *a = &g->people->all[i];
            float c = cosf(a->turn), n = sinf(a->turn);
            memcpy(m, (float[12]){ c, 0, n, 0, 1, 0, -n, 0, c, a->body.pos[0], a->body.pos[1], a->body.pos[2] }, 48);
        } else {
            const GuPath *q = path(g, s->focus);
            gu_logic_place(g, (int)s->focus, m);
            if (q && t->kind == GU_T_OTHER) gu_logic_path(g, (int)s->focus, fminf(q->start + g->scene->shotTime, q->end), m);
        }
    }
    for (int k = 0; k < 3; k++) out[k] = m[9 + k] + (s->level ? s->offset[k] : s->offset[0] * m[k] + s->offset[1] * m[3 + k] + s->offset[2] * m[6 + k]);
    return true;
}

static void look(const float *eye, const float *at, float *axis)        // level, at something
{
    float a[3] = { at[0] - eye[0], at[1] - eye[1], at[2] - eye[2] }, l = sqrtf(dot(a, a)), f = hypotf(a[0], a[2]);
    if (l < 1 || f < 1e-3f * l) return;
    for (int k = 0; k < 3; k++) axis[6 + k] = a[k] / l;
    axis[0] = a[2] / f; axis[1] = 0; axis[2] = -a[0] / f;
    axis[3] = axis[7] * axis[2] - axis[8] * axis[1];
    axis[4] = axis[8] * axis[0] - axis[6] * axis[2];
    axis[5] = axis[6] * axis[1] - axis[7] * axis[0];
}

static void straighten(float *axis)             // three directions of length 1, square to each other
{
    float l = sqrtf(dot(axis + 6, axis + 6)) + 1e-9f, d;
    for (int k = 0; k < 3; k++) axis[6 + k] /= l;
    d = dot(axis, axis + 6);
    for (int k = 0; k < 3; k++) axis[k] -= d * axis[6 + k];
    l = sqrtf(dot(axis, axis)) + 1e-9f;
    for (int k = 0; k < 3; k++) axis[k] /= l;
    axis[3] = axis[7] * axis[2] - axis[8] * axis[1];
    axis[4] = axis[8] * axis[0] - axis[6] * axis[2];
    axis[5] = axis[6] * axis[1] - axis[7] * axis[0];
}

// Where on a rail the camera should be. With a second rail he is nearest to a place on that one, and it goes along with him
static float along(const GuLogic *g, const GuShot *s, const GuPath *rail, const float *focus)
{
    const GuPath *other = path(g, s->helper);
    const GuPath *q = other ? other : rail;
    int of = other ? (int)s->helper : s->thing;
    float best = 1e18f, found = q->start, m[12];
    for (int i = 0; i <= 80; i++) {
        float t = q->start + (q->end - q->start) * i / 80, d;
        gu_logic_path(g, of, t, m);
        d = apart(m + 9, focus);
        if (!other) d = fabsf(d - clamp(d, s->nearest, s->farthest)) * 20 + d;
        if (d < best) { best = d; found = t; }
    }
    return other ? rail->start + (found - q->start) / fmaxf(q->end - q->start, 1e-3f) * (rail->end - rail->start) : found;
}

static void see(GuLogic *g, const GuPlayer *p, float dt, bool first)
{
    GuScene *a = g->scene;
    const GuShot *s = &a->shots[a->shot];
    bool rail = s->kind == GU_SHOT_RAIL_TRACKING || s->kind == GU_SHOT_RAIL || s->kind == GU_SHOT_RAIL_ANIM || s->kind == GU_SHOT_RAIL_ANIM_TRACKING;
    const GuPath *own = rail ? path(g, (uint32_t)s->thing) : NULL;         // others often have one that is left over from a copy
    float m[12], focus[3], eye[3], axis[9], wide = s->wide;
    bool sees = s->tracks && focus_of(g, p, s, focus);
    if (sees) for (int k = 0; k < 3; k++) focus[k] = a->focus[k] = first || s->lazy <= 0 ? focus[k] : a->focus[k] + (focus[k] - a->focus[k]) * (1 - expf(-dt / s->lazy));
    gu_logic_place(g, s->thing, m);
    bool tracks = s->kind == GU_SHOT_RAIL_TRACKING || s->kind == GU_SHOT_RAIL;
    if (own) {
        float t = fminf(own->start + a->shotTime, own->end);
        if (g->things[s->thing].loop && own->end > own->start) t = own->start + fmodf(a->shotTime, own->end - own->start);
        if (tracks && sees) t = along(g, s, own, focus);
        gu_logic_path(g, s->thing, t, m);
    } else if (tracks && sees && path(g, s->helper)) gu_logic_path(g, (int)s->helper, along(g, s, path(g, s->helper), focus), m);
    memcpy(eye, m + 9, 12);
    memcpy(axis, m, 36);
    straighten(axis);
    if (sees && s->kind == GU_SHOT_ORIENTATION) {
        float away = clamp(apart(m + 9, focus), s->nearest, s->farthest);
        for (int k = 0; k < 3; k++) eye[k] = focus[k] - axis[6 + k] * away;
    } else if (sees && s->kind == GU_SHOT_HORIZON) {
        float flat = hypotf(focus[0] - eye[0], focus[2] - eye[2]), want = clamp(flat, s->nearest, s->farthest);
        if (!first) { eye[0] = a->eye[0]; eye[2] = a->eye[2]; flat = hypotf(focus[0] - eye[0], focus[2] - eye[2]); want = clamp(flat, s->nearest, s->farthest); }
        if (flat > 1) for (int k = 0; k < 3; k += 2) eye[k] = focus[k] - (focus[k] - eye[k]) / flat * want;
        eye[1] = focus[1] + clamp(m[10] - focus[1], -want, want);
    }
    if (!first && s->lazyPlace > 0 && s->tracks && s->kind != GU_SHOT_POINT_TRACKING) for (int k = 0; k < 3; k++) eye[k] = a->eye[k] + (eye[k] - a->eye[k]) * (1 - expf(-dt / s->lazyPlace));
    if (sees && s->kind != GU_SHOT_ORIENTATION) look(eye, focus, axis);
    memcpy(a->eye, eye, 12);
    memcpy(a->axis, axis, 36);
    a->wide = wide;
    a->ready = true;
}

static void show(GuLogic *g, int shot)
{
    GuScene *a = g->scene;
    if (a->shot == shot) return;
    a->mix = 0;
    if (a->ready && shot >= 0 && a->shots[shot].blend > 0) {
        memcpy(a->from, a->eye, 12);
        memcpy(a->fromAxis, a->axis, 36);
        a->fromWide = a->wide;
        a->mix = a->shots[shot].blend;
    }
    a->shot = shot;
    a->shotTime = -1;
}

void gu_scene_camera(GuLogic *g, int thing, bool on)
{
    GuScene *a = g->scene;
    int i = g->things[thing].number, n = 0;
    if (i < 0 || i >= a->count) return;
    for (int k = 0; k < a->many; k++) if (a->on_[k] != i) a->on_[n++] = a->on_[k];
    if (on && n == GU_SHOTS_ON) memmove(a->on_, a->on_ + 1, (size_t)--n * sizeof(int));
    if (on) a->on_[n++] = i;
    a->many = n;
    if (a->on >= 0 && on) show(g, i);
    else if (a->on >= 0 && n) show(g, a->on_[n - 1]);           // without any the last picture stays
}

// ---- the scene ----

void gu_scene_prepare(GuLogic *g)
{
    for (int i = 0; i < g->scene->count; i++) {
        GuShot *s = &g->scene->shots[i];
        uint32_t focus = s->focus, helper = s->helper;
        s->focus = s->helper = GU_NOTHING;
        for (int k = 0; k < g->count; k++) {
            if (g->things[k].id == focus) s->focus = (uint32_t)k;
            if (g->things[k].id == helper) s->helper = (uint32_t)k;
        }
        if (s->focus != GU_NOTHING && (g->things[s->focus].kind == GU_T_PLAYER || g->things[s->focus].kind == GU_T_SPAWN)) s->player = true;
    }
}

void gu_scene_start(GuLogic *g, int spot)
{
    GuScene *a = g->scene;
    a->on = a->shot = a->walks = a->plays = -1;
    a->many = 0;
    a->ready = false;
    a->mix = a->time = a->idle = 0;
    a->runCount = 0;
    a->elapses = false;
    (void)spot;
}

void gu_scene_known(GuLogic *g) { g->scene->known = 2; }
void gu_scene_forget(GuLogic *g) { g->scene->seenCount = 0; }

static bool shoots(const GuLogic *g, int director)              // does it switch cameras?
{
    const GuThing *t = &g->things[director];
    for (int k = t->timed.first; k < t->timed.first + t->timed.count; k++)
        for (int i = g->timed[k].ids.first; i < g->timed[k].ids.first + g->timed[k].ids.count; i++)
            if (g->ids[i] != GU_NOTHING && g->things[g->ids[i]].kind == GU_T_CAMERA) return true;
    return false;
}

void gu_scene_direct(GuLogic *g, int thing)
{
    GuScene *a = g->scene;
    if (a->on >= 0 && a->runCount < GU_SHOTS_ON && shoots(g, thing)) a->runs[a->runCount++] = thing;
}

static bool running(const GuLogic *g)
{
    for (int i = 0; i < g->scene->runCount; i++) if (g->now[g->scene->runs[i]].running) return true;
    return false;
}

static bool goes_on(const GuLogic *g, int thing, int deep)      // does anything it has set off still run?
{
    const GuThing *t = &g->things[thing];
    for (int k = t->pass.first; k < t->pass.first + t->pass.count; k++) {
        uint32_t i = g->ids[k];
        if (i == GU_NOTHING) continue;
        int kind = g->things[i].kind;
        if ((kind == GU_T_DIRECTOR || kind == GU_T_SEQUENCER) && g->now[i].running && !g->things[i].loop) return true;
        if (deep < 3 && kind != GU_T_CUTSCENE && goes_on(g, (int)i, deep + 1)) return true;
    }
    return false;
}

static void remember(GuScene *a, const char *name)
{
    void *q = realloc(a->seen, (size_t)(a->seenCount + 1) * 32);
    if (!q) return;
    a->seen = q;
    snprintf(a->seen[a->seenCount++], 32, "%s", name);
}

bool gu_scene_seen(GuLogic *g, const char *film)
{
    GuScene *a = g->scene;
    for (int i = 0; i < a->seenCount; i++) if (!strncmp(a->seen[i], film, 31)) return true;
    remember(a, film);
    return a->known > 0;
}

void gu_scene_begin(GuLogic *g, int thing)
{
    GuScene *a = g->scene;
    if (a->on == thing) return;
    if (a->on < 0) { a->ready = false; a->shot = -1; a->mix = 0; }
    a->on = thing;
    a->runCount = 0;
    a->time = a->idle = 0;
    if (a->many) show(g, a->on_[a->many - 1]);
}

void gu_scene_end(GuLogic *g, int thing)
{
    GuScene *a = g->scene;
    if (a->on < 0 || (thing >= 0 && a->on != thing)) return;
    a->on = a->shot = -1;
    a->ready = false;
    a->walks = a->plays = -1;
}

bool gu_scene_runs(const GuLogic *g) { return g->scene->on >= 0 && g->scene->ready; }
float gu_scene_bars(const GuLogic *g) { float b = g->scene->on < 0 ? 0 : g->things[g->scene->on].amount; return b > 0 && b < 0.4f ? b : 0.12f; }
bool gu_scene_skips(const GuLogic *g) { return g->scene->on >= 0 && g->things[g->scene->on].loop; }

static void skip(GuLogic *g)                    // everything that would still come happens at once
{
    GuScene *a = g->scene;
    int on = a->on;
    const GuThing *t = &g->things[on];
    int walks = a->walks;
    a->elapses = true;
    gu_logic_send_all(g, t->skipped, on, false);
    for (int k = t->pass.first; k < t->pass.first + t->pass.count; k++) {
        uint32_t i = g->ids[k];
        if (i != GU_NOTHING && g->things[i].kind == GU_T_DIRECTOR && g->now[i].running) gu_logic_film(g, (int)i, GU_FILM_OVER);
    }
    if (walks >= 0) gu_logic_send_all(g, g->things[walks].after, walks, false);
    for (int i = 0; i < a->runCount; i++) gu_logic_film(g, a->runs[i], GU_FILM_OVER);
    a->elapses = false;
    gu_logic_hush(g);
    gu_scene_end(g, -1);
}

bool gu_scene_order(GuLogic *g, int thing)
{
    GuScene *a = g->scene;
    const GuThing *t = &g->things[thing];
    bool his = t->target == -1 || (t->target >= 0 && (g->things[t->target].kind == GU_T_PLAYER || g->things[t->target].kind == GU_T_SPAWN));
    if (a->on < 0 || !his) return false;
    if (t->kind == GU_T_GOTO) { a->walks = thing; a->walked = 0; return true; }
    if (t->kind == GU_T_ANIMATE && t->timed.count) { a->plays = thing; a->playsAt = -1; return true; }
    return false;
}

static void act(GuLogic *g, GuPlayer *p, float dt)              // Trane's part
{
    GuScene *a = g->scene;
    memset(a->push, 0, sizeof(a->push));
    if (a->walks >= 0) {
        const GuThing *t = &g->things[a->walks];
        float m[12];
        int was = a->walks;
        gu_logic_place(g, was, m);
        float x = m[9] - p->body.pos[0], z = m[11] - p->body.pos[2], l = hypotf(x, z);
        a->walked += dt;
        if (p->doing == GU_ON_FOOT && l > 14 && a->walked < 12) {
            float rate = t->speed < 0.9f || l < 50 ? 0.45f : 1;
            a->push[0] = x / l * rate;
            a->push[2] = z / l * rate;
        } else {
            a->walks = -1;
            if (t->facing && p->doing == GU_ON_FOOT) p->turn = atan2f(-m[6], m[8]);
            gu_logic_send_all(g, t->after, was, false);
        }
    }
    if (a->plays >= 0 && a->walks < 0 && p->doing != GU_ACTING) {
        const GuThing *t = &g->things[a->plays];
        int was = a->plays;
        if (++a->playsAt >= t->timed.count) { a->plays = -1; gu_logic_send_all(g, t->after, was, false); return; }
        const GuTimed *e = &g->timed[t->timed.first + a->playsAt];
        gu_logic_send_all(g, e->ids, was, false);
        gu_gear_act(g, p, g->text + (int)e->time, 1);
    }
}

void gu_scene_step(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    GuScene *a = g->scene;
    a->known -= dt;
    if (a->on < 0) return;
    if (a->time == 0 && gu_scene_skips(g)) {
        char name[32];
        bool film = false;                      // those are asked about by themselves
        const GuThing *t = &g->things[a->on];
        for (int k = t->pass.first; k < t->pass.first + t->pass.count; k++) film |= g->ids[k] != GU_NOTHING && g->things[g->ids[k]].kind == GU_T_DIRECTOR && g->things[g->ids[k]].text;
        snprintf(name, sizeof(name), "scene %u", t->id);
        if (!film && gu_scene_seen(g, name)) { skip(g); return; }
    }
    if (u->skip && a->time > 0.5f && gu_scene_skips(g)) { skip(g); return; }
    a->time += dt;
    act(g, p, dt);
    if (a->on < 0) return;
    if (running(g) || goes_on(g, a->on, 0) || a->walks >= 0 || a->plays >= 0) a->idle = 0; else a->idle += dt;
    if (a->idle > QUIET || a->time > LONGEST) { gu_scene_end(g, -1); return; }
    if (a->shot < 0) return;
    bool first = a->shotTime < 0;
    float was = a->shotTime;
    a->shotTime = first ? 0 : a->shotTime + dt;
    gu_logic_path_events(g, a->shots[a->shot].thing, was, a->shotTime);
    if (a->on < 0 || a->shot < 0) return;
    see(g, p, dt, first || a->shotTime < 0);
    if (a->mix > 0) a->mix -= dt;
}

void gu_scene_control(const GuLogic *g, GuControl *in)
{
    if (!gu_scene_runs(g) && g->scene->walks < 0) return;
    memset(in, 0, sizeof(*in));
    memcpy(in->push, g->scene->push, sizeof(in->push));
}

bool gu_scene_view(const GuLogic *g, float *eye, float *axis, float *wide)
{
    const GuScene *a = g->scene;
    if (a->on < 0 || !a->ready) return false;
    memcpy(eye, a->eye, 12);
    memcpy(axis, a->axis, 36);
    *wide = a->wide;
    if (a->mix <= 0 || a->shot < 0) return true;
    float t = 1 - a->mix / a->shots[a->shot].blend;
    t = t * t * (3 - 2 * t);
    for (int k = 0; k < 3; k++) eye[k] = a->from[k] + (eye[k] - a->from[k]) * t;
    for (int k = 0; k < 9; k++) axis[k] = a->fromAxis[k] + (axis[k] - a->fromAxis[k]) * t;
    if (a->wide > 0 && a->fromWide > 0) *wide = a->fromWide + (a->wide - a->fromWide) * t;
    straighten(axis);
    return true;
}
