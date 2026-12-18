// Particle effects. See gu_particles.h.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <stdio.h>
#include <stddef.h>
#include "gu_particles.h"
#include "gu_gpu.h"
#include "gu_texture.h"
#include "gu_mesh.h"
#include "gu_haze.h"

#define MAX_TEMPLATES 600
#define MAX_GROUPS    400
#define MAX_ENTRIES   24        // of a group that are kept: the rest are other surfaces of an impact
#define MAX_TABLES    128
#define MAX_SYSTEMS   320
#define SLAB          96        // particles of one system at most
#define MAX_RUNS      160       // groups playing at once
#define MAX_DRAWN     6000      // particles drawn in a frame, nearest systems first
#define PI            3.14159265f

// ---- reading ----

typedef struct { uint8_t fn, op; uint16_t period; } Mapper;    // fn: 0-17 the game's functions, 32 + n: table n
typedef struct { float lo, hi; uint8_t n; Mapper m[3]; } Attr;

typedef struct {
    char     name[64];          // "smoke\fire_smoke01", lower case
    int      texture, frames;
    float    sysLife;
    int      orient;            // 0 facing the camera, 1 stretched along its way, 2 lying across its normal
    int      pre;               // steps of 1/30 s done before it is first seen
    Attr     life, speed, dir[3], spin, color;
    int      colorCount;
    uint8_t  colors[8][4];      // R,G,B,A
    Attr     alpha, size, aspect, spinRate, velocity, weight, frame;
    uint8_t  endColor[4];
    float    off[2];
    bool     useEnd;
    int      blend;             // 0 adds, 1 covers
    uint32_t opt;               // P_...
    int      max;               // particles in all, 0 = no end
    Attr     rate;
    uint32_t emitOpt;           // E_...
    int      shape;             // 0 sphere, 1 plane, 2 box, 3 cylinder, 4 cone
    Attr     w, h, d;
    bool     haze;              // the air around it wobbles (gu_haze.h)
} Template;

enum { P_ALTERNATE = 1, P_DIRECT = 2, P_SORT = 4, P_STARTDIR = 8, P_ATTACHED = 0x10, P_EMITSIZE = 0x20, P_EMITFRAME = 0x40,
       P_NORMALVEL = 0x80, P_NOW = 0x100, P_NORMALEMIT = 0x200, P_LOCK = 0x400 };
enum { E_SURFACE = 1, E_TOP = 2, E_BOTTOM = 4, E_NORMAL = 8, E_FLIP = 0x10 };

enum { EV_NONE, EV_TRIGGER, EV_UNTRIGGER, EV_HIT };
// A mesh template (.mtm, TFXMeshTemplate: FUN_0017bbf0): a small model shown for Lifetime seconds, its colour,
// size, place, turn and texture scroll following the same kind of curves, of its age.
typedef struct {
    char     name[64];          // "traffic_light-red01"
    GuMesh  *mesh;
    int     *textures;          // GPU ids, one per mesh->textures
    float    life;
    Attr     color[3], opacity, scale[3], offset[3], turn[3], uv[2];
    uint32_t opt;               // M_...
    Attr     haze;              // "Distortion": how much its heat-haze parts bend the picture behind them
    bool     hot;               // it has such parts (GU_SURF_HEAT_HAZE)
} MeshTpl;
enum { M_ADD = 1, M_DETACH = 2, M_CLAMP = 4 };
#define MAX_MESH_TPL 64
#define MAX_MESHES   96         // shown at once

typedef struct {
    int      tpl;               // -1 = a mesh template or one that is not here
    int      mesh;              // a mesh template instead, -1 = none
    uint8_t  on, off;           // EV_...
    uint32_t mask;              // EV_HIT: the surfaces, 1 << material
    float    delay, scale;
    float    m[12];             // where in the group
} Entry;

typedef struct { char name[48]; float radius; int count; Entry e[MAX_ENTRIES]; } Group;

typedef struct { char name[24]; uint8_t v[64]; } Table;

static Template *s_tpl;
static Group    *s_group;
static Table    *s_table;
static MeshTpl  *s_mtpl;
static int s_tplCount, s_groupCount, s_tableCount, s_mtplCount;
static int *s_texRecord, s_texCount;                   // GPU textures made here, by record
static const GuPakRecord **s_texFrom;

typedef struct { const uint8_t *p, *end; uint32_t ver; bool ok; } In;

static uint32_t u32(In *in) { if (in->p + 4 > in->end) { in->ok = false; return 0; } uint32_t v; memcpy(&v, in->p, 4); in->p += 4; return v; }
static float    f32(In *in) { uint32_t v = u32(in); float f; memcpy(&f, &v, 4); return f == f ? f : 0; }
static uint8_t  u8(In *in) { if (in->p >= in->end) { in->ok = false; return 0; } return *in->p++; }
static uint16_t u16(In *in) { uint16_t a = u8(in); return (uint16_t)(a | u8(in) << 8); }
static void text(In *in, char *out, size_t room)
{
    uint32_t n = u32(in);
    if (n > 200 || in->p + n > in->end) { in->ok = false; n = 0; }
    size_t k = 0;
    for (uint32_t i = 0; i < n; i++) if (in->p[i] && k + 1 < room) out[k++] = (char)tolower(in->p[i]);
    out[k] = 0;
    in->p += n;
}

static int table_called(const char *name)
{
    for (int i = 0; i < s_tableCount; i++) if (!strcmp(s_table[i].name, name)) return i;
    return -1;
}

static const char *const FUNCTIONS[18] = { "none", "f(zero)", "f(one)", "f(linear)", "f(sine)", "f(sine squared)", "f(squared)", "f(cubed)",
    "f(root square)", "f(root cube)", "f(1-input)", "f(random)", "f(triangle)", "f(program1)", "f(program2)", "f(program3)", "f(program4)", "f(collision)" };

static void mapper(In *in, Attr *a, int i)
{
    char name[40];
    text(in, name, sizeof(name));
    uint8_t flags = u8(in);
    uint16_t period = u16(in);
    uint32_t ver = flags & 8 ? u32(in) : 0;
    if (period == 0xffff) period = 0;
    if (ver < 0x9000f) period = (uint16_t)((period & 0xe000) | (period & 0x1fff) / 10);
    int fn = -1;
    for (int k = 0; k < 18; k++) if (!strcmp(name, FUNCTIONS[k])) fn = k;
    if (fn < 0) { int t = table_called(name); fn = t < 0 ? 0 : 32 + t; }
    if (i == 0 && flags >> 4) a->n = flags >> 4;
    a->m[i] = (Mapper){ (uint8_t)fn, (uint8_t)(flags & 7), period };
}

static void finish_attr(Attr *a, int n)
{
    if (a->n > n) a->n = (uint8_t)n;
    for (int i = 0; i < a->n; i++) if (!a->m[i].fn) { a->n = (uint8_t)i; break; }
}

