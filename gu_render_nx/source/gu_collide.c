#include <math.h>
#include "gu_read.h"
#include "gu_collide.h"

#define GAP        0.03f        // how far to stay away from everything
#define SKIN       1.0f         // less far inside something than this is a rounding error
#define MAX_POINTS 128
#define ROUND      0.45f        // no more than this angle between the planes around a corner

static float dot(const float *a, const float *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

GuCollide *gu_collide_new(void) { return calloc(1, sizeof(GuCollide)); }

void gu_collide_free(GuCollide *c)
{
    if (!c) return;
    free(c->solids); free(c->planes);
    free(c);
}

// ---- shapes ----

// Where three planes meet
static bool meet(const float *a, const float *b, const float *c, float *out)
{
    float bc[3] = { b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0] };
    float ca[3] = { c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0] };
    float ab[3] = { a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] };
    float v = dot(a, bc);
    if (fabsf(v) < 1e-4f) return false;
    for (int k = 0; k < 3; k++) out[k] = (a[3] * bc[k] + b[3] * ca[k] + c[3] * ab[k]) / v;
    return true;
}

static int corners(const float (*f)[4], int count, int only, float (*out)[3], int room)     // only: of this face, -1 = all
{
    int n = 0;
    for (int i = only < 0 ? 0 : only; i < (only < 0 ? count : only + 1); i++)
        for (int j = only < 0 ? i + 1 : 0; j < count; j++)
            for (int k = j + 1; k < count; k++) {
                float p[3];
                if (j == i || k == i || !meet(f[i], f[j], f[k], p)) continue;
                bool keep = n < room;
                for (int q = 0; keep && q < count; q++)
                    if (q != i && q != j && q != k && dot(f[q], p) - f[q][3] > 0.1f) keep = false;
                for (int q = 0; keep && q < n; q++)
                    if (fabsf(out[q][0] - p[0]) + fabsf(out[q][1] - p[1]) + fabsf(out[q][2] - p[2]) < 0.05f) keep = false;
                if (keep) memcpy(out[n++], p, 12);
            }
    return n;
}

static void cross(const float *a, const float *b, float *out)
{
    for (int k = 0; k < 3; k++) out[k] = a[(k + 1) % 3] * b[(k + 2) % 3] - a[(k + 2) % 3] * b[(k + 1) % 3];
}

static bool more_planes(GuCollide *c, int n)
{
    if (c->planeCount + n <= c->planeRoom) return true;
    int r = (c->planeRoom + n) * 2;
    GuPlane *p = realloc(c->planes, (size_t)r * sizeof(GuPlane));
    if (!p) return false;
    c->planes = p; c->planeRoom = r;
    return true;
}

// A plane that touches the shape from outside. It changes nothing for a point, but stops a cylinder from
// being held off where two faces meet at a sharp corner.
static void touch(GuCollide *c, GuSolid *s, const float (*p)[3], int n, float x, float y, float z)
{
    const GuPlane *have = c->planes + s->firstPlane;
    for (int i = 0; i < s->planeCount; i++) if (have[i].x * x + have[i].y * y + have[i].z * z > 0.9999f) return;
    if (!more_planes(c, 1)) return;
    float v[3] = { x, y, z }, d = dot(v, p[0]);
    for (int i = 1; i < n; i++) if (dot(v, p[i]) > d) d = dot(v, p[i]);
    c->planes[c->planeCount++] = (GuPlane){ x, y, z, d, sqrtf(x * x + z * z), 0 };
    s->planeCount++;
}

static int by_x(const void *a, const void *b)
{
    const float *p = a, *q = b;
    return p[0] != q[0] ? (p[0] < q[0] ? -1 : 1) : p[1] != q[1] ? (p[1] < q[1] ? -1 : 1) : 0;
}

