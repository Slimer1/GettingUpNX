// Checks what happens in the levels: <program> <game folder> <res_....pak or "all">
//   walks through everything that can be triggered or used, in every level
// <program> <game folder> <res_....pak> <output prefix> <thing's number in the level> <how far away> <turn> <height> <seconds>...
//   triggers it and draws a picture after each number of seconds. With - before the thing's number nothing is triggered.
// Links with soft_gpu.c.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdbool.h>
#include <dirent.h>
#define gu_file_init(x) gu_file_init(g_root)
static const char *g_root;
#include "../apps/viewer.c"
#undef gu_file_init
#include "../apps/follow.h"
#include "gu_people.h"
#include "gu_gear.h"
#include "gu_scene.h"
#include "gu_graffiti.h"
#include "gu_logic_in.h"
#include "gu_particles.h"
#include "../source/gu_screenfx.h"

void host_script(const char *script, const char *prefix);
static GuWorld s_w;

// From the beginning, and past the scenes it opens with
static void begin_quiet(GuLogic *g)
{
    static GuPlayer p;
    FollowCamera c;
    GuDo d;
    gu_scene_known(g);
    follow_start(&s_w, 0, &c, &p);
    gu_logic_start(g, 0, NULL, 0);
    for (int f = 0; f < 30 * 60 && (f < 3 || gu_scene_runs(g) || g->scene->on >= 0); f++) {
        GuUse u = { .skip = true };
        gu_logic_step(g, &p, &u, 1 / 30.0f);
        while (gu_logic_next(g, &d)) if (d.kind == GU_DO_FILM && d.amount > 0) gu_logic_film(g, d.thing, GU_FILM_OVER);
        g->health = GU_HEALTH;
    }
}
#include <time.h>
static double now(void) { struct timespec t; timespec_get(&t, TIME_UTC); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }

static int s_by;

static int s_films, s_sounds, s_tips, s_moved, s_died, s_hurt, s_broke, s_checkpoints, s_lost;
static void answer(GuPlayer *p, int *spot)
{
    GuLogic *g = s_w.level->logic;
    GuPlace at = follow_place(&s_w);
    GuDo d;
    int n = 0;
    while (gu_logic_next(g, &d)) {
        if (d.kind == GU_DO_HURT || d.kind == GU_DO_DIED) s_by = d.thing;
        if (++n == GU_MAX_DO) s_lost++;
        switch (d.kind) {
        case GU_DO_FILM: s_films++; if (d.amount > 0) gu_logic_film(g, d.thing, GU_FILM_OVER); break;
        case GU_DO_SOUND: s_sounds++; break;
        case GU_DO_TIP: s_tips++; break;
        case GU_DO_MOVED: s_moved++; { float m[12]; gu_logic_place(g, d.thing, m); gu_player_start(p, &at, m + 9, atan2f(-m[6], m[8])); } break;
        case GU_DO_HURT: s_hurt++; break;
        case GU_DO_DIED: s_died++; gu_logic_start(g, *spot, NULL, 0); { FollowCamera c; follow_start(&s_w, *spot, &c, p); } return;
        case GU_DO_CHECKPOINT: s_checkpoints++; if (d.thing <= s_w.level->checkpointCount) *spot = d.thing; break;
        case GU_DO_BROKE: s_broke++; break;
        default: break;
        }
    }
}

// Fights everyone, and paints every wall
static int people(const char *pak)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    GuGraffiti *t = g->graffiti;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    int spot = 0, here = 0, loose = 0, civil = 0, fell = 0, fought = 0, painted = 0, his = 0, bad = 0, unpainted = 0, wide = 0;
    double slowest = 0;
    gu_logic_start(g, 0, NULL, 0);
    FollowCamera c;
    follow_start(&s_w, 0, &c, &p);
    GuUse none = { 0 };
    gu_logic_step(g, &p, &none, 1 / 30.0f);
    for (int i = 0; i < a->count; i++) {
        GuPerson *q = &a->all[i];
        if (getenv("WHERE")) printf("   %s kind %d side %d at %.0f %.0f %.0f, %s %s\n", gu_logic_text(g, g->things[q->thing].name), q->kind, q->side, q->start[9], q->start[10], q->start[11], q->here ? "there" : "", q->agro ? "attacks" : "");
        here += q->here;
        civil += q->civil >= 0;
        if (q->civil >= 0 || q->here) continue;
        bool named = false;
        for (int k = 0; k < g->idCount && !named; k++) named = g->ids[k] == (uint32_t)q->thing;
        for (int k = 0; k < g->count && !named; k++) named = g->things[k].target == q->thing && g->things[k].kind != GU_T_GOTO;
        if (!named) { loose++; if (getenv("WHO")) printf("   nobody calls %s\n", gu_logic_text(g, g->things[q->thing].name)); }
    }
    for (int i = 0; i < a->count; i++) {
        GuPerson *q = &a->all[i];
        if (q->civil >= 0 || q->scenery || q->model < 0) continue;
        gu_logic_start(g, 0, NULL, 0);
        gu_logic_ghost(g, q->thing, false);
        float m[3] = { q->start[9] + 60, q->start[10] + 5, q->start[11] };
        static const float FAR[5] = { 60, 120, 180, 240, 320 };
        const float turned = getenv("TURNED") ? (float)atof(getenv("TURNED")) : 0;
        bool up = false;                        // where he can stand up: some dogs are in low kennels
        for (int k = 0; k < 40 && !up; k++) {
            float x = k / 8 * 1.0f, way = turned + k % 8 * 0.7853982f, b[3] = { q->start[9] + cosf(way) * FAR[(int)x], m[1], q->start[11] + sinf(way) * FAR[(int)x] };
            up = gu_player_start(&p, &at, b, 0) && p.body.height == GU_TRANE_HEIGHT && fabsf(p.body.pos[1] - q->start[10]) < 40;
        }
        if (!up) gu_player_start(&p, &at, m, 0);
        int was = a->beaten;
        fought++;
        for (int f = 0; f < 30 * 40 && a->beaten == was && g->health > 0; f++) {
            float d[2] = { q->body.pos[0] - p.body.pos[0], q->body.pos[2] - p.body.pos[2] }, l = hypotf(d[0], d[1]) + 0.1f;
            GuUse u = { .punch = f % 9 == 4, .kick = f % 27 == 20, .punches = f % 60 > 40, .guard = f % 90 > 70 };
            GuControl in = { .push = { l > 40 ? d[0] / l : 0, 0, l > 40 ? d[1] / l : 0 } };
            double s = now();
            gu_logic_step(g, &p, &u, 1 / 30.0f);
            gu_logic_control(g, &p, &in);
            s = now() - s;
            if (s > slowest) slowest = s;
            g->health = fmaxf(g->health, 60);
            gu_player_step(&p, &at, &in, 1 / 30.0f);
            GuDo e;
            while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
            for (int n = 0; n < a->count; n++) if (a->all[n].here) {
                if (a->all[n].model >= 0) gu_people_pose(a, n, s_w.models[a->all[n].model].mesh);
                for (int k = 0; k < 3; k++) if (!(fabsf(a->all[n].body.pos[k]) < 1e7f)) bad++;
                for (int k = 0; k < 12; k++) if (!(fabsf(a->all[n].matrix[k]) < 1e7f)) bad++;
            }
            if (getenv("TRACE") && !strcmp(getenv("TRACE"), gu_logic_text(g, g->things[q->thing].name)) && f % 5 == 0) printf("     %.1f his %d %.0f foe %d cool %.1f away %.0f high %.0f; Trane down %d act %d doing %d health %.0f foe %d\n", f / 30.0f, q->doing, q->health, q->foe, q->cool, l, q->body.pos[1] - p.body.pos[1], a->down, a->attack, p.doing, g->health, a->foe);
            if (bad) { printf("BROKEN PERSON near %s frame %d\n", gu_logic_text(g, g->things[q->thing].name), f); return 1; }
        }
        if (a->beaten > was) fell++;
        else if (getenv("WHO")) printf("   stands: %s kind %d health %.0f doing %d at %.0f %.0f %.0f, Trane %.0f %.0f %.0f health %.0f\n", gu_logic_text(g, g->things[q->thing].name), q->kind, q->health, q->doing, q->body.pos[0], q->body.pos[1], q->body.pos[2], p.body.pos[0], p.body.pos[1], p.body.pos[2], g->health);
    }
    for (int i = 0; i < t->count; i++) {
        GuTag *q = &t->tags[i];
        float m[12];
        if (getenv("WHERE")) { gu_logic_place(g, q->thing, m); float k = hypotf(m[6], m[8]); printf("   TAG %s %dx%d base %d art %s%s%s%s put %.0f,%.0f,%.0f,%.2f\n", gu_logic_text(g, g->things[q->thing].name), q->width, q->height, q->base, q->art < 0 ? "-" : t->art[q->art].name, q->enemy >= 0 ? " over " : "", q->enemy >= 0 ? t->art[q->enemy].name : "", q->npc ? " theirs" : q->objective ? " OBJECTIVE" : "", m[9] + m[6] / k * 34, m[10] + 5, m[11] + m[8] / k * 34, atan2f(m[6], -m[8])); }
        if (getenv("WHERE")) printf("      %s%s%s enabler %s %s\n", q->npc ? "npc " : "", g->things[q->thing].ghost ? "GHOST " : "", g->things[q->thing].enabled ? "" : "DISABLED ", g->things[q->thing].enabler < 0 ? "-" : gu_logic_text(g, g->things[g->things[q->thing].enabler].name), g->things[q->thing].enabler < 0 ? "" : g->things[g->things[q->thing].enabler].enabled ? "on" : "OFF");
        if (q->npc) continue;
        his++;
        if (q->art < 0) { unpainted++; if (getenv("WHO")) printf("   no picture for %s (%s, %s) %dx%d\n", gu_logic_text(g, g->things[q->thing].name), gu_logic_text(g, q->presetText), gu_logic_text(g, q->kindText), q->width, q->height); continue; }
        begin_quiet(g);
        gu_logic_ghost(g, q->thing, false);
        for (int k = 0; k < a->count; k++) a->all[k].here = false, a->all[k].gone = true;
        gu_logic_place(g, q->thing, m);
        float l = hypotf(m[6], m[8]), from[3] = { m[9] + m[6] / l * 34, m[10] + 5, m[11] + m[8] / l * 34 };
        gu_player_start(&p, &at, from, atan2f(m[6], -m[8]));
        const GuTagArt *r = &t->art[q->art];
        bool stands = false;                    // is there somewhere to stand?
        for (int n = 0; n < 60 && !stands; n++) {
            float x = (n % 12 - 5.5f) / 5.5f * r->width * r->across * 18, z = 20 + 12 * (float)(n / 12), lm = hypotf(m[0], m[2]);
            float b[3] = { m[9] + m[0] / lm * x + m[6] / l * z, m[10] + (n & 1 && q->base ? (q->base - 1) * 36 : 0) + 20, m[11] + m[2] / lm * x + m[8] / l * z };
            if (!gu_player_start(&p, &at, b, atan2f(m[6], -m[8])) || !p.body.ground) continue;
            gu_logic_step(g, &p, &none, 1 / 30.0f);
            stands = t->near_ == i;
        }
        wide += !stands;
        if (!stands) { if (getenv("WHO")) printf("   nowhere to stand: %s %dx%d base %d at %.0f %.0f %.0f\n", gu_logic_text(g, g->things[q->thing].name), q->width, q->height, q->base, m[9], m[10], m[11]); continue; }
        for (int f = 0; f < 30 * 120 && !q->finished; f++) {
            GuUse u = { .paint = true, .punches = f % 330 < 260 };
            int across = r->width * r->across * 4, down = r->height * r->down * 4, h = r->height * r->down;
            float best = 1e9f, half = across * 4.5f, high = (q->base ? (q->base - 1) * 36 : h < 3 ? 36 : 0) + h * 36.0f;
            for (int k = 0; k < across * down; k++) {           // to the nearest that is still bare
                float x = half - (k % across + 0.5f) * 9 - t->can[0], y = high - (k / across + 0.5f) * 9 - t->can[1], d = hypotf(x, y);
                if (q->paint[k] < 200 && r->weight[k] > 60 && d < best) { best = d; u.stick[0] = -x / (d + 3); u.stick[1] = y / (d + 3); }
            }
            for (int k = 0; k < 2; k++) u.stick[k] *= 0.5f;
            GuControl in = { 0 };
            g->health = GU_HEALTH;
            gu_logic_step(g, &p, &u, 1 / 30.0f);
            gu_logic_control(g, &p, &in);
            gu_player_step(&p, &at, &in, 1 / 30.0f);
            GuDo e;
            while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
        }
        painted += q->finished;
        if (!q->finished && getenv("WHO")) printf("   not painted: %s art %s done %.2f at %d near %d, doing %d, Trane %.0f %.0f %.0f ground %d, wall %.0f %.0f %.0f\n", gu_logic_text(g, g->things[q->thing].name), t->art[q->art].name, q->done, t->at, t->near_, p.doing, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.body.ground, m[9], m[10], m[11]);
    }
    printf("%-34s people %3d (%d passers-by), %d there, %d never called, %d without model, %d looks; fights %d, won %d; tags %d, his %d, painted %d, no picture %d, files missing %d, in the air %d; at most %.1f ms\n", "", a->count, civil, here, loose, a->missing, a->skinCount, fought, fell, t->count, his, painted, unpainted, t->missing, wide, slowest);
    return bad != 0;
}

