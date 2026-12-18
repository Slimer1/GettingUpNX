#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "gu_bank.h"

static char small(char c) { return c >= 'A' && c <= 'Z' ? (char)(c + 32) : c; }
static int by_name(const void *a, const void *b) { return strcmp(((const GuBankAnim *)a)->name, ((const GuBankAnim *)b)->name); }

static bool file_name(const char *record, char *out, size_t room)       // animation\vanr\vanr_idle.bnm -> vanr_idle
{
    const char *s = strrchr(record, '\\');
    size_t n = 0;
    for (s = s ? s + 1 : record; *s && *s != '.' && n + 1 < room; s++) out[n++] = small(*s);
    out[n] = 0;
    return n && *s == '.' && small(s[1]) == 'b' && small(s[2]) == 'n' && small(s[3]) == 'm';
}

bool gu_bank_load(GuBank *b, const GuPakRecord *records, int count)
{
    size_t size = 0, at = 0;
    int n = 0;
    char name[40];
    memset(b, 0, sizeof(*b));
    for (int i = 0; i < count; i++) {
        if (!records[i].size) continue;
        if (!b->names.count && strstr(records[i].name, "bonename.txt")) gu_bone_names_load(records[i].data, records[i].size, &b->names);
        if (file_name(records[i].name, name, sizeof(name))) { n++; size += (records[i].size + 15) & ~(size_t)15; }
    }
    if (!n || !b->names.count) { gu_bank_free(b); return false; }
    b->all = malloc((size_t)(n + 1) * sizeof(GuBankAnim));      // one more, as the name is tried there first
    b->data = malloc(size);
    if (!b->all || !b->data) { gu_bank_free(b); return false; }
    for (int i = 0; i < count; i++) {
        GuBankAnim *a = &b->all[b->count];
        if (!records[i].size || !file_name(records[i].name, a->name, sizeof(a->name))) continue;
        uint8_t *p = (uint8_t *)b->data + at;
        memcpy(p, records[i].data, records[i].size);
        if (!gu_anim_parse(p, records[i].size, &a->anim) || a->anim.frames < 1) continue;
        at += (records[i].size + 15) & ~(size_t)15;
        b->count++;
    }
    qsort(b->all, (size_t)b->count, sizeof(GuBankAnim), by_name);
    return b->count > 0;
}

void gu_bank_free(GuBank *b)
{
    gu_bone_names_free(&b->names);
    free(b->all); free(b->data);
    memset(b, 0, sizeof(*b));
}

int gu_bank_find(const GuBank *b, const char *name)
{
    char want[40];
    size_t n = 0;
    for (; name && name[n] && n + 1 < sizeof(want); n++) want[n] = small(name[n]);
    want[n] = 0;
    for (int low = 0, high = b->count - 1; n && low <= high; ) {
        int m = (low + high) / 2, c = strcmp(b->all[m].name, want);
        if (!c) return m;
        if (c < 0) low = m + 1; else high = m - 1;
    }
    return -1;
}

bool gu_skin_make(GuSkin *s, const GuBank *b, const GuMesh *mesh)
{
    memset(s, 0, sizeof(*s));
    if (!mesh || mesh->boneCount < 2 || mesh->boneCount > GU_MAX_BONES || !b->count) return false;
    s->bank = b;
    s->mesh = mesh;
    s->bind = malloc((size_t)b->count * sizeof(GuAnimBinding));
    s->known = calloc((size_t)b->count, 1);
    if (s->bind && s->known) return true;
    gu_skin_free(s);
    return false;
}

void gu_skin_free(GuSkin *s) { free(s->bind); free(s->known); memset(s, 0, sizeof(*s)); }

const GuAnimBinding *gu_skin_bind(GuSkin *s, int anim)
{
    if (!s || !s->known || anim < 0 || anim >= s->bank->count) return NULL;
    if (!s->known[anim]) s->known[anim] = gu_anim_bind(&s->bank->all[anim].anim, &s->bank->names, s->mesh, &s->bind[anim]) ? 1 : 2;
    return s->known[anim] == 1 ? &s->bind[anim] : NULL;
}

void gu_skin_way(GuSkin *s, int anim, float from, float to, float way[3])
{
    const GuAnimBinding *b = gu_skin_bind(s, anim);
    GuAnimKey x, y;
    way[0] = way[1] = way[2] = 0;
    if (!b || b->origin < 0) return;
    float last = (float)(s->bank->all[anim].anim.frames - 1);
    gu_anim_sample(&s->bank->all[anim].anim, b->origin, from < 0 ? 0 : from > last ? last : from, &x);
    gu_anim_sample(&s->bank->all[anim].anim, b->origin, to < 0 ? 0 : to > last ? last : to, &y);
    if (x.hasPos && y.hasPos) for (int k = 0; k < 3; k++) way[k] = y.pos[k] - x.pos[k];
}