// The outline seen from above, and planes around it
static void round_off(GuCollide *c, GuSolid *s, const float (*p)[3], int n)
{
    float at[MAX_POINTS][2], edge[MAX_POINTS * 2 + 2][2], turn[MAX_POINTS * 2 + 2];
    int h = 0, t = 0;
    touch(c, s, p, n, 0, 1, 0);
    touch(c, s, p, n, 0, -1, 0);
    for (int i = 0; i < n; i++) { at[i][0] = p[i][0]; at[i][1] = p[i][2]; }
    qsort(at, (size_t)n, sizeof(at[0]), by_x);
    for (int pass = 0; pass < 2; pass++) {
        int from = h;
        for (int k = 0; k < n; k++) {
            const float *q = at[pass ? n - 1 - k : k];
            while (h - from >= 2 && (edge[h - 1][0] - edge[h - 2][0]) * (q[1] - edge[h - 2][1]) - (edge[h - 1][1] - edge[h - 2][1]) * (q[0] - edge[h - 2][0]) <= 0) h--;
            memcpy(edge[h++], q, 8);
        }
        h--;
    }
    for (int i = 0; i < h; i++) {               // counter-clockwise, so out is to the right of each edge
        const float *a = edge[i], *b = edge[(i + 1) % h];
        float x = b[1] - a[1], z = a[0] - b[0];
        if (x * x + z * z > 0.01f) turn[t++] = atan2f(z, x);
    }
    for (int i = 0; i < t; i++) {
        float gap = turn[(i + 1) % t] - turn[i];
        while (gap <= 0) gap += 6.2831853f;
        int parts = gap > 3.2f ? 1 : (int)ceilf(gap / ROUND);
        for (int k = 0; k < parts; k++) touch(c, s, p, n, cosf(turn[i] + gap * k / parts), 0, sinf(turn[i] + gap * k / parts));
    }
}

bool gu_collide_add(GuCollide *c, const float (*faces)[4], int count, const float *matrix, GuSolidKind kind, int object)
{
    float f[GU_MAX_FACES][4], p[MAX_POINTS][3];
    bool ok = count >= 4 && count <= GU_MAX_FACES;
    float side[3][3], size = 1;                 // objects can be stretched, so planes do not turn the way points do
    if (matrix) {
        for (int k = 0; k < 3; k++) cross(matrix + 3 * ((k + 1) % 3), matrix + 3 * ((k + 2) % 3), side[k]);
        size = dot(matrix, side[0]);
        if (!(fabsf(size) > 1e-9f)) ok = false;
    }
    for (int i = 0; ok && i < count; i++) {
        memcpy(f[i], faces[i], 16);
        if (matrix) {
            const float *a = faces[i];
            float at[3];                        // a point on the plane
            for (int k = 0; k < 3; k++) {
                f[i][k] = a[0] * side[0][k] + a[1] * side[1][k] + a[2] * side[2][k];
                at[k] = a[3] * (a[0] * matrix[k] + a[1] * matrix[3 + k] + a[2] * matrix[6 + k]) + matrix[9 + k];
            }
            float l = sqrtf(dot(f[i], f[i])) * (size < 0 ? -1 : 1);
            for (int k = 0; k < 3; k++) f[i][k] /= l;
            f[i][3] = dot(f[i], at);
        }
        float l = dot(f[i], f[i]);
        if (!(l > 0.9f && l < 1.1f) || !(fabsf(f[i][3]) < 1e6f)) ok = false;
    }
    int n = ok ? corners(f, count, -1, p, MAX_POINTS) : 0;
    if (n < 4) { c->refused++; return false; }
    if (c->solidCount == c->solidRoom) {
        int r = c->solidRoom ? c->solidRoom * 2 : 256;
        GuSolid *s = realloc(c->solids, (size_t)r * sizeof(GuSolid));
        if (!s) return false;
        c->solids = s; c->solidRoom = r;
    }
    if (!more_planes(c, count)) return false;
    GuSolid *s = &c->solids[c->solidCount];
    memset(s, 0, sizeof(*s));
    s->firstPlane = c->planeCount;
    s->planeCount = s->faceCount = (uint16_t)count;
    s->kind = (uint8_t)kind;
    s->object = object;
    s->thing = -1;
    for (int i = 0; i < count; i++)
        c->planes[c->planeCount++] = (GuPlane){ f[i][0], f[i][1], f[i][2], f[i][3], sqrtf(f[i][0] * f[i][0] + f[i][2] * f[i][2]), 0 };
    for (int k = 0; k < 3; k++) {
        s->min[k] = s->max[k] = p[0][k];
        for (int i = 1; i < n; i++) {
            if (p[i][k] < s->min[k]) s->min[k] = p[i][k];
            if (p[i][k] > s->max[k]) s->max[k] = p[i][k];
        }
    }
    round_off(c, s, p, n);
    if (!c->solidCount || s->min[1] < c->lowest) c->lowest = s->min[1];
    c->solidCount++;
    return true;
}

