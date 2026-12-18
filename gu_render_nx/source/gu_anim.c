#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "gu_anim.h"

enum {                          // places in the data
    A_SIZE = 0, A_NAME = 4, A_FRAMES = 0x28, A_TRACKS = 0x2c, A_TABLE = 0x30,
    A_RANGE_ROOT = 0x4c, A_RANGE = 0x64, A_HEADER = 0x80,
    T_SIZE = 0, T_ROT_COUNT = 4, T_POS_COUNT = 6, T_ROT_RANGE = 0xc, T_KINDS = 0x12,
    T_ROT_AT = 0x14, T_POS_AT = 0x18, T_BONE = 0x1c, T_HEADER = 0x20
};

// Keys are packed bits, first bit highest: x, y, z, then the frame number in the last 10 bits (16 in the widest kinds).
// The kind is also the size of a key in bytes.
static const uint8_t ROT_BITS[16][3] = { [2] = {2,2,2}, [3] = {4,5,5}, [4] = {7,7,8}, [6] = {12,13,13}, [7] = {15,15,16},
                                         [8] = {18,18,18}, [10] = {23,23,24}, [11] = {24,24,24} };
static const uint8_t POS_BITS[16][3] = { [2] = {2,2,2}, [3] = {4,5,5}, [5] = {10,10,10}, [8] = {18,18,18}, [9] = {19,19,18} };
#define ROT_WIDE 11
#define POS_WIDE 9

static uint32_t u16(const uint8_t *p) { return p[0] | (uint32_t)p[1] << 8; }
static uint32_t u32(const uint8_t *p) { return p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }
static float    f32(const uint8_t *p) { uint32_t u = u32(p); float f; memcpy(&f, &u, 4); return f; }

static int key_frame(const uint8_t *key, int kind, int wide)
{
    int high = key[kind - 2];
    return (kind == wide ? high : high & 3) << 8 | key[kind - 1];
}

// Three fractions, 0..1
static void key_values(const uint8_t *key, const uint8_t bits[3], float out[3])
{
    int at = 0;
    for (int c = 0; c < 3; c++) {
        uint32_t v = 0;
        for (int left = bits[c]; left > 0; ) {
            int room = 8 - (at & 7), take = left < room ? left : room;
            v = v << take | ((uint32_t)key[at >> 3] >> (room - take) & ((1u << take) - 1));
            at += take;
            left -= take;
        }
        out[c] = (float)v / (float)((1u << bits[c]) - 1);
    }
}

// ---- names ----

bool gu_bone_names_load(const void *text, size_t size, GuBoneNames *out)
{
    const char *p = text, *end = p + size;
    int room = 0;
    out->names = NULL;
    out->count = 0;
    while (p < end) {                       // "name" on each line. Repeats count too
        const char *line = memchr(p, '\n', (size_t)(end - p));
        if (!line) line = end;
        const char *a = memchr(p, '"', (size_t)(line - p));
        const char *b = a ? memchr(a + 1, '"', (size_t)(line - a - 1)) : NULL;
        if (b && b - a - 1 < 33) {
            if (out->count == room) {
                room = room ? room * 2 : 1024;
                void *n = realloc(out->names, (size_t)room * 33);
                if (!n) { gu_bone_names_free(out); return false; }
                out->names = n;
            }
            memset(out->names[out->count], 0, 33);
            memcpy(out->names[out->count++], a + 1, (size_t)(b - a - 1));
        }
        p = line + 1;
    }
    return out->count > 0;
}

void gu_bone_names_free(GuBoneNames *n) { free(n->names); n->names = NULL; n->count = 0; }

static bool same_name(const char *a, const char *b)
{
    for (;; a++, b++) {
        int x = *a, y = *b;
        if (x >= 'A' && x <= 'Z') x += 32;
        if (y >= 'A' && y <= 'Z') y += 32;
        if (x != y) return false;
        if (!x) return true;
    }
}

// ---- reading ----

static const uint8_t *track_at(const GuAnim *a, int i) { return a->data + u32(a->data + u32(a->data + A_TABLE) + 4 * (uint32_t)i); }

static bool keys_ok(const uint8_t *keys, uint32_t count, int kind, int wide)
{
    int last = -1;
    for (uint32_t i = 0; i < count; i++) {
        int f = key_frame(keys + i * (uint32_t)kind, kind, wide);
        if (f <= last) return false;
        last = f;
    }
    return true;
}

