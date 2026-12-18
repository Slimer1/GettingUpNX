#include "gu_path.h"
#include "gu_logic.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>

#define CELL    20.0f
#define NODES   5000
#define SLOTS   16384           // a power of two
#define RADIUS  14.0f
#define STEP    18.0f           // as high as gu_walk goes up
#define DROP    70.0f           // he jumps down that far
#define FALL    260.0f          // and lets himself down that far, if there is no other way
#define HOP     92.0f           // gets up onto things as high as this, or over them
#define LINKS   6               // places that can be reached from one pipe or ladder
#define AROUND  700.0f          // how far out of the straight way is looked

typedef struct { float y, cost, all; int16_t x, z, from, heapAt; uint8_t how; int16_t climb; } Node;        // heapAt: -1 = has been looked at
struct GuPathFinder {
    GuCollide near;             // only the solids around, so that it is quick
    GuCollide here;             // and of those, the ones next to the place that is looked at
    float height;               // of who is going
    Node     *nodes;
    int16_t  *slots, *heap;
    int       count, waiting, best, end;
    float     from[3], to[3], bestAway;
    bool      partly, climbs;
    const GuClimb *climb;
    int       climbCount;
};

GuPathFinder *gu_path_new(void)
{
    GuPathFinder *f = calloc(1, sizeof(*f));
    if (!f) return NULL;
    f->nodes = malloc(NODES * sizeof(Node));
    f->slots = malloc(SLOTS * sizeof(int16_t));
    f->heap = malloc(NODES * sizeof(int16_t));
    if (!f->nodes || !f->slots || !f->heap) { gu_path_free(f); return NULL; }
    return f;
}

void gu_path_free(GuPathFinder *f)
{
    if (!f) return;
    free(f->nodes); free(f->slots); free(f->heap); free(f->near.solids); free(f->here.solids);
    free(f);
}

// One step over the ground. y: of his feet, before and after
static bool step(const GuCollide *c, float height, float x, float *y, float z, float dx, float dz)
{
    float at[3] = { x, *y + STEP, z }, move[3] = { dx, 0, dz }, down[3] = { 0, -STEP - DROP, 0 };
    GuHit h;
    gu_collide_trace(c, at, move, RADIUS, height - STEP, &h);
    if (h.solid >= 0 || h.inside) return false;
    at[0] += dx; at[2] += dz;
    gu_collide_trace(c, at, down, 6, height - STEP, &h);
    if (h.solid < 0 || h.normal[1] < GU_STEEPEST) return false;
    *y = at[1] + down[1] * h.part;
    return true;
}

static bool floor_under(const GuCollide *c, float height, float x, float *y, float z, float most)       // y: from there, and where it is
{
    float at[3] = { x, *y, z }, down[3] = { 0, -most, 0 };
    GuHit h;
    gu_collide_trace(c, at, down, 10, height, &h);
    if (h.solid < 0 || h.inside || h.normal[1] < GU_STEEPEST) return false;
    *y = at[1] + down[1] * h.part + 0.1f;
    return true;
}

static bool walk(const GuCollide *c, float height, const float *from, const float *to, float high)
{
    float l = hypotf(to[0] - from[0], to[2] - from[2]), y = from[1];
    int steps = (int)(l / CELL) + 1;
    float dx = (to[0] - from[0]) / steps, dz = (to[2] - from[2]) / steps;
    for (int i = 0; i < steps; i++) if (!step(c, height, from[0] + dx * i, &y, from[2] + dz * i, dx, dz)) return false;
    return fabsf(y - to[1]) < high;
}

bool gu_path_straight(const GuCollide *c, const float *from, const float *to, float height)
{
    GuCollide own = *c;
    own.who = GU_LETS_PEOPLE;
    return walk(&own, height, from, to, 70);
}

static void look_here(GuPathFinder *f, float x, float y, float z)
{
    const float FAR = 3 * CELL + RADIUS + 4;
    f->here.solidCount = 0;
    for (int i = 0; i < f->near.solidCount; i++) {
        const GuSolid *s = &f->near.solids[i];
        if (s->min[0] > x + FAR || s->max[0] < x - FAR || s->min[2] > z + FAR || s->max[2] < z - FAR || s->min[1] > y + 220 || s->max[1] < y - FALL - 10) continue;
        f->here.solids[f->here.solidCount++] = *s;
    }
}

