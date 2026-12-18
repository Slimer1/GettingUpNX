#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <math.h>
#include "gu_cutscene.h"

enum {                          // places in the data. Lists are given as how many and where
    C_FRAMES = 0x0c, C_SEEN = 0x20, C_SEEN_AT = 0x24, C_SHOTS = 0x2c, C_SHOTS_AT = 0x30,
    C_STRINGS = 0x40, C_STRING_PLACES = 0x48, C_STRINGS_AT = 0x4c, C_ACTORS = 0x68,
    C_ROTATIONS = 0xfc, C_ROTATIONS_AT = 0x100, C_POSITIONS = 0x108, C_POSITIONS_AT = 0x10c, C_ZOOMS = 0x114, C_ZOOMS_AT = 0x118,
    C_CLIPS = 0x124, C_CLIPS_AT = 0x128, C_HEADER = 0x12c
};

static uint32_t u16(const uint8_t *p) { return p[0] | (uint32_t)p[1] << 8; }
static uint32_t u32(const uint8_t *p) { return p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }
static float    f32(const uint8_t *p) { uint32_t u = u32(p); float f; memcpy(&f, &u, 4); return f; }

static bool same(const char *a, const char *b)
{
    for (;; a++, b++) {
        int x = *a, y = *b;
        if (x >= 'A' && x <= 'Z') x += 32;
        if (y >= 'A' && y <= 'Z') y += 32;
        if (x != y) return false;
        if (!x) return true;
    }
}

static void copy_text(char *out, size_t room, const uint8_t *from, size_t length)
{
    if (length >= room) length = room - 1;
    memcpy(out, from, length);
    out[length] = 0;
}

static bool has_list(const uint8_t *d, size_t size, int at, size_t each, int *count, uint32_t *place)
{
    uint32_t n = u32(d + at), p = u32(d + at + 4);
    if (n > size / each || (n && (p > size || n * each > size - p))) return false;
    *count = (int)n;
    *place = p;
    return true;
}

static bool text_at(const uint8_t *d, size_t size, uint32_t i, char *out, size_t room)
{
    uint32_t places = u32(d + C_STRING_PLACES), base = u32(d + C_STRINGS_AT);
    if (places > size || (size - places) / 4 <= i || base > size) return false;
    uint32_t at = u32(d + places + 4 * i);
    if (at >= size - base) return false;
    const uint8_t *s = d + base + at, *end = memchr(s, 0, size - base - at);
    if (!end) return false;
    copy_text(out, room, s, (size_t)(end - s));
    return true;
}

// "Meshes/Chars/X" and "Engine\Meshes\Chars\X" are both the pak's meshes\chars\x.msh
static void model_path(char *path, size_t room)
{
    for (char *p = path; *p; p++) {
        if (*p == '/') *p = '\\';
        if (*p >= 'A' && *p <= 'Z') *p += 32;
    }
    if (!strncmp(path, "engine\\", 7)) memmove(path, path + 7, strlen(path + 7) + 1);
    size_t n = strlen(path);
    if (n < 4 || n + 5 > room || strncmp(path, "meshes\\", 7)) path[0] = 0;
    else if (strcmp(path + n - 4, ".msh")) strcpy(path + n, ".msh");
}

// ---- what happens ----

typedef struct { const uint8_t *p, *end; bool ok; } In;

static const uint8_t *take(In *in, size_t n)
{
    if (!in->ok || n > (size_t)(in->end - in->p)) { in->ok = false; return NULL; }
    const uint8_t *r = in->p;
    in->p += n;
    return r;
}
static uint32_t number(In *in) { const uint8_t *p = take(in, 4); return p ? u32(p) : 0; }
static float real(In *in) { const uint8_t *p = take(in, 4); return p ? f32(p) : 0; }
static void text(In *in, char *out, size_t room)
{
    uint32_t n = number(in);
    const uint8_t *p = take(in, n);
    if (p) copy_text(out, room, p, n); else *out = 0;
}

static GuCutsceneActor *actor(GuCutscene *c, const char *node)
{
    for (int i = 0; i < c->actorCount; i++) if (same(c->actors[i].node, node)) return &c->actors[i];
    return NULL;
}

static bool is(const uint8_t *p, size_t n, const char *s) { return n == strlen(s) && !memcmp(p, s, n); }