bool gu_anim_parse(const void *data, size_t size, GuAnim *out)
{
    const uint8_t *d = data;
    if (!d || size < A_HEADER || u32(d) < A_HEADER || u32(d) > size) return false;
    size = u32(d);
    uint32_t table = u32(d + A_TABLE), tracks = u16(d + A_TRACKS);
    if (!u16(d + A_FRAMES) || !tracks || table > size || tracks * 4 > size - table) return false;
    for (uint32_t i = 0; i < tracks; i++) {
        uint32_t at = u32(d + table + 4 * i);
        if (at > size - T_HEADER) return false;
        const uint8_t *t = d + at;
        uint32_t ts = u32(t), rots = u16(t + T_ROT_COUNT), poss = u16(t + T_POS_COUNT), ra = u32(t + T_ROT_AT), pa = u32(t + T_POS_AT);
        int rk = t[T_KINDS] & 15, pk = t[T_KINDS] >> 4;
        if (ts > size - at || ra > ts || pa > ts) return false;
        if (rots && (!ROT_BITS[rk][0] || rots * (uint32_t)rk > ts - ra || !keys_ok(t + ra, rots, rk, ROT_WIDE))) return false;
        if (poss && (!POS_BITS[pk][0] || poss * (uint32_t)pk > ts - pa || !keys_ok(t + pa, poss, pk, POS_WIDE))) return false;
    }
    out->data = d;
    memcpy(out->name, d + A_NAME, 32);
    out->name[32] = 0;
    out->frames = (int)u16(d + A_FRAMES);
    out->tracks = (int)tracks;
    return true;
}

int gu_anim_track_bone(const GuAnim *a, int track) { return (int)u16(track_at(a, track) + T_BONE); }

// The two keys around this frame and how far it is between them
static float find_keys(const uint8_t *keys, int count, int kind, int wide, float frame, int *a, int *b)
{
    int low = 0, high = count - 1;
    if (frame <= key_frame(keys, kind, wide)) { *a = *b = 0; return 0; }
    if (frame >= key_frame(keys + high * kind, kind, wide)) { *a = *b = high; return 0; }
    while (high - low > 1) {
        int mid = (low + high) / 2;
        if (key_frame(keys + mid * kind, kind, wide) <= frame) low = mid; else high = mid;
    }
    float fa = (float)key_frame(keys + low * kind, kind, wide), fb = (float)key_frame(keys + high * kind, kind, wide);
    *a = low;
    *b = high;
    return (frame - fa) / (fb - fa);
}

static void read_rot(const uint8_t *t, const uint8_t *key, float q[4])
{
    const uint8_t *range = t + T_ROT_RANGE;             // lowest value and width, for x, y, z
    float left = 1;
    key_values(key, ROT_BITS[t[T_KINDS] & 15], q);
    for (int c = 0; c < 3; c++) {
        q[c] = (float)range[2 * c] * (2 / 255.0f) - 1 + (float)range[2 * c + 1] * (2 / 255.0f) * q[c];
        left -= q[c] * q[c];
    }
    q[3] = left > 0 ? sqrtf(left) : 0;                  // w is never negative
}

static void blend_rot(const float *a, const float *b, float t, float *out)
{
    float dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], sign = dot < 0 ? -1.0f : 1.0f, x = 1 - t, y = t, length = 0;
    dot *= sign;
    if (dot < 0.9995f) {
        float angle = acosf(dot), s = sinf(angle);
        x = sinf(x * angle) / s;
        y = sinf(y * angle) / s;
    }
    for (int c = 0; c < 4; c++) { out[c] = a[c] * x + b[c] * y * sign; length += out[c] * out[c]; }
    length = length > 0 ? 1 / sqrtf(length) : 0;
    for (int c = 0; c < 4; c++) out[c] *= length;
}

void gu_anim_sample(const GuAnim *a, int track, float frame, GuAnimKey *out)
{
    const uint8_t *t = track_at(a, track);
    int rots = (int)u16(t + T_ROT_COUNT), poss = (int)u16(t + T_POS_COUNT), rk = t[T_KINDS] & 15, pk = t[T_KINDS] >> 4, i, j;
    memset(out, 0, sizeof(*out));
    out->rot[3] = 1;
    out->hasRot = rots > 0;
    out->hasPos = poss > 0;
    if (rots) {
        const uint8_t *keys = t + u32(t + T_ROT_AT);
        float f = find_keys(keys, rots, rk, ROT_WIDE, frame, &i, &j), qa[4], qb[4];
        read_rot(t, keys + i * rk, qa);
        read_rot(t, keys + j * rk, qb);
        blend_rot(qa, qb, f, out->rot);
    }
    if (poss) {
        const uint8_t *keys = t + u32(t + T_POS_AT), *range = a->data + (track < 2 ? A_RANGE_ROOT : A_RANGE);
        float f = find_keys(keys, poss, pk, POS_WIDE, frame, &i, &j), pa[3], pb[3];
        key_values(keys + i * pk, POS_BITS[pk], pa);
        key_values(keys + j * pk, POS_BITS[pk], pb);
        for (int c = 0; c < 3; c++) {
            float low = f32(range + 4 * c), high = f32(range + 12 + 4 * c);
            out->pos[c] = low + (high - low) * (pa[c] + (pb[c] - pa[c]) * f);
        }
    }
}

// ---- posing ----

// out = a x b, for matrices of 4 rows of 3
static void multiply(const float *a, const float *b, float *out)
{
    float r[12];
    for (int i = 0; i < 4; i++)
        for (int k = 0; k < 3; k++)
            r[3 * i + k] = a[3 * i] * b[k] + a[3 * i + 1] * b[3 + k] + a[3 * i + 2] * b[6 + k] + (i == 3 ? b[9 + k] : 0);
    memcpy(out, r, sizeof(r));
}