static void sift(GuPathFinder *f, int i)        // the cheapest to the top
{
    int16_t *h = f->heap;
    for (;;) {
        int up = (i - 1) / 2, down = 2 * i + 1;
        if (i > 0 && f->nodes[h[i]].all < f->nodes[h[up]].all) down = up;
        else {
            if (down + 1 < f->waiting && f->nodes[h[down + 1]].all < f->nodes[h[down]].all) down++;
            if (down >= f->waiting || f->nodes[h[down]].all >= f->nodes[h[i]].all) return;
        }
        int16_t t = h[i];
        h[i] = h[down]; h[down] = t;
        f->nodes[h[i]].heapAt = (int16_t)i;
        f->nodes[h[down]].heapAt = (int16_t)down;
        i = down;
    }
}

static void reach(GuPathFinder *f, int x, int z, float y, float cost, int from, GuWayHow how, int climb)
{
    uint32_t slot = ((uint32_t)x * 73856093u ^ (uint32_t)z * 19349663u) & (SLOTS - 1);
    int n;
    for (; (n = f->slots[slot]) >= 0; slot = (slot + 1) & (SLOTS - 1))
        if (f->nodes[n].x == x && f->nodes[n].z == z && fabsf(f->nodes[n].y - y) < 40) break;
    if (n >= 0 && (f->nodes[n].heapAt < 0 || f->nodes[n].cost <= cost)) return;
    float away = hypotf(f->from[0] + x * CELL - f->to[0], f->from[2] + z * CELL - f->to[2]) + 2 * fmaxf(0, fabsf(y - f->to[1]) - 40);
    if (n < 0) {
        if (f->count == NODES) return;
        n = f->count++;
        f->slots[slot] = (int16_t)n;
        f->nodes[n] = (Node){ .x = (int16_t)x, .z = (int16_t)z, .heapAt = (int16_t)f->waiting };
        f->heap[f->waiting++] = (int16_t)n;
    }
    Node *q = &f->nodes[n];
    q->y = y; q->cost = cost; q->all = cost + away * 1.3f; q->from = (int16_t)from; q->how = (uint8_t)how; q->climb = (int16_t)climb;
    if (away < f->bestAway) { f->bestAway = away; f->best = n; }
    sift(f, q->heapAt);
}

// Out of the way he walks: over something low, or down from an edge
static void hops(GuPathFinder *f, int i, int dx, int dz)
{
    Node q = f->nodes[i];
    float x = f->from[0] + q.x * CELL, z = f->from[2] + q.z * CELL, at[3] = { x, q.y + STEP, z }, move[3] = { dx * CELL, 0, dz * CELL }, height = f->height - STEP;
    GuHit h;
    gu_collide_trace(&f->here, at, move, RADIUS, height, &h);
    if (h.inside) return;
    if (h.solid < 0) {                          // free: it goes down there
        float y = q.y + 2;
        if (floor_under(&f->here, f->height, x + move[0], &y, z + move[2], FALL) && y < q.y - DROP) reach(f, q.x + dx, q.z + dz, y, q.cost + 60 + (q.y - y), i, GU_WAY_HOP, -1);
        return;
    }
    float up[3] = { 0, HOP - STEP + 6, 0 }, over[3] = { dx * CELL * 3, 0, dz * CELL * 3 };
    gu_collide_trace(&f->here, at, up, RADIUS - 2, height, &h);
    at[1] += up[1] * h.part - 1;
    if (at[1] < q.y + STEP + 4) return;
    gu_collide_trace(&f->here, at, over, RADIUS - 2, height, &h);
    for (int n = 2; n <= 3; n++) {
        float y = at[1];
        if (h.part < (float)n / 3 - 0.01f) return;
        if (!floor_under(&f->here, f->height, x + move[0] * n, &y, z + move[2] * n, HOP + DROP)) continue;
        reach(f, q.x + dx * n, q.z + dz * n, y, q.cost + 90 + n * CELL, i, GU_WAY_HOP, -1);
        return;
    }
}