bool gu_collide_add_box(GuCollide *c, const float *min, const float *max, const float *matrix, int object)
{
    float f[6][4] = { { 0 } };
    for (int k = 0; k < 3; k++) {
        if (!(max[k] >= min[k])) return false;
        float thin = max[k] - min[k] < 0.5f ? 0.25f : 0;        // a flat sheet still needs two sides
        f[2 * k][k] = 1;      f[2 * k][3] = max[k] + thin;
        f[2 * k + 1][k] = -1; f[2 * k + 1][3] = thin - min[k];
    }
    return gu_collide_add(c, f, 6, matrix, GU_SOLID_BOX, object);
}

int gu_collide_add_file(GuCollide *c, const void *data, size_t size, const float *matrix, int object)
{
    In v = { data, (const uint8_t *)data + size, true }, *in = &v;
    int added = 0;
    if (u32(in) != 0x18 || u32(in)) return 0;                   // the first list, balls, is only used for weapons
    for (uint32_t n = u32(in); n && in->ok; n--) { skip_string(in); raw(in, 40); }      // cylinders: the same cars have boxes
    for (uint32_t n = u32(in); n && in->ok; n--) {
        float b[11], low[3], high[3], m[12];
        skip_string(in);
        floats(in, b, 11);                                      // 0, middle, size, turned by
        if (!in->ok) break;
        float x = b[7], y = b[8], z = b[9], w = b[10], l = x * x + y * y + z * z + w * w;
        if (!(l > 0.9f && l < 1.1f)) continue;
        float q[9] = { 1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
                       2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y) };
        for (int i = 0; i < 4; i++) for (int k = 0; k < 3; k++) {
            const float *r = i < 3 ? q + 3 * i : b + 1;
            m[3 * i + k] = r[0] * matrix[k] + r[1] * matrix[3 + k] + r[2] * matrix[6 + k] + (i == 3 ? matrix[9 + k] : 0);
        }
        for (int k = 0; k < 3; k++) { high[k] = fabsf(b[4 + k]) / 2; low[k] = -high[k]; }
        added += gu_collide_add_box(c, low, high, m, object);
    }
    return added;
}

int gu_collide_face(const GuCollide *c, int solid, int face, float (*out)[3], int room)
{
    const GuSolid *s = &c->solids[solid];
    const GuPlane *q = c->planes + s->firstPlane;
    float f[GU_MAX_FACES][4], middle[3] = { 0 }, turn[MAX_POINTS];
    for (int i = 0; i < s->faceCount; i++) memcpy(f[i], &q[i], 16);
    if (room > MAX_POINTS) room = MAX_POINTS;
    int n = corners(f, s->faceCount, face, out, room);
    if (n < 3) return 0;
    for (int i = 0; i < n; i++) for (int k = 0; k < 3; k++) middle[k] += out[i][k] / n;
    const float *u = f[face];
    float a[3] = { out[0][0] - middle[0], out[0][1] - middle[1], out[0][2] - middle[2] };
    float b[3] = { u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0] };
    for (int i = 0; i < n; i++) {
        float v[3] = { out[i][0] - middle[0], out[i][1] - middle[1], out[i][2] - middle[2] };
        turn[i] = atan2f(dot(v, b), dot(v, a));
        for (int k = i; k > 0 && turn[k] < turn[k - 1]; k--) {
            float t = turn[k], p[3];
            turn[k] = turn[k - 1]; turn[k - 1] = t;
            memcpy(p, out[k], 12); memcpy(out[k], out[k - 1], 12); memcpy(out[k - 1], p, 12);
        }
    }
    return n;
}

// ---- moving ----