// Wins every challenge, and tags every place worth it
static void freeform(void)
{
    GuLogic *g = s_w.level->logic;
    GuFreeform *f = &g->graffiti->free;
    GuPeople *a = g->people;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    int challenges = 0, won = 0, sketches = 0, tagged = 0;
    float m[12];
    for (int i = 0; i < f->thingCount; i++) {
        int c = f->things[i];
        const GuThing *t = &g->things[c];
        if (t->kind == GU_T_FREE) {
            challenges++;
            gu_logic_start(g, 0, NULL, 0);
            for (int k = 0; k < f->thingCount; k++) {
                int b = f->things[k];
                if (g->things[b].kind != GU_T_FREE_BOUND || g->things[b].target != c) continue;
                gu_logic_ghost(g, b, false);
                gu_logic_place(g, b, m);
                m[10] += g->things[b].bound.height / 2;
                int kind = 0;
                while (kind < GU_FREE_KINDS - 1 && !(t->number & gu_freeform_bits(kind) && f->many[kind])) kind++;
                for (int n = 0; n < t->count; n++) gu_freeform_put(g, kind, m, -1);
            }
            bool ok = g->now[c].done && f->won;
            won += ok;
            if (!ok && getenv("WHO")) printf("   not won: %s, kinds %d, %d of %d, has %d %d %d %d %d\n", gu_logic_text(g, t->name), t->number, g->now[c].count, t->count, f->many[0], f->many[1], f->many[2], f->many[3], f->many[4]);
        }
        if (t->kind != GU_T_FREE_SKETCH) continue;
        sketches++;
        begin_quiet(g);
        gu_logic_ghost(g, c, false);
        for (int k = 0; k < a->count; k++) a->all[k].here = false, a->all[k].gone = true;
        gu_logic_place(g, c, m);
        bool stood = false, on = false, done = false;
        float l = hypotf(m[6], m[8]), least = 1e9f;
        for (int n = 0; n < 12 && !done && l > 0.1f; n++) {
            float z = 30 + 6 * (float)(n % 4), low = 60 + 25 * (float)(n / 4), from[3] = { m[9] + m[6] / l * z, m[10] - low, m[11] + m[8] / l * z };
            if (!gu_player_start(&p, &at, from, atan2f(m[6], -m[8])) || !p.body.ground || fabsf(p.body.pos[1] - from[1]) > 60) continue;
            stood = true;
            if (getenv("SCAN")) printf("      n %d from %.0f %.0f %.0f is at %.0f %.0f %.0f\n", n, from[0], from[1], from[2], p.body.pos[0], p.body.pos[1], p.body.pos[2]);
            for (int q = 0; q < 40 && !done; q++) {
                GuUse u = { .paint = true, .punch = q > 20 && q % 4 == 0, .kick = q > 20 && q % 4 == 2 };
                GuControl in = { 0 };
                g->health = GU_HEALTH;
                gu_logic_step(g, &p, &u, 1 / 30.0f);
                gu_logic_control(g, &p, &in);
                gu_player_step(&p, &at, &in, 1 / 30.0f);
                on |= f->on;
                if (getenv("SCAN") && q % 8 == 2) printf("      n %d q %d: at %.0f %.0f %.0f doing %d on %d fits %d wall out %.2f %.2f %.2f aim %.0f %.0f spot %.0f %.0f %.0f kind %d\n", n, q, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.doing, f->on, f->fits, f->wall[6], f->wall[7], f->wall[8], f->aim[0], f->aim[1], f->spot[9], f->spot[10], f->spot[11], f->kind);
                if (!f->marks) continue;
                const float *k = f->mark[f->next ? f->next - 1 : GU_FREE_MARKS - 1].m;
                float d = hypotf(hypotf(k[9] - m[9], k[10] - m[10]), k[11] - m[11]);
                if (d < least) least = d;
                done = d < 25;
            }
            GuUse no = { 0 };
            gu_logic_step(g, &p, &no, 1 / 30.0f);
            f->marks = f->next = 0;
        }
        tagged += done;
        if (!done && getenv("WHO") && l > 0.1f) {
            float from[3] = { m[9] + m[6] / l * 34, m[10], m[11] + m[8] / l * 34 }, down[3] = { 0, -400, 0 }, in[3] = { -m[6] / l * 60, 0, -m[8] / l * 60 };
            GuHit h, w;
            gu_collide_trace(s_w.level->collide, from, down, 16, 10, &h);
            gu_collide_look(s_w.level->collide, from, in, 1, 2, &w);
            for (int q = 0; q < s_w.ledges.count; q++) {
                const GuLedge *e = &s_w.ledges.all[q];
                float n = hypotf(e->b[0] - e->a[0], e->b[2] - e->a[2]), at_ = ((m[9] - e->a[0]) * (e->b[0] - e->a[0]) + (m[11] - e->a[2]) * (e->b[2] - e->a[2])) / (n * n + 0.01f), x = fmaxf(0, fminf(1, at_));
                float d[2] = { e->a[0] + (e->b[0] - e->a[0]) * x - m[9], e->a[2] + (e->b[2] - e->a[2]) * x - m[11] };
                if (hypotf(d[0], d[1]) < 60 && fabsf(e->a[1] - m[10]) < 100 && e->surface & GU_CAN_HANG) printf("      ledge %.0f above, %.0f away, out %.1f %.1f, long %.0f\n", e->a[1] - m[10], hypotf(d[0], d[1]), e->out[0], e->out[2], n);
            }
            for (int q = -20; q <= 20 && getenv("SCAN"); q += 4) {
                float a[3] = { m[9] + m[6] / l * 24 + m[0] * q, m[10], m[11] + m[8] / l * 24 + m[2] * q };
                gu_collide_look(s_w.level->collide, a, in, 1, 2, &w);
                printf("      %d: %.1f n %.2f %.2f %.2f inside %d\n", q, w.part * 60, w.normal[0], w.normal[1], w.normal[2], w.inside);
            }
            printf("      floor %.0f below (inside %d); wall after %.0f of 34, normal %.1f %.1f %.1f, inside %d; aims at %.0f %.0f %.0f fits %d\n", h.part * 400, h.inside, w.part * 60, w.normal[0], w.normal[1], w.normal[2], w.inside, f->spot[9], f->spot[10], f->spot[11], f->fits);
        }
        if (!done && getenv("WHO")) printf("   not tagged: %s at %.0f %.0f %.0f out %.1f %.1f %.1f: stood %d, began %d, nearest %.0f\n", gu_logic_text(g, t->name), m[9], m[10], m[11], m[6], m[7], m[8], stood, on, least);
    }
    gu_logic_start(g, 0, NULL, 0);
    printf("%-34s tags: marker %d poster %d stencil %d sticker %d spray %d etching %d; challenges %d, won %d; places %d, tagged %d\n", "", f->many[0], f->many[1], f->many[2], f->many[3], f->many[4], f->many[5], challenges, won, sketches, tagged);
}

// From the middle of every ledge to both ends, as far as it goes
static void shimmy(void)
{
    GuLogic *g = s_w.level->logic;
    GuPlace at = follow_place(&s_w);
    const GuCollide *c = s_w.level->collide;
    int ledges = 0, free_ = 0, stops = 0, inside = 0, gaps = 0;
    static GuPlayer p;
    (void)g;
    for (int i = 0; i < s_w.ledges.count; i++) {
        const GuLedge *l = &s_w.ledges.all[i];
        float n = hypotf(l->b[0] - l->a[0], l->b[2] - l->a[2]);
        if (l->off || !(l->surface & GU_CAN_HANG) || n < 12) continue;
        ledges++;
        bool any = false;
        for (int way = -1; way <= 1; way += 2) {
            memset(&p, 0, sizeof(p));
            p.rate = 1; p.doing = GU_HANGING; p.ledge = i; p.move = GU_MOVE_HANG; p.ended = true; p.glide = -1; p.body.height = GU_TRANE_HEIGHT;
            int still = 0, tries = 0;
            float was[3] = { 0 };
            // a place on it where there is room
            for (p.along = n / 2; tries < 9; tries++) { p.along = n * (0.5f + (tries & 1 ? 0.05f : -0.05f) * tries); float q[3]; for (int k = 0; k < 3; k++) q[k] = l->a[k] + (l->b[k] - l->a[k]) * p.along / n; if (gu_ledge_free(c, l, q)) break; }
            if (tries == 9) continue;
            any = true;
            for (int f = 0; f < 30 * 60 && still < 12; f++) {
                const GuLedge *e = &s_w.ledges.all[p.ledge];
                GuControl in = { .push = { -e->out[2] * way, 0, e->out[0] * way } };
                gu_player_step(&p, &at, &in, 1 / 30.0f);
                if (p.doing != GU_HANGING) break;
                still = hypotf(p.body.pos[0] - was[0], p.body.pos[2] - was[2]) < 0.2f ? still + 1 : 0;
                memcpy(was, p.body.pos, 12);
            }
            if (still < 12) continue;
            stops++;
            const GuLedge *e = &s_w.ledges.all[p.ledge];
            float len = hypotf(e->b[0] - e->a[0], e->b[2] - e->a[2]), left = way > 0 ? len - p.along : p.along, go[3] = { -e->out[2] * way, 0, e->out[0] * way }, hand[3];
            for (int k = 0; k < 3; k++) hand[k] = e->a[k] + (e->b[k] - e->a[k]) * p.along / len;
            char why[200] = "";
            if (left > 16) { inside++; snprintf(why, sizeof(why), "INSIDE, %.0f left of %.0f", left, len); }
            else {
                float best = 60; int next = -1;
                for (int k = 0; k < s_w.ledges.count; k++) {
                    const GuLedge *o = &s_w.ledges.all[k];
                    if (k == p.ledge || o->off || !(o->surface & GU_CAN_HANG) || o->out[0] * e->out[0] + o->out[2] * e->out[2] < 0.8f) continue;
                    const float *a = way > 0 ? o->a : o->b, *b = way > 0 ? o->b : o->a;
                    float da = (a[0] - hand[0]) * go[0] + (a[2] - hand[2]) * go[2], db = (b[0] - hand[0]) * go[0] + (b[2] - hand[2]) * go[2];
                    float off = fabsf((a[0] - hand[0]) * e->out[0] + (a[2] - hand[2]) * e->out[2]);
                    if (db < left + 4 || fabsf(a[1] - hand[1]) > 12 || off > 20) continue;
                    float gap = da - left;
                    if (gap < best) { best = gap; next = k; }
                }
                if (next >= 0) { const GuLedge *o = &s_w.ledges.all[next]; gaps++; snprintf(why, sizeof(why), "GAP %.0f up %.0f to one of %.0f", best, o->a[1] - hand[1], hypotf(o->b[0] - o->a[0], o->b[2] - o->a[2])); }
            }
            if (*why && getenv("WHO")) {
                GuHit h;
                float from[3] = { hand[0] + e->out[0] * 13, hand[1] - 36, hand[2] + e->out[2] * 13 }, step[3] = { go[0] * 20, 0, go[2] * 20 };
                gu_collide_trace(c, from, step, 9, 34, &h);
                const GuSolid *q = h.solid < 0 ? NULL : &c->solids[h.solid];
                printf("   stop way %d at %.0f %.0f %.0f: %s; body hits %d", way, hand[0], hand[1], hand[2], why, h.solid);
                if (q) printf(" (%.0f %.0f %.0f .. %.0f %.0f %.0f, %s)", q->min[0], q->min[1], q->min[2], q->max[0], q->max[1], q->max[2], q->thing < 0 ? "world" : gu_logic_text(g, g->things[q->thing].name));
                for (float d = 2; d <= 60; d += 2) {            // what is in the way, and for how long
                    float a[3]; bool t1, t2, t3; GuHit x; int s1 = -1;
                    for (int k = 0; k < 3; k++) a[k] = hand[k] + go[k] * d;
                    #define TAKEN(o, y, r, h, f) (gu_collide_trace(c, (float[3]){ a[0] + e->out[0] * (o), a[1] + (y), a[2] + e->out[2] * (o) }, (float[3]){ 0, 0, 0 }, r, h, &x), f = x.inside)
                    TAKEN(5, 1, 3, 5, t1); TAKEN(-3, 1, 2, 5, t2); TAKEN(13, -36, 10, 34, t3);
                    if (d == 2) printf("      ");
                    if (d == 2 || d == 4) for (int s = 0; s1 < 0 && s < c->solidCount; s++) {       // which, and how far it stands out and is wide
                        const GuSolid *b = &c->solids[s];
                        const float lo = a[1] - 36, hi = a[1] + 6;
                        if (b->off || b->min[1] >= hi || b->max[1] <= lo || b->max[0] < a[0] - 30 || b->min[0] > a[0] + 30 || b->max[2] < a[2] - 30 || b->min[2] > a[2] + 30 || s == e->solid) continue;
                        GuCollide one = *c; one.solids = c->solids + s; one.solidCount = 1;
                        GuHit y; float z[3] = { 0, 0, 0 };
                        gu_collide_trace(&one, (float[3]){ a[0] + e->out[0] * 13, a[1] - 36, a[2] + e->out[2] * 13 }, z, 10, 34, &y);
                        if (!y.inside) { gu_collide_trace(&one, (float[3]){ a[0] + e->out[0] * 5, a[1] + 1, a[2] + e->out[2] * 5 }, z, 3, 5, &y); if (!y.inside) { gu_collide_trace(&one, (float[3]){ a[0] - e->out[0] * 3, a[1] + 1, a[2] - e->out[2] * 3 }, z, 2, 5, &y); if (!y.inside) continue; } }
                        s1 = s;
                        float m[4] = { 1e9f, -1e9f, 1e9f, -1e9f };
                        for (int q = 0; q < 4; q++) { float X = (q & 1 ? b->max[0] : b->min[0]) - a[0], Z = (q & 2 ? b->max[2] : b->min[2]) - a[2], o = X * e->out[0] + Z * e->out[2], w = X * go[0] + Z * go[2]; m[0] = fminf(m[0], o); m[1] = fmaxf(m[1], o); m[2] = fminf(m[2], w); m[3] = fmaxf(m[3], w); }
                        printf("\n      BY out %.0f..%.0f up %.0f..%.0f along %.0f..%.0f %s          ", m[0], m[1], b->min[1] - a[1], b->max[1] - a[1], m[2], m[3], b->thing < 0 ? "world" : "thing");
                    }
                    printf("%c", t3 ? (t1 || t2 ? 'X' : 'B') : t1 ? 'F' : t2 ? 'h' : '.');
                }
                printf("\n");
            }
        }
        free_ += any;
    }
    printf("%-34s ledges %d, can be held %d, ends %d: %d before the end, %d where it goes on\n", "", ledges, free_, stops, inside, gaps);
}