static void attr(In *in, Attr *a, bool vector)          // TModAttribute: FUN_0015d7c0 / FUN_0015d270
{
    memset(a, 0, sizeof(*a));
    a->lo = f32(in);
    a->hi = f32(in);
    uint32_t n = vector ? 3 : u32(in);
    if (n > 3) { in->ok = false; return; }
    for (uint32_t i = 0; i < n && in->ok; i++) mapper(in, a, (int)i);
    finish_attr(a, (int)n);
}

// The same kept by name, as mesh templates (.mtm) keep it: "Minimum", "Maximum", "ModMapper 0"... FUN_0015da10
static void named_attr(In *in, Attr *a)
{
    memset(a, 0, sizeof(*a));
    int mappers = 0;
    for (uint32_t k = u32(in); k && in->ok; k--) {
        char name[40];
        text(in, name, sizeof(name));
        uint32_t size = u32(in);
        if (size < 4 || in->p + size - 4 > in->end) { in->ok = false; return; }
        In v = { in->p, in->p + size - 4, 0, true };
        in->p += size - 4;
        if (!strcmp(name, "minimum")) a->lo = f32(&v);
        else if (!strcmp(name, "maximum")) a->hi = f32(&v);
        else if (!strncmp(name, "modmapper ", 10) && mappers < 3) { u32(&v); mapper(&v, a, mappers++); }
    }
    finish_attr(a, mappers);
}

static void color(In *in, uint8_t *c)                   // stored B,G,R,A
{
    uint32_t v = u32(in);
    c[0] = (uint8_t)(v >> 16); c[1] = (uint8_t)(v >> 8); c[2] = (uint8_t)v; c[3] = (uint8_t)(v >> 24);
}

static int texture_of(const char *path, const GuPakRecord *records, int count)
{
    char name[200];
    snprintf(name, sizeof(name), "%s.stx", path);
    const GuPakRecord *r = gu_pak_find(records, count, name);
    if (!r || !r->size) return 0;
    for (int i = 0; i < s_texCount; i++) if (s_texFrom[i] == r) return s_texRecord[i];
    GuTexture t;
    int id = gu_texture_parse(r->data, r->size, &t) ? gu_gpu_texture(&t) : 0;
    s_texFrom[s_texCount] = r;
    s_texRecord[s_texCount++] = id;
    return id;
}

static bool read_template(const uint8_t *data, size_t size, Template *t, const GuPakRecord *records, int count)    // FUN_000bf000
{
    In in = { data, data + size, 0, true };
    char tex[160];
    memset(t, 0, sizeof(*t));
    in.ver = u32(&in);
    text(&in, t->name, sizeof(t->name));
    text(&in, tex, sizeof(tex));
    t->haze = u32(&in) != 0;                    // "flag": the Xbox's renderer bends the picture around it (29 fire and flare ones)
    if (in.ver < 0x90031) { f32(&in); f32(&in); }
    t->sysLife = f32(&in);
    t->orient = (int)u32(&in);
    t->pre = (int)u32(&in);
    attr(&in, &t->life, false); attr(&in, &t->speed, false);
    for (int i = 0; i < 3; i++) attr(&in, &t->dir[i], true);
    attr(&in, &t->spin, false); attr(&in, &t->color, false);
    t->colorCount = in.ver >= 0x9001d ? (int)u32(&in) : 1;
    if (t->colorCount < 1) t->colorCount = 1;
    if (t->colorCount > 8) t->colorCount = 8;
    for (int i = 0; i < 8; i++) color(&in, t->colors[i]);
    attr(&in, &t->alpha, false); attr(&in, &t->size, false); attr(&in, &t->aspect, false); attr(&in, &t->spinRate, false);
    attr(&in, &t->velocity, false); attr(&in, &t->weight, false); attr(&in, &t->frame, false);
    color(&in, t->endColor);
    t->off[0] = f32(&in); t->off[1] = f32(&in);
    t->useEnd = u32(&in) != 0;
    t->blend = (int)u32(&in);
    t->opt = u32(&in);
    t->max = (int)u32(&in);
    Attr skip;
    attr(&in, &skip, false);                    // the emitter's own speed
    attr(&in, &t->rate, false);
    t->emitOpt = u32(&in);
    t->shape = (int)u32(&in);
    attr(&in, &t->w, false); attr(&in, &t->h, false); attr(&in, &t->d, false);
    if (!in.ok) return false;
    if (in.ver < 0x90020 && t->orient == 2) { t->size.lo *= 2; t->size.hi *= 2; }
    if (in.ver < 0x90036 && t->orient == 0) { t->spin.lo += 180; t->spin.hi += 180; }
    if (t->frame.hi == 1.0f) t->opt |= P_EMITFRAME;
    t->frames = (int)t->frame.hi;
    if (t->frames < 1) t->frames = 1;
    if (t->frames > 16) t->frames = 16;
    t->texture = texture_of(tex, records, count);
    return true;
}

static void rotation(const float *deg, float *m)        // x, then y, then z
{
    float r[3][3] = { { 1, 0, 0 }, { 0, 1, 0 }, { 0, 0, 1 } };
    for (int a = 0; a < 3; a++) {
        if (!deg[a]) continue;
        float c = cosf(deg[a] * PI / 180), s = sinf(deg[a] * PI / 180), q[3][3];
        int i = (a + 1) % 3, j = (a + 2) % 3;
        for (int k = 0; k < 3; k++) {
            q[k][a] = r[k][a];
            q[k][i] = r[k][i] * c + r[k][j] * s;
            q[k][j] = r[k][j] * c - r[k][i] * s;
        }
        memcpy(r, q, sizeof(r));
    }
    for (int k = 0; k < 3; k++) for (int c = 0; c < 3; c++) m[3 * k + c] = r[k][c];
}

static void named_vector(In *in, Attr *a, int count)
{
    for (uint32_t k = u32(in), i = 0; k && in->ok; k--, i++) {
        char name[16];
        text(in, name, sizeof(name));
        uint32_t size = u32(in);
        if (size < 4 || in->p + size - 4 > in->end) { in->ok = false; return; }
        In v = { in->p, in->p + size - 4, 0, true };
        in->p += size - 4;
        if ((int)i < count) named_attr(&v, &a[i]);
    }
}

