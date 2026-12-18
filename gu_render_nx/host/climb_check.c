// Walks Trane into everything that can be climbed, and up it: climb_check <game folder> [part of a level's name]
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


int main(int argc, char **argv)
{
    char s[600];
    WIN32_FIND_DATAA d;
    unsigned levels = 0;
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
        GuLevel *l = slp ? gu_level_load(slp->data, slp->size, seg, segs) : NULL;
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
            GuPlace w = { l, &ledges, &moves };
            static GuPlayer p;
            levels++;
            if (getenv("KEYS")) {       // x y z turn keys: ^ v < > hold the stick (as seen by him at the start), . waits, J jump, U use; each lasts 0.1 s
                float at[4]; char keys[2000] = "";
                sscanf(getenv("KEYS"), "%f %f %f %f %1999s", at, at + 1, at + 2, at + 3, keys);
                printf("start %d\n", gu_player_start(&p, &w, at, at[3]));
                float a_[2] = { -sinf(at[3]), cosf(at[3]) }, r_[2] = { a_[1], -a_[0] };
                GuControl in = { 0 };
                p.turn = at[3];
                for (const char *k = keys; *k; k++) {
                    float f_ = *k == '^' ? 1.0f : *k == 'v' ? -1.0f : 0, s_ = *k == '>' ? 1.0f : *k == '<' ? -1.0f : 0;
                    if (!strchr("JU", *k)) { in.up = f_; in.push[0] = a_[0] * f_ + r_[0] * s_; in.push[2] = a_[1] * f_ + r_[1] * s_; }
                    for (int f = 0; f < 6; f++) { in.jump = !f && *k == 'J'; in.drop = !f && *k == 'U'; gu_player_step(&p, &w, &in, 1 / 60.0f); }
                    printf("%3d %c %-7s %-22s %.0f at %.1f %.1f %.1f model %.1f %.1f %.1f ledge %d turn %.2f\n", (int)(k - keys), *k, (const char *[]){ "foot", "hangs", "climbs", "gets up", "acts", "hugs" }[p.doing], gu_move_name(p.move), p.frame, p.body.pos[0], p.body.pos[1], p.body.pos[2], p.root[0], p.root[1], p.root[2], p.doing == GU_HANGING || p.doing == GU_HUGGING ? p.ledge : -1, p.turn);
                }
            } else
            if (getenv("MOVES")) {      // where his hips, hands and feet are in the animations whose names have this in them
                GuBoneNames names = { 0 };
                for (int i = 0; i < n && !names.count; i++) if (rec[i].size && strstr(rec[i].name, "bonename.txt")) gu_bone_names_load(rec[i].data, rec[i].size, &names);
                for (int i = 0; i < n; i++) {
                    const char *e_ = strrchr(rec[i].name, '\\');
                    GuAnim a_; GuAnimBinding bind;
                    if (!e_ || !rec[i].size || !strstr(e_, getenv("MOVES")) || !strstr(e_, ".bnm")) continue;
                    void *copy = malloc(rec[i].size);
                    memcpy(copy, rec[i].data, rec[i].size);
                    if (gu_anim_parse(copy, rec[i].size, &a_) && gu_anim_bind(&a_, &names, body, &bind)) {
                        printf("%-28s %3d frames", e_ + 1, a_.frames);
                        for (int q = 0; q < 3; q++) {
                            static float out_[GU_MAX_BONES][12];
                            float where[3], low[3] = { 1e9f, 1e9f, 1e9f }, high[3] = { -1e9f, -1e9f, -1e9f };
                            gu_anim_pose(&a_, &bind, body, q * (a_.frames - 1) / 2.0f, out_, where);
                            for (int b = 1; b < body->boneCount; b++) {
                                const float *r = body->bones[b].matrix;
                                float o_[3], at[3];
                                for (int z = 0; z < 3; z++) o_[z] = -(r[9] * r[3 * z] + r[10] * r[3 * z + 1] + r[11] * r[3 * z + 2]);
                                for (int z = 0; z < 3; z++) at[z] = o_[0] * out_[b][z] + o_[1] * out_[b][3 + z] + o_[2] * out_[b][6 + z] + out_[b][9 + z];
                                for (int z = 0; z < 3; z++) { if (at[z] < low[z]) low[z] = at[z]; if (at[z] > high[z]) high[z] = at[z]; }
                            }
                            printf(" | %.0f %.0f %.0f: x %.0f..%.0f y %.0f..%.0f z %.0f..%.0f", where[0], where[1], where[2], low[0], high[0], low[1], high[1], low[2], high[2]);
                        }
                        printf("\n");
                    }
                    free(copy);
                }
                gu_bone_names_free(&names);
            } else
            if (getenv("SURF")) {       // how many faces say what, and how long those edges are
                int count[16] = { 0 };
                for (int i = 0; i < c->solidCount; i++) for (int f = 0; f < c->solids[i].faceCount; f++) for (int b = 0; b < 16; b++) if (c->planes[c->solids[i].firstPlane + f].surface >> b & 1) {
                    const GuPlane *q = &c->planes[c->solids[i].firstPlane + f];
                    float pts[32][3], lo[3] = { 1e9f, 1e9f, 1e9f }, hi[3] = { -1e9f, -1e9f, -1e9f };
                    int n_ = gu_collide_face(c, i, f, pts, 32);
                    count[b]++;
                    for (int z = 0; z < n_; z++) for (int a = 0; a < 3; a++) { if (pts[z][a] < lo[a]) lo[a] = pts[z][a]; if (pts[z][a] > hi[a]) hi[a] = pts[z][a]; }
                    if (atoi(getenv("SURF")) >> b & 1) printf("  %04x normal %.1f %.1f %.1f from %.0f %.0f %.0f to %.0f %.0f %.0f thing %d\n", q->surface, q->x, q->y, q->z, lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], c->solids[i].thing);
                }
                printf("%-30s", d.cFileName);
                for (int b = 0; b < 16; b++) if (count[b]) printf(" %04x:%d", 1 << b, count[b]);
                printf("\n");
            } else if (getenv("LEDGES")) {      // hangs him on every ledge and lets him climb up
                int tried = 0, up = 0, wide = 0, hugs = 0;
                for (int i = 0; i < ledges.count && animated; i++) {
                    const GuLedge *e = &ledges.all[i];
                    float len = hypotf(e->b[0] - e->a[0], e->b[2] - e->a[2]), at[3];
                    if (!(e->surface & GU_CAN_HANG) || len < 24 || e->off) continue;
                    for (int k = 0; k < 3; k++) at[k] = (e->a[k] + e->b[k]) / 2;
                    if (!gu_ledge_free(c, e, at)) continue;
                    { float o_[3] = { at[0] + e->out[0] * 22, at[1] - 80, at[2] + e->out[2] * 22 }, d_[3] = { 0, -400, 0 }; GuHit g; gu_collide_trace(c, o_, d_, 10, 10, &g); if (!g.inside && g.solid >= 0 && g.normal[1] > 0.7f) printf("  HIGH %.0f\n", 80 + 400 * g.part); }
                    memset(&p, 0, sizeof(p));
                    p.doing = GU_HANGING; p.ledge = i; p.along = len / 2; p.glide = -1; p.rate = 1; p.move = GU_MOVE_HANG; p.body.height = GU_TRANE_HEIGHT;
                    GuControl in = { .push = { -e->out[0], 0, -e->out[2] }, .up = 1 };
                    for (int f = 0; f < 300 && (p.doing == GU_HANGING || p.doing == GU_GETTING_UP || (p.doing == GU_HUGGING && p.move != GU_MOVE_HUG)); f++) { in.jump = f == 30; gu_player_step(&p, &w, &in, 1 / 60.0f); }
                    tried++;
                    if (p.doing != GU_HANGING) { up++; continue; }
                    const GuSolid *s_ = &c->solids[e->solid];
                    float back[3] = { -e->out[0] * 60, 0, -e->out[2] * 60 }, above[3] = { at[0], at[1] + 2, at[2] };
                    GuHit hit;
                    gu_collide_trace(c, above, back, 1, 40, &hit);
                    if (hit.part * 60 < 1) continue;        // a wall
                    wide++;
                    unsigned wall = 0;
                    if (hit.solid >= 0) for (int f = 0; f < c->solids[hit.solid].faceCount; f++) { const GuPlane *q = &c->planes[c->solids[hit.solid].firstPlane + f]; if (q->x * hit.normal[0] + q->y * hit.normal[1] + q->z * hit.normal[2] > 0.99f) wall |= q->surface; }
                    if (wall & 0x40) hugs++;
                    printf("  %04x ledge %d at %.0f %.0f %.0f out %.1f %.1f long %.0f; shape %.0f by %.0f by %.0f; free behind its edge %.0f, wall %04x\n", e->surface, i, at[0], at[1], at[2], e->out[0], e->out[2], len, s_->max[0] - s_->min[0], s_->max[1] - s_->min[1], s_->max[2] - s_->min[2], hit.part * 60, wall);
                }
                printf("%-34s %d ledges, up from %d; not from %d, of which %d have a top, %d to hug the wall\n", d.cFileName, tried, up, tried - up, wide, hugs);
            } else
            for (int i = 0; animated && i < l->climbCount; i++) {
                const GuClimb *k = &l->climbs[i];
                static const char *const KIND[] = { "ladder", "pole", "girder", "pipe" }, *const DOING[] = { "foot", "hangs", "climbs", "gets up", "acts", "hugs" };
                float low = k->top[1] - k->height, floor_ = -1e9f;
                int tries = 0, got = 0;
                char why[200] = "";
                static GuPlayer on;
                bool have_ = false;
                for (int a = -60; a <= 60; a += 30) for (int q = 0; q < 2; q++) {       // from the front and the sides, walking, then jumping
                    float s_ = sinf(a * 0.01745f), c_ = cosf(a * 0.01745f), to[2] = { k->way[0] * c_ - k->way[2] * s_, k->way[0] * s_ + k->way[2] * c_ };
                    float from[3] = { k->top[0] - to[0] * 70, low + 30, k->top[2] - to[1] * 70 }, down[3] = { 0, -150, 0 }, none[3] = { 0 };
                    GuHit hit;
                    gu_collide_trace(c, from, none, GU_TRANE_RADIUS, GU_TRANE_HEIGHT, &hit);
                    if (hit.inside) continue;
                    gu_collide_trace(c, from, down, GU_TRANE_RADIUS, GU_TRANE_HEIGHT, &hit);
                    if (hit.solid < 0) continue;
                    from[1] += down[1] * hit.part + 0.05f;
                    if (!gu_player_start(&p, &w, from, 0)) continue;
                    if (from[1] > floor_) floor_ = from[1];
                    GuControl in = { .push = { to[0], 0, to[1] }, .up = 1 };
                    p.turn = atan2f(-to[0], to[1]);
                    tries++;
                    for (int f = 0; f < 120 && p.doing != GU_CLIMBING; f++) { in.jump = q && f == 12; gu_player_step(&p, &w, &in, 1 / 60.0f); if (p.doing == GU_GETTING_UP || p.doing == GU_HANGING) break; }
                    if (p.doing == GU_CLIMBING) { got++; if (!have_ && p.climb == i) { on = p; have_ = true; } }
                    else sprintf(why + strlen(why), strlen(why) < 120 ? " %d%s:%s %.0f away" : "", a, q ? "j" : "", DOING[p.doing], hypotf(p.body.pos[0] - k->top[0], p.body.pos[2] - k->top[2]));
                }
                printf("%-30s %-6s %d at %.0f %.0f %.0f way %.1f %.1f high %.0f, floor %.0f under its end%s: %d of %d%s", d.cFileName, KIND[k->kind], i, k->top[0], k->top[1], k->top[2], k->way[0], k->way[2], k->height, low - floor_, k->off ? " OFF" : "", got, tries, why);
                if (have_) {
                    p = on;
                    GuControl up = { .push = { k->way[0], 0, k->way[2] }, .up = 1 };
                    for (int f = 0; f < 60 * 20 && p.doing == GU_CLIMBING; f++) gu_player_step(&p, &w, &up, 1 / 60.0f);
                    printf("; up: %s", DOING[p.doing]);
                    if (p.doing == GU_CLIMBING) {
                        GuControl in = { .jump = true };
                        float y = p.body.pos[1], x = p.body.pos[0], z = p.body.pos[2], most = y;
                        gu_player_step(&p, &w, &in, 1 / 60.0f);
                        in.jump = false;
                        for (int n = 0; n < 60; n++) { if (n == 20) in.jump = true; gu_player_step(&p, &w, &in, 1 / 60.0f); in.jump = false; if (p.body.pos[1] > most) most = p.body.pos[1]; if (p.doing == GU_HANGING) break; }
                        printf("; jump: %s, %.0f up, %.0f away", DOING[p.doing], most - y, hypotf(p.body.pos[0] - x, p.body.pos[2] - z));
                    }
                }
                printf("\n");
            }
            gu_ledges_free(&ledges);
            gu_moves_free(&moves);
            gu_mesh_free(body);
            gu_level_free(l);
            for (int k = 0; k < n; k++) gu_mesh_free(mesh[k]);
        }
        for (int i = 0; i < segs; i++) free((void *)seg[i].data);
        free(p);
    } while (FindNextFileA(h, &d));
    printf("%u levels\n", levels);
    return 0;
}