// Is everyone where the level has him? Trane stands still, far away
static void places(void)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    FollowCamera c;
    GuUse none = { 0 };
    GuControl still = { 0 };
    int all = 0, moved = 0, high = 0, drift = 0;
    for (int later = 0; later < 2; later++) {           // those who are there, and then each of the others when he is called
        gu_logic_start(g, 0, NULL, 0);
        follow_start(&s_w, 0, &c, &p);
        for (int i = 0; i < a->count; i++) {
            GuPerson *q = &a->all[i];
            if (later == (q->here || q->civil >= 0)) { q->here = false; continue; }
            if (later) gu_logic_ghost(g, q->thing, false);
        }
        static float first[4096][3];
        static bool met[4096];
        memset(met, 0, sizeof(met));
        static float stood[4096][4];
        memset(stood, 0, sizeof(stood));
        for (int f = 0; f <= 30 * 20; f++) {
            for (int i = 0; i < a->count; i++) {            // who wants to go somewhere and cannot?
                GuPerson *q = &a->all[i];
                if (getenv("WATCH") && f % 5 == 0 && q->here && !strcmp(getenv("WATCH"), gu_logic_text(g, g->things[q->thing].name)))
                    printf("%6.2f ~ at %.0f %.0f %.0f order %s %s anim %s lost %d waits %d way %d/%d climbs %d stuck %.1f aside %.1f speed %.0f %.0f finding %d wait %.1f turn %.1f\n", f / 30.0f, q->body.pos[0], q->body.pos[1], q->body.pos[2], q->order < 0 ? "-" : gu_logic_text(g, g->things[q->order].name), q->arrived ? "ARRIVED" : "",
                           q->anim < 0 ? "-" : a->bank.all[q->anim].name, q->lost, q->waits, q->wayAt, q->wayCount, q->climbs, q->stuck, q->asideTime, q->body.speed[0], q->body.speed[2], a->finding, q->wayWait, q->turn);
                if (!q->here || q->civil >= 0 || q->order < 0 || q->arrived || q->doing != GU_P_STANDS || q->foe != GU_NOBODY || hypotf(q->body.pos[0] - stood[i][0], q->body.pos[2] - stood[i][1]) > 30) { stood[i][0] = q->body.pos[0]; stood[i][1] = q->body.pos[2]; stood[i][2] = 0; continue; }
                if (++stood[i][2] != 90) continue;
                float m[12]; gu_logic_place(g, q->order, m);
                if (getenv("WHO")) printf("   STUCK %s kind %d at %.0f %.0f %.0f to %s at %.0f %.0f %.0f\n", gu_logic_text(g, g->things[q->thing].name), q->kind, q->body.pos[0], q->body.pos[1], q->body.pos[2], gu_logic_text(g, g->things[q->order].name), m[9], m[10], m[11]);
                if (getenv("WHO")) {
                    float l = hypotf(m[9] - q->body.pos[0], m[11] - q->body.pos[2]) + 0.1f; GuHit h;
                    s_w.level->collide->who = GU_LETS_PEOPLE;
                    for (int k = 0; k < 9; k++) {
                        float t = atan2f(m[11] - q->body.pos[2], m[9] - q->body.pos[0]) + (k ? (k - 1) * 0.785f : 0), to[3] = { cosf(t) * 60, 0, sinf(t) * 60 };
                        gu_collide_trace(s_w.level->collide, (float[3]){ q->body.pos[0], q->body.pos[1] + 18, q->body.pos[2] }, to, 14, 60, &h);
                        const GuSolid *z = h.solid < 0 ? NULL : &s_w.level->collide->solids[h.solid];
                        printf("       %s %.2f%s", k ? "around" : "ahead", h.part, h.inside ? " INSIDE" : "");
                        if (z) printf(" %.0f %.0f %.0f .. %.0f %.0f %.0f %s%s", z->min[0], z->min[1], z->min[2], z->max[0], z->max[1], z->max[2], z->thing < 0 ? "world" : gu_logic_text(g, g->things[z->thing].name), z->unseen ? " unseen" : "");
                        printf("\n");
                    }
                    s_w.level->collide->who = 0;
                    printf("       away %.0f lost %d waits %d way %d/%d fixed %d ground %d time %.1f speeds %.0f %.0f\n", l, q->lost, q->waits, q->wayAt, q->wayCount, q->fixed, q->body.ground, q->orderTime, q->speeds[GU_PM_WALK], q->speeds[GU_PM_RUN]);
                }
            }
            g->health = GU_HEALTH;
            for (int i = 0; i < a->count; i++) {
                GuPerson *q = &a->all[i];
                if (!q->here || (q->civil >= 0 && !q->scenery)) continue;
                bool new_ = !met[i];
                if (new_) memcpy(first[i], q->body.pos, 12), met[i] = true;
                if (f == 90 && !new_ && q->order < 0) { float o = hypotf(q->body.pos[0] - q->start[9], q->body.pos[2] - q->start[11]), y = q->body.pos[1] - q->start[10]; if (getenv("WHO") && (fabsf(y) > 5 || o > 3) && o < 60) printf("   SETTLED %s kind %d: off %.0f up %.0f seq %d anim %s at %.0f %.0f %.0f turn %.2f\n", gu_logic_text(g, g->things[q->thing].name), q->kind, o, y, q->sequence, q->anim < 0 ? "-" : a->bank.all[q->anim].name, q->start[9], q->start[10], q->start[11], q->turn); }
                if (!new_ && f != 600) continue;
                float down[3] = { 0, -300, 0 }, from[3] = { q->body.pos[0], q->body.pos[1] + 12, q->body.pos[2] };
                GuHit h;
                gu_collide_trace(s_w.level->collide, from, down, 2, 40, &h);
                float off = hypotf(q->body.pos[0] - q->start[9], q->body.pos[2] - q->start[11]), up = h.part * 300 - 12, lift = q->body.pos[1] - q->start[10], gone = hypotf(q->body.pos[0] - first[i][0], q->body.pos[2] - first[i][2]);
                all += new_;
                bool bad = new_ ? off > 4 || fabsf(lift) > 12 || (fabsf(up) > 6 && !q->scenery) : gone > 24 && off > 24;
                if (new_) { moved += off > 4; high += fabsf(up) > 6; } else drift += gone > 24 && off > 24;
                if (bad && getenv("WHO")) printf("   %s %s kind %d%s%s: off %.0f, up %.0f, floor %.0f below%s; after %d s went %.0f, doing %d order %s seq %d anim %s; level has %.0f %.0f %.0f turn %.2f\n", !new_ ? "DRIFT" : "PLACE", gu_logic_text(g, g->things[q->thing].name), q->kind, q->scenery ? " scenery" : "", later ? " later" : "", off, lift, up, h.inside ? " INSIDE" : "", f / 30, gone, q->doing,
                    q->order < 0 ? "-" : gu_logic_text(g, g->things[q->order].name), q->sequence, q->anim < 0 ? "-" : a->bank.all[q->anim].name, q->start[9], q->start[10], q->start[11], atan2f(-q->start[6], q->start[8]));
            }
            gu_logic_step(g, &p, &none, 1 / 30.0f);
            GuDo e;
            while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
            gu_player_step(&p, &at, &still, 1 / 30.0f);
        }
    }
    printf("%-34s people %d: put elsewhere %d, not on a floor %d, wandered %d\n", "", all, moved, high, drift);
}

// A picture of everyone: PICS=<prefix>
static void portraits(void)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    static char stars[400];
    GuUse none = { 0 };
    static GuPlayer p;
    float b[16], d[16], eye[3];
    memset(stars, '*', 399);
    host_script(stars, getenv("PICS"));
    for (int i = 0, n = 0; i < a->count && n < 390; i++) {
        GuPerson *q = &a->all[i];
        if (q->civil >= 0 && !q->scenery) continue;
        gu_logic_start(g, 0, NULL, 0);
        bool here = q->here;
        gu_logic_ghost(g, q->thing, false);
        p.body.pos[0] = 1e6f;
        GuDo e;
        for (int f = 0; f < 120; f++) { gu_logic_step(g, &p, &none, 1 / 30.0f); while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER); }
        // from whichever side has a free view
        float turn = 0, best = -1, mid[3] = { q->body.pos[0], q->body.pos[1] + 60, q->body.pos[2] }, away = 0;
        for (int k = 0; k < 8; k++) {
            float t = q->turn + 0.6f + k * 0.7853982f, go[3] = { -sinf(t) * 190, 50, cosf(t) * 190 };
            GuHit h;
            gu_collide_look(s_w.level->collide, mid, go, 4, 4, &h);
            if (h.part > best + 0.1f) { best = h.part; turn = t; away = h.part * 190 - 6; }
        }
        GuWorldStats st;
        appletMainLoop();
        turn += 3.1415927f;
        eye[0] = mid[0] + sinf(turn) * away; eye[1] = mid[1] + 50 * best; eye[2] = mid[2] - cosf(turn) * away;
        gu_gpu_begin(0.1f, 0.1f, 0.15f);
        viewer_orbit(b, d, eye, turn, 0.26f, 0, 4, 30000);
        gu_world_draw(&s_w, b, d, eye, NULL, &st);
        gu_gpu_end();
        printf("%3d %s%s kind %d%s seq %d anim %s order %s at %.0f %.0f %.0f\n", n++, gu_logic_text(g, g->things[q->thing].name), here ? " THERE" : "", q->kind, q->scenery ? " scenery" : "", q->sequence, q->anim < 0 ? "-" : a->bank.all[q->anim].name, q->order < 0 ? "-" : gu_logic_text(g, g->things[q->order].name), q->body.pos[0], q->body.pos[1], q->body.pos[2]);
    }
}