// There are some twenty kinds, each with its own fields. This jumps from name to name, so only the ones used are read.
static bool read_events(GuCutscene *c, const uint8_t *data, size_t size)
{
    static const char START[] = "CinEvent_";
    const size_t l = sizeof(START) - 1;
    int room = 0;
    for (size_t i = 4; i + l < size; i++) {
        if (data[i] != 'C' || memcmp(data + i, START, l)) continue;
        uint32_t n = u32(data + i - 4);
        if (n <= l || n > 64 || n > size - i) continue;
        const uint8_t *kind = data + i + l;
        size_t k = n - l;
        In in = { data + i + n, data + size, true };
        char a[160], b[160];
        GuCutEvent e = { .kind = GU_CUT_TEXT, .on = true };
        if (is(kind, k, "LoadMesh") || is(kind, k, "LinkInstance")) {
            text(&in, a, sizeof(a));
            text(&in, b, sizeof(b));
            GuCutsceneActor *who = in.ok ? actor(c, a) : NULL;
            if (who && k == 8) { model_path(b, sizeof(b)); if (b[0]) strcpy(who->mesh, b); }
            else if (who) copy_text(who->object, sizeof(who->object), (const uint8_t *)b, strlen(b));
            continue;
        } else if (is(kind, k, "TriggerText")) {
            e.frame = (int)number(&in);
            e.font = (int)number(&in);
            e.x = real(&in); e.y = real(&in);
            e.seconds = real(&in); e.fadeIn = real(&in); e.fadeOut = real(&in);
            text(&in, e.name, sizeof(e.name));
            e.color = number(&in);
        } else if (is(kind, k, "TriggerImage")) {
            e.kind = GU_CUT_PICTURE;
            e.frame = (int)number(&in);
            e.x = real(&in); e.y = real(&in);
            number(&in); number(&in);
            e.seconds = real(&in); e.fadeIn = real(&in); e.fadeOut = real(&in);
            text(&in, e.name, sizeof(e.name));
            e.color = 0xffffffff;
        } else if (is(kind, k, "GhostObject")) {
            e.kind = GU_CUT_HIDE;
            e.frame = (int)number(&in);
            text(&in, e.name, sizeof(e.name));
            e.on = number(&in) != 0;
        } else if (is(kind, k, "GhostLevelObject")) {
            e.kind = GU_CUT_HIDE_OBJECT;
            e.frame = (int)number(&in);
            e.on = number(&in) != 0;
            number(&in);
            text(&in, e.name, sizeof(e.name));
        } else if (is(kind, k, "LoadFX")) {           // actor, effect, handle, six numbers, the bone
            GuCutFx f;
            memset(&f, 0, sizeof(f));
            text(&in, f.actor, sizeof(f.actor));
            text(&in, f.effect, sizeof(f.effect));
            text(&in, f.handle, sizeof(f.handle));
            for (int j = 0; j < 6; j++) number(&in);
            text(&in, f.attach, sizeof(f.attach));
            if (!in.ok || !f.handle[0]) continue;
            GuCutFx *more = realloc(c->fx, (size_t)(c->fxCount + 1) * sizeof(f));
            if (!more) return false;
            c->fx = more;
            c->fx[c->fxCount++] = f;
            continue;
        } else if (is(kind, k, "TriggerFX")) {        // frame, actor, handle, Trigger or Untrigger
            char who[64], what[16];
            e.kind = GU_CUT_FX;
            e.frame = (int)number(&in);
            text(&in, who, sizeof(who));
            text(&in, e.name, sizeof(e.name));
            text(&in, what, sizeof(what));
            e.on = strcasecmp(what, "Untrigger") != 0;
            e.font = -1;
            for (int j = 0; j < c->fxCount; j++) if (!strcasecmp(c->fx[j].handle, e.name) && !strcasecmp(c->fx[j].actor, who)) e.font = j;
            for (int j = 0; j < c->fxCount && e.font < 0; j++) if (!strcasecmp(c->fx[j].handle, e.name)) e.font = j;
            if (e.font < 0) continue;
        } else if (is(kind, k, "TriggerHUDMesh")) {
            e.kind = GU_CUT_OVERLAY;
            e.frame = (int)number(&in);
            e.on = number(&in) != 0;
            text(&in, e.name, sizeof(e.name));
        } else {
            if (is(kind, k, "GhostPlayer")) c->hidesPlayer = true;
            continue;
        }
        if (!in.ok || !(e.seconds >= 0 && e.seconds < 1000) || !(e.fadeIn >= 0) || !(e.fadeOut >= 0)) continue;
        if (c->eventCount == room) {
            GuCutEvent *more = realloc(c->events, (size_t)(room += 64) * sizeof(e));
            if (!more) return false;
            c->events = more;
        }
        c->events[c->eventCount++] = e;
    }
    return true;
}

