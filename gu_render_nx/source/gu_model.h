// A model ready to draw: its geometry and textures on the GPU.
#pragma once
#include "gu_gpu.h"
#include "gu_pak.h"

typedef struct {
    GuMesh    *mesh;
    GuGeometry geometry;
    int       *textures;        // GPU ids, one per mesh->textures. 0 = missing
    int        missing;         // how many were not in the pak
    bool       visible;         // false if every surface is a kind that is not drawn yet
} GuModel;

// Remembers which textures are on the GPU already, so that models can share them.
// After gu_gpu_texture_free_to, start a new one.
typedef struct {
    const GuPakRecord *records;
    int                count;
    int               *loaded;      // GPU id + 1 per record, 0 = not yet
} GuTextureCache;

bool gu_texture_cache_start(GuTextureCache *c, const GuPakRecord *records, int count);
void gu_texture_cache_free(GuTextureCache *c);

// model is the pak's record for the .msh; its textures are looked up in all records of the same pak.
// Not between gu_gpu_begin and gu_gpu_end. Free the textures with gu_gpu_texture_free_to.
bool gu_model_load(const GuPakRecord *model, const GuPakRecord *records, int recordCount, GuModel *out);
// The same for a mesh in memory, which the model then owns. name is its path: texture names start from its folder.
bool gu_model_load_mesh(GuMesh *mesh, const char *name, GuTextureCache *textures, GuModel *out);
void gu_model_free(GuModel *m);

// How one of mesh->batches looks. False: not drawn (shadow shapes, and kinds that are still to do).
bool gu_model_surface(const GuModel *m, int batch, GuSurface *s);
// Solid surfaces first, then see-through ones. Set gu_gpu_mesh_matrices before.
void gu_model_draw(const GuModel *m);