static bool read_mesh_template(const uint8_t *data, size_t size, MeshTpl *t, const GuPakRecord *records, int count)
{
    In in = { data, data + size, 0, true };
    char file[160] = "";
    memset(t, 0, sizeof(*t));
    t->life = 1;
    for (int i = 0; i < 3; i++) t->color[i].hi = t->scale[i].hi = 1;
    t->opacity.hi = t->haze.hi = 1;
    for (uint32_t k = u32(&in); k && in.ok; k--) {
        char name[64];
        text(&in, name, sizeof(name));
        uint32_t room = u32(&in);
        if (room < 4 || in.p + room - 4 > in.end) return false;
        In v = { in.p, in.p + room - 4, 0, true };
        in.p += room - 4;
        if (!strcmp(name, "mesh filename")) text(&v, file, sizeof(file));
        else if (!strcmp(name, "lifetime")) t->life = f32(&v);
        else if (!strcmp(name, "options")) t->opt = u32(&v);
        else if (!strcmp(name, "opacity")) named_attr(&v, &t->opacity);
        else if (!strcmp(name, "color")) named_vector(&v, t->color, 3);
        else if (!strcmp(name, "scale")) named_vector(&v, t->scale, 3);
        else if (!strcmp(name, "offset")) named_vector(&v, t->offset, 3);
        else if (!strcmp(name, "rotation")) named_vector(&v, t->turn, 3);
        else if (!strcmp(name, "texture")) named_vector(&v, t->uv, 2);
        else if (!strncmp(name, "distortion", 10)) named_attr(&v, &t->haze);
    }
    if (!in.ok || !*file) return false;
    if (t->life <= 0.01f) t->life = 0.01f;
    char path[200];
    snprintf(path, sizeof(path), "%s.msh", file);
    const GuPakRecord *r = gu_pak_find(records, count, path);
    if (!r || !r->size || !gu_mesh_is_model(r->data, r->size) || !(t->mesh = gu_mesh_load(r->data, r->size))) return false;
    for (int b = 0; b < t->mesh->batchCount; b++) t->hot |= t->mesh->batches[b].kind == GU_SURF_HEAT_HAZE;
    t->textures = calloc((size_t)t->mesh->textureCount + 1, sizeof(int));
    for (int i = 0; t->textures && i < t->mesh->textureCount; i++) {
        char tex[200];
        gu_pak_texture_path(path, t->mesh->textures[i], tex, sizeof(tex));
        size_t n = strlen(tex);
        if (n > 4 && !strcmp(tex + n - 4, ".stx")) tex[n - 4] = 0;
        t->textures[i] = texture_of(tex, records, count);
    }
    return true;
}

static int mesh_called(const char *name)
{
    for (int i = 0; i < s_mtplCount; i++) if (!strcmp(s_mtpl[i].name, name)) return i;
    return -1;
}

static int template_called(const char *name)
{
    char want[80];
    snprintf(want, sizeof(want), "%s", name);
    for (char *c = want; *c; c++) *c = (char)tolower(*c);
    for (int i = 0; i < s_tplCount; i++) if (!strcmp(s_tpl[i].name, want)) return i;
    return -1;
}

static uint8_t event_of(const char *e)
{
    if (!strcmp(e, "trigger") || !strcmp(e, "creation")) return EV_TRIGGER;
    if (!strcmp(e, "untrigger")) return EV_UNTRIGGER;
    if (!strcmp(e, "collision bounce") || !strcmp(e, "impact")) return EV_HIT;
    return EV_NONE;
}

static bool read_group(const uint8_t *data, size_t size, Group *g)        // FUN_0017a790
{
    In in = { data, data + size, 0, true };
    char s[160];
    u32(&in);
    text(&in, s, sizeof(s));
    if (strcmp(s, "groupver") || u32(&in) != 7) return false;
    text(&in, s, sizeof(s));
    u32(&in); u32(&in);
    g->radius = f32(&in);
    u32(&in); u32(&in); f32(&in);
    uint32_t n = u32(&in);
    g->count = 0;
    for (uint32_t i = 0; i < n && in.ok; i++) {
        Entry e = { .tpl = -1, .mesh = -1 };
        float pos[3], rot[3], delay[3];
        uint32_t mask[3];
        char ev[3][24];
        text(&in, s, sizeof(s));
        if (strcmp(s, "eventmapver")) return false;
        uint32_t v = u32(&in);
        char name[80];
        text(&in, name, sizeof(name));
        for (int k = 0; k < 3; k++) { text(&in, ev[k], sizeof(ev[k])); mask[k] = u32(&in); delay[k] = f32(&in); }
        for (int k = 0; k < 3; k++) pos[k] = f32(&in);
        e.scale = f32(&in);
        uint32_t kind = u32(&in);
        text(&in, s, sizeof(s));
        for (int k = 0; k < 3; k++) rot[k] = f32(&in);
        if (v == 5) { u32(&in); u32(&in); }
        if (v > 5) text(&in, s, sizeof(s));
        if (!in.ok) return false;
        e.on = event_of(ev[0]);
        e.off = event_of(ev[1]);
        e.mask = mask[0];
        e.delay = delay[0] > 0 ? delay[0] : 0;
        rotation(rot, e.m);
        memcpy(e.m + 9, pos, 12);
        if (kind == 1) e.tpl = template_called(name);
        if (kind == 2) e.mesh = mesh_called(name);
        if ((e.tpl < 0 && e.mesh < 0) || e.on == EV_NONE) continue;
        if (g->count < MAX_ENTRIES) g->e[g->count++] = e;
    }
    return in.ok;
}

static void read_tables(const uint8_t *data, size_t size)
{
    In in = { data, data + size, 0, true };
    u32(&in); u32(&in); u32(&in);
    while (in.ok && in.p < in.end && s_tableCount < MAX_TABLES) {
        Table *t = &s_table[s_tableCount];
        text(&in, t->name, sizeof(t->name));
        if (!in.ok || in.p + 64 > in.end) break;
        memcpy(t->v, in.p, 64);
        in.p += 64;
        s_tableCount++;
    }
}

static bool ends(const char *s, const char *e) { size_t a = strlen(s), b = strlen(e); return a >= b && !strcmp(s + a - b, e); }

static void lower(const char *in, char *out, size_t room)
{
    size_t k = 0;
    for (; in[k] && k + 1 < room; k++) out[k] = (char)tolower(in[k]);
    out[k] = 0;
}

// ---- running ----

typedef struct {
    float pos[3], vel[3];
    float age, life, size, aspect, angle, spinSign;
    int   frame;
    uint8_t c[4], start[3];
} Particle;

typedef struct {
    int      tpl, run;          // run: which of s_run, -1 = on its own
    bool     used, emitting;
    float    m[12], scale, time, frac, idle, wait;
    int      made, count;
    uint8_t  tint[3];
    bool     tinted;
    float    rate;              // set by the game, -1 = the template's
    Particle p[SLAB];
} System;

typedef struct { bool used, once; int group, gen; float m[12], scale; uint8_t tint[3]; bool tinted; } Run;   // once: a burst, its meshes are shown one lifetime

typedef struct { bool used, loop; int tpl, run, entry; float m[12], scale, age, wait; } MeshNow;
static MeshNow s_mesh[MAX_MESHES];

static System *s_sys;
static Run     s_run[MAX_RUNS];
static int     s_gen;
static uint32_t s_seed = 0x2545f491;
static GuParticleStats s_stats;

static float chance(void) { s_seed = s_seed * 1664525u + 1013904223u; return (float)(s_seed >> 8) / 16777216.0f; }

static float function(const Mapper *m, float x)         // FUN_0023ef80
{
    switch (m->fn) {
    case 1: return 0;
    case 2: return 1;
    case 4: case 5: return sinf(x);
    case 6: return x * x;
    case 7: return x * x * x;
    case 8: return sqrtf(x > 0 ? x : 0);
    case 9: return sqrtf(sqrtf(x > 0 ? x : 0));
    case 10: return 1 - x;
    case 11: return chance();
    case 12: return x < 0.5f ? x * 2 : (1 - x) * 2;
    case 13: case 14: case 15: case 16: case 17: return 0;
    default:
        if (m->fn >= 32 && m->fn - 32 < s_tableCount) {
            const uint8_t *v = s_table[m->fn - 32].v;
            float f = (x < 0 ? 0 : x > 1 ? 1 : x) * 63;
            int i = (int)f;
            if (i >= 63) return v[63] / 255.0f;
            return (v[i] + (v[i + 1] - v[i]) * (f - (float)i)) / 255.0f;
        }
        return x;
    }
}