// ---- loading ----

static bool load(GuCutscene *c, size_t size)
{
    const uint8_t *d = c->data;
    uint32_t actors = u32(d + C_ACTORS), strings = u32(d + C_STRINGS), clipsAt;
    c->frames = (int)(u32(d + C_FRAMES) & 0xfffff);
    if (!c->frames || actors > 256) return false;
    if (!has_list(d, size, C_SEEN, 4, &c->seen, &c->seenAt) || !has_list(d, size, C_SHOTS, 12, &c->shots, &c->shotAt) ||
        !has_list(d, size, C_ROTATIONS, 16, &c->rotations, &c->rotationAt) || !has_list(d, size, C_POSITIONS, 16, &c->positions, &c->positionAt) ||
        !has_list(d, size, C_ZOOMS, 4, &c->zooms, &c->zoomAt) || !has_list(d, size, C_CLIPS, 4, &c->clipCount, &clipsAt)) return false;
    for (int i = 0; i < c->shots; i++) {
        const uint8_t *s = d + c->shotAt + 12 * i;
        uint32_t last = u16(s + 4) + u16(s + 6);
        if (!u16(s + 6) || !u16(s + 10) || last > (uint32_t)c->rotations || last > (uint32_t)c->positions || u16(s + 8) + u16(s + 10) > (uint32_t)c->zooms) return false;
    }
    c->clips = calloc((size_t)c->clipCount + 1, sizeof(GuAnim));
    c->actors = calloc((size_t)actors + 1, sizeof(GuCutsceneActor));
    if (!c->clips || !c->actors) return false;
    for (int i = 0; i < c->clipCount; i++) {
        uint32_t at = u32(d + clipsAt + 4 * i);
        if (at >= size || !gu_anim_parse(d + at, size - at, &c->clips[i])) return false;
    }
    c->actorCount = (int)actors;
    for (uint32_t i = 0; i < actors; i++) {         // first all paths or names, then what they are called here
        GuCutsceneActor *a = &c->actors[i];
        char node[64] = "";
        if (i >= strings || !text_at(d, size, i, a->mesh, sizeof(a->mesh))) return false;
        if (!c->shots && strings == 2 * actors) text_at(d, size, actors + i, node, sizeof(node));
        const char *file = strrchr(a->mesh, '/');
        if (!node[0] || node[0] == ' ') copy_text(node, sizeof(node), (const uint8_t *)(file ? file + 1 : a->mesh), strlen(file ? file + 1 : a->mesh));
        strcpy(a->node, node);
        model_path(a->mesh, sizeof(a->mesh));
    }
    return true;
}

bool gu_cutscene_load(const char *name, const void *data, size_t size, const void *events, size_t eventSize, GuCutscene *out)
{
    memset(out, 0, sizeof(*out));
    if (!data || size < C_HEADER) return false;
    copy_text(out->name, sizeof(out->name), (const uint8_t *)name, strlen(name));
    out->data = malloc(size);
    if (out->data) memcpy(out->data, data, size);
    if (!out->data || !load(out, size) || (events && !read_events(out, events, eventSize))) { gu_cutscene_free(out); return false; }
    return true;
}

void gu_cutscene_free(GuCutscene *c)
{
    free(c->data); free(c->actors); free(c->clips); free(c->events); free(c->fx);
    memset(c, 0, sizeof(*c));
}

// ---- playing ----

static int shot_at(const GuCutscene *c, float frame)
{
    int i = 0;
    while (i + 1 < c->shots && frame >= u16(c->data + c->shotAt + 12 * (i + 1))) i++;
    return i;
}

static const uint8_t *rotation(const GuCutscene *c, int i) { return c->data + c->rotationAt + 16 * i; }
static const uint8_t *position(const GuCutscene *c, int i) { return c->data + c->positionAt + 16 * i; }

// Cutscenes without a list of shots just jump from one place to the next. True if that happens between keys i and i + 1.
static bool is_cut(const GuCutscene *c, int i)
{
    float turn = 0, move = 0;
    for (int k = 0; k < 4; k++) turn += f32(rotation(c, i) + 4 * k) * f32(rotation(c, i + 1) + 4 * k);
    for (int k = 0; k < 3; k++) { float m = f32(position(c, i) + 4 * k) - f32(position(c, i + 1) + 4 * k); move += m * m; }
    return fabsf(turn) < 0.97f || move > 40 * 40;
}