// STORY="<thing>@<seconds> <thing>@..." : Trane is put at each of them. *<thing> triggers it instead, +<pusher> holds Use and pushes (a way a second)
static void story(void)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    static float was[4096][3];
    FollowCamera c;
    GuUse none = { 0 };
    GuControl still = { 0 };
    char name[100], *s = getenv("STORY");
    float seconds, time = 0;
    int used;
    gu_scene_forget(g);
    gu_logic_start(g, 0, s_w.level->films, s_w.level->filmCount);
    follow_start(&s_w, 0, &c, &p);
    for (; sscanf(s, " %99[^@]@%f%n", name, &seconds, &used) == 2; s += used) {
        bool sets = name[0] == '*', pushes = name[0] == '+', walks = name[0] == '>', hurts = name[0] == '!' || name[0] == '%';
        int i = 0;
        while (i < g->count && strcmp(gu_logic_text(g, g->things[i].name), name + (sets || pushes || walks || hurts))) i++;
        if (i == g->count) { printf("no %s\n", name); return; }
        printf("%6.1f ---- %s\n", time, name);
        for (int k = 0; k < g->count; k++) if (g->things[k].climb >= 0 && s_w.level->climbs[g->things[k].climb].off) printf("        cannot be climbed now: %s\n", gu_logic_text(g, g->things[k].name));
        if (hurts) { void gu_people_hurt(GuLogic *, int, float); gu_people_hurt(g, i, name[0] == '!' ? 1e6f : 90); }
        else if (sets) gu_logic_trigger(g, i, false);
        else if (!walks && !hurts) { float m[12]; gu_logic_place(g, i, m); gu_player_start(&p, &at, m + 9, 0); }
        for (int f = 0; f < seconds * 30; f++, time += 1 / 30.0f) {
            GuDo d;
            g->health = GU_HEALTH;
            GuUse hand = none;
            if (pushes) { int w4 = (f / 30) % 4; hand.hold = true; hand.push[0] = w4 == 0 ? 1 : w4 == 1 ? -1 : 0; hand.push[2] = w4 == 2 ? 1 : w4 == 3 ? -1 : 0; int o = g->things[i].target; if (f % 15 == 0) printf("%6.1f scene %d push %d ghost %d prompt %s; %s time %.2f path %d of %d speed %.0f oneway %d; Trane %.0f %.0f %.0f\n", time, gu_scene_runs(g), w4, g->things[i].ghost, g->prompt ? g->prompt : "-", o < 0 ? "-" : gu_logic_text(g, g->things[o].name), o < 0 ? 0 : g->now[o].time, o < 0 ? -9 : g->now[o].path, o < 0 ? -9 : g->things[o].paths.count, o < 0 ? 0 : g->things[o].speed, o < 0 ? 0 : g->things[o].oneWay, p.body.pos[0], p.body.pos[1], p.body.pos[2]); }
            gu_logic_step(g, &p, &hand, 1 / 30.0f);
            while (gu_logic_next(g, &d)) {
                printf("%6.1f do %d %s %s\n", time, d.kind, d.thing < 0 || d.kind == GU_DO_CHECKPOINT ? "-" : gu_logic_text(g, g->things[d.thing].name), d.text ? d.text : "");
                if (d.kind == GU_DO_FILM && d.amount > 0) gu_logic_film(g, d.thing, GU_FILM_OVER);
                if (d.kind == GU_DO_MOVED) { float m[12]; gu_logic_place(g, d.thing, m); gu_player_start(&p, &at, m + 9, atan2f(-m[6], m[8])); }
            }
            GuControl go_ = still;
            if (walks) { float m[12]; gu_logic_place(g, i, m); float dx = m[9] - p.body.pos[0], dz = m[11] - p.body.pos[2], l = hypotf(dx, dz); if (l > 4) { go_.push[0] = dx / l; go_.push[2] = dz / l; } go_.crouch = getenv("CROUCH") != NULL; gu_logic_control(g, &p, &go_); if (f % 15 == 0) printf("%6.1f walk to %s: scene %d push %.1f %.1f crouch %d away %.0f, Trane %.0f %.0f %.0f doing %d ground %d\n", time, name + 1, gu_scene_runs(g), go_.push[0], go_.push[2], go_.crouch, l, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.doing, p.body.ground); }
            gu_player_step(&p, &at, &go_, 1 / 30.0f);
            for (int k = 0; k < a->count; k++) {
                GuPerson *q = &a->all[k];
                if (getenv("WATCH") && f % 5 == 0 && !strcmp(getenv("WATCH"), gu_logic_text(g, g->things[q->thing].name)))
                    printf("%6.2f ~ here %d at %.0f %.0f %.0f order %s %s foe %d doing %d anim %s seq %d lost %d waits %d way %d/%d climbs %d stuck %.1f aside %.1f\n", time, q->here, q->body.pos[0], q->body.pos[1], q->body.pos[2], q->order < 0 ? "-" : gu_logic_text(g, g->things[q->order].name), q->arrived ? "ARRIVED" : "",
                           q->foe, q->doing, q->anim < 0 ? "-" : a->bank.all[q->anim].name, q->sequence, q->lost, q->waits, q->wayAt, q->wayCount, q->climbs, q->stuck, q->asideTime);
                if (q->civil >= 0 || f % 30) continue;
                float go = q->here ? hypotf(q->body.pos[0] - was[k][0], q->body.pos[2] - was[k][2]) : was[k][1] != 1e9f ? 100.0f : 0;
                if (q->here && q->order >= 0 && !q->arrived && go < 90) {
                    float m[12], to[3] = { 0 }; GuHit h;
                    gu_logic_place(g, q->order, m);
                    float l = hypotf(m[9] - q->body.pos[0], m[11] - q->body.pos[2]) + 0.1f;
                    to[0] = (m[9] - q->body.pos[0]) / l * 60; to[2] = (m[11] - q->body.pos[2]) / l * 60;
                    s_w.level->collide->who = GU_LETS_PEOPLE; gu_collide_trace(s_w.level->collide, (float[3]){ q->body.pos[0], q->body.pos[1] + 18, q->body.pos[2] }, to, 12, 60, &h); s_w.level->collide->who = 0;
                    const GuSolid *z = h.solid < 0 ? NULL : &s_w.level->collide->solids[h.solid];
                    if (z) printf("        blocked at %.0f,%.0f by %.0f %.0f %.0f .. %.0f %.0f %.0f %s\n", q->body.pos[0], q->body.pos[2], z->min[0], z->min[1], z->min[2], z->max[0], z->max[1], z->max[2], z->thing < 0 ? "world" : gu_logic_text(g, g->things[z->thing].name));
                }
                if (go < 8) continue;
                printf("%6.1f   %s %s at %.0f %.0f %.0f, %s to %s\n", time, gu_logic_text(g, g->things[q->thing].name), q->here ? "" : "AWAY", q->body.pos[0], q->body.pos[1], q->body.pos[2], q->anim < 0 ? "-" : a->bank.all[q->anim].name, q->order < 0 ? "-" : gu_logic_text(g, g->things[q->order].name));
                memcpy(was[k], q->body.pos, 12);
                if (!q->here) was[k][1] = 1e9f;
            }
        }
    }
}

// What every level does right after it begins, at the start and at each checkpoint: ten seconds standing, then ten walking about
// Sends someone up every pipe and ladder, and down again
static int s_climbs[5];
static void climb_check(void)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    GuPlace at = follow_place(&s_w);
    GuCollide *c = s_w.level->collide;
    static GuPlayer p;
    FollowCamera cam;
    GuUse none = { 0 };
    GuControl still = { 0 };
    int who = -1, order = -1;
    for (int i = 0; i < a->count && who < 0; i++) if (a->all[i].model >= 0 && a->all[i].civil < 0 && !a->all[i].scenery && a->all[i].kind <= 12 && a->all[i].kind != 9) who = i;
    for (int i = 0; i < g->count && order < 0; i++) if (g->things[i].kind == GU_T_GUARD && g->things[i].parent < 0) order = i;
    if (order < 0) for (int i = 0; i < g->count && order < 0; i++) if (g->things[i].kind == GU_T_GOTO && g->things[i].parent < 0) order = i;
    if (who < 0 || order < 0) return;
    for (int n = 0; n < s_w.level->climbCount; n++) {
        gu_logic_start(g, 0, NULL, 0);
        follow_start(&s_w, 0, &cam, &p);
        const GuClimb *k = &s_w.level->climbs[n];
        float foot[3] = { k->top[0] - k->way[0] * 50, k->top[1] - k->height + 12, k->top[2] - k->way[2] * 50 }, top[3], down[3] = { 0, -70, 0 };
        GuHit h;
        c->who = GU_LETS_PEOPLE;
        if (k->off) { c->who = 0; continue; }
        gu_collide_trace(c, foot, down, 14, 60, &h);
        if (h.part >= 1 || h.inside) { c->who = 0; continue; }          // begins in the air
        foot[1] += down[1] * h.part + 1;
        bool has = false;
        static const float SIDE[3] = { 0, 1, -1 };
        for (int s = 0; s < 3 && !has; s++) for (int f = 2; f <= 4 && !has; f++) {
            top[0] = k->top[0] + (k->way[0] - k->way[2] * SIDE[s]) * 20 * f; top[1] = k->top[1] + 30; top[2] = k->top[2] + (k->way[2] + k->way[0] * SIDE[s]) * 20 * f;
            gu_collide_trace(c, top, down, 14, 78, &h);
            has = h.part < 1 && !h.inside;
        }
        c->who = 0;
        if (!has) { if (getenv("WHERE")) printf("   no floor at the end of climb %d kind %d at %.0f %.0f %.0f high %.0f\n", n, k->kind, k->top[0], k->top[1], k->top[2], k->height); continue; }
        top[1] += down[1] * h.part + 1;
        s_climbs[0]++;
        for (int i = 0; i < a->count; i++) if (i != who && a->all[i].civil < 0) a->all[i].here = false;
        for (int way = 0; way < 3; way++) {
            GuPerson *q = &a->all[who];
            if (way == 2) memcpy(p.body.pos, top, 12), p.body.pos[1] += 2, p.body.ground = true, p.doing = GU_ON_FOOT;
            GuThing *t = (GuThing *)&g->things[order];
            float m[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1 };
            memcpy(m + 9, way == 1 ? top : foot, 12);
            if (!way) gu_logic_ghost(g, q->thing, false);
            if (!q->here) gu_people_come(g, q->thing);
            if (way != 1) gu_people_put(g, q->thing, m);
            memcpy(t->matrix + 9, way ? foot : top, 12);
            t->target = q->thing;
            q->foe = GU_NOBODY; q->order = -1; q->sequence = -1; q->side = GU_SIDE_NONE; q->doing = GU_P_STANDS;
            if (way == 2) { q->side = GU_SIDE_THEM; q->foe = GU_TRANE; q->told = true; q->look = 0; } else gu_people_order(g, order);
            bool climbed = false, ok = false;
            float time = 0;
            for (int f = 0; f < 30 * 25 && !ok; f++) {
                g->health = GU_HEALTH;
                gu_logic_step(g, &p, &none, 1 / 30.0f);
                GuDo e;
                while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
                gu_player_step(&p, &at, &still, 1 / 30.0f);
                if (!q->here || (q->order != order && way != 2)) break;
                climbed |= q->climbs == 2 || q->climbs == 4;
                if (getenv("TRAIL") && atoi(getenv("TRAIL")) == n && f % 10 == 0) printf("      %.1f at %.0f %.0f %.0f climbs %d way %d/%d how %d to %.0f %.0f %.0f lost %d waits %d finding %d stuck %.1f ground %d fixed %d; Trane %.0f %.0f %.0f ground %d doing %d\n", f / 30.0f, q->body.pos[0], q->body.pos[1], q->body.pos[2], q->climbs, q->wayAt, q->wayCount, q->way[q->wayAt].how, q->way[q->wayAt].at[0], q->way[q->wayAt].at[1], q->way[q->wayAt].at[2], q->lost, q->waits, a->finding, q->stuck, q->body.ground, q->fixed, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.body.ground, p.doing);
                const float *to = way == 1 ? foot : top;
                ok = hypotf(q->body.pos[0] - to[0], q->body.pos[2] - to[2]) < (way == 2 ? 130 : 30) && fabsf(q->body.pos[1] - to[1]) < 40;
                time = f / 30.0f;
            }
            if (ok && way == 2) s_climbs[4]++; else if (ok) s_climbs[1 + way]++;
            if (ok && climbed && way < 2) s_climbs[3]++;
            if (getenv("WHERE") && (!ok || getenv("ALL"))) printf("   %s climb %d kind %d at %.0f %.0f %.0f high %.0f: %s%s after %.1f, is at %.0f %.0f %.0f for %.0f %.0f %.0f, climbs %d lost %d\n", way == 2 ? "after him" : way ? "down" : "up", n, k->kind, k->top[0], k->top[1], k->top[2], k->height, ok ? "there" : "NOT", climbed ? " climbed" : "", time,
                q->body.pos[0], q->body.pos[1], q->body.pos[2], t->matrix[9], t->matrix[10], t->matrix[11], q->climbs, q->lost);
            if (!ok && !way) { gu_people_put(g, q->thing, (float[12]){ 1, 0, 0, 0, 1, 0, 0, 0, 1, top[0], top[1], top[2] }); }
        }
    }
    printf("   climbs tried %d, up %d, down %d, of both on it %d; after Trane %d\n", s_climbs[0], s_climbs[1], s_climbs[2], s_climbs[3], s_climbs[4]);
}