// time: seconds since it began; part: of its whole life, 0 to 1. FUN_0015d4a0 and FUN_0015d3f0
static float value(const Attr *a, float time, float part)
{
    if (!a->n) return a->hi;
    float k = 1;
    for (int i = 0; i < a->n; i++) {
        const Mapper *m = &a->m[i];
        float x = part;
        int p = m->period & 0x1fff;
        if (p) {
            x = time / ((float)p * 0.01f);
            int wrap = m->period & 0xe000;
            if (wrap == 0x2000) x -= floorf(x);
            else if (wrap == 0x4000) { int whole = (int)x; x -= (float)whole; if (whole & 1) x = 1 - x; }
            else if (x > 1) x = 1;
        }
        float v = function(m, x);
        k = m->op == 1 ? k + v : m->op == 4 ? k - v : k * v;
    }
    return a->lo + (a->hi - a->lo) * k;
}

static void unit(float *v)
{
    float l = sqrtf(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    if (l > 1e-6f) for (int i = 0; i < 3; i++) v[i] /= l;
}

static void any_way(float *v)
{
    float z = chance() * 2 - 1, a = chance() * 2 * PI, r = sqrtf(1 - z * z);
    v[0] = r * cosf(a); v[1] = z; v[2] = r * sinf(a);
}

// Where a new particle starts and which way it goes, before the emitter's own place. FUN_0016f880
static void emit_place(const Template *t, float time, float part, float *pos, float *dir)
{
    float w = value(&t->w, time, part), h = value(&t->h, time, part), d = value(&t->d, time, part);
    uint32_t o = t->emitOpt;
    bool normal = o & E_NORMAL;
    switch (t->shape) {
    case 1:
        pos[0] = (chance() * 2 - 1) * w; pos[1] = 0; pos[2] = (chance() * 2 - 1) * d;
        dir[0] = 0; dir[1] = 1; dir[2] = 0;
        break;
    case 2: {
        if (o & E_SURFACE) {
            int faces = 4 + (o & E_TOP ? 1 : 0) + (o & E_BOTTOM ? 1 : 0), f = (int)(chance() * (float)faces);
            pos[0] = (chance() * 2 - 1) * w; pos[1] = (chance() * 2 - 1) * h; pos[2] = (chance() * 2 - 1) * d;
            dir[0] = dir[1] = dir[2] = 0;
            if (f == 0) { pos[2] = d; dir[2] = 1; }
            else if (f == 1) { pos[2] = -d; dir[2] = -1; }
            else if (f == 2) { pos[0] = w; dir[0] = 1; }
            else if (f == 3) { pos[0] = -w; dir[0] = -1; }
            else if (f == 4 && o & E_TOP) { pos[1] = h; dir[1] = 1; }
            else { pos[1] = -h; dir[1] = -1; }
        } else {
            pos[0] = (chance() * 2 - 1) * w; pos[1] = (chance() * 2 - 1) * h; pos[2] = (chance() * 2 - 1) * d;
            memcpy(dir, pos, 12);
            unit(dir);
        }
        break;
    }
    case 3: case 4: {
        float caps = (o & E_TOP ? 1.0f : 0) + (o & E_BOTTOM ? 1.0f : 0), side = o & E_SURFACE ? 2.0f : 0;
        float pick = chance() * (caps + side);
        if (caps + side <= 0 || pick < side) {
            float k = chance(), a = chance() * 2 * PI, r = t->shape == 4 ? k : 1;
            pos[0] = cosf(a) * w * r; pos[1] = h - 2 * h * k; pos[2] = sinf(a) * d * r;
            dir[0] = cosf(a); dir[1] = 0; dir[2] = sinf(a);
        } else {
            float a = chance() * 2 * PI, r = sqrtf(chance());
            bool top = (o & E_TOP) && (!(o & E_BOTTOM) || pick - side < 1);
            pos[0] = cosf(a) * r * w; pos[2] = sinf(a) * r * d;
            pos[1] = top ? (t->shape == 4 ? -h : h) : -h;
            dir[0] = 0; dir[1] = top ? 1.0f : -1.0f; dir[2] = 0;
        }
        break;
    }
    default: {
        float r[3];
        any_way(r);
        if (!(o & E_SURFACE)) { float k = chance(); for (int i = 0; i < 3; i++) r[i] *= k; }
        if (!(o & (E_TOP | E_BOTTOM))) pos[0] = pos[1] = pos[2] = 0;
        else {
            pos[0] = r[0] * w; pos[1] = r[1] * h; pos[2] = r[2] * d;
            if (!(o & E_TOP) && pos[1] > 0) pos[1] = -pos[1];
            if (!(o & E_BOTTOM) && pos[1] < 0) pos[1] = -pos[1];
        }
        memcpy(dir, pos, 12);
        if (pos[0] == 0 && pos[1] == 0 && pos[2] == 0) memcpy(dir, r, 12);
        unit(dir);
        break;
    }
    }
    if (!normal) any_way(dir);
    if (o & E_FLIP) for (int i = 0; i < 3; i++) dir[i] = -dir[i];
}

static void turn(const float *m, const float *v, float *out)
{
    for (int i = 0; i < 3; i++) out[i] = v[0] * m[i] + v[1] * m[3 + i] + v[2] * m[6 + i];
}

static void start_color(const Template *t, float time, float part, uint8_t *c)
{
    if (t->colorCount < 2) { memcpy(c, t->colors[0], 3); return; }
    float k = value(&t->color, time, part);
    k = (k < 0 ? 0 : k > 1 ? 1 : k) * (float)(t->colorCount - 1);
    int i = (int)k;
    if (i >= t->colorCount - 1) { memcpy(c, t->colors[t->colorCount - 1], 3); return; }
    float f = k - (float)i;
    for (int q = 0; q < 3; q++) c[q] = (uint8_t)(t->colors[i][q] + (t->colors[i + 1][q] - t->colors[i][q]) * f);
}

static void look(const Template *t, Particle *p, float time, float part, float scale, bool first, float sysTime, float sysPart)
{
    if (!(t->opt & P_EMITSIZE) || first) p->size = value(&t->size, (t->opt & P_EMITSIZE) ? sysTime : time, (t->opt & P_EMITSIZE) ? sysPart : part) * scale;
    p->aspect = value(&t->aspect, time, part);
    if (!(t->opt & P_EMITFRAME) || first) {
        float f = value(&t->frame, (t->opt & P_EMITFRAME) ? sysTime : time, (t->opt & P_EMITFRAME) ? sysPart : part);
        p->frame = f < 0 ? 0 : (int)f;
        if (p->frame >= t->frames) p->frame = t->frames - 1;
    }
    float a = value(&t->alpha, time, part) * 255;
    p->c[3] = (uint8_t)(a < 0 ? 0 : a > 255 ? 255 : a);
    if (t->useEnd) for (int q = 0; q < 3; q++) p->c[q] = (uint8_t)(p->start[q] + (t->endColor[q] - p->start[q]) * part);
    else memcpy(p->c, p->start, 3);
}

static void emit(System *s, const Template *t, int n)   // FUN_00172780
{
    float sysPart = t->sysLife > 0 ? s->time / t->sysLife : 1;
    if (sysPart > 1) sysPart = 1;
    for (int i = 0; i < n && s->count < SLAB; i++) {
        Particle *p = &s->p[s->count++];
        float pos[3], dir[3];
        memset(p, 0, sizeof(*p));
        p->life = value(&t->life, 0, 0);
        if (p->life <= 0.001f) p->life = 0.001f;
        emit_place(t, s->time, sysPart, pos, dir);
        float speed = t->opt & P_DIRECT ? value(&t->velocity, 0, 0) : value(&t->speed, s->time, sysPart);
        if (t->opt & P_STARTDIR) for (int k = 0; k < 3; k++) dir[k] = value(&t->dir[k], 0, 0);
        for (int k = 0; k < 3; k++) { pos[k] *= s->scale; dir[k] *= s->scale * speed; }
        if (t->opt & P_ATTACHED) { memcpy(p->pos, pos, 12); memcpy(p->vel, dir, 12); }
        else {
            turn(s->m, pos, p->pos);
            for (int k = 0; k < 3; k++) p->pos[k] += s->m[9 + k];
            turn(s->m, dir, p->vel);
        }
        p->angle = value(&t->spin, 0, 0);
        p->spinSign = (t->opt & P_ALTERNATE) && (s->made & 1) ? -1.0f : 1.0f;
        start_color(t, s->time, sysPart, p->start);
        if (s->tinted) for (int q = 0; q < 3; q++) p->start[q] = (uint8_t)(p->start[q] * s->tint[q] / 255);
        look(t, p, 0, 0, s->scale, true, s->time, sysPart);
        s->made++;
    }
}

static void step_system(System *s, float dt)            // FUN_00173c40, FUN_00173470
{
    const Template *t = &s_tpl[s->tpl];
    if (s->wait > 0) { s->wait -= dt; if (s->wait > 0) return; dt = -s->wait; s->wait = 0; if (t->opt & P_NOW) s->frac = 1; }
    for (int i = 0; i < s->count; i++) {
        Particle *p = &s->p[i];
        p->age += dt;
        if (p->age >= p->life) { s->p[i--] = s->p[--s->count]; continue; }
        float part = p->age / p->life;
        look(t, p, p->age, part, s->scale, false, 0, 0);
        float rate = value(&t->spinRate, p->age, part);
        p->angle += rate * dt * p->spinSign;
        p->vel[1] -= value(&t->weight, p->age, part) * s->scale * dt;
        if (t->opt & P_DIRECT) {
            float v[3] = { p->vel[0], p->vel[1], p->vel[2] }, speed = value(&t->velocity, p->age, part) * s->scale;
            unit(v);
            for (int k = 0; k < 3; k++) p->pos[k] += v[k] * speed * dt;
        } else for (int k = 0; k < 3; k++) p->pos[k] += p->vel[k] * dt;
    }
    if (s->emitting) {
        s->time += dt;
        float sysPart = t->sysLife > 0 ? s->time / t->sysLife : 1;
        if (sysPart > 1) sysPart = 1;
        float want = (s->rate >= 0 ? s->rate : value(&t->rate, s->time, sysPart)) * dt + s->frac;
        int n = (int)want;
        s->frac = want - (float)n;
        if (t->max && s->made + n > t->max) n = t->max - s->made;
        if (n > 0) { emit(s, t, n); s->idle = 0; }
        if (t->max && s->made >= t->max) s->emitting = false;
    }
    s->idle += dt;
    if (!s->emitting && !s->count) s->used = false;
    if (s->emitting && s->idle > 5 && !s->count && t->max) s->used = false;
}

static int new_system(int tpl, const float *m, float scale, int run, float wait)
{
    if (tpl < 0 || !s_sys) return -1;
    for (int i = 0; i < MAX_SYSTEMS; i++) {
        System *s = &s_sys[i];
        if (s->used) continue;
        memset(s, 0, offsetof(System, p));
        s->used = s->emitting = true;
        s->tpl = tpl; s->run = run; s->scale = scale; s->wait = wait; s->rate = -1;
        memcpy(s->m, m, 48);
        const Template *t = &s_tpl[tpl];
        if ((t->opt & P_NOW) && wait <= 0) s->frac = 1;
        for (int k = 0; k < t->pre && k < 300; k++) step_system(s, 1.0f / 30);
        return i;
    }
    return -1;
}

static void place_entry(const float *m, const Entry *e, float scale, float *out)
{
    for (int r = 0; r < 3; r++) turn(m, e->m + 3 * r, out + 3 * r);
    float at[3] = { e->m[9] * scale, e->m[10] * scale, e->m[11] * scale };
    turn(m, at, out + 9);
    for (int k = 0; k < 3; k++) out[9 + k] += m[9 + k];
}

static void start_entries(int run, uint8_t on, int material)
{
    Run *r = &s_run[run];
    const Group *g = &s_group[r->group];
    for (int i = 0; i < g->count; i++) {
        const Entry *e = &g->e[i];
        if (material >= 0 ? e->on != EV_HIT || !(e->mask & (1u << (material & 31))) : e->on != on) continue;
        float m[12];
        place_entry(r->m, e, r->scale, m);
        if (e->mesh >= 0) {
            for (int k = 0; k < MAX_MESHES; k++) if (!s_mesh[k].used) {
                s_mesh[k] = (MeshNow){ true, !r->once, e->mesh, run, i, { 0 }, r->scale * (e->scale > 0 ? e->scale : 1), 0, e->delay };
                memcpy(s_mesh[k].m, m, 48);
                break;
            }
            continue;
        }
        int s = new_system(e->tpl, m, r->scale * (e->scale > 0 ? e->scale : 1), run, e->delay);
        if (s >= 0 && r->tinted) { s_sys[s].tinted = true; memcpy(s_sys[s].tint, r->tint, 3); }
    }
}

// ---- the outside ----

void gu_particles_free(void)
{
    for (int i = 0; s_mtpl && i < s_mtplCount; i++) { gu_mesh_free(s_mtpl[i].mesh); free(s_mtpl[i].textures); }
    free(s_mtpl); s_mtpl = NULL; s_mtplCount = 0;
    memset(s_mesh, 0, sizeof(s_mesh));
    free(s_tpl); free(s_group); free(s_table); free(s_sys); free(s_texRecord); free(s_texFrom);
    s_tpl = NULL; s_group = NULL; s_table = NULL; s_sys = NULL; s_texRecord = NULL; s_texFrom = NULL;
    s_tplCount = s_groupCount = s_tableCount = s_texCount = 0;
    memset(s_run, 0, sizeof(s_run));
}

bool gu_particles_load(const GuPakRecord *records, int count)
{
    gu_particles_free();
    s_tpl = calloc(MAX_TEMPLATES, sizeof(Template));
    s_group = calloc(MAX_GROUPS, sizeof(Group));
    s_table = calloc(MAX_TABLES, sizeof(Table));
    s_sys = calloc(MAX_SYSTEMS, sizeof(System));
    s_texRecord = calloc(MAX_TEMPLATES, sizeof(int));
    s_texFrom = calloc(MAX_TEMPLATES, sizeof(*s_texFrom));
    if (!s_tpl || !s_group || !s_table || !s_sys || !s_texRecord || !s_texFrom) { gu_particles_free(); return false; }
    char name[200];
    for (int i = 0; i < count; i++) {
        lower(records[i].name, name, sizeof(name));
        if (records[i].size && ends(name, "effects\\tablemods.cmf")) { read_tables(records[i].data, records[i].size); break; }
    }
    for (int i = 0; i < count && s_tplCount < MAX_TEMPLATES; i++) {
        lower(records[i].name, name, sizeof(name));
        if (!records[i].size || !ends(name, ".ptm") || strncmp(name, "effects\\particle\\", 17)) continue;
        Template *t = &s_tpl[s_tplCount];
        if (!read_template(records[i].data, records[i].size, t, records, count)) continue;
        snprintf(t->name, sizeof(t->name), "%.*s", (int)(strlen(name) - 17 - 4), name + 17);       // by its file, as groups name it
        s_tplCount++;
    }
    s_mtpl = calloc(MAX_MESH_TPL, sizeof(MeshTpl));
    for (int i = 0; s_mtpl && i < count && s_mtplCount < MAX_MESH_TPL; i++) {
        lower(records[i].name, name, sizeof(name));
        if (!records[i].size || !ends(name, ".mtm") || strncmp(name, "effects\\mesh\\", 13)) continue;
        MeshTpl *t = &s_mtpl[s_mtplCount];
        if (!read_mesh_template(records[i].data, records[i].size, t, records, count)) { gu_mesh_free(t->mesh); free(t->textures); continue; }
        snprintf(t->name, sizeof(t->name), "%.*s", (int)(strlen(name) - 13 - 4), name + 13);
        s_mtplCount++;
    }
    for (int i = 0; i < count && s_groupCount < MAX_GROUPS; i++) {
        lower(records[i].name, name, sizeof(name));
        if (!records[i].size || !ends(name, ".pgp") || strncmp(name, "effects\\", 8) || strchr(name + 8, '\\')) continue;
        Group *g = &s_group[s_groupCount];
        if (!read_group(records[i].data, records[i].size, g)) continue;
        snprintf(g->name, sizeof(g->name), "%.*s", (int)(strlen(name) - 8 - 4), name + 8);
        s_groupCount++;
    }
    return true;
}

int gu_particles_groups(void) { return s_groupCount; }
int gu_particles_templates(void) { return s_tplCount; }
int gu_particles_mesh_templates(void) { return s_mtplCount; }

int gu_particles_find(const char *group)
{
    char want[200];
    lower(group, want, sizeof(want));
    const char *s = want;
    if (!strncmp(s, "effects\\", 8)) s += 8;
    size_t n = strlen(s);
    if (n > 4 && !strcmp(s + n - 4, ".pgp")) n -= 4;
    for (int i = 0; i < s_groupCount; i++) if (strlen(s_group[i].name) == n && !strncmp(s_group[i].name, s, n)) return i;
    return -1;
}

static int start_run(int group, const float *m, float scale, int material, bool once)
{
    if (group < 0 || group >= s_groupCount || !s_sys) return -1;
    for (int i = 0; i < MAX_RUNS; i++) {
        Run *r = &s_run[i];
        if (r->used) continue;
        memset(r, 0, sizeof(*r));
        r->used = true;
        r->group = group;
        r->gen = ++s_gen & 0x7fff;
        r->scale = scale > 0 ? scale : 1;
        memcpy(r->m, m, 48);
        r->once = once;
        start_entries(i, EV_TRIGGER, material);
        return r->gen << 8 | i;
    }
    return -1;
}

int gu_particles_start(int group, const float *m, float scale, int material) { return start_run(group, m, scale, material, false); }

static Run *run_of(int handle)
{
    if (handle < 0) return NULL;
    Run *r = &s_run[handle & 0xff];
    return (handle & 0xff) < MAX_RUNS && r->used && r->gen == handle >> 8 ? r : NULL;
}

bool gu_particles_alive(int handle)
{
    Run *r = run_of(handle);
    if (!r) return false;
    int i = (int)(r - s_run);
    for (int k = 0; k < MAX_SYSTEMS; k++) if (s_sys[k].used && s_sys[k].run == i) return true;
    for (int k = 0; k < MAX_MESHES; k++) if (s_mesh[k].used && s_mesh[k].run == i) return true;
    r->used = false;
    return false;
}

void gu_particles_move(int handle, const float *m)
{
    Run *r = run_of(handle);
    if (!r || !memcmp(r->m, m, 48)) return;
    memcpy(r->m, m, 48);
    const Group *g = &s_group[r->group];
    int i = (int)(r - s_run);
    for (int k = 0, e = 0; k < MAX_SYSTEMS; k++) {
        System *s = &s_sys[k];
        if (!s->used || s->run != i) continue;
        for (e = 0; e < g->count && g->e[e].tpl != s->tpl; e++) ;
        if (e < g->count) place_entry(m, &g->e[e], r->scale, s->m);
    }
    for (int k = 0; k < MAX_MESHES; k++) {
        MeshNow *n = &s_mesh[k];
        if (n->used && n->run == i && !(s_mtpl[n->tpl].opt & M_DETACH)) place_entry(m, &g->e[n->entry], r->scale, n->m);
    }
}

void gu_particles_stop(int handle)
{
    Run *r = run_of(handle);
    if (!r) return;
    int i = (int)(r - s_run);
    const Group *g = &s_group[r->group];
    for (int k = 0; k < MAX_SYSTEMS; k++) {
        System *s = &s_sys[k];
        if (!s->used || s->run != i) continue;
        bool stops = true;
        for (int e = 0; e < g->count; e++) if (g->e[e].tpl == s->tpl && g->e[e].off != EV_UNTRIGGER && g->e[e].on != EV_TRIGGER) stops = false;
        if (stops) s->emitting = false;
        if (s->wait > 0) s->used = false;
    }
    for (int k = 0; k < MAX_MESHES; k++) if (s_mesh[k].used && s_mesh[k].run == i) s_mesh[k].used = false;
    start_entries(i, EV_UNTRIGGER, -1);
}

void gu_particles_tint(int handle, const uint8_t *rgb)
{
    Run *r = run_of(handle);
    if (!r) return;
    memcpy(r->tint, rgb, 3);
    r->tinted = true;
    int i = (int)(r - s_run);
    for (int k = 0; k < MAX_SYSTEMS; k++) if (s_sys[k].used && s_sys[k].run == i) { s_sys[k].tinted = true; memcpy(s_sys[k].tint, rgb, 3); }
}

void gu_particles_rate(int handle, float perSecond)
{
    Run *r = run_of(handle);
    if (!r) return;
    int i = (int)(r - s_run);
    for (int k = 0; k < MAX_SYSTEMS; k++) {
        System *s = &s_sys[k];
        const Template *t = &s_tpl[s->tpl];
        if (s->used && s->run == i && !t->rate.n && t->rate.hi <= 0) s->rate = perSecond * (t->size.hi > 30 ? 0.15f : 1);     // the big haze around it, less often
    }
}

void gu_particles_burst(const char *group, const float *at, const float *dir, float scale)
{
    float m[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1, at[0], at[1], at[2] };
    if (dir) {                                  // up along dir
        float up[3] = { dir[0], dir[1], dir[2] }, side[3], ahead[3];
        unit(up);
        float ref[3] = { fabsf(up[1]) > 0.9f ? 1.0f : 0, fabsf(up[1]) > 0.9f ? 0 : 1.0f, 0 };
        side[0] = ref[1] * up[2] - ref[2] * up[1]; side[1] = ref[2] * up[0] - ref[0] * up[2]; side[2] = ref[0] * up[1] - ref[1] * up[0];
        unit(side);
        ahead[0] = side[1] * up[2] - side[2] * up[1]; ahead[1] = side[2] * up[0] - side[0] * up[2]; ahead[2] = side[0] * up[1] - side[1] * up[0];
        memcpy(m, side, 12); memcpy(m + 3, up, 12); memcpy(m + 6, ahead, 12);
    }
    int h = start_run(gu_particles_find(group), m, scale, -1, true);
    if (h >= 0) s_run[h & 0xff].used = gu_particles_alive(h);
}

void gu_particles_step(float seconds)
{
    if (!s_sys) return;
    if (seconds > 0.1f) seconds = 0.1f;
    for (int i = 0; i < MAX_MESHES; i++) {
        MeshNow *n = &s_mesh[i];
        if (!n->used) continue;
        if (n->wait > 0) { n->wait -= seconds; continue; }
        n->age += seconds;
        float life = s_mtpl[n->tpl].life;
        if (n->age >= life) { if (n->loop) n->age -= life * floorf(n->age / life); else n->used = false; }
    }
    int systems = 0, particles = 0;
    for (int i = 0; i < MAX_SYSTEMS; i++) {
        System *s = &s_sys[i];
        if (!s->used) continue;
        step_system(s, seconds);
        if (s->used) { systems++; particles += s->count; }
    }
    s_stats.systems = systems;
    s_stats.particles = particles;
    s_stats.meshes = 0;
    for (int i = 0; i < MAX_MESHES; i++) s_stats.meshes += s_mesh[i].used;
    s_stats.hot = s_stats.hotMeshes = 0;
    for (int i = 0; i < MAX_SYSTEMS; i++) s_stats.hot += s_sys[i].used && s_sys[i].count > 1 && s_tpl[s_sys[i].tpl].haze;
    for (int i = 0; i < s_mtplCount; i++) s_stats.hotMeshes += s_mtpl[i].hot;
}

void gu_particles_stats(GuParticleStats *s) { *s = s_stats; }

// ---- drawing ----

typedef struct { float away; int sys; } Order;

static int far_first(const void *a, const void *b)
{
    const Order *x = a, *y = b;
    return x->away < y->away ? 1 : x->away > y->away ? -1 : x->sys - y->sys;
}

static void corner(GuVertex *v, const float *at, const float *x, const float *y, float a, float b, float u, float vv, const uint8_t *c)
{
    for (int k = 0; k < 3; k++) v->pos[k] = at[k] + x[k] * a + y[k] * b;
    v->uv[0] = u; v->uv[1] = vv;
    memcpy(v->color, c, 4);
}

// Mesh effects: each triangle of the model, placed by its curves of the moment
static void draw_meshes(const float *toScreen, const float *eye)
{
    static GuVertex v[3 * 512];
    gu_gpu_matrix(toScreen);
    for (int i = 0; i < MAX_MESHES; i++) {
        const MeshNow *n = &s_mesh[i];
        if (!n->used || n->wait > 0) continue;
        const MeshTpl *t = &s_mtpl[n->tpl];
        const GuMesh *m = t->mesh;
        float d[3] = { n->m[9] - eye[0], n->m[10] - eye[1], n->m[11] - eye[2] };
        if (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] > 8000.0f * 8000.0f) continue;
        float age = n->age, part = age / t->life, size[3], at[3], deg[3], r[9], uv[2];
        for (int k = 0; k < 3; k++) {
            size[k] = value(&t->scale[k], age, part) * n->scale;
            at[k] = value(&t->offset[k], age, part) * n->scale;
            deg[k] = value(&t->turn[k], age, part);
        }
        for (int k = 0; k < 2; k++) uv[k] = value(&t->uv[k], age, part);
        rotation(deg, r);
        uint8_t c[4];
        for (int k = 0; k < 3; k++) { float f = value(&t->color[k], age, part) * 255; c[k] = (uint8_t)(f < 0 ? 0 : f > 255 ? 255 : f); }
        float a = value(&t->opacity, age, part) * 255;
        c[3] = (uint8_t)(a < 0 ? 0 : a > 255 ? 255 : a);
        if (t->hot) {                                   // its heat-haze parts are not seen, they bend the picture (D3D_BufferHeatHaze)
            float big = 0, h = value(&t->haze, age, part);
            for (int k = 0; k < 3; k++) { float e = (m->max[k] - m->min[k]) * 0.5f * (size[k] < 0 ? -size[k] : size[k]); if (e > big) big = e; }
            float p[3];
            for (int k = 0; k < 3; k++) p[k] = n->m[9 + k] + at[0] * n->m[k] + at[1] * n->m[3 + k] + at[2] * n->m[6 + k];
            if (h > 0) gu_haze_add(p, big < 20 ? 20 : big, h * c[3] / 255.0f);
        }
        if (c[3] < 2) continue;
        gu_gpu_state(t->opt & M_ADD ? GU_BLEND_ADD : GU_BLEND_ALPHA, t->opt & M_CLAMP ? GU_SAMPLE_CLAMP : GU_SAMPLE_REPEAT, true);
        gu_gpu_depth_write(false);
        for (int b = 0; b < m->batchCount; b++) {
            const GuMeshBatch *bt = &m->batches[b];
            if (bt->kind == GU_SURF_NOTHING || bt->kind == GU_SURF_HEAT_HAZE || m->parts[bt->part].shadowOnly) continue;
            int tex = bt->texture[0] >= 0 && bt->texture[0] < m->textureCount ? t->textures[bt->texture[0]] : 0;
            int q = 0;
            for (uint32_t x = 0; x < bt->indexCount; x++) {
                uint32_t idx = m->indices[bt->firstIndex + x];
                if (idx >= m->vertexCount) continue;
                const GuMeshVertex *mv = &m->vertices[idx];
                float p[3] = { mv->pos[0] * size[0], mv->pos[1] * size[1], mv->pos[2] * size[2] }, s[3], w[3];
                turn(r, p, s);
                for (int k = 0; k < 3; k++) s[k] += at[k];
                turn(n->m, s, w);
                GuVertex *o = &v[q++];
                for (int k = 0; k < 3; k++) o->pos[k] = w[k] + n->m[9 + k];
                o->uv[0] = mv->uv[0] + uv[0]; o->uv[1] = mv->uv[1] + uv[1];
                memcpy(o->color, c, 4);
                if (q == (int)(sizeof(v) / sizeof(v[0]))) { gu_gpu_triangles(tex, v, q); q = 0; }
            }
            q -= q % 3;
            if (q) gu_gpu_triangles(tex, v, q);
        }
    }
    gu_gpu_depth_write(true);
}