// Up what can be climbed here, or down it
static void climbs(GuPathFinder *f, int i)
{
    Node q = f->nodes[i];
    float x = f->from[0] + q.x * CELL, z = f->from[2] + q.z * CELL;
    for (int n = 0; n < f->climbCount; n++) {
        const GuClimb *k = &f->climb[n];
        float dx = k->top[0] - x, dz = k->top[2] - z, foot = k->top[1] - k->height;
        if (fabsf(dx) > 70 || fabsf(dz) > 70 || k->height < 60) continue;
        int baseX = (int)lroundf((k->top[0] - f->from[0]) / CELL), baseZ = (int)lroundf((k->top[2] - f->from[2]) / CELL);
        if (foot < q.y + 50 && foot > q.y - 60 && hypotf(dx - k->way[0] * 20, dz - k->way[2] * 20) < 24) {      // at its foot
            int found = 0;
            static const float SIDE[5] = { 0, 1, -1, 1, -1 }, AHEAD[5] = { 1, 1, 1, 0, 0 };
            for (int way = 0; way < 5 && found < LINKS; way++) for (int far = 2; far <= 4; far++) {     // over its end, or next to it
                float gx = k->way[0] * AHEAD[way] - k->way[2] * SIDE[way], gz = k->way[2] * AHEAD[way] + k->way[0] * SIDE[way];
                int cx = baseX + (int)lroundf(gx * far), cz = baseZ + (int)lroundf(gz * far);
                float px = f->from[0] + cx * CELL, pz = f->from[2] + cz * CELL, y = k->top[1] + 30;
                if (!floor_under(&f->near, f->height, px, &y, pz, fminf(k->height, 190)) || y < q.y + 40) continue;
                reach(f, cx, cz, y, q.cost + 80 + (y - q.y) * 1.5f, i, GU_WAY_UP, n);
                found++;
                break;
            }
        }
        if (q.y > foot + 60 && q.y < k->top[1] + 40 && hypotf(dx, dz) < 70) {
            for (int far = 1; far <= 2; far++) {
                int cx = baseX - (int)lroundf(k->way[0] * far * 1.2f), cz = baseZ - (int)lroundf(k->way[2] * far * 1.2f);
                float y = foot + 24;
                if (!floor_under(&f->near, f->height, f->from[0] + cx * CELL, &y, f->from[2] + cz * CELL, 100)) continue;
                reach(f, cx, cz, y, q.cost + 80 + (q.y - y) * 1.5f, i, GU_WAY_DOWN, n);
                break;
            }
        }
    }
}

void gu_path_begin(GuPathFinder *f, const GuLevel *l, const float *from, const float *to, float height, bool climbs)
{
    const GuCollide *c = l->collide;
    f->height = height;
    f->climbs = climbs;
    f->climb = l->climbs;
    f->climbCount = l->climbCount;
    float low[2], high[2];
    for (int k = 0; k < 2; k++) { low[k] = fminf(from[2 * k], to[2 * k]) - AROUND; high[k] = fmaxf(from[2 * k], to[2 * k]) + AROUND; }
    int n = 0;
    for (int pass = 0; pass < 2; pass++) {
        n = 0;
        for (int i = 0; i < c->solidCount; i++) {
            const GuSolid *s = &c->solids[i];
            if (s->off || s->lets & GU_LETS_PEOPLE || s->min[0] > high[0] || s->max[0] < low[0] || s->min[2] > high[1] || s->max[2] < low[1]) continue;
            int by = s->thing >= 0 && l->logic && s->thing < l->logic->count ? l->logic->things[s->thing].openedBy : 0;
            if (by && !l->logic->now[by - 1].ghost && !l->logic->now[by - 1].dead) continue;            // a door that opens by itself
            if (pass && n < f->near.solidRoom) f->near.solids[n] = *s;
            n++;
        }
        if (!pass && n > f->near.solidRoom) {
            GuSolid *more = realloc(f->near.solids, (size_t)(n + 64) * sizeof(GuSolid)), *other = more ? realloc(f->here.solids, (size_t)(n + 64) * sizeof(GuSolid)) : NULL;
            if (more) f->near.solids = more;
            if (other) f->here.solids = other;
            if (!other) n = f->near.solidRoom; else { f->near.solids = more; f->near.solidRoom = n + 64; }
        }
    }
    f->near.solidCount = n < f->near.solidRoom ? n : f->near.solidRoom;
    f->near.planes = c->planes;
    f->near.planeCount = c->planeCount;
    f->near.who = GU_LETS_PEOPLE;
    GuSolid *room = f->here.solids;
    f->here = f->near;
    f->here.solids = room;
    memcpy(f->from, from, 12);
    memcpy(f->to, to, 12);
    memset(f->slots, 255, SLOTS * sizeof(int16_t));
    f->count = f->waiting = 0;
    f->end = f->best = -1;
    f->bestAway = 1e9f;
    f->partly = false;
    reach(f, 0, 0, from[1], 0, -1, GU_WAY_WALK, -1);
}

