// Loads every model in every pak: mesh_check <game folder>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <windows.h>
#include "../source/gu_mesh.h"
#include "../source/gu_pak.h"
#include "../source/gu_texture.h"

int main(int argc, char **argv)
{
    char s[600], path[300];
    unsigned models = 0, bad = 0, notes = 0, tex = 0, missing = 0, badWeight = 0, skinned = 0, outside = 0, unreadable = 0, normals = 0, survived = 0;
    unsigned long long tris = 0, verts = 0;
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
        int n = 0;
        for (size_t at = 0; n < 8192 && gu_pak_next(p, size, &at, &rec[n]); ) n++;
        for (int i = 0; i < n; i++) {
            size_t l = strlen(rec[i].name);
            if (l < 4 || _stricmp(rec[i].name + l - 4, ".msh") || !rec[i].size) continue;
            if (!gu_mesh_is_model(rec[i].data, rec[i].size)) { notes++; continue; }
            models++;
            GuMesh *m = gu_mesh_load(rec[i].data, rec[i].size);
            if (!m) { bad++; printf("  bad: %s in %s\n", rec[i].name, d.cFileName); continue; }
            tris += m->indexCount / 3; verts += m->vertexCount;
            for (int t = 0; t < m->textureCount; t++) {
                tex++;
                gu_pak_texture_path(rec[i].name, m->textures[t], path, sizeof(path));
                int k = 0; GuTexture g;
                while (k < n && (_stricmp(rec[k].name, path) || !rec[k].size)) k++;
                if (k == n) { missing++; printf("  no texture: %s for %s\n", path, rec[i].name); }
                else if (!gu_texture_parse(rec[k].data, rec[k].size, &g)) unreadable++;
            }
            for (int b = 0; b < m->batchCount; b++) {
                GuMeshPart *q = &m->parts[m->batches[b].part];
                for (uint32_t x = 0; x < m->batches[b].indexCount; x++) {
                    GuMeshVertex *v = &m->vertices[m->indices[m->batches[b].firstIndex + x]];
                    for (int c = 0; c < 3; c++) if (v->pos[c] < q->min[c] - 0.6f || v->pos[c] > q->max[c] + 0.6f) { outside++; break; }
                    float a = v->normal[0] / 127.5f - 1, e = v->normal[1] / 127.5f - 1, g = v->normal[2] / 127.5f - 1, len = sqrtf(a * a + e * e + g * g);
                    if (!q->shadowOnly && (len < 0.9f || len > 1.1f)) normals++;
                    int w = v->weight[0] + v->weight[1] + v->weight[2] + v->weight[3];
                    if (w) { skinned++; if (w < 252 || w > 258) badWeight++; for (int c = 0; c < 4; c++) if (v->bone[c] >= m->boneCount) badWeight++; }
                }
            }
            gu_mesh_free(m);
            if (models % 50 == 0) {         // damaged copies must be refused or read safely, never crash
                uint8_t *c = malloc(rec[i].size);
                for (int z = 0; z < 200; z++) {
                    size_t cut = (size_t)rand() * 31 % rec[i].size + 1;
                    memcpy(c, rec[i].data, rec[i].size);
                    if (z & 1) { for (int y = 0; y < 8; y++) c[8 + ((size_t)rand() * 32768 + rand()) % (rec[i].size - 8)] = (uint8_t)rand(); cut = rec[i].size; }
                    GuMesh *t = gu_mesh_load(c, cut);
                    if (t) { survived++; gu_mesh_free(t); }
                }
                free(c);
            }
        }
        free(p);
    } while (FindNextFileA(h, &d));
    printf("%u models, %u bad, %u placement notes; %llu triangles, %llu vertices\n", models, bad, notes, tris, verts);
    printf("%u textures, %u missing, %u unreadable; corners: %u outside their box, %u odd normals, %u skinned, %u bad weights; %u damaged copies still readable\n",
           tex, missing, unreadable, outside, normals, skinned, badWeight, survived);
    return bad != 0;
}