static void trace(const GuCollide *c, const float *from, const float *move, float radius, float height, bool look, GuHit *hit)
{
    float low[3], high[3];
    const uint8_t who = c->who ? c->who : GU_LETS_PLAYER;
    *hit = (GuHit){ 1, { 0, 1, 0 }, -1, false };
    for (int k = 0; k < 3; k++) {
        low[k]  = from[k] + (move[k] < 0 ? move[k] : 0) - (k == 1 ? 0 : radius) - 1;
        high[k] = from[k] + (move[k] > 0 ? move[k] : 0) + (k == 1 ? height : radius) + 1;
    }
    for (int i = 0; i < c->solidCount; i++) {
        const GuSolid *s = &c->solids[i];
        if (s->off || s->lets & who) continue;
        if (s->min[0] > high[0] || s->max[0] < low[0] || s->min[2] > high[2] || s->max[2] < low[2] || s->min[1] > high[1] || s->max[1] < low[1]) continue;
        if ((s->oneWay && dot(s->way, move) > 0) || (look && s->unseen)) continue;
        const GuPlane *p = c->planes + s->firstPlane, *end = p + s->planeCount, *in = NULL, *near = NULL;
        float enter = -1, leave = 1, most = -1e9f;
        bool outside = false, miss = false;
        for (; p < end; p++) {
            // the plane moved out by the size of the cylinder, so that its foot point can be followed alone
            float a = p->x * from[0] + p->y * from[1] + p->z * from[2] - p->d - radius * p->side + (p->y < 0 ? p->y * height : 0);
            float go = p->x * move[0] + p->y * move[1] + p->z * move[2], b = a + go;
            if (a > most) { most = a; near = p; }
            if (a > 0) outside = true;
            if (a > 0 && (b >= GAP || go >= 0)) { miss = true; break; }
            if (a <= 0 && b <= 0) continue;
            if (go < 0) {
                float t = (a - GAP) / -go;
                if (t < 0) t = 0;
                if (t > enter) { enter = t; in = p; }
            } else {
                float t = -a / go;
                if (t < leave) leave = t;
            }
        }
        if (miss) continue;
        if (!outside) {                         // rounding can put it a hair inside: then it can only go out again
            if (most < -SKIN) hit->inside = true;
            else if (near->x * move[0] + near->y * move[1] + near->z * move[2] < 0) { in = near; enter = 0; leave = 1; }
        }
        if (in && enter < leave && enter < hit->part) {
            hit->part = enter;
            hit->solid = i;
            hit->normal[0] = in->x; hit->normal[1] = in->y; hit->normal[2] = in->z;
        }
    }
}

void gu_collide_trace(const GuCollide *c, const float *from, const float *move, float radius, float height, GuHit *hit) { trace(c, from, move, radius, height, false, hit); }
void gu_collide_look(const GuCollide *c, const float *from, const float *move, float radius, float height, GuHit *hit) { trace(c, from, move, radius, height, true, hit); }

static float trace_to(const GuCollide *c, float *pos, const float *move, float height, GuHit *h)
{
    gu_collide_trace(c, pos, move, GU_TRANE_RADIUS, height, h);
    for (int k = 0; k < 3; k++) pos[k] += move[k] * h->part;
    return h->part;
}

// Goes as far as it can, turning along what it hits. True if something too steep to walk on was in the way.
static bool slide(const GuCollide *c, float *pos, float *speed, float height, float seconds)
{
    float wall[5][3], begin[3];
    int walls = 0;
    bool steep = false;
    memcpy(begin, speed, 12);
    for (int turn = 0; turn < 5 && seconds > 0; turn++) {
        float move[3] = { speed[0] * seconds, speed[1] * seconds, speed[2] * seconds };
        GuHit h;
        if (dot(move, move) < 1e-8f) break;
        seconds *= 1 - trace_to(c, pos, move, height, &h);
        if (h.solid < 0) break;
        if (h.normal[1] < GU_STEEPEST) steep = true;
        memcpy(wall[walls++], h.normal, 12);
        int i, j;
        float now[3];
        for (i = 0; i < walls; i++) {           // along one of them, if that does not go into another
            float into = dot(speed, wall[i]);
            for (int k = 0; k < 3; k++) now[k] = speed[k] - wall[i][k] * into * 1.001f;
            for (j = 0; j < walls; j++) if (j != i && dot(now, wall[j]) < -1e-3f) break;
            if (j == walls && into <= 0) break;
        }
        if (i == walls) {                       // else along the corner of two, else stop
            memset(now, 0, 12);
            if (walls == 2) {
                const float *a = wall[0], *b = wall[1];
                float along[3] = { a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] };
                float l = dot(along, along);
                if (l > 1e-6f) for (int k = 0; k < 3; k++) now[k] = along[k] * dot(along, speed) / l;
            }
        }
        memcpy(speed, now, 12);
        if (dot(speed, begin) <= 0) { memset(speed, 0, 12); break; }        // never back: that would shake in corners
    }
    return steep;
}