int gu_path_step(GuPathFinder *f, int nodes)
{
    static const int8_t WAYS[8][2] = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } };
    for (; nodes > 0; nodes--) {
        if (!f->waiting || f->count == NODES) {         // as near as he can get
            f->end = f->best;
            f->partly = true;
            return f->end > 0 && f->bestAway < hypotf(f->from[0] - f->to[0], f->from[2] - f->to[2]) - 40 ? 2 : -1;
        }
        int i = f->heap[0];
        Node q = f->nodes[i];
        f->nodes[i].heapAt = -1;
        f->heap[0] = f->heap[--f->waiting];
        if (f->waiting) { f->nodes[f->heap[0]].heapAt = 0; sift(f, 0); }
        float x = f->from[0] + q.x * CELL, z = f->from[2] + q.z * CELL;
        if (hypotf(x - f->to[0], z - f->to[2]) < CELL && fabsf(q.y - f->to[1]) < 45) { f->end = i; return 1; }
        look_here(f, x, q.y, z);
        for (int k = 0; k < 8; k++) {
            float y = q.y;
            if (step(&f->here, f->height, x, &y, z, WAYS[k][0] * CELL, WAYS[k][1] * CELL))
                reach(f, q.x + WAYS[k][0], q.z + WAYS[k][1], y, q.cost + (k < 4 ? CELL : CELL * 1.4142f) + fmaxf(0, q.y - y - STEP), i, GU_WAY_WALK, -1);
            else if (f->climbs && k < 4) hops(f, i, WAYS[k][0], WAYS[k][1]);
        }
        if (f->climbs) climbs(f, i);
    }
    return 0;
}

static void place(const GuPathFinder *f, int n, float *out)
{
    out[0] = f->from[0] + f->nodes[n].x * CELL; out[1] = f->nodes[n].y; out[2] = f->from[2] + f->nodes[n].z * CELL;
}

int gu_path_points(const GuPathFinder *f, GuWay *out)
{
    static int16_t way[NODES];
    int n = 0, count = 0;
    float at[3], to[3];
    for (int i = f->end; i >= 0 && n < NODES; i = f->nodes[i].from) way[n++] = (int16_t)i;       // backwards
    memcpy(at, f->from, 12);
    for (int i = n - 1; i > 0 && count < GU_PATH_POINTS; ) {    // as far as can be walked straight, and then the next one
        int k = i - 1;
        const Node *next = &f->nodes[way[k]];
        if (next->how == GU_WAY_WALK) for (int far = 2; far <= 32 && i - far >= 0; far++) {
            if (f->nodes[way[i - far]].how != GU_WAY_WALK) break;           // up to there, then that
            if (far > 8 && far % 4) continue;
            place(f, way[i - far], to);
            if (walk(&f->near, f->height, at, to, 20)) k = i - far; else if (far > 3) break;
        }
        place(f, way[k], at);
        memcpy(out[count].at, at, 12);
        out[count].how = next->how;
        out[count++].climb = next->climb;
        i = k;
    }
    return count;
}