// For a matrix that only turns and moves
static void invert(const float *m, float *out)
{
    for (int i = 0; i < 3; i++)
        for (int k = 0; k < 3; k++) out[3 * i + k] = m[3 * k + i];
    for (int k = 0; k < 3; k++) out[9 + k] = -(m[9] * out[k] + m[10] * out[3 + k] + m[11] * out[6 + k]);
}

static void from_rot(const float *q, float *m)
{
    float x = q[0], y = q[1], z = q[2], w = q[3];
    m[0] = 1 - 2 * (y * y + z * z);  m[1] = 2 * (x * y - z * w);      m[2] = 2 * (x * z + y * w);
    m[3] = 2 * (x * y + z * w);      m[4] = 1 - 2 * (x * x + z * z);  m[5] = 2 * (y * z - x * w);
    m[6] = 2 * (x * z - y * w);      m[7] = 2 * (y * z + x * w);      m[8] = 1 - 2 * (x * x + y * y);
}

bool gu_anim_bind(const GuAnim *a, const GuBoneNames *names, const GuMesh *m, GuAnimBinding *out)
{
    out->origin = -1;
    out->matched = 0;
    if (m->boneCount < 2 || m->boneCount > GU_MAX_BONES) return false;
    for (int i = 0; i < m->boneCount; i++) {
        if (m->bones[i].parent >= i) return false;      // parents always come first
        out->track[i] = -1;
    }
    for (int t = 0; t < a->tracks; t++) {
        int id = gu_anim_track_bone(a, t);
        const char *name = id < names->count ? names->names[id] : "";
        if (t == 0 && same_name(name, "origin")) { out->origin = 0; continue; }
        for (int i = 0; i < m->boneCount; i++)
            if (out->track[i] < 0 && (same_name(name, m->bones[i].name) || (i == 0 && same_name(name, "root")))) {
                out->track[i] = (int16_t)t;
                out->matched++;
                break;
            }
    }
    return out->matched > 0;
}

void gu_anim_pose(const GuAnim *a, const GuAnimBinding *b, const GuMesh *m, float frame, float (*out)[12], float where[3]) { gu_anim_pose_held(a, b, NULL, NULL, m, frame, out, where); }

void gu_anim_pose_held(const GuAnim *a, const GuAnimBinding *b, const GuAnim *held, const GuAnimBinding *heldBind, const GuMesh *m, float frame, float (*out)[12], float where[3])
{
    bool arm[GU_MAX_BONES] = { false };
    float place[GU_MAX_BONES][12];                      // of each bone in the model
    if (where) where[0] = where[1] = where[2] = 0;
    for (int i = 0; i < m->boneCount; i++) {
        const GuMeshBone *bone = &m->bones[i];          // its matrix goes from the model to the bone
        float rest[12], local[12];
        invert(bone->matrix, rest);
        if (bone->parent >= 0) multiply(rest, m->bones[bone->parent].matrix, rest);
        memcpy(local, rest, sizeof(local));
        arm[i] = held && bone->parent >= 0 && (arm[bone->parent] || same_name(bone->name, "R Clavicle"));
        int track = (arm[i] ? heldBind : b)->track[i];
        if (track >= 0) {
            GuAnimKey k;
            gu_anim_sample(arm[i] ? held : a, track, arm[i] ? 0 : frame, &k);
            if (k.hasRot) from_rot(k.rot, local);
            if (k.hasPos || bone->parent < 0)           // the hips are where the animation says. Without keys: at "origin"
                for (int c = 0; c < 3; c++) local[9 + c] = k.pos[c] + (bone->parent >= 0 ? rest[9 + c] : 0);
        }
        if (bone->parent >= 0) multiply(local, place[bone->parent], place[i]);
        else {
            memcpy(place[i], local, sizeof(local));
            if (b->origin >= 0) {
                GuAnimKey k;
                float turn[12] = { 0 };
                gu_anim_sample(a, b->origin, frame, &k);
                from_rot(k.rot, turn);
                multiply(place[i], turn, place[i]);
                if (where) memcpy(where, k.pos, sizeof(k.pos));
            }
        }
        multiply(bone->matrix, place[i], out[i]);
    }
}

void gu_anim_place(const GuAnim *a, const GuMesh *m, float frame, float out[12])
{
    static const float SAME[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1 };
    memcpy(out, m->boneCount == 1 ? m->bones[0].matrix : SAME, sizeof(SAME));
    for (int t = a->tracks < 2 ? a->tracks - 1 : 1; t >= 0; t--) {      // its own turning, then the way over the ground
        GuAnimKey k;
        float step[12] = { 0 };
        gu_anim_sample(a, t, frame, &k);
        from_rot(k.rot, step);
        memcpy(step + 9, k.pos, sizeof(k.pos));
        multiply(out, step, out);
    }
}