static void walk(const GuCollide *c, GuWalker *w, const float *wish, float jump, float t)
{
    float change[2] = { wish[0] - w->speed[0], wish[2] - w->speed[2] }, l = sqrtf(change[0] * change[0] + change[1] * change[1]);
    float most = (w->ground ? 2400.0f : 600.0f) * t, part = l > most ? most / l : 1;     // quick on the ground, slow in the air
    w->speed[0] += change[0] * part;
    w->speed[2] += change[1] * part;
    if (w->ground && jump > 0) { w->speed[1] = jump; w->ground = false; }
    if (w->ground) w->heavy = 0;
    float pull = GU_GRAVITY * (w->heavy > 0 ? w->heavy : 1);

    GuHit h;
    if (!w->ground) {
        w->speed[1] -= pull * t / 2;
        slide(c, w->pos, w->speed, w->height, t);
        w->speed[1] -= pull * t / 2;
        float down[3] = { 0, -0.25f, 0 }, feet[3];
        memcpy(feet, w->pos, 12);
        if (w->speed[1] <= 0 && trace_to(c, feet, down, w->height, &h) < 1 && h.normal[1] >= GU_STEEPEST) { w->ground = true; w->speed[1] = 0; memcpy(w->pos, feet, 12); }
        return;
    }
    // As the game does it: if a wall is in the way, try the same from one step higher, then come down again.
    float from[3], flat[3] = { w->speed[0], 0, w->speed[2] }, high[3], highSpeed[3] = { flat[0], 0, flat[2] };
    memcpy(from, w->pos, 12);
    memcpy(high, w->pos, 12);
    w->speed[1] = 0;
    if (slide(c, w->pos, w->speed, w->height, t)) {
        float up[3] = { 0, GU_STEP, 0 }, down[3] = { 0, 0, 0 };
        trace_to(c, high, up, w->height, &h);
        down[1] = from[1] - high[1] - 0.1f;
        slide(c, high, highSpeed, w->height, t);
        float a = (w->pos[0] - from[0]) * flat[0] + (w->pos[2] - from[2]) * flat[2], b = (high[0] - from[0]) * flat[0] + (high[2] - from[2]) * flat[2];
        if (trace_to(c, high, down, w->height, &h) < 1 && h.normal[1] >= GU_STEEPEST && b > a + 1e-3f) {
            memcpy(w->pos, high, 12);
            memcpy(w->speed, highSpeed, 12);
        }
    }
    float down[3] = { 0, -GU_STEP, 0 }, feet[3];        // stay on the ground going down stairs and slopes
    memcpy(feet, w->pos, 12);
    w->speed[1] = 0;
    if (trace_to(c, feet, down, w->height, &h) < 1 && h.normal[1] >= GU_STEEPEST) memcpy(w->pos, feet, 12);
    else w->ground = false;
}

static void push_out(const GuCollide *c, float *pos, float height)
{
    for (int i = 0; i < c->solidCount; i++) {
        const GuSolid *s = &c->solids[i];
        if (s->min[0] > pos[0] + GU_TRANE_RADIUS || s->max[0] < pos[0] - GU_TRANE_RADIUS || s->min[2] > pos[2] + GU_TRANE_RADIUS || s->max[2] < pos[2] - GU_TRANE_RADIUS
            || s->min[1] > pos[1] + height || s->max[1] < pos[1] || s->oneWay || s->off) continue;
        const GuPlane *p = c->planes + s->firstPlane, *near = p;
        float most = -1e9f;
        for (int k = 0; k < s->planeCount; k++, p++) {
            float a = p->x * pos[0] + p->y * pos[1] + p->z * pos[2] - p->d - GU_TRANE_RADIUS * p->side + (p->y < 0 ? p->y * height : 0);
            if (a > most) { most = a; near = p; }
        }
        if (most > GAP / 4 || most < -SKIN) continue;
        pos[0] += near->x * (GAP - most);
        pos[1] += near->y * (GAP - most);
        pos[2] += near->z * (GAP - most);
    }
}

