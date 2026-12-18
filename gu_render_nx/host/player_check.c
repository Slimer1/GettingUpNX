// Plays Trane at random in every level: player_check <game folder> [part of a level's name [places]]
// places: also prints where he has been, one spot per 64 units
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <windows.h>
#include "../source/gu_level.h"
#include "../source/gu_pak.h"
#include "../source/gu_player.h"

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

static unsigned s_seed;
static int dice(int n) { s_seed = s_seed * 1103515245u + 12345; return (int)((s_seed >> 16) % (unsigned)n); }

int main(int argc, char **argv)
{
    char s[600];
    WIN32_FIND_DATAA d;
    unsigned levels = 0, all[5] = { 0 }, out = 0, deep = 0, noStart = 0;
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
            GuLedges ledges;
            GuMoves moves = { 0 };
            GuMesh *body = NULL;
            for (int i = 0; i < n && !body; i++) if (rec[i].size && strstr(rec[i].name, "\\trane\\trane_act") && strstr(rec[i].name, ".msh")) body = gu_mesh_load(rec[i].data, rec[i].size);
            gu_ledges_find(c, &ledges);
            bool animated = gu_moves_load(&moves, rec, n, body);
            int have = 0;
            for (int i = 0; i < GU_MOVES; i++) have += moves.anim[i].frames > 0;
            GuPlace w = { l, &ledges, &moves };
            static GuPlayer p;
            unsigned did[5] = { 0 }, left = 0, inside = 0;     // begun: hanging, climbing, getting up, leaping; corners
            float far_ = 0, deepest = 0, worstAt[3] = { 0 };
            static uint8_t been[256][64][256];
            memset(been, 0, sizeof(been));
            levels++;
            int begins = 0;
            double worst = 0;
            for (int spot = 0; spot <= l->checkpointCount; spot++)
                for (int round = 0; animated && round < 24; round++) {
                    const float *m = spot ? l->checkpoints[spot - 1] : l->start;
                    if ((!spot && !l->hasStart) || !gu_player_start(&p, &w, m + 9, 0)) { noStart++; break; }
                    begins++;
                    s_seed = (unsigned)(round * 977 + spot * 31 + 5);
                    GuControl in = { 0 };
                    float matrix[12], home[3];
                    memcpy(home, p.body.pos, 12);
                    for (int f = 0; f < 60 * 120; f++) {
                        if (!dice(50)) {
                            float a = dice(628) / 100.0f, s = dice(8) ? 1.0f : 0.0f;
                            in.push[0] = cosf(a) * s; in.push[2] = sinf(a) * s;
                            in.up = dice(4) ? 1.0f : -1.0f;
                        }
                        in.jump = !dice(40); in.drop = !dice(900);
                        if (!dice(120)) { in.crouch = !dice(5); in.fast = !dice(3); }
                        GuDoing was = p.doing;
                        int ledge = p.ledge;
                        double q = now();
                        gu_player_step(&p, &w, &in, (1 + dice(3)) / 60.0f);
                        q = now() - q; if (q > worst) worst = q;
                        if (p.doing != was && p.doing) did[p.doing - 1]++;
                        if (was == GU_HANGING && p.doing == was && ledge != p.ledge) did[4]++;
                        if (!(f % 30)) gu_player_pose(&p, &w, 1 / 60.0f, matrix);
                        for (int k = 0; k < 3; k++) if (!(fabsf(p.body.pos[k]) < 1e6f && fabsf(p.root[k]) < 1e6f)) { printf("BROKEN POSITION\n"); return 1; }
                        if (p.doing == GU_ON_FOOT && !(f % 10)) {
                            float z = depth(c, p.body.pos, GU_TRANE_RADIUS, p.body.height);
                            if (z > deepest) { deepest = z; memcpy(worstAt, p.body.pos, 12); }
                            if (z > 0.6f) inside++;
                        }
                        int x = (int)floorf((p.body.pos[0] - l->start[9]) / 64) + 128, y = (int)floorf((p.body.pos[1] - l->start[10]) / 64) + 32, z = (int)floorf((p.body.pos[2] - l->start[11]) / 64) + 128;
                        if (x >= 0 && x < 256 && y >= 0 && y < 64 && z >= 0 && z < 256) been[x][y][z] |= spot ? 2 : 1;
                        if (p.body.pos[1] < c->lowest - 200) { left++; break; }
                        float gone = hypotf(p.body.pos[0] - home[0], p.body.pos[2] - home[2]);
                        if (gone > far_) far_ = gone;
                    }
                }
            unsigned places = 0;
            for (int x = 0; x < 256; x++) for (int y = 0; y < 64; y++) for (int z = 0; z < 256; z++) if (been[x][y][z]) {
                places++;
                if (argc > 3) printf("at %.0f %.0f %.0f %d\n", l->start[9] + (x - 128) * 64.0f + 32, l->start[10] + (y - 32) * 64.0f, l->start[11] + (z - 128) * 64.0f + 32, been[x][y][z]);
            }
            printf("%-34s %2d animations, %4d ledges, %2d to climb: %4u hung, %4u climbed, %4u got up, %3u ledge to ledge; %u of %d left the level; %4.0f away, %u places; at most %.1f inside (%u) at %.0f %.0f %.0f; step %.2f ms\n", d.cFileName, have, ledges.count, l->climbCount,
                   did[0], did[1], did[2], did[4], left, begins, far_, places, deepest, inside, worstAt[0], worstAt[1], worstAt[2], worst * 1e3);
            for (int i = 0; i < 5; i++) all[i] += did[i];
            out += left;
            if (inside) deep++;
            if (worst > slowest) slowest = worst;
            gu_ledges_free(&ledges);
            gu_moves_free(&moves);
            gu_mesh_free(body);
            gu_level_free(l);
            for (int k = 0; k < n; k++) gu_mesh_free(mesh[k]);
        }
        for (int i = 0; i < segs; i++) free((void *)seg[i].data);
        free(p);
    } while (FindNextFileA(h, &d));
    printf("%u levels: %u hung, %u climbed, %u got up, %u ledge to ledge; %u left a level; %u levels with someone inside a wall; %u starts without a floor; slowest step %.2f ms\n", levels, all[0], all[1], all[2], all[4], out, deep, noStart, slowest * 1e3);
    return 0;
}