float gu_skin_speed(GuSkin *s, int anim)
{
    float way[3], last;
    if (!gu_skin_bind(s, anim)) return 0;
    last = (float)(s->bank->all[anim].anim.frames - 1);
    gu_skin_way(s, anim, 0, last, way);
    return last < 1 ? 0 : hypotf(way[0], way[2]) * GU_ANIM_FPS / last;
}

static void multiply(const float *a, const float *b, float *out)        // 4 rows of 3
{
    float r[12];
    for (int i = 0; i < 4; i++)
        for (int k = 0; k < 3; k++)
            r[3 * i + k] = a[3 * i] * b[k] + a[3 * i + 1] * b[3 + k] + a[3 * i + 2] * b[6 + k] + (i == 3 ? b[9 + k] : 0);
    memcpy(out, r, sizeof(r));
}

// Rows right, up, forward of a bone, as a quaternion (x, y, z, w), and back
static void to_quat(const float *m, float *q)
{
    float t = m[0] + m[4] + m[8];
    if (t > 0) { float s = sqrtf(t + 1) * 2; q[3] = s / 4; q[0] = (m[5] - m[7]) / s; q[1] = (m[6] - m[2]) / s; q[2] = (m[1] - m[3]) / s; }
    else if (m[0] > m[4] && m[0] > m[8]) { float s = sqrtf(1 + m[0] - m[4] - m[8]) * 2; q[3] = (m[5] - m[7]) / s; q[0] = s / 4; q[1] = (m[3] + m[1]) / s; q[2] = (m[6] + m[2]) / s; }
    else if (m[4] > m[8]) { float s = sqrtf(1 + m[4] - m[0] - m[8]) * 2; q[3] = (m[6] - m[2]) / s; q[0] = (m[3] + m[1]) / s; q[1] = s / 4; q[2] = (m[7] + m[5]) / s; }
    else { float s = sqrtf(1 + m[8] - m[0] - m[4]) * 2; q[3] = (m[1] - m[3]) / s; q[0] = (m[6] + m[2]) / s; q[1] = (m[7] + m[5]) / s; q[2] = s / 4; }
}

static void from_quat(const float *q, float *m)
{
    float x = q[0], y = q[1], z = q[2], w = q[3];
    m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + z * w);     m[2] = 2 * (x * z - y * w);
    m[3] = 2 * (x * y - z * w);     m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z + x * w);
    m[6] = 2 * (x * z + y * w);     m[7] = 2 * (y * z - x * w);     m[8] = 1 - 2 * (x * x + y * y);
}

// From one pose of a bone towards another. Mixing the matrices themselves squashes the model when they face far apart
// (a spinning kick that ends turned round): the turn is mixed as a turn, the place as a place.
static void blend_bone(float *to, const float *from, float f)
{
    float a[4], b[4], len[3], ra[9], rb[9];
    for (int r = 0; r < 3; r++) {
        float la = sqrtf(from[3 * r] * from[3 * r] + from[3 * r + 1] * from[3 * r + 1] + from[3 * r + 2] * from[3 * r + 2]);
        float lb = sqrtf(to[3 * r] * to[3 * r] + to[3 * r + 1] * to[3 * r + 1] + to[3 * r + 2] * to[3 * r + 2]);
        if (la < 1e-6f || lb < 1e-6f) { for (int k = 0; k < 12; k++) to[k] += (from[k] - to[k]) * f; return; }
        for (int k = 0; k < 3; k++) { ra[3 * r + k] = from[3 * r + k] / la; rb[3 * r + k] = to[3 * r + k] / lb; }
        len[r] = lb + (la - lb) * f;
    }
    to_quat(rb, a); to_quat(ra, b);
    float dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], sign = dot < 0 ? -1.0f : 1.0f, x = 1 - f, y = f, l = 0, q[4];
    dot *= sign;
    if (dot < 0.9995f) { float angle = acosf(dot > 1 ? 1 : dot), s = sinf(angle); x = sinf(x * angle) / s; y = sinf(y * angle) / s; }
    for (int c = 0; c < 4; c++) { q[c] = a[c] * x + b[c] * y * sign; l += q[c] * q[c]; }
    l = l > 0 ? 1 / sqrtf(l) : 0;
    for (int c = 0; c < 4; c++) q[c] *= l;
    from_quat(q, ra);
    for (int r = 0; r < 3; r++) for (int k = 0; k < 3; k++) to[3 * r + k] = ra[3 * r + k] * len[r];
    for (int k = 9; k < 12; k++) to[k] += (from[k] - to[k]) * f;
}