// Pushes everything that can be pushed, and takes off every grate and goes through
static void push_check(const char *pak)
{
    GuLogic *g = s_w.level->logic;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    FollowCamera cam;
    for (int i = 0; i < g->count; i++) {
        const GuThing *t = &g->things[i];
        if (t->kind != GU_T_PUSHER && t->kind != GU_T_GRATE) continue;
        for (int side = 0; side < 4; side++) {
            float m[12], from[3] = { 0 }, ahead[3];
            GuControl still = { 0 }, in = { 0 };
            GuUse none = { 0 }, u = { 0 };
            GuDo e;
            gu_logic_start(g, 0, NULL, 0);
            follow_start(&s_w, 0, &cam, &p);
            for (int k = 0; k < g->people->count; k++) g->people->all[k].here = false;
            for (int k = 0; k < g->count; k++) if (g->things[k].kind == GU_T_ENABLER) g->now[k].enabled = true;
            gu_logic_ghost(g, i, false);
            if (t->kind == GU_T_PUSHER) gu_logic_ghost(g, t->target, false);
            else for (int k = 0; k < g->count; k++) if (g->things[k].kind == GU_T_ACTIVATE && hypotf(g->things[k].matrix[9] - t->matrix[9], g->things[k].matrix[11] - t->matrix[11]) < 60 && fabsf(g->things[k].matrix[10] - t->matrix[10]) < 60) gu_logic_ghost(g, k, false);
            gu_logic_place(g, i, m);
            float turn = side * 1.5708f, c = cosf(turn), s = sinf(turn);
            ahead[0] = s; ahead[1] = 0; ahead[2] = c;
            if (t->kind == GU_T_GRATE) for (int k = 0; k < 3; k++) from[k] = m[9 + k] - ahead[k] * 42;
            else for (int k = 0; k < 3; k++) from[k] = m[9 + k];
            float down[3] = { 0, -80, 0 }; GuHit h;
            from[1] += 10;
            gu_collide_trace(s_w.level->collide, from, down, 15, 46, &h);
            if (h.inside || h.part >= 1) { if (t->kind == GU_T_GRATE) continue; }
            from[1] += down[1] * h.part + 0.5f;
            memcpy(p.body.pos, from, 12);
            memset(p.body.speed, 0, 12);
            p.doing = GU_ON_FOOT; p.body.ground = true; p.turn = atan2f(-ahead[0], ahead[2]);
            for (int k = 0, quiet = 0; k < 6000 && quiet < 120; k++) { quiet = gu_scene_runs(g) || p.doing == GU_ACTING ? 0 : quiet + 1; g->health = GU_HEALTH; gu_player_step(&p, &at, &still, 1 / 60.0f); gu_logic_step(g, &p, &none, 1 / 60.0f); while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER); memcpy(p.body.pos, from, 12); }
            p.doing = GU_ON_FOOT; p.body.ground = true; p.turn = atan2f(-ahead[0], ahead[2]);
            float start[3], object[3] = { 0 };
            const char *prompt = NULL;
            bool got = false;
            memcpy(start, p.body.pos, 12);
            if (t->kind == GU_T_PUSHER) { gu_logic_place(g, t->target, m); memcpy(object, m + 9, 12); }
            for (int f = 0; f < 60 * 8; f++) {
                g->health = GU_HEALTH;
                u = none; in = still;
                for (int k = 0; k < 3; k++) u.push[k] = 0;
                if (t->kind == GU_T_PUSHER) { u.hold = true; memcpy(u.push, ahead, 12); }
                else if (f == 10 && g->prompt) { u.use = true; got = true; prompt = g->prompt; }
                else if (f > 60 * 3) { in.crouch = true; memcpy(in.push, ahead, 12); }
                gu_logic_step(g, &p, &u, 1 / 60.0f);
                if (t->kind == GU_T_PUSHER && g->prompt) prompt = g->prompt;
                if (getenv("WATCH") && f % 20 == 0 && side == atoi(strstr(getenv("WATCH"), ",") + 1) && !strncmp(gu_logic_text(g, t->name), getenv("WATCH"), strlen(gu_logic_text(g, t->name)))) printf("   %.1f at %.1f %.1f %.1f doing %d prompt %s ghost %d dead %d\n", f / 60.0f, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.doing, g->prompt ? g->prompt : "-", g->now[i].ghost, g->now[i].dead), t->kind == GU_T_PUSHER ? printf("      time %.3f path %d\n", g->now[t->target].time, g->now[t->target].path) : 0;
                while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
                gu_player_step(&p, &at, &in, 1 / 60.0f);
            }
            float went = (p.body.pos[0] - start[0]) * ahead[0] + (p.body.pos[2] - start[2]) * ahead[2];
            if (t->kind == GU_T_PUSHER) {
                gu_logic_place(g, t->target, m);
                float moved = hypotf(m[9] - object[0], m[11] - object[2]);
                if (moved > 1 || (getenv("WHERE") && side == 0)) printf("   PUSH %s (%s) side %d: it moved %.0f, he %.0f, prompt %s\n", gu_logic_text(g, t->name), gu_logic_text(g, g->things[t->target].name), side, moved, went, prompt ? prompt : "-");
            } else {
                float to[3] = { ahead[0] * 80, 0, ahead[2] * 80 };
                gu_collide_trace(s_w.level->collide, (float[3]){ from[0], from[1] + 18, from[2] }, to, 14, 28, &h);
                const GuSolid *z = h.solid < 0 ? NULL : &s_w.level->collide->solids[h.solid];
                for (int hi = 48; hi >= 30; hi -= 2) { GuHit q; gu_collide_trace(s_w.level->collide, (float[3]){ from[0], from[1] + 1, from[2] }, to, 16, (float)hi, &q); if (q.part >= 1 || hi == 30 || getenv("ALL")) { const GuSolid *y = q.solid < 0 ? NULL : &s_w.level->collide->solids[q.solid]; printf("      high %d free %.2f at %.0f %.0f %.0f by %.0f %.0f %.0f .. %.0f %.0f %.0f\n", hi, q.part, p.body.pos[0], p.body.pos[1], p.body.pos[2], y ? y->min[0] : 0, y ? y->min[1] : 0, y ? y->min[2] : 0, y ? y->max[0] : 0, y ? y->max[1] : 0, y ? y->max[2] : 0); break; } }
                printf("   GRATE %s side %d: prompt %s, taken %d, gone %d, he went %.0f, duck %d; free %.2f %s\n", gu_logic_text(g, t->name), side, prompt ? prompt : "-", got, g->now[i].ghost || g->now[i].dead, went, p.body.height < 60, h.part, !z ? "" : z->thing < 0 ? "world" : gu_logic_text(g, g->things[z->thing].name));
            }
        }
    }
    (void)pak;
}

static void spawns(void)
{
    GuLogic *g = s_w.level->logic;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    FollowCamera c;
    for (int s = 0; s <= s_w.level->checkpointCount; s++) {
        gu_scene_forget(g);
        int on = -1;
        float since = 0;
        gu_logic_start(g, -1, NULL, 0);
        bool ok = follow_start(&s_w, s, &c, &p);
        if (s && getenv("LOADED")) gu_scene_known(g);
        gu_logic_start(g, s, s_w.level->films, s_w.level->filmCount);
        printf(" spot %d%s at %.0f %.0f %.0f;", s, ok ? "" : " NO FLOOR", p.body.pos[0], p.body.pos[1], p.body.pos[2]);
        for (int i = 0; !s && i < s_w.level->filmCount; i++) printf(" opens with %s%s", s_w.level->films[i], gu_world_find_cutscene(&s_w, s_w.level->films[i]) < 0 ? " (NOT THERE)" : "");
        printf("\n");
        for (int f = 0; f < 80 * 30; f++) {
            GuUse none = { 0 };
            GuControl in = { 0 };
            GuDo d;
            if (f >= 600 && g->scene->on < 0) break;
            if (f > 300) { in.push[0] = sinf(f / 70.0f); in.push[2] = cosf(f / 70.0f); }
            gu_logic_step(g, &p, &none, 1 / 30.0f);
            if (on != g->scene->on) {
                if (on >= 0) printf("   %5.1f scene %s over after %.1f%s\n", f / 30.0f, gu_logic_text(g, g->things[on].name), f / 30.0f - since, g->scene->seenCount < 0 ? "?" : "");
                if ((on = g->scene->on) >= 0) printf("   %5.1f scene %s%s\n", since = f / 30.0f, gu_logic_text(g, g->things[on].name), gu_scene_skips(g) ? "" : " (not to be skipped)");
            }
            while (gu_logic_next(g, &d)) {
                if (d.kind == GU_DO_FILM || d.kind == GU_DO_MOVED || d.kind == GU_DO_CHECKPOINT || d.kind == GU_DO_DIED || d.kind == GU_DO_NEXT || d.kind == GU_DO_HURT)
                    printf("   %5.1f %s %s %s%s\n", f / 30.0f, d.kind == GU_DO_FILM ? "film" : d.kind == GU_DO_MOVED ? "moved" : d.kind == GU_DO_CHECKPOINT ? "checkpoint" : d.kind == GU_DO_DIED ? "DIED" : d.kind == GU_DO_HURT ? "hurt" : "next", d.kind == GU_DO_CHECKPOINT ? "" : d.thing < 0 ? "-" : gu_logic_text(g, g->things[d.thing].name), d.text ? d.text : "", d.kind == GU_DO_FILM && gu_world_find_cutscene(&s_w, d.text) < 0 ? " (NOT THERE)" : "");
                if (d.kind == GU_DO_CHECKPOINT) printf("         number %d\n", d.thing);
                if (d.kind == GU_DO_FILM && d.amount > 0) gu_logic_film(g, d.thing, GU_FILM_OVER);
                if (d.kind == GU_DO_MOVED) { float m[12]; gu_logic_place(g, d.thing, m); follow_put(&s_w, m, &c, &p); }
            }
            gu_player_step(&p, &at, &in, 1 / 30.0f);
            if (p.body.pos[1] < s_w.level->collide->lowest - 400) { printf("   %5.1f FELL OUT\n", f / 30.0f); break; }
        }
    }
}

// Everything that can be picked up: is it reached, does it hit, does it fly and come to rest?
static int gear(void)
{
    static const char *const WHAT[] = { "lies", "held", "flies", "gone" };
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    GuGear *w = g->gear;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    int taken = 0, struck = 0, fights = 0, threw = 0, rested = 0, flew = 0, who = -1, brought = 0;
    if (!w->count) return 0;
    for (int i = 0; i < a->count && who < 0; i++) if (a->all[i].side == GU_SIDE_THEM && a->all[i].model >= 0 && a->all[i].civil < 0 && !a->all[i].scenery && a->all[i].attackCount && !a->all[i].tough) who = i;
    for (int i = 0; i < w->count; i++) {
        GuGearPiece *q = &w->all[i];
        const char *name = gu_logic_text(g, g->things[q->thing].name);
        if (q->by >= 0) { brought++; continue; }
        for (int turn = 0; turn < 3; turn++) {  // 0: pick it up and hit with it, 1: throw it at someone, 2: at nobody
            begin_quiet(g);
            gu_logic_ghost(g, q->thing, false);
            bool got = false;
            for (int k = 0; k < 24 && !got; k++) {
                float far_ = k < 8 ? 24 : k < 16 ? 36 : 46, from[3] = { q->at[0] + sinf(k * 0.7853982f) * far_, q->at[1] + 4, q->at[2] + cosf(k * 0.7853982f) * far_ }, d;
                if (!gu_player_start(&p, &at, from, 0)) continue;
                d = atan2f(-(q->at[0] - p.body.pos[0]), q->at[2] - p.body.pos[2]);
                p.turn = d;
                GuUse u = { .use = true }, none = { 0 };
                GuControl still = { 0 };
                gu_logic_step(g, &p, &none, 1 / 30.0f);
                gu_player_step(&p, &at, &still, 1 / 30.0f);
                gu_logic_step(g, &p, &u, 1 / 30.0f);
                got = q->state != GU_GEAR_LIES;
            }
            if (!got) { if (!turn) printf("   cannot be picked up: %s at %.0f %.0f %.0f\n", name, q->at[0], q->at[1], q->at[2]); break; }
            if (!turn) taken++;
            if (w->held < 0) break;             // a tool
            GuPerson *b = who < 0 || turn == 2 ? NULL : &a->all[who];
            if (b) {
                gu_logic_ghost(g, b->thing, false);
                bool up = false;
                for (int k = 0; k < 32 && !up; k++) {
                    float d = turn ? 170 - k / 8 * 30 : 60, from[3] = { b->body.pos[0] + sinf(k * 0.7853982f) * d, b->body.pos[1] + 5, b->body.pos[2] + cosf(k * 0.7853982f) * d };
                    up = gu_player_start(&p, &at, from, 0) && fabsf(p.body.pos[1] - b->body.pos[1]) < 20;
                }
                p.turn = atan2f(-(b->body.pos[0] - p.body.pos[0]), b->body.pos[2] - p.body.pos[2]);
                if (!turn) fights++;
            }
            float was = b ? b->health : 0, hits = q->hits;
            int held = w->held;
            for (int f = 0; f < 30 * 12; f++) {
                GuUse u = { .punch = !turn && f % 20 == 10, .kicks = turn && f > 30 && f < 60, .kick = turn && f == 31 };
                GuControl in = { 0 };
                gu_logic_step(g, &p, &u, 1 / 30.0f);
                gu_logic_control(g, &p, &in);
                g->health = 200;
                gu_player_step(&p, &at, &in, 1 / 30.0f);
                GuDo e;
                while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
                for (int k = 0; k < 3; k++) if (!(fabsf(q->at[k]) < 1e6f) || !(fabsf(q->speed[k]) < 1e5f)) { printf("BROKEN GEAR %s\n", name); return 1; }
                if (b && q->hits < hits && turn == 0) break;
            }
            bool hit = b && (b->health < was || q->hits < hits || (turn && q->struck));
            if (!turn) struck += hit;
            if (turn == 1 && who >= 0) { threw += hit; }
            if (turn == 2) { flew++; rested += q->state == GU_GEAR_LIES || q->state == GU_GEAR_GONE; }
            if (getenv("GEAR") && ((b && !hit) || (turn == 2 && q->state != GU_GEAR_LIES))) printf("   %s turn %d: %s, hits %.0f to %.0f, held %d, at %.0f %.0f %.0f, %s health %.0f to %.0f at %.0f %.0f %.0f, Trane %.0f %.0f %.0f doing %d\n", name, turn, WHAT[q->state], hits, q->hits, held, q->at[0], q->at[1], q->at[2],
                                           b ? gu_logic_text(g, g->things[b->thing].name) : "-", was, b ? b->health : 0, b ? b->body.pos[0] : 0, b ? b->body.pos[1] : 0, b ? b->body.pos[2] : 0, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.doing);
        }
    }
    printf("   gear: %d of %d picked up; %d of %d hit someone, %d thrown at someone did; %d of %d came to rest\n", taken, w->count - brought, struck, fights, threw, rested, flew);
    gu_logic_start(g, 0, NULL, 0);
    return 0;
}

