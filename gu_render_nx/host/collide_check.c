// Walks at random through every level: collide_check <game folder> [part of a level's name]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <windows.h>
#include "../source/gu_level.h"
#include "../source/gu_pak.h"

static void *load(const char *path, size_t *size)
{
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;
    fseek(f, 0, SEEK_END); *size = ftell(f); rewind(f);
    void *p = malloc(*size);
    if (fread(p, 1, *size, f) != *size) exit(2);
    fclose(f);
    return p;
}

static GuPakRecord rec[8192];
static GuMesh *mesh[8192];
static double now(void) { LARGE_INTEGER a, f; QueryPerformanceCounter(&a); QueryPerformanceFrequency(&f); return (double)a.QuadPart / f.QuadPart; }

static float depth(const GuCollide *c, const float *p, float radius, float height)     // how far inside the worst shape
{
    float worst = 0;
    for (int i = 0; i < c->solidCount; i++) {
        const GuSolid *s = &c->solids[i];
        if (s->oneWay) continue;
        float least = 1e9f;
        for (int k = 0; k < s->planeCount; k++) {
            const GuPlane *q = &c->planes[s->firstPlane + k];
            float a = q->x * p[0] + q->y * p[1] + q->z * p[2] - q->d - radius * q->side + (q->y < 0 ? q->y * height : 0);
            if (-a < least) least = -a;
        }
        if (least > worst) worst = least;
    }
    return worst;
}

int main(int argc, char **argv)
{
    char s[600];
    WIN32_FIND_DATAA d;
    unsigned levels = 0, solids = 0, refused = 0, stuck = 0, noFloor = 0, fell = 0, walks = 0, oneWay = 0;
    double slowest = 0;
    if (argc < 2) return 2;
    sprintf(s, "%s\\pak\\res_m*.pak", argv[1]);
    HANDLE h = FindFirstFileA(s, &d);
    if (h == INVALID_HANDLE_VALUE) return 2;
    do {
        if (strstr(d.cFileName, "_seg") || (argc > 2 && !strstr(d.cFileName, argv[2]))) continue;
        GuBytes seg[32]; int segs = 0, n = 0;
        size_t size;
        sprintf(s, "%s\\pak\\%s", argv[1], d.cFileName);
        uint8_t *p = load(s, &size);
        for (; segs < 32; segs++) {
            sprintf(s, "%s\\pak\\%.*s_seg%02d.pak", argv[1], (int)strlen(d.cFileName) - 4, d.cFileName, segs);
            if (!(seg[segs].data = load(s, &seg[segs].size))) break;
        }
        const GuPakRecord *slp = NULL;
        for (size_t at = 0; n < 8192 && gu_pak_next(p, size, &at, &rec[n]); n++) {
            size_t l = strlen(rec[n].name);
            if (rec[n].size && l > 4 && !_stricmp(rec[n].name + l - 4, ".slp")) slp = &rec[n];
        }
        for (int i = 0; i < segs; i++) for (size_t at = 0; n < 8192 && gu_pak_segment_next(seg[i].data, seg[i].size, &at, &rec[n]); ) n++;
        double t0 = now();
        GuLevel *l = slp ? gu_level_load(slp->data, slp->size, seg, segs) : NULL;
        double t1 = now();
        if (l) {
            GuCollide *c = l->collide;
            memset(mesh, 0, sizeof(mesh));
            for (int i = 0; i < l->objectCount; i++) {
                GuLevelObject *o = &l->objects[i];
                const GuPakRecord *f = o->part < 0 && o->solid && !o->hidden ? gu_pak_find(rec, n, o->mesh) : NULL;
                if (!f) continue;
                int k = (int)(f - rec);
                if (!mesh[k]) mesh[k] = gu_mesh_load(f->data, f->size);
                if (!mesh[k]) continue;
                sprintf(s, "%.*s.xbl_gin", (int)strlen(o->mesh) - 4, o->mesh);
                const GuPakRecord *g = o->boxed ? NULL : gu_pak_find(rec, n, s);
                gu_level_add_model(l, i, mesh[k]->min, mesh[k]->max, g ? g->data : NULL, g ? g->size : 0);
            }
            unsigned kind[3] = { 0 }, out = 0;
            for (int i = 0; i < c->solidCount; i++) { kind[c->solids[i].kind]++; oneWay += c->solids[i].oneWay; }
            levels++; solids += c->solidCount; refused += c->refused;
            printf("%-34s world %4u brushes %3u boxes %3u refused %d planes %6d  ", d.cFileName, kind[0], kind[1], kind[2], c->refused, c->planeCount);
            if (l->hasStart) {
                GuWalker w = { 0 };
                float still[3] = { 0 }, floor, deepest = 0, longest = 0, jumpHeight = 0;
                float inside = depth(c, l->start + 9, GU_TRANE_RADIUS, GU_TRANE_HEIGHT);
                bool floorless = !gu_walk_start(c, &w, l->start + 9);
                for (int i = 0; i < 60 * 10 && !w.ground; i++) gu_walk(c, &w, still, 0, 1 / 60.0f);
                floor = w.pos[1];
                if (floorless || !w.ground) noFloor++;
                double worst = 0, all = 0; int steps = 0;
                srand(1);
                for (int round = 0; !floorless && round < 40; round++) {
                    GuWalker v = w;
                    float a = 0;
                    bool low = false;
                    walks++;
                    for (int i = 0; i < 60 * 60; i++) {
                        if (!(rand() % 90)) a = rand() * 6.2832f / RAND_MAX;
                        float wish[3] = { 220 * cosf(a), 0, 220 * sinf(a) };
                        double q = now();
                        if (!(i % 120)) low = rand() & 1;
                        gu_walk_crouch(c, &v, low);
                        gu_walk(c, &v, wish, rand() % 60 ? 0 : 200.0f, (1 + rand() % 3) / 60.0f);
                        q = now() - q; all += q; steps++; if (q > worst) worst = q;
                        if (!(i % 20)) { float z = depth(c, v.pos, GU_TRANE_RADIUS, v.height); if (z > deepest) deepest = z; }
                        float gone = hypotf(v.pos[0] - w.pos[0], v.pos[2] - w.pos[2]);
                        if (!(v.pos[1] > c->lowest - 200)) { out++; break; }
                        if (gone > longest) longest = gone;
                    }
                }
                fell += out;
                if (deepest > 0.5f) stuck++;
                if (worst > slowest) slowest = worst;
                printf("start %s%.0f down, inside %.1f; %2u of 40 walks left the level, %5.0f away, at most %.2f inside, step %.0f us (worst %.0f)", w.ground ? "" : "NO FLOOR ", l->start[10] - floor, inside, out, longest, deepest, steps ? all / steps * 1e6 : 0, worst * 1e6);
            } else printf("no start");
            printf(", read in %.0f ms\n", (t1 - t0) * 1e3);
            gu_level_free(l);
            for (int k = 0; k < n; k++) gu_mesh_free(mesh[k]);
        }
        for (int i = 0; i < segs; i++) free((void *)seg[i].data);
        free(p);
    } while (FindNextFileA(h, &d));
    printf("%u levels, %u solid shapes (%u one way), %u refused; %u starts without a floor; %u of %u walks fell out; %u levels with something stuck; slowest step %.2f ms\n", levels, solids, oneWay, refused, noFloor, fell, walks, stuck, slowest * 1e3);
    return 0;
}