static void turn_back(const float *m, float *out)      // the other way: for one that turns and moves (its rows may be a little longer)
{
    float s[3];
    for (int r = 0; r < 3; r++) { float l = m[3 * r] * m[3 * r] + m[3 * r + 1] * m[3 * r + 1] + m[3 * r + 2] * m[3 * r + 2]; s[r] = l > 1e-12f ? 1 / l : 0; }
    for (int i = 0; i < 3; i++) for (int k = 0; k < 3; k++) out[3 * i + k] = m[3 * k + i] * s[k];
    for (int k = 0; k < 3; k++) out[9 + k] = -(m[9] * out[k] + m[10] * out[3 + k] + m[11] * out[6 + k]);
}

// Each bone as it stands on its parent, from what is drawn (bone matrix x place). A fade goes between these, so that
// arms and legs keep their length while they turn: mixed where each is in the model, they bent like string in fights
static void to_local(const GuMesh *mesh, float (*shown)[12], float (*local)[12])
{
    static float place[GU_MAX_BONES][12];
    float back[12];
    for (int i = 0; i < mesh->boneCount; i++) {
        turn_back(mesh->bones[i].matrix, back);
        multiply(back, shown[i], place[i]);
        int p = mesh->bones[i].parent;
        if (p < 0) { memcpy(local[i], place[i], 48); continue; }
        turn_back(place[p], back);
        multiply(place[i], back, local[i]);
    }
}

static void from_local(const GuMesh *mesh, float (*local)[12], float (*shown)[12])
{
    static float place[GU_MAX_BONES][12];
    for (int i = 0; i < mesh->boneCount; i++) {
        int p = mesh->bones[i].parent;
        if (p < 0) memcpy(place[i], local[i], 48); else multiply(local[i], place[p], place[i]);
        multiply(mesh->bones[i].matrix, place[i], shown[i]);
    }
}

void gu_pose(GuPose *q, const GuAnim *a, const GuAnimBinding *b, const GuMesh *mesh, float frame, const float *root, float seconds)
{
    int bones = mesh->boneCount;
    if (q->changed && q->posed) {               // the last picture, seen from where the model is now
        float back[12], change[12];
        for (int i = 0; i < 3; i++) for (int k = 0; k < 3; k++) back[3 * i + k] = root[3 * k + i];
        for (int k = 0; k < 3; k++) back[9 + k] = -(root[9] * back[k] + root[10] * back[3 + k] + root[11] * back[6 + k]);
        multiply(q->root, back, change);
        static float seen[GU_MAX_BONES][12];
        for (int i = 0; i < bones; i++) multiply(q->shown[i], change, seen[i]);
        to_local(mesh, seen, q->old);          // kept as each bone on its parent
        q->fade = 1;
    }
    q->changed = false;
    gu_anim_pose_held(a, b, q->held, q->heldBind, mesh, frame, q->shown, NULL);
    if (q->fade > 0) {
        float f = q->fade * q->fade * (3 - 2 * q->fade);
        static float now[GU_MAX_BONES][12];
        to_local(mesh, q->shown, now);
        for (int i = 0; i < bones; i++) blend_bone(now[i], q->old[i], f);
        from_local(mesh, now, q->shown);
        q->fade -= seconds / 0.18f;
    }
    memcpy(q->root, root, sizeof(q->root));
    q->posed = true;
}

bool gu_pose_bone(const GuPose *q, const GuMesh *mesh, const char *name, float at[3])
{
    int i = 0;
    while (mesh && i < mesh->boneCount && strcmp(mesh->bones[i].name, name)) i++;
    if (!mesh || i == mesh->boneCount || !q->posed) return false;
    const float *b = mesh->bones[i].matrix, *m = q->shown[i];       // b: from the model to the bone
    float p[3];
    for (int k = 0; k < 3; k++) p[k] = -(b[9] * b[3 * k] + b[10] * b[3 * k + 1] + b[11] * b[3 * k + 2]);
    for (int k = 0; k < 3; k++) at[k] = p[0] * m[k] + p[1] * m[3 + k] + p[2] * m[6 + k] + m[9 + k];
    return true;
}

bool gu_pose_chest(const GuPose *q, const GuMesh *mesh, float way[3])
{
    float left[3], right[3], head[3], hip[3], a[3], b[3];
    if (!gu_pose_bone(q, mesh, "L UpperArm", left) || !gu_pose_bone(q, mesh, "R UpperArm", right) || !gu_pose_bone(q, mesh, "Head", head)
        || !(gu_pose_bone(q, mesh, "Pelvis", hip) || gu_pose_bone(q, mesh, "Spine", hip))) return false;
    for (int k = 0; k < 3; k++) { a[k] = right[k] - left[k]; b[k] = head[k] - hip[k]; }
    for (int k = 0; k < 3; k++) way[k] = a[(k + 1) % 3] * b[(k + 2) % 3] - a[(k + 2) % 3] * b[(k + 1) % 3];
    return true;
}