// Those who bring something to hit with, and those who could pick something up
static void armed(const char *pak)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    int said = 0;
    for (int round = 0; round < 2; round++)
    for (int i = 0, tried = 0; i < a->count && tried < (round ? 3 : 99); i++) {
        GuPerson *q = &a->all[i];
        if (q->civil >= 0 || q->model < 0 || q->scenery || !q->attackCount || (q->gear >= 0) == (round == 1) || q->side != GU_SIDE_THEM) continue;
        gu_logic_start(g, 0, NULL, 0);
        GuPlayer p = { 0 };
        int piece = -1, swings = 0, hits = 0, others = 0, took = 0, last = -1;
        bool here = false;
        g->things[q->thing].ghost = false;
        g->now[q->thing].ghost = false;
        gu_people_come(g, q->thing);
        if (!q->here) continue;
        float at[3], way[3] = { -sinf(q->turn) * 90, 0, cosf(q->turn) * 90 }, up[3] = { q->body.pos[0], q->body.pos[1] + 5, q->body.pos[2] };
        GuHit h;
        gu_collide_trace(s_w.level->collide, up, way, GU_TRANE_RADIUS, 60, &h);
        for (int k = 0; k < 3; k++) at[k] = up[k] + way[k] * h.part;
        GuPlace w = follow_place(&s_w);
        gu_player_start(&p, &w, at, q->turn + 3.1416f);
        if (round) {                            // the first thing to hit with lies beside him
            for (int k = 0; k < g->gear->count; k++) if (g->gear->all[k].owner < 0 && gu_gear_lies(g, k) && !strcmp(gu_gear_mesh(g->things[g->gear->all[k].thing].number) ? "x" : "", "x")) { piece = k; break; }
            if (piece < 0) break;
            g->gear->all[piece].at[0] = q->body.pos[0] + cosf(q->turn) * 60; g->gear->all[piece].at[1] = q->body.pos[1] + 3; g->gear->all[piece].at[2] = q->body.pos[2] + sinf(q->turn) * 60;
        }
        tried++;
        here = q->holds >= 0;
        for (int f = 0; f < 900; f++) {
            GuUse u = { 0 };
            float was = g->health;
            if (q->foe != GU_TRANE) { q->foe = GU_TRANE; q->told = true; q->doing = q->doing == GU_P_STANDS ? GU_P_FIGHTS : q->doing; }
            gu_logic_step(g, &p, &u, 1 / 60.0f);
            for (GuDo d; gu_logic_next(g, &d); ) { }
            GuControl still = { 0 };
            gu_player_step(&p, &w, &still, 1 / 60.0f);
            if (q->doing == GU_P_ATTACKS && q->attack >= GU_GEAR_MOVES && last != q->attack) swings++;
            last = q->doing == GU_P_ATTACKS ? q->attack : -1;
            if (g->health < was) { if (last >= GU_GEAR_MOVES) hits++; else others++; }
            if (q->holds >= 0 && !here) { took = 1; here = true; }
            g->health = GU_HEALTH;
        }
        int held = q->holds;
        gu_people_hurt(g, q->thing, 5000);
        for (int f = 0; f < 120; f++) { GuUse u = { 0 }; gu_logic_step(g, &p, &u, 1 / 60.0f); for (GuDo d; gu_logic_next(g, &d); ) { } }
        if (!said++) printf("== %s\n", pak);
        printf("   %s kind %d %s %s%s%s, object %d: swings %d, hits %d with it, %d without%s; after %s, beaten: %s\n", gu_logic_text(g, g->things[q->thing].name), q->kind, round ? "finds" : "brings", q->gear < 0 ? "-" : gu_gear_mesh(q->gear), q->shows ? " in his hand" : "", q->drops ? " drops" : "",
               q->gearThing < 0 ? -1 : g->things[q->gearThing].object, swings, hits, others, took ? ", took it" : "", held >= 0 ? "still has it" : "gone", held < 0 ? "-" : g->gear->all[held].state == GU_GEAR_LIES ? "lies" : g->gear->all[held].state == GU_GEAR_GONE ? "gone" : "?");
    }
}

// PAIR="gb_grabf,gr_grabf": where the bones of two animations are, each in its own model's space with what the root has gone
static void pair(void)
{
    GuPeople *a = s_w.level->logic->people;
    static float bones[GU_MAX_BONES][12];
    static const char *const SHOW[] = { "Bip01 Pelvis", "Bip01 Head", "Bip01 L Hand", "Bip01 R Hand", "Pelvis", "Head", "L Hand", "R Hand" };
    char list[200];
    snprintf(list, sizeof(list), "%s", getenv("PAIR"));
    for (char *n = strtok(list, ","); n; n = strtok(NULL, ",")) {
        int i = gu_bank_find(&a->bank, n);
        const GuAnimBinding *b = gu_skin_bind(&a->trane, i);
        if (!b) { printf("   %s: not here\n", n); continue; }
        const GuMesh *m = s_w.trane.mesh;
        int last = a->bank.all[i].anim.frames - 1;
        for (int k = 0; k <= 6; k++) {
            float way[3], f = last * k / 6.0f;
            gu_anim_pose(&a->bank.all[i].anim, b, m, f, bones, NULL);
            gu_skin_way(&a->trane, i, 0, f, way);
            printf("   %s %3.0f way %4.0f %4.0f %4.0f", n, f, way[0], way[1], way[2]);
            for (int s = 0; s < 8; s++) for (int q = 0; q < m->boneCount; q++) if (!strcmp(m->bones[q].name, SHOW[s])) {
                const float *c = m->bones[q].matrix;            // from the model to the bone: its place there is minus that
                float p[3] = { 0 }, at[3];
                for (int x = 0; x < 3; x++) p[x] = -(c[9] * c[3 * x] + c[10] * c[3 * x + 1] + c[11] * c[3 * x + 2]);
                for (int x = 0; x < 3; x++) at[x] = p[0] * bones[q][x] + p[1] * bones[q][3 + x] + p[2] * bones[q][6 + x] + bones[q][9 + x];
                printf("  %s %4.0f %3.0f %4.0f", SHOW[s], at[0], at[1], at[2]);
            }
            printf("\n");
        }
    }
}

// Grabbing, being grabbed, and knocking out from behind
static int s_grabs[12];
static float s_up;              // how much the chest looks up
static float facing(GuSkin *s, int anim, float frame, float turn)
{
    const GuAnimBinding *b = gu_skin_bind(s, anim);
    static const float STILL[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1 };
    static GuPose q;
    float way[3], head[3], hip[3];
    memset(&q, 0, sizeof(q));
    s_up = 0;
    if (!b) return turn;
    gu_pose(&q, &s->bank->all[anim].anim, b, s->mesh, frame, STILL, 1);
    if (!gu_pose_chest(&q, s->mesh, way) || !gu_pose_bone(&q, s->mesh, "Head", head) || !gu_pose_bone(&q, s->mesh, "Pelvis", hip)) return turn;
    s_up = way[1] / (sqrtf(way[0] * way[0] + way[1] * way[1] + way[2] * way[2]) + 0.01f);
    if (head[1] - hip[1] < 15) { way[0] = (head[0] - hip[0]); way[2] = (head[2] - hip[2]); if (s_up > 0) { way[0] = -way[0]; way[2] = -way[2]; } }      // lies: from the head to the feet, or the other way
    return turn + atan2f(-way[0], way[2]);
}

static void special_check(void)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    static bool done[64][64];
    if (getenv("FACES")) {
        for (int i = 0; i < a->bank.count; i++) {
            const char *n = a->bank.all[i].name;
            float last = (float)(a->bank.all[i].anim.frames - 1), f0, u0, f1;
            if (!gu_skin_bind(&a->trane, i) || !strstr(getenv("FACES"), "all") && strncmp(n, "r", 1) && strncmp(n, "g", 1) && !strstr(n, "_end") && !strstr(n, "attempt")) continue;
            f0 = facing(&a->trane, i, 0, 0); u0 = s_up; f1 = facing(&a->trane, i, last, 0);
            const GuAnimBinding *b = gu_skin_bind(&a->trane, i);
            GuAnimKey k0 = { 0 }, k1 = { 0 };
            if (b->origin >= 0) { gu_anim_sample(&a->bank.all[i].anim, b->origin, 0, &k0); gu_anim_sample(&a->bank.all[i].anim, b->origin, last, &k1); }
            printf("FACE %-30s %3.0f | yaw %5.0f faces %5.0f up %4.1f | yaw %5.0f faces %5.0f up %4.1f\n", n, last, 115 * atan2f(k0.rot[1], k0.rot[3]), 57 * f0, u0, 115 * atan2f(k1.rot[1], k1.rot[3]), 57 * f1, s_up);
        }
        return;
    }
    for (int i = 0; i < a->count; i++) {
        GuPerson *q = &a->all[i];
        if (q->civil >= 0 || q->model < 0 || q->scenery || !q->attackCount || q->kind >= 64) continue;
        for (int n = 0; n < 64; n++) for (int way = 0; way < 2; way++) {
            if (done[q->kind][n] && !way) continue;
            gu_logic_start(g, 0, NULL, 0);
            static GuPlayer p;
            GuPlace w = follow_place(&s_w);
            FollowCamera cam;
            follow_start(&s_w, 0, &cam, &p);
            for (int f = 0, quiet = 0; f < 60 * 60 && quiet < 60; f++) {
                GuUse u = { 0 };
                GuDo e;
                quiet = gu_scene_runs(g) ? 0 : quiet + 1;
                gu_logic_step(g, &p, &u, 1 / 60.0f);
                while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
                g->health = GU_HEALTH;
            }
            for (int k = 0; k < a->count; k++) if (k != i && a->all[k].here && a->all[k].civil < 0) a->all[k].here = false, a->all[k].gone = true;
            p = (GuPlayer){ 0 };
            gu_logic_ghost(g, q->thing, false);
            q->gone = false;
            gu_people_come(g, q->thing);
            if (!q->here) goto next;
            for (int x = 0; x < 3; x++) q->body.pos[x] = q->start[9 + x];
            q->order = q->sequence = -1;
            float from[3] = { q->body.pos[0], q->body.pos[1] + 5, q->body.pos[2] }, at[3], best = -1, turn = q->turn;
            for (int k = 0; k < 8; k++) {
                float t = q->turn + k * 0.785f, go[3] = { -sinf(t) * 220, 0, cosf(t) * 220 };
                GuHit h;
                gu_collide_trace(s_w.level->collide, from, go, GU_TRANE_RADIUS + 4, 60, &h);
                if (h.part > best) { best = h.part; turn = t; for (int x = 0; x < 3; x++) at[x] = from[x] + go[x] * 0.32f; }
            }
            if (best < 0.5f || !gu_player_start(&p, &w, at, turn + 3.1416f) || fabsf(p.body.pos[1] - q->body.pos[1]) > 20) goto next;
            q->turn = turn; q->foe = GU_TRANE; q->told = true; q->doing = GU_P_FIGHTS; q->cool = 60;
            g->health = GU_HEALTH;
            const char *name = NULL;
            float spin = 0, hisSpin = 0, step = 0, hisStep = 0, was = 0, hisWas = 0, pos[2] = { 0 }, his[2] = { 0 }, spinAt = 0, hisSpinAt = 0;
            char seen[100] = "";
            int last = 0, said = 0;
            for (int f = -30; f < 60 * 14; f++) {
                GuUse u = { 0 };
                GuControl in = { 0 };
                GuDo e;
                if (f == 0) { q->doing = GU_P_ATTACKS; q->hit = false; q->time = 0; q->anim = -1; q->frame = 0; name = gu_people_test_special(g, i, n); if (!name || !*name) break; done[q->kind][n] = true; if (*name == '?') { printf("   %-16s move %d not here\n", gu_people_mesh(q->kind, ""), n); break; } }
                q->cool = 60;
                if (way && a->grab && f % 8 == 0) u.punch = true;
                gu_logic_step(g, &p, &u, 1 / 60.0f);
                gu_logic_control(g, &p, &in);
                while (gu_logic_next(g, &e)) if (e.kind == GU_DO_SAY && f >= 0) said++;
                gu_player_step(&p, &w, &in, 1 / 60.0f);
                int act = p.doing == GU_ACTING ? p.act : -1;
                float tf = facing(&a->trane, act, p.frame, p.turn), up = s_up, hf = facing(q->skin, q->anim, q->frame, q->turn);
                if (f > 0) {
                    float d = fabsf(remainderf(tf - was, 6.2832f)), h = fabsf(remainderf(hf - hisWas, 6.2832f));
                    if (d > spin) { spin = d; spinAt = f / 60.0f; }
                    if (h > hisSpin) { hisSpin = h; hisSpinAt = f / 60.0f; }
                    step = fmaxf(step, hypotf(p.body.pos[0] - pos[0], p.body.pos[2] - pos[1]));
                    hisStep = fmaxf(hisStep, hypotf(q->body.pos[0] - his[0], q->body.pos[2] - his[1]));
                }
                was = tf; hisWas = hf; pos[0] = p.body.pos[0]; pos[1] = p.body.pos[2]; his[0] = q->body.pos[0]; his[1] = q->body.pos[2];
                int now = a->grab * 100 + a->part * 10 + a->down;
                if (now != last) { last = now; char s[16]; snprintf(s, sizeof(s), "%.1f:%d ", f / 60.0f, now); if (strlen(seen) < 84) strcat(seen, s); }
                if (getenv("TRAIL") && f >= 0 && f % 5 == 0) printf("      %.2f grab %d part %d his %s %.0f at %.0f %.0f look %.2f turn %.2f; Trane up %.1f %s %.0f at %.0f %.0f look %.2f turn %.2f\n", f / 60.0f, a->grab, a->part, q->anim >= 0 ? a->bank.all[q->anim].name : "-", q->frame, q->body.pos[0], q->body.pos[2], hf, q->turn, up, act >= 0 ? a->bank.all[act].name : "-", p.frame, p.body.pos[0], p.body.pos[2], tf, p.turn);
            }
            if (!name) break;
            if (!*name || *name == '?') break;
            printf("   %-16s %-28s %s health %.0f, %s, turns at once %.2f (%.1f) / %.2f (%.1f), steps %.0f / %.0f, calls %d: %s\n", gu_people_mesh(q->kind, ""), name, way ? "taps " : "still", g->health,
                !strchr(seen, ':') || !a->part || 1 ? p.doing == GU_ON_FOOT && !a->down && !a->grab ? "stands" : "NOT UP" : "", spin, spinAt, hisSpin, hisSpinAt, step, hisStep, said, seen);
        }
    next:;
    }
}