bool gu_collide_push(const GuCollide *c, int first, int count, float *pos, float height, float deep)
{
    bool clear = true;
    for (int i = first; i < first + count; i++) {
        const GuSolid *s = &c->solids[i];
        if (s->off || s->oneWay || s->lets & (c->who ? c->who : GU_LETS_PLAYER) || s->min[0] > pos[0] + GU_TRANE_RADIUS || s->max[0] < pos[0] - GU_TRANE_RADIUS || s->min[2] > pos[2] + GU_TRANE_RADIUS || s->max[2] < pos[2] - GU_TRANE_RADIUS
            || s->min[1] > pos[1] + height || s->max[1] < pos[1]) continue;
        const GuPlane *p = c->planes + s->firstPlane, *near = p;
        float most = -1e9f;
        for (int k = 0; k < s->planeCount; k++, p++) {
            float a = p->x * pos[0] + p->y * pos[1] + p->z * pos[2] - p->d - GU_TRANE_RADIUS * p->side + (p->y < 0 ? p->y * height : 0);
            if (a > most) { most = a; near = p; }
        }
        if (most > GAP / 4) continue;
        if (most < -deep) { clear = false; continue; }
        float move[3] = { near->x * (GAP - most), near->y * (GAP - most), near->z * (GAP - most) };
        GuHit h;
        gu_collide_trace(c, pos, move, GU_TRANE_RADIUS, height, &h);
        for (int k = 0; k < 3; k++) pos[k] += move[k] * h.part;
        if (h.part < 1) clear = false;
    }
    return clear;
}

void gu_walk(const GuCollide *c, GuWalker *w, const float *wish, float jump, float seconds)
{
    for (int i = 0; i < 12 && seconds > 1e-5f; i++) {
        float t = seconds < 1 / 60.0f ? seconds : 1 / 60.0f;
        walk(c, w, wish, i ? 0 : jump, t);
        push_out(c, w->pos, w->height);
        seconds -= t;
    }
}

bool gu_walk_start(const GuCollide *c, GuWalker *w, const float *pos)
{
    static const float UP[5] = { 0, 10, 20, 40, -20 };
    *w = (GuWalker){ { pos[0], pos[1], pos[2] }, { 0 }, false, GU_TRANE_HEIGHT, 0 };
    for (int pass = 0; pass < 2; pass++, w->height = GU_TRANE_LOW)          // standing if possible
    for (int ring = 0; ring <= 10; ring++)
        for (int u = 0; u < 5; u++)
            for (int k = 0; k < (ring ? 16 : 1); k++) {
                float p[3] = { pos[0] + ring * 8 * cosf(k * 0.3926991f), pos[1] + UP[u], pos[2] + ring * 8 * sinf(k * 0.3926991f) };
                float none[3] = { 0, 0, 0 }, down[3] = { 0, -4000, 0 };
                GuHit h;
                gu_collide_trace(c, p, none, GU_TRANE_RADIUS, w->height, &h);
                if (h.inside) continue;
                gu_collide_trace(c, p, down, GU_TRANE_RADIUS, w->height, &h);
                if (h.solid < 0) continue;
                memcpy(w->pos, p, 12);
                return true;
            }
    return false;
}

bool gu_walk_crouch(const GuCollide *c, GuWalker *w, bool crouch)
{
    if (crouch) w->height = GU_TRANE_LOW;
    else if (w->height < GU_TRANE_HEIGHT) {
        float none[3] = { 0, 0, 0 };
        GuHit h;
        gu_collide_trace(c, w->pos, none, GU_TRANE_RADIUS, GU_TRANE_HEIGHT, &h);
        if (!h.inside) w->height = GU_TRANE_HEIGHT;
    }
    return w->height < GU_TRANE_HEIGHT;
}
