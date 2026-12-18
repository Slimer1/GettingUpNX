// Reads every animation in every pak and poses every skeleton with it: anim_check <game folder>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <windows.h>
#include "../source/gu_anim.h"
#include "../source/gu_pak.h"

static float reach(const GuMesh *m, float (*pose)[12], float *bend)   // how far the furthest bone is from the first
{
    float far2 = 0, first[3] = { 0 };
    for (int i = 0; i < m->boneCount; i++) {
        const float *b = m->bones[i].matrix, *p = pose[i];
        float rest[3], at[3], d = 0;
        for (int k = 0; k < 3; k++) rest[k] = -(b[9] * b[3 * k] + b[10] * b[3 * k + 1] + b[11] * b[3 * k + 2]);
        for (int k = 0; k < 3; k++) at[k] = rest[0] * p[k] + rest[1] * p[3 + k] + rest[2] * p[6 + k] + p[9 + k];
        if (!i) memcpy(first, at, 12);
        for (int k = 0; k < 3; k++) d += (at[k] - first[k]) * (at[k] - first[k]);
        if (!(d < 1e12f)) return 1e9f;
        if (d > far2) far2 = d;
        for (int r = 0; r < 3; r++) {               // rows must stay one long
            float l = p[3 * r] * p[3 * r] + p[3 * r + 1] * p[3 * r + 1] + p[3 * r + 2] * p[3 * r + 2];
            if (fabsf(l - 1) > *bend) *bend = fabsf(l - 1);
        }
    }
    return sqrtf(far2);
}

int main(int argc, char **argv)
{
    char s[600];
    unsigned anims = 0, bad = 0, nameless = 0, bound = 0, poses = 0, wild = 0, survived = 0, skeletons = 0, unused = 0;
    float bend = 0, worst = 0;
    static float pose[GU_MAX_BONES][12];
    GuPakRecord *rec = malloc(sizeof(GuPakRecord) * 8192);
    WIN32_FIND_DATAA d;
    if (argc < 2) return 2;
    sprintf(s, "%s\\pak\\*.pak", argv[1]);
    HANDLE h = FindFirstFileA(s, &d);
    if (h == INVALID_HANDLE_VALUE) return 2;
    do {
        if (strstr(d.cFileName, "_seg")) continue;
        sprintf(s, "%s\\pak\\%s", argv[1], d.cFileName);
        FILE *f = fopen(s, "rb");
        fseek(f, 0, SEEK_END); size_t size = ftell(f); rewind(f);
        uint8_t *p = malloc(size);
        if (fread(p, 1, size, f) != size) return 2;
        fclose(f);
        int n = 0, meshes = 0;
        GuBoneNames names = { 0 };
        GuMesh *mesh[200];
        for (size_t at = 0; n < 8192 && gu_pak_next(p, size, &at, &rec[n]); ) n++;
        for (int i = 0; i < n; i++) {
            if (!_stricmp(rec[i].name, "gameinfo\\bonename.txt") && rec[i].size) gu_bone_names_load(rec[i].data, rec[i].size, &names);
            if (!rec[i].animation && gu_mesh_is_model(rec[i].data, rec[i].size) && meshes < 200) {
                GuMesh *m = gu_mesh_load(rec[i].data, rec[i].size);
                if (m && m->boneCount > 1) { mesh[meshes++] = m; skeletons++; } else gu_mesh_free(m);
            }
        }
        for (int i = 0; i < n; i++) {
            GuAnim a;
            size_t l = strlen(rec[i].name);
            if (l < 4 || _stricmp(rec[i].name + l - 4, ".bnm")) continue;
            anims++;
            if (!rec[i].animation || !gu_anim_parse(rec[i].data, rec[i].size, &a)) { bad++; printf("  bad: %s in %s\n", rec[i].name, d.cFileName); continue; }
            for (int t = 0; t < a.tracks; t++) if (gu_anim_track_bone(&a, t) >= names.count) nameless++;
            int used = 0;
            for (int k = 0; k < meshes; k++) {
                GuAnimBinding b;
                if (!gu_anim_bind(&a, &names, mesh[k], &b) || b.matched * 10 < (a.tracks - 1) * 8) continue;
                used = 1; bound++;
                for (int q = 0; q < 3; q++) {
                    gu_anim_pose(&a, &b, mesh[k], (a.frames - 1) * q / 2.0f, pose, NULL);
                    float span = reach(mesh[k], pose, &bend), size2 = 0;
                    for (int c = 0; c < 3; c++) size2 += (mesh[k]->max[c] - mesh[k]->min[c]) * (mesh[k]->max[c] - mesh[k]->min[c]);
                    span /= sqrtf(size2);
                    poses++;
                    if (span > worst) { worst = span; printf("  furthest so far: %.2f x the model's size, %s on model %d of %s\n", span, rec[i].name, k, d.cFileName); }
                    if (span > 1.5f) wild++;
                }
            }
            if (!used) unused++;
            if (anims % 20 == 0) {          // damaged copies must be refused or read safely, never crash
                uint8_t *c = malloc(rec[i].size);
                for (int round = 0; round < 8; round++) {
                    memcpy(c, rec[i].data, rec[i].size);
                    for (int z = 0; z < 12; z++) c[4 + rand() % (z & 1 ? rec[i].size - 4 : 400 < rec[i].size ? 396 : rec[i].size - 4)] = (uint8_t)rand();
                    GuAnim x; GuAnimKey key;
                    if (gu_anim_parse(c, round & 1 ? rec[i].size : rec[i].size / 2, &x)) {
                        survived++;
                        for (int t = 0; t < x.tracks; t++) gu_anim_sample(&x, t, x.frames / 2.0f, &key);
                    }
                }
                free(c);
            }
        }
        for (int k = 0; k < meshes; k++) gu_mesh_free(mesh[k]);
        gu_bone_names_free(&names);
        free(p);
    } while (FindNextFileA(h, &d));
    printf("%u animations, %u bad, %u tracks without a bone name\n%u skeletons, %u animation-model pairs, %u animations fit no model in their pak\n", anims, bad, nameless, skeletons, bound, unused);
    printf("%u poses, %u stretched, furthest bone %.2f x the model's size, row length off by at most %.5f\n%u damaged copies still readable\n", poses, wild, worst, bend, survived);
    return bad != 0;
}