static void grab_check(void)
{
    GuLogic *g = s_w.level->logic;
    GuPeople *a = g->people;
    static const char *const WAYS[] = { "punches", "knees", "throws", "does nothing", "from behind", "walks up and knocks", "is grabbed, taps", "is grabbed, nothing" };
    int tried = 0;
    for (int i = 0; i < a->count && tried < (getenv("ALL") ? 99 : 4); i++) {
        GuPerson *q = &a->all[i];
        if (q->civil >= 0 || q->model < 0 || q->scenery || !q->attackCount || q->side != GU_SIDE_THEM || !strncmp(gu_people_mesh(q->kind, ""), "dog", 3)) continue;
        tried++;
        for (int way = 0; way < 8; way++) {
            gu_logic_start(g, 0, NULL, 0);
            static GuPlayer p;
            GuPlace w = follow_place(&s_w);
            FollowCamera cam;
            follow_start(&s_w, 0, &cam, &p);
            for (int f = 0, quiet = 0; f < 60 * 60 && quiet < 60; f++) {     // the scenes a level opens with
                GuUse u = { 0 };
                GuDo e;
                quiet = gu_scene_runs(g) ? 0 : quiet + 1;
                gu_logic_step(g, &p, &u, 1 / 60.0f);
                while (gu_logic_next(g, &e)) if (e.kind == GU_DO_FILM && e.amount > 0) gu_logic_film(g, e.thing, GU_FILM_OVER);
                g->health = GU_HEALTH;
            }
            for (int k = 0; k < a->count; k++) if (k != i && a->all[k].here && a->all[k].civil < 0) a->all[k].here = false, a->all[k].gone = true;
            g->health = GU_HEALTH;
            p = (GuPlayer){ 0 };
            gu_logic_ghost(g, q->thing, false);
            q->gone = false;
            gu_people_come(g, q->thing);
            if (!q->here) break;
            for (int x = 0; x < 3; x++) q->body.pos[x] = q->start[9 + x];
            q->order = q->sequence = -1;
            bool back = way == 4 || way == 5;
            float from[3] = { q->body.pos[0], q->body.pos[1] + 5, q->body.pos[2] }, at[3], best = -1, turn = q->turn;
            for (int k = 0; k < (back ? 1 : 8); k++) {          // where there is most room
                float t = q->turn + k * 0.785f, go[3] = { -sinf(t) * 150, 0, cosf(t) * 150 };
                if (back) { go[0] = -go[0]; go[2] = -go[2]; }
                GuHit h;
                gu_collide_trace(s_w.level->collide, from, go, GU_TRANE_RADIUS + 4, 60, &h);
                if (h.part > best) { best = h.part; turn = t; for (int x = 0; x < 3; x++) at[x] = from[x] + go[x] * h.part * (back ? way == 4 ? 0.35f : 0.8f : 0.55f); }
            }
            q->turn = turn;
            if (best < 0.6f || !gu_player_start(&p, &w, at, back ? turn : turn + 3.1416f) || fabsf(p.body.pos[1] - q->body.pos[1]) > 20) { printf("   no room for %s\n", gu_logic_text(g, g->things[q->thing].name)); break; }
            if (!back) { q->foe = GU_TRANE; q->told = true; q->doing = GU_P_FIGHTS; q->cool = 30; }
            char seen[200] = "";
            int last = -1, taps = 0, scene = 0;
            float far_ = 0, near_ = 1e9f, hurt = 0, before = q->health;
            for (int f = -150; f < 60 * 14; f++) {
                GuUse u = { 0 };
                GuControl in = { 0 };
                int stage = a->grab;
                scene += gu_scene_runs(g);
                bool tap = f > 0 && f % 9 == 0;
                if (way == 4) in.crouch = u.guard = a->grab == 0;
                if (way < 4 || way == 4) { if (f >= 20 && f < 30) u.jumps = true; if (f == 23) u.punch = true; if (f >= 23 && f < 30) u.punches = true; if (f == 20) in.jump = true; }
                if (way == 5 && f >= 0) {
                    float x = q->body.pos[0] - p.body.pos[0], z = q->body.pos[2] - p.body.pos[2], l = hypotf(x, z) + 0.1f;
                    in.crouch = u.guard = a->grab == 0;
                    if (!stage && l > 60) { in.push[0] = x / l; in.push[2] = z / l; }
                    if (l <= 62 && f % 40 < 8) { u.punches = true; u.jumps = f % 40 < 8; u.punch = f % 40 == 2; if (f % 40 == 0) in.jump = true; }
                }
                if (way >= 6 && f == 20 && (p.doing == GU_ON_FOOT)) { q->doing = GU_P_ATTACKS; q->attack = 2000; q->hit = false; q->time = 0; q->anim = -1; q->cool = 30; q->frame = 0; gu_people_test_grab(g, i); }
                if (stage == GU_GRAB_PULLS && tap && way != 3 && way != 7) { u.punch = f % 18 == 0; u.kick = !u.punch; taps++; }
                if (stage == GU_GRAB_HOLDS && tap) { u.punch = way == 0; u.kick = way == 1; u.use = way == 2; }
                gu_logic_step(g, &p, &u, 1 / 60.0f);
                gu_logic_control(g, &p, &in);
                GuDo e;
                while (gu_logic_next(g, &e)) { }
                gu_player_step(&p, &w, &in, 1 / 60.0f);
                if (a->grab != last) { last = a->grab; char s[8]; snprintf(s, sizeof(s), "%d ", last); if (strlen(seen) < 190) strcat(seen, s); }
                if (a->grab > GU_GRAB_TAKES && a->grab < GU_GRAB_ENDS) { float d = hypotf(q->body.pos[0] - p.body.pos[0], q->body.pos[2] - p.body.pos[2]); if (d > far_) far_ = d; if (d < near_) near_ = d; }
                if (getenv("TRAIL") && f >= 0 && f % 10 == 0 && atoi(getenv("TRAIL")) == way) printf("      %.2f grab %d pull %.2f his doing %d frame %.0f at %.0f %.0f turn %.2f; Trane doing %d frame %.0f at %.0f %.0f turn %.2f height %.0f prompt %s\n", f / 60.0f, a->grab, a->pull, q->doing, q->frame, q->body.pos[0], q->body.pos[2], q->turn, p.doing, p.frame, p.body.pos[0], p.body.pos[2], p.turn, p.body.height, g->prompt ? g->prompt : "-");
            }
            hurt = before - q->health;
            bool ok = way < 3 ? strstr(seen, "5 ") && strstr(seen, "6 ") : way == 3 ? strstr(seen, "3 0") != NULL : way < 6 ? q->doing >= GU_P_DIES || q->gone : way == 6 ? strstr(seen, "3 0") != NULL : g->health < GU_HEALTH && strstr(seen, "5 ");
            if (!ok && scene) { s_grabs[9]++; continue; }       // a scene of the level came in between
            s_grabs[way] += ok;
            s_grabs[8] += way == 0;
            if (getenv("WHERE") || !ok) printf("   %s %s kind %d %s: stages %s, apart %.0f to %.0f, he lost %.0f, Trane %.0f, he is %d, Trane %d grab %d\n", ok ? "ok " : "NOT", gu_logic_text(g, g->things[q->thing].name), q->kind, WAYS[way], seen, near_, far_, hurt, GU_HEALTH - g->health, q->doing, p.doing, a->grab);
        }
    }
    printf("   so far of %d, %d times a scene came in between:", s_grabs[8], s_grabs[9]);
    for (int i = 0; i < 8; i++) printf(" %s %d,", WAYS[i], s_grabs[i]);
    printf("\n");
}

static void pairs(void)         // both halves of each scene for two: where their feet are, and which way they look
{
    GuPeople *a = s_w.level->logic->people;
    for (int i = 0; i < a->bank.count; i++) {
        const char *n = a->bank.all[i].name;
        if (strncmp(n, "gb_", 3) && strncmp(n, "gr_", 3) && !strstr(n, "attempt") && !strstr(n, "_end") && strncmp(n, "r_", 2)) continue;
        const GuAnimBinding *b = gu_skin_bind(&a->trane, i);
        if (!b || b->origin < 0) { printf("PAIR %s none\n", n); continue; }
        printf("PAIR %-26s %3d", n, a->bank.all[i].anim.frames);
        for (int k = 0; k < 5; k++) { GuAnimKey q; gu_anim_sample(&a->bank.all[i].anim, b->origin, (a->bank.all[i].anim.frames - 1) * k / 4.0f, &q); printf(" | %5.0f %4.0f %5.0f %4.0f", q.pos[0], q.pos[1], q.pos[2], 2 * atan2f(q.rot[1], q.rot[3]) * 57.3f); }
        printf("\n");
    }
}

