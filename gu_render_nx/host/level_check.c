// Loads every level: level_check <game folder>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <windows.h>
#include "../source/gu_level.h"
#include "../source/gu_pak.h"
#include "../source/gu_texture.h"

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
static char seen[8192];

int main(int argc, char **argv)
{
    char s[600];
    WIN32_FIND_DATAA d;
    unsigned levels = 0, bad = 0, objects = 0, noMesh = 0, lit = 0, wrongLight = 0, noPicture = 0, survived = 0, brushes = 0, wrongBrush = 0, skies = 0, textures = 0, noTexture = 0, damaged = 0;
    size_t biggest = 0;
    if (argc < 2) return 2;
    sprintf(s, "%s\\pak\\res_m*.pak", argv[1]);
    HANDLE h = FindFirstFileA(s, &d);
    if (h == INVALID_HANDLE_VALUE) return 2;
    do {
        if (strstr(d.cFileName, "_seg")) continue;
        GuBytes seg[32]; int segs = 0, n = 0;
        size_t size;
        sprintf(s, "%s\\pak\\%s", argv[1], d.cFileName);
        uint8_t *p = load(s, &size);
        for (; segs < 32; segs++) {
            sprintf(s, "%s\\pak\\%.*s_seg%02d.pak", argv[1], (int)strlen(d.cFileName) - 4, d.cFileName, segs);
            if (!(seg[segs].data = load(s, &seg[segs].size))) break;
        }
        const GuPakRecord *slp = NULL, *sfx = NULL;
        for (size_t at = 0; n < 8192 && gu_pak_next(p, size, &at, &rec[n]); n++) {
            size_t l = strlen(rec[n].name);
            if (rec[n].size && l > 4 && !_stricmp(rec[n].name + l - 4, ".slp")) slp = &rec[n];
            if (rec[n].size && strstr(rec[n].name, "_sfx.") && !strstr(rec[n].name, "global_sfx")) sfx = &rec[n];
        }
        for (int i = 0; i < segs; i++) for (size_t at = 0; n < 8192 && gu_pak_segment_next(seg[i].data, seg[i].size, &at, &rec[n]); ) n++;
        GuLevel *l = slp ? gu_level_load(slp->data, slp->size, seg, segs) : NULL;
        if (!l) printf("%-40s %s\n", d.cFileName, slp ? "NOT READ" : "no level"), bad += slp != NULL;
        else {
            GuLevelFog fog = { 0 };
            if (sfx) gu_level_fog(sfx->data, sfx->size, &fog);
            levels++; skies += l->hasSky;
            unsigned miss = 0, hidden = 0, pics = 0; size_t geo = (size_t)l->world->vertexCount * sizeof(GuMeshVertex) + l->world->indexCount * 4, tris = 0;
            memset(mesh, 0, sizeof(mesh)); memset(seen, 0, sizeof(seen));
            for (int t = 0; t < l->world->textureCount; t++) if (!l->world->pictures[t]) { char path[340]; GuTexture x; textures++; gu_pak_texture_path("", l->world->textures[t], path, sizeof(path));
                const GuPakRecord *f = gu_pak_find(rec, n, path); if (!f || !gu_texture_parse(f->data, f->size, &x)) { noTexture++; printf("  no texture %s for the world\n", path); } }
            for (int i = 0; i < l->objectCount; i++) {
                GuLevelObject *o = &l->objects[i];
                if (o->part >= 0) { brushes++; if (!o->hidden && (o->part >= l->world->partCount || l->partUse[o->part] != GU_PART_BRUSH)) wrongBrush++; continue; }
                const GuPakRecord *found = gu_pak_find(rec, n, o->mesh);
                int k = found ? (int)(found - rec) : n;
                objects++; hidden += o->hidden;
                if (k == n) { noMesh++; miss++; printf("  no mesh %s\n", o->mesh); continue; }
                if (!mesh[k]) { mesh[k] = gu_mesh_load(rec[k].data, rec[k].size); if (mesh[k]) geo += (size_t)mesh[k]->vertexCount * sizeof(GuMeshVertex) + mesh[k]->indexCount * 4; }
                if (!mesh[k]) { noMesh++; miss++; printf("  unreadable %s\n", o->mesh); continue; }
                tris += mesh[k]->indexCount / 3;
                if (!seen[k]) { seen[k] = 1; for (int t = 0; t < mesh[k]->textureCount; t++) { char path[340]; GuTexture x; textures++; gu_pak_texture_path(o->mesh, mesh[k]->textures[t], path, sizeof(path));
                    const GuPakRecord *f = gu_pak_find(rec, n, path); if (!f || !gu_texture_parse(f->data, f->size, &x)) { noTexture++; printf("  no texture %s for %s\n", path, o->mesh); } } }
                if (o->light >= 0) {
                    GuLevelLight *q = &l->lights[o->light];
                    lit++;
                    if (!q->colors || q->count != mesh[k]->vertexCount) { wrongLight++; printf("  light %u for %u corners: %s\n", q->count, mesh[k]->vertexCount, o->mesh); }
                    else geo += (size_t)q->count * 4;
                }
            }
            for (int i = 0; i < l->world->textureCount; i++) if (l->world->pictures[i]) pics++;
            for (int i = 0; i < l->world->batchCount; i++) { GuMeshBatch *b = &l->world->batches[i]; int t = b->kind == 10 ? 2 : b->kind == 6 || b->kind == 7 ? 1 : -1;
                if (t >= 0 && (b->texture[t] < 0 || !l->world->pictures[b->texture[t]])) noPicture++; }
            printf("%-36s parts %3d tris %6u objects %4d (%u hidden) tris %7zu lights %4d maps %3u memory %4.1f MB start %d %.0f %.0f %.0f fog %d %.0f-%.0f far %.0f\n", d.cFileName, l->world->partCount, l->world->indexCount / 3, l->objectCount,
                   hidden, tris, l->lightCount, pics, geo / 1048576.0, l->hasStart, l->start[9], l->start[10], l->start[11], fog.on, fog.from, fog.to, l->farClip);
            if (geo > biggest) biggest = geo;
            gu_level_free(l);
            for (int k = 0; k < n; k++) gu_mesh_free(mesh[k]);
            uint8_t *c = malloc(slp->size);     // damaged copies must be refused or read safely, never crash
            for (int z = 0; z < 24; z++) {
                size_t cut = slp->size;
                memcpy(c, slp->data, cut);
                if (z & 1) for (int y = 0; y < 8; y++) c[((size_t)rand() * 32768 + rand()) % cut] = (uint8_t)rand();
                else cut = ((size_t)rand() * 32768 + rand()) % cut;
                uint8_t *tight = malloc(cut + 1); memcpy(tight, c, cut);
                l = gu_level_load(tight, cut, seg, segs);
                damaged++; if (l) { survived++; gu_level_free(l); }
                free(tight);
            }
            free(c);
        }
        for (int i = 0; i < segs; i++) free((void *)seg[i].data);
        free(p);
    } while (FindNextFileA(h, &d));
    printf("%u levels, %u not read; %u skies; %u brushes, %u wrong; %u objects, %u without a mesh, %u lit, %u with the wrong number of colours; %u surfaces without their light map; %u textures, %u missing; %.1f MB at most; %u of %u damaged copies still readable\n",
           levels, bad, skies, brushes, wrongBrush, objects, noMesh, lit, wrongLight, noPicture, textures, noTexture, biggest / 1048576.0, survived, damaged);
    return bad != 0;
}