void gu_particles_draw(const float *toScreen, const float *toView, const float *eye)
{
    static Order order[MAX_SYSTEMS];
    static GuVertex v[SLAB * 6];
    int n = 0, drawn = 0;
    if (!s_sys) return;
    if (s_mtpl) draw_meshes(toScreen, eye);
    for (int i = 0; i < MAX_SYSTEMS; i++) {             // the hot ones: fires, flares
        const System *s = &s_sys[i];
        const Template *t = &s_tpl[s->tpl];
        if (!s->used || s->count < 2 || !t->haze) continue;
        float r = t->size.hi * s->scale * 1.5f;
        gu_haze_add(s->m + 9, r < 30 ? 30 : r, 1.0f);
    }
    for (int i = 0; i < MAX_SYSTEMS; i++) {
        const System *s = &s_sys[i];
        if (!s->used || !s->count) continue;
        const float *at = s->m + 9;
        float d[3] = { at[0] - eye[0], at[1] - eye[1], at[2] - eye[2] };
        float away = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        if (away > 6000.0f * 6000.0f) continue;
        order[n++] = (Order){ away, i };
    }
    if (!n) { s_stats.drawn = 0; return; }
    qsort(order, (size_t)n, sizeof(Order), far_first);
    float right[3] = { toView[0], toView[4], toView[8] }, up[3] = { toView[1], toView[5], toView[9] };
    unit(right); unit(up);
    gu_gpu_matrix(toScreen);
    int skip = 0, total = 0;
    for (int i = 0; i < n; i++) total += s_sys[order[i].sys].count;
    for (int i = 0; i < n && total - skip > MAX_DRAWN; i++) skip += s_sys[order[i].sys].count, order[i].sys = -1;    // the farthest go first
    int blend = -1;
    for (int o = 0; o < n; o++) {
        if (order[o].sys < 0) continue;
        const System *s = &s_sys[order[o].sys];
        const Template *t = &s_tpl[s->tpl];
        int want = t->blend == 0 ? GU_BLEND_ADD : GU_BLEND_ALPHA;
        if (want != blend) { gu_gpu_state((GuBlend)want, GU_SAMPLE_CLAMP, true); gu_gpu_depth_write(false); blend = want; }
        int q = 0;
        float fw = 1.0f / (float)t->frames;
        for (int i = 0; i < s->count; i++) {
            const Particle *p = &s->p[i];
            if (p->c[3] < 2 || p->size <= 0) continue;
            float pos[3], x[3], y[3], vel[3];
            if (t->opt & P_ATTACHED) {
                turn(s->m, p->pos, pos);
                for (int k = 0; k < 3; k++) pos[k] += s->m[9 + k];
                turn(s->m, p->vel, vel);
            } else { memcpy(pos, p->pos, 12); memcpy(vel, p->vel, 12); }
            float w = p->size, h = p->size * p->aspect;
            if (t->orient == 1) {               // stretched along its way, as seen from here
                float to[3] = { pos[0] - eye[0], pos[1] - eye[1], pos[2] - eye[2] }, along[3], side[3];
                float vd = vel[0] * to[0] + vel[1] * to[1] + vel[2] * to[2], tl = to[0] * to[0] + to[1] * to[1] + to[2] * to[2];
                for (int k = 0; k < 3; k++) along[k] = vel[k] - (tl > 0 ? to[k] * vd / tl : 0);
                if (along[0] * along[0] + along[1] * along[1] + along[2] * along[2] < 1e-8f) memcpy(along, up, 12);
                unit(along);
                side[0] = along[1] * to[2] - along[2] * to[1]; side[1] = along[2] * to[0] - along[0] * to[2]; side[2] = along[0] * to[1] - along[1] * to[0];
                unit(side);
                for (int k = 0; k < 3; k++) { x[k] = side[k] * w; y[k] = along[k] * h; }
            } else {
                float a = p->angle * PI / 180, c = cosf(a), sn = sinf(a), bx[3], by[3];
                if (t->orient == 2) {           // lying across its normal
                    float nrm[3];
                    if (t->opt & P_NORMALVEL) memcpy(nrm, vel, 12); else memcpy(nrm, s->m + 3, 12);
                    if (nrm[0] == 0 && nrm[1] == 0 && nrm[2] == 0) nrm[1] = 1;
                    unit(nrm);
                    float ref[3] = { 0, 0, 1 };
                    if (fabsf(nrm[2]) > 0.9f) { ref[0] = 1; ref[2] = 0; }
                    bx[0] = nrm[1] * ref[2] - nrm[2] * ref[1]; bx[1] = nrm[2] * ref[0] - nrm[0] * ref[2]; bx[2] = nrm[0] * ref[1] - nrm[1] * ref[0];
                    unit(bx);
                    by[0] = nrm[1] * bx[2] - nrm[2] * bx[1]; by[1] = nrm[2] * bx[0] - nrm[0] * bx[2]; by[2] = nrm[0] * bx[1] - nrm[1] * bx[0];
                } else { memcpy(bx, right, 12); memcpy(by, up, 12); }
                for (int k = 0; k < 3; k++) {   // turned the way the game's shader turns them: clockwise
                    x[k] = (bx[k] * c - by[k] * sn) * w;
                    y[k] = (bx[k] * sn + by[k] * c) * h;
                }
            }
            float ox = t->off[0], oy = t->off[1];
            float mid[3];
            for (int k = 0; k < 3; k++) mid[k] = pos[k] - x[k] * ox + y[k] * oy;
            float u0 = (float)p->frame * fw, u1 = u0 + fw;
            uint8_t c[4] = { p->c[0], p->c[1], p->c[2], p->c[3] };
            GuVertex *q6 = &v[q];
            corner(&q6[0], mid, x, y, -1, 1, u0, 0, c);
            corner(&q6[1], mid, x, y, 1, 1, u1, 0, c);
            corner(&q6[2], mid, x, y, 1, -1, u1, 1, c);
            q6[3] = q6[0]; q6[4] = q6[2];
            corner(&q6[5], mid, x, y, -1, -1, u0, 1, c);
            q += 6;
            drawn++;
        }
        if (q) gu_gpu_triangles(t->texture, v, q);
    }
    gu_gpu_depth_write(true);
    s_stats.drawn = drawn;
}