static int check(const char *pak)
{
    double t0 = now();
    if (!gu_world_load(pak, 1, &s_w, NULL)) { printf("%s: cannot load\n", pak); return 1; }
    GuLogic *g = s_w.level->logic;
    GuPlace at = follow_place(&s_w);
    static GuPlayer p;
    FollowCamera c;
    int unknown = 0, spot = 0, ghosts = 0, opened = 0, doors = 0, movers = 0, moved = 0, used = 0, broken = 0;
    double slowest = 0, sum = 0, load = now() - t0;
    unsigned steps = 0;
    s_films = s_sounds = s_tips = s_moved = s_died = s_hurt = s_broke = s_checkpoints = s_lost = 0;
    for (int i = 0; i < g->idCount; i++) unknown += g->ids[i] == GU_NOTHING;
    for (int i = 0; i < g->count; i++) ghosts += g->things[i].ghost && g->things[i].object >= 0;
    gu_logic_start(g, 0, s_w.level->films, s_w.level->filmCount);
    follow_start(&s_w, 0, &c, &p);
    if (getenv("SPAWNS")) { printf("== %s\n", pak); spawns(); return 0; }
    if (getenv("PARTICLES")) {                  // the level's effects: placed ones found, and particles after some seconds
        int placed = 0, found = 0, on = 0, most = 0;
        for (int i = 0; i < g->count; i++) if (g->things[i].kind == GU_T_EFFECT && g->things[i].text) {
            placed++;
            if (gu_particles_find(gu_logic_text(g, g->things[i].text)) >= 0) found++;
            else if (getenv("MISSING")) printf("   missing %s\n", gu_logic_text(g, g->things[i].text));
            on += g->now[i].running && gu_logic_there(g, i);
        }
        GuParticleStats st = { 0 };
        for (int k = 0; k < 300; k++) { gu_world_particles(&s_w, 1.0f / 30); gu_particles_stats(&st); if (st.particles > most) most = st.particles; }
        { int fx = 0, fxFound = 0; char miss[400] = ""; for (int i = 0; i < g->count; i++) { const GuThing *x = &g->things[i]; if (x->kind != GU_T_SCREENFX) continue; for (int k = 0, at = x->text; k < x->count && at; k++, at += (int)strlen(g->text + at) + 1) { fx++; if (gu_screenfx_set(g->text + at)) fxFound++; else if (strlen(miss) < 300) { strcat(miss, " "); strcat(miss, g->text + at); } } } GuWeatherNow wn; gu_screenfx_weather(0, &wn); int wt = 0; for (int i = 0; i < GU_WEATHER_TEXTURES; i++) wt += wn.texture[i] != 0; printf("%s: screenfx entries %d on %x triggers %d found %d weathertex %d%s\n", pak, gu_screenfx_count(), gu_screenfx_on(), fx, fxFound, wt, miss); }
        printf("%s: particles groups %d templates %d placed %d found %d on %d systems %d alive %d most %d meshes %d of %d hot %d of %d hotmesh %d tools %d %d %d art %d\n", pak, gu_particles_groups(), gu_particles_templates(), placed, found, on, st.systems, st.particles, most, st.meshes, gu_particles_mesh_templates(), st.hot, st.systems, st.hotMeshes, s_w.tools[0], s_w.tools[1], s_w.tools[2], g->graffiti->free.artCount);
        return 0;
    }
    uint8_t *did = calloc((size_t)g->count + 1, 1);
    if (getenv("WAYS")) for (int i = 0; i < g->count; i++) if (g->things[i].kind == GU_T_ACTIVATE || g->things[i].kind == GU_T_OPENER) printf("   way %s%s\n", gu_logic_text(g, g->things[i].name), g->things[i].ghost ? " (later)" : "");
    for (int k = 0; k < g->partCount; k++) {
        const GuThing *t = &g->things[g->parts[k]];
        if (t->kind != GU_T_CAR_PROP) printf("   %s rides on %s\n", gu_logic_text(g, t->name), gu_logic_text(g, g->things[t->parent].name));
    }
    for (int s = 0; s <= s_w.level->checkpointCount; s++) {     // just standing where it begins must not hurt
        GuUse none = { 0 };
        GuControl still = { 0 };
        if (s && getenv("LOADED")) gu_scene_known(g);
        gu_logic_start(g, s, s_w.level->films, s_w.level->filmCount);
        if (!follow_start(&s_w, s, &c, &p)) printf("   no floor at spot %d\n", s);
        int was = s_died + s_hurt;
        spot = s;
        for (int f = 0; f < 60 * 30 && s_died + s_hurt == was; f++) { gu_logic_step(g, &p, &none, 1 / 60.0f); answer(&p, &spot); gu_player_step(&p, &at, &still, 1 / 60.0f); }
        if (s_died + s_hurt != was) printf("   hurt by %s at spot %d, at %.0f %.0f %.0f\n", s_by < 0 ? "?" : gu_logic_text(g, g->things[s_by].name), s, p.body.pos[0], p.body.pos[1], p.body.pos[2]);
    }
    gu_logic_start(g, 0, s_w.level->films, s_w.level->filmCount);
    spot = 0;
    follow_start(&s_w, 0, &c, &p);
    s_films = s_sounds = s_tips = s_moved = s_died = s_hurt = s_broke = s_checkpoints = s_lost = 0;
    for (int i = 0; i < g->count; i++) {        // a visit to everything that does something
        const GuThing *t = &g->things[i];
        if (t->kind <= GU_T_PERSON || t->kind == GU_T_CAR_PROP) continue;
        float m[12];
        gu_logic_place(g, i, m);
        bool ok = gu_player_start(&p, &at, m + 9, (float)(i % 7));
        (void)ok;
        for (int f = 0; f < 90; f++) {
            GuControl in = { .push = { sinf(i + f / 30), 0, cosf(i + f / 30) }, .jump = f == 50, .up = 1 };
            GuUse u = { .use = f % 15 == 5, .hold = f > 20, .push = { in.push[0], 0, in.push[2] } };
            double a = now();
            gu_logic_step(g, &p, &u, 1 / 30.0f);
            a = now() - a;
            sum += a; steps++;
            if (a > slowest) slowest = a;
            if (g->prompt && u.use) used++;
            answer(&p, &spot);
            gu_player_step(&p, &at, &in, 1 / 30.0f);
            for (int k = 0; k < 3; k++) if (!(fabsf(p.body.pos[k]) < 1e7f)) { printf("BROKEN POSITION at thing %u %s frame %d: %g %g %g under %d\n", t->id, gu_logic_text(g, t->name), f, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.doing); return 1; }
        }
        if (t->paths.count || !(i % 3)) gu_logic_trigger(g, i, !t->paths.count && i % 2);
        for (int f = 0; f < 60 && t->paths.count; f++) { GuUse none = { 0 }; gu_logic_step(g, &p, &none, 1 / 30.0f); answer(&p, &spot); }
        for (int k = 0; k < g->count; k++) if (g->now[k].moved) did[k] |= 1;
    }
    for (int i = 0; i < g->count; i++) {
        const GuThing *t = &g->things[i];
        for (int k = 0; k < 12; k++) if (!(fabsf(g->now[i].change[k]) < 1e7f)) broken++;
        if (t->kind == GU_T_DOOR) { doors++; opened += did[i]; }
        else if (t->paths.count) { movers++; moved += did[i]; }
    }
    gu_logic_start(g, 0, NULL, 0);              // everything has to be back where it was
    int left = 0;
    for (int i = 0; i < s_w.level->collide->planeCount; i++) left += memcmp(&g->planes[i], &s_w.level->collide->planes[i], sizeof(GuPlane)) != 0;
    printf("%-34s %5d things %3d unknown links %4d hidden objects %3d missing; doors %d of %d, movers %d of %d moved; %d used, %d broke, %d films, %d sounds, %d tips, %d teleports, %d checkpoints, %d hurt, %d died; step %.2f ms, at most %.1f; textures %.0f shapes %.0f MB; load %.1f s%s%s\n",
           pak, g->count, unknown, ghosts, s_w.missing, opened, doors, moved, movers, used, s_broke, s_films, s_sounds, s_tips, s_moved, s_checkpoints, s_hurt, s_died, sum / steps, slowest,
           gu_gpu_texture_bytes() / 1048576.0, gu_gpu_geometry_bytes() / 1048576.0, load / 1000, broken ? " BROKEN" : "", s_lost ? " LOST" : "");
    free(did);
    if (getenv("STORY")) { story(); return 0; }
    if (getenv("PICS")) { portraits(); return 0; }
    if (getenv("PAIR")) { pair(); return 0; }
    if (getenv("GRAB")) { grab_check(); return 0; }
    if (getenv("SPECIAL")) { special_check(); return 0; }
    if (getenv("ARMED")) { armed(pak); return 0; }
    if (getenv("CLIMBS")) { climb_check(); return 0; }
    if (getenv("PUSH")) { push_check(pak); return 0; }
    if (getenv("ANIMS")) { GuPeople *a = s_w.level->logic->people; for (int i = 0; i < a->bank.count; i++) printf("%s %d\n", a->bank.all[i].name, a->bank.all[i].anim.frames); return 0; }
    if (getenv("PAIRS")) { pairs(); return 0; }
    if (getenv("PLACES")) { places(); return 0; }
    if (getenv("HANG")) { shimmy(); return 0; }
    if (gear()) return 1;
    if (getenv("GEAR")) return 0;
    freeform();
    if (getenv("FREE")) return 0;
    if (people(pak)) return 1;
    return broken != 0;
}

static void pictures(int argc, char **argv)
{
    GuLogic *g = s_w.level->logic;
    static GuPlayer p;
    static char stars[400];
    bool quiet = argv[4][0] == '-';
    uint32_t id = (uint32_t)atoi(argv[4] + quiet);
    int at = -1;
    for (int i = 0; i < g->count; i++) if (g->things[i].id == id) at = i;
    if (at < 0) { printf("no such thing\n"); return; }
    const GuThing *t = &g->things[at];
    float m[12], middle[3], away = (float)atof(argv[5]), turn = (float)atof(argv[6]), high = (float)atof(argv[7]), time = 0, eye[3], a[16], b[16];
    gu_logic_place(g, at, m);
    memcpy(middle, m + 9, 12);
    for (int i = 0; i < s_w.objectCount; i++) if (s_w.objects[i].source == t->object) memcpy(middle, s_w.objects[i].middle, 12);
    printf("%s kind %d at %.0f %.0f %.0f, %d paths, object %d, %d solids, ghost %d\n", gu_logic_text(g, t->name), t->kind, middle[0], middle[1], middle[2], t->paths.count, t->object, t->solids.count, t->ghost);
    if (getenv("AT")) sscanf(getenv("AT"), "%f,%f,%f", &middle[0], &middle[1], &middle[2]);
    memset(stars, '*', 399);
    for (int k = t->solids.first; k < t->solids.first + t->solids.count && k < t->solids.first + 4; k++) { const GuSolid *q = &s_w.level->collide->solids[k]; printf("  solid %.0f %.0f %.0f .. %.0f %.0f %.0f\n", q->min[0], q->min[1], q->min[2], q->max[0], q->max[1], q->max[2]); }
    printf("  stands at %.0f %.0f %.0f\n", m[9], m[10], m[11]);
    host_script(stars, argv[3]);
    gu_logic_start(g, 0, s_w.level->films, s_w.level->filmCount);
    p.body.pos[0] = 1e6f;
    for (int i = 8; i < argc; i++) {
        GuWorldStats st;
        GuUse u = { 0 };
        GuDo d;
        while (time < atof(argv[i])) {
            gu_logic_step(g, &p, &u, 1 / 60.0f);
            while (gu_logic_next(g, &d)) if (d.kind == GU_DO_FILM && d.amount > 0) gu_logic_film(g, d.thing, GU_FILM_OVER);
            if (time <= 0 && !quiet) gu_logic_trigger(g, at, false);
            time += 1 / 60.0f;
        }
        appletMainLoop();
        for (int k = 0; k < 3; k++) eye[k] = middle[k];
        eye[0] += sinf(turn) * away; eye[1] += high; eye[2] -= cosf(turn) * away;
        gu_gpu_begin(0.1f, 0.1f, 0.15f);
        viewer_orbit(a, b, eye, turn, atan2f(high, away), 0, 4, 30000);
        gu_world_draw(&s_w, a, b, eye, NULL, &st);
        gu_gpu_end();
    }
}

// Stands still at a start, to see where he is taken: lg.exe <game> <pak> ride <spot> <seconds>
static int ride(const char *pak, int spot, float seconds)
{
    GuPlayer p;
    FollowCamera c;
    GuControl still = { 0 };
    GuUse none = { 0 };
    int mark = gu_gpu_texture_mark();
    if (!gu_world_load(pak, mark, &s_w, NULL)) return 1;
    GuLogic *g = s_w.level->logic;
    gu_logic_start(g, -1, NULL, 0);
    follow_start(&s_w, spot, &c, &p);
    gu_logic_start(g, spot, s_w.level->films, s_w.level->filmCount);
    int was = -5;
    float said = 0;
    for (int i = 0; i < s_w.level->filmCount; i++) printf("begins with %s\n", s_w.level->films[i]);
    for (float t = 0; t < seconds; t += 1 / 30.0f) {
        float down[3] = { 0, -400, 0 }, back_[12], m[12], at[3];
        GuHit h;
        GuPlace w = follow_place(&s_w);
        gu_logic_step(g, &p, &none, 1 / 30.0f);
        GuDo d;
        while (gu_logic_next(g, &d)) {
            if (d.kind == GU_DO_HURT || d.kind == GU_DO_DIED) printf("%6.2f %s %.0f by %s\n", t, d.kind == GU_DO_DIED ? "DIED" : "hurt", d.amount, d.thing < 0 ? "?" : gu_logic_text(g, g->things[d.thing].name));
            if (d.kind == GU_DO_FILM) { printf("%6.2f film %s by %s, last %.0f\n", t, d.text, gu_logic_text(g, g->things[d.thing].name), d.amount); if (d.amount > 0) gu_logic_film(g, d.thing, GU_FILM_OVER); }
            if (d.kind == GU_DO_NEXT) printf("%6.2f THE END\n", t);
            if (d.kind == GU_DO_TIP) printf("%6.2f tip %s\n", t, d.text);
            if (d.kind == GU_DO_CHECKPOINT) printf("%6.2f checkpoint %d\n", t, d.thing);
            if (d.kind == GU_DO_MOVED) { printf("%6.2f put elsewhere\n", t); gu_logic_place(g, d.thing, m); follow_put(&s_w, m, &c, &p); }
        }
        still.jump = getenv("JUMP") && fmodf(t, 2) < 1 / 30.0f;
        gu_player_step(&p, &w, &still, 1 / 30.0f);
        if (g->health <= 0) break;
        gu_collide_trace(s_w.level->collide, p.body.pos, down, GU_TRANE_RADIUS, p.body.height, &h);
        static float last[3];
        if (getenv("FROM") && t >= atof(getenv("FROM")) && t < atof(getenv("FROM")) + 1.2f) {
            printf("      %.2f moved %.1f %.1f %.1f ground %d on solid %d thing %s\n", t, p.body.pos[0] - last[0], p.body.pos[1] - last[1], p.body.pos[2] - last[2], p.body.ground, h.solid, h.solid < 0 || s_w.level->collide->solids[h.solid].thing < 0 ? "-" : gu_logic_text(g, g->things[s_w.level->collide->solids[h.solid].thing].name));
        }
        memcpy(last, p.body.pos, 12);
        int on = h.solid < 0 ? -1 : s_w.level->collide->solids[h.solid].thing;
        if (on == was && t - said < 1) continue;
        was = on;
        said = t;
        memset(at, 0, 12);
        if (on >= 0) {
            gu_logic_place(g, on, m);
            for (int i = 0; i < 3; i++) { back_[i] = p.body.pos[i] - m[9 + i]; }
            for (int i = 0; i < 3; i++) at[i] = back_[0] * m[3 * i] + back_[1] * m[3 * i + 1] + back_[2] * m[3 * i + 2];
        }
        printf("%6.2f at %.0f %.0f %.0f  %s, %.0f above %s (there: %.0f %.0f %.0f)\n", t, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.body.ground ? "stands" : "falls", h.part * 400,
               h.solid < 0 ? "nothing" : on < 0 ? "the world" : gu_logic_text(g, g->things[on].name), at[0], at[1], at[2]);
    }
    return 0;
}

int main(int argc, char **argv)
{
    for (const char *at_ = getenv("BOOK"); at_ && *at_; ) {       // what he has chosen: "20 at_tranem02_08_f2 4 ff_markerm05_18"
        int slot = 0, used = 0; char name[32];
        if (sscanf(at_, "%d %31s %n", &slot, name, &used) < 2 || slot < 0 || slot >= GU_BOOK_LISTS * GU_BOOK_PICKS) break;
        strcpy(gu_book.pick[slot / GU_BOOK_PICKS][slot % GU_BOOK_PICKS], name);
        at_ += used;
    }
    if (argc < 3) return 2;
    g_root = argv[1];
    host_script("................................................................................................................................................................", argc > 3 ? argv[3] : "x");
    if (!viewer_start("Check")) return 1;
    int bad = 0;
    if (!strcmp(argv[2], "all")) {
        char native[GU_PATH_MAX];
        gu_path_to_native("pak", native, sizeof(native));
        DIR *d = opendir(native);
        for (struct dirent *e; (e = readdir(d)); ) if (!_strnicmp(e->d_name, "res_m", 5) && e->d_name[5] >= '0' && e->d_name[5] <= '9' && !strstr(e->d_name, "_seg")) bad += check(e->d_name);
        closedir(d);
    } else if (argc == 6 && !strcmp(argv[3], "ride")) bad = ride(argv[2], atoi(argv[4]), (float)atof(argv[5]));
    else if (argc > 8) { if (gu_world_load(argv[2], 1, &s_w, NULL)) pictures(argc, argv); }
    else bad = check(argv[2]);
    return bad != 0;
}
