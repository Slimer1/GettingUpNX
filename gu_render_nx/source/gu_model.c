#include <stdlib.h>
#include <string.h>
#ifdef _MSC_VER
#define strcasecmp _stricmp
#else
#include <strings.h>
#endif
#include "gu_model.h"

bool gu_texture_cache_start(GuTextureCache *c, const GuPakRecord *records, int count)
{
    c->records = records;
    c->count = count;
    c->loaded = calloc((size_t)count + 1, sizeof(int));
    return c->loaded != NULL;
}

void gu_texture_cache_free(GuTextureCache *c)
{
    free(c->loaded);
    c->loaded = NULL;
}

static int load_texture(const char *path, GuTextureCache *c)
{
    GuTexture t;
    const GuPakRecord *r = gu_pak_find(c->records, c->count, path);
    if (!r) return 0;
    int *id = &c->loaded[r - c->records];
    if (!*id) *id = 1 + (gu_texture_parse(r->data, r->size, &t) ? gu_gpu_texture(&t) : 0);
    return *id - 1;
}

bool gu_model_load_mesh(GuMesh *mesh, const char *name, GuTextureCache *textures, GuModel *out)
{
    memset(out, 0, sizeof(*out));
    GuMesh *m = out->mesh = mesh;
    if (!m || m->boneCount > GU_MAX_BONES || !gu_gpu_geometry(m, &out->geometry)) { gu_model_free(out); return false; }
    out->textures = calloc((size_t)m->textureCount + 1, sizeof(int));
    if (!out->textures) { gu_model_free(out); return false; }
    for (int i = 0; i < m->textureCount; i++) {
        if (m->pictures[i]) {
            GuTexture t;
            out->textures[i] = gu_texture_parse(m->pictures[i], (size_t)-1, &t) ? gu_gpu_texture(&t) : 0;  // checked when the mesh was read
        } else {
            char path[340];
            gu_pak_texture_path(name, m->textures[i], path, sizeof(path));
            out->textures[i] = load_texture(path, textures);
        }
        if (!out->textures[i]) out->missing++;
    }
    GuSurface s;
    for (int i = 0; i < m->batchCount; i++) if (gu_model_surface(out, i, &s)) out->visible = true;
    return true;
}

bool gu_model_load(const GuPakRecord *model, const GuPakRecord *records, int recordCount, GuModel *out)
{
    GuTextureCache c;
    memset(out, 0, sizeof(*out));
    if (!gu_texture_cache_start(&c, records, recordCount)) return false;
    bool ok = gu_model_load_mesh(gu_mesh_load(model->data, model->size), model->name, &c, out);
    gu_texture_cache_free(&c);
    return ok;
}

void gu_model_free(GuModel *m)
{
    gu_mesh_free(m->mesh);
    free(m->textures);
    memset(m, 0, sizeof(*m));
}

bool gu_model_surface(const GuModel *m, int batch, GuSurface *s)
{
    const GuMeshBatch *b = &m->mesh->batches[batch];
    if (!b->indexCount || m->mesh->parts[b->part].shadowOnly) return false;
    #define TEXTURE(i) (b->texture[i] >= 0 ? m->textures[b->texture[i]] : 0)
    memset(s, 0, sizeof(*s));
    s->texture = TEXTURE(0);
    s->lit = 1.0f;
    if (b->flags & GU_BATCH_CUTOUT) s->cutout = 0.5f;
    s->twoSided = (b->flags & GU_BATCH_TWO_SIDED) != 0;
    switch (b->kind) {
    case GU_SURF_ALPHA: case GU_SURF_SHINY_ALPHA: s->blend = GU_BLEND_ALPHA; break;
    case GU_SURF_ADD:         s->blend = GU_BLEND_ADD; break;
    case GU_SURF_UNLIT:       s->lit = 0.0f; break;
    case GU_SURF_UNLIT_ALPHA: s->lit = 0.0f; s->blend = GU_BLEND_ALPHA; break;
    case GU_SURF_UNLIT_ADD:   s->lit = 0.0f; s->blend = GU_BLEND_ADD; break;
    case GU_SURF_NOTHING: case GU_SURF_HEAT_HAZE: return false;     // these bend the picture behind them
    case GU_SURF_GLOW: case GU_SURF_REFLECT: case GU_SURF_OVERLAY: case GU_SURF_MIRROR: case GU_SURF_SHINY: s->vertexAlpha = 1.0f; break;
    default: break;
    }
    if (b->kind == GU_SURF_GLOW) s->glow = 1.0f;
    s->second = TEXTURE(1);
    if (s->second) switch (b->kind) {
    case GU_SURF_REFLECT: case GU_SURF_REFLECT2: case GU_SURF_SHINY: case GU_SURF_SHINY_ALPHA: s->shine = b->strength[1]; break;
    case GU_SURF_MIRROR: s->mirror = b->strength[1]; break;
    case GU_SURF_OVERLAY: case GU_SURF_OVERLAY_LIGHT_MAP: s->overlay = 1.0f; break;
    case GU_SURF_LIGHT_MAP: case GU_SURF_LIGHT_MAP2: s->lightMap = s->second; s->second = 0; break;
    default: s->second = 0; break;
    }
    if (b->kind == GU_SURF_OVERLAY_LIGHT_MAP) { s->lightMap = TEXTURE(2); s->lightMapUv3 = true; }
    #undef TEXTURE
    return true;
}

void gu_model_draw(const GuModel *m)
{
    for (int pass = GU_BLEND_NONE; pass <= GU_BLEND_ADD; pass++)
        for (int i = 0; i < m->mesh->batchCount; i++) {
            const GuMeshBatch *b = &m->mesh->batches[i];
            GuSurface s;
            if (gu_model_surface(m, i, &s) && s.blend == (GuBlend)pass) gu_gpu_mesh(&m->geometry, b->firstIndex, b->indexCount, &s);
        }
}