bool gu_cutscene_camera(const GuCutscene *c, float frame, GuCutCamera *out)
{
    int first = 0, count = c->rotations < c->positions ? c->rotations : c->positions, zoom = 0, zooms = c->zooms;
    if (!count || !zooms) return false;
    if (c->shots) {
        const uint8_t *s = c->data + c->shotAt + 12 * shot_at(c, frame);
        frame -= u16(s);
        first = (int)u16(s + 4); count = (int)u16(s + 6);
        zoom = (int)u16(s + 8); zooms = (int)u16(s + 10);
    }
    float at = frame > 0 ? frame / 2 : 0, q[4], length = 0, sign = 0;       // 30 keys a second
    if (at > count - 1) at = (float)(count - 1);
    int i = first + (int)at, j = i + 1 < first + count ? i + 1 : i;
    float t = at - (int)at;
    if (j == i || is_cut(c, i)) { j = i; t = 0; }
    for (int k = 0; k < 4; k++) sign += f32(rotation(c, i) + 4 * k) * f32(rotation(c, j) + 4 * k);
    for (int k = 0; k < 4; k++) {
        q[k] = f32(rotation(c, i) + 4 * k) * (1 - t) + f32(rotation(c, j) + 4 * k) * (sign < 0 ? -t : t);
        length += q[k] * q[k];
    }
    length = length > 0 ? 1 / sqrtf(length) : 0;
    float x = q[0] * length, y = q[1] * length, z = q[2] * length, w = q[3] * length;
    out->right[0] = 1 - 2 * (y * y + z * z); out->right[1] = 2 * (x * y - z * w);     out->right[2] = 2 * (x * z + y * w);
    out->up[0] = 2 * (x * y + z * w);        out->up[1] = 1 - 2 * (x * x + z * z);    out->up[2] = 2 * (y * z - x * w);
    out->ahead[0] = 2 * (x * z - y * w);     out->ahead[1] = 2 * (y * z + x * w);     out->ahead[2] = 1 - 2 * (x * x + y * y);
    for (int k = 0; k < 3; k++) out->eye[k] = f32(position(c, i) + 4 * k) * (1 - t) + f32(position(c, j) + 4 * k) * t;
    int za = (int)at < zooms ? (int)at : zooms - 1, zb = t > 0 && za + 1 < zooms ? za + 1 : za;
    out->wide = f32(c->data + c->zoomAt + 4 * (zoom + za)) * (1 - t) + f32(c->data + c->zoomAt + 4 * (zoom + zb)) * t;
    if (!(out->wide >= 1 && out->wide <= 170)) out->wide = 60;
    for (int k = 0; k < 3; k++) if (!(fabsf(out->eye[k]) < 1e6f)) return false;
    return true;
}

int gu_cutscene_clip(const GuCutscene *c, int a, float frame, float *clipFrame)
{
    *clipFrame = frame;
    if (!c->shots) {
        if (a >= c->clipCount) return -1;
        // People jump to the next place over four frames, the camera in two. Neither is seen halfway
        int key = (int)frame / 4 * 4;
        for (int i = key / 2; i < key / 2 + 2 && i + 1 < c->rotations && i + 1 < c->positions; i++)
            if (is_cut(c, i)) *clipFrame = (float)(frame < 2 * i + 2 ? key : key + 4);
        return a;
    }
    int shot = shot_at(c, frame);
    *clipFrame = frame - u16(c->data + c->shotAt + 12 * shot);
    for (int i = 0; i < c->seen; i++) {
        const uint8_t *s = c->data + c->seenAt + 4 * i;
        if (s[0] == a && s[1] == shot) return (int)u16(s + 2) < c->clipCount ? (int)u16(s + 2) : -1;
    }
    return -1;
}

bool gu_cutscene_hidden(const GuCutscene *c, GuCutEventKind kind, const char *name, float frame)
{
    int latest = -1;
    bool hidden = false;
    for (int i = 0; i < c->eventCount; i++) {
        const GuCutEvent *e = &c->events[i];
        if (e->kind == kind && e->frame <= frame && e->frame >= latest && same(e->name, name)) { latest = e->frame; hidden = e->on; }
    }
    return hidden;
}
