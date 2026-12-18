// Getting Up's models (.msh, found inside the paks).
//   F:\Slayer\Engine\EMesh\EMClasses.cpp, MeshRenderData_PCXbox.cpp
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

// One layout for every model. The game has six, with different parts left out.
typedef struct {
    float   pos[3];
    uint8_t normal[4];          // 0..255 means -1..1
    float   uv[2], uv2[2], uv3[2];  // one per texture; not every surface has all three
    uint8_t color[4];           // B,G,R,A. In levels this is the baked light
    uint8_t weight[4];          // add up to 255, or all 0 when the model has no skeleton
    uint8_t bone[4];            // numbers into GuMesh.bones
} GuMeshVertex;

typedef enum {                  // the game's own numbers; names from what uses them
    GU_SURF_SOLID = 0, GU_SURF_ALPHA = 1, GU_SURF_ADD = 2, GU_SURF_REFLECT = 3, GU_SURF_OVERLAY = 4,
    GU_SURF_MIRROR = 5, GU_SURF_LIGHT_MAP = 6, GU_SURF_LIGHT_MAP2 = 7, GU_SURF_OVERLAY_LIGHT_MAP = 10,
    GU_SURF_GLOW = 11, GU_SURF_SHINY = 12, GU_SURF_UNLIT = 13, GU_SURF_UNLIT_ALPHA = 14, GU_SURF_UNLIT_ADD = 15,
    GU_SURF_REFLECT2 = 16, GU_SURF_SHINY_ALPHA = 17, GU_SURF_NOTHING = 19, GU_SURF_HEAT_HAZE = 20
} GuSurfaceKind;

#define GU_BATCH_TWO_SIDED 0x20
#define GU_BATCH_CUTOUT 0x1000  // flag: leaves, fences: pixels are either there or not

typedef struct {                // triangles that share a surface
    int      part;
    int      kind;              // GuSurfaceKind
    uint32_t flags;
    int      texture[3];        // numbers into GuMesh.textures, -1 = none
    float    strength[3];       // of each texture, 0..1
    uint32_t firstIndex, indexCount;
} GuMeshBatch;

typedef struct {
    char  name[33];
    int   object;               // models made of separate pieces (breakables) have several objects
    bool  shadowOnly;           // a simple shape used for casting shadows, not drawn
    float min[3], max[3];
} GuMeshPart;

typedef struct {
    char  name[33];
    int   parent;               // -1 = none
    float matrix[12];           // rows: right, up, forward, position
} GuMeshBone;

typedef struct {
    uint32_t      version;
    int           objectCount, partCount, batchCount, boneCount, textureCount;
    GuMeshPart   *parts;
    GuMeshBatch  *batches;
    GuMeshBone   *bones;        // of the first object
    const uint8_t **pictures;   // one per texture: a level's built-in light map (see gu_level.h), NULL = a file name
    char        (*textures)[128];
    uint32_t      vertexCount, indexCount;
    GuMeshVertex *vertices;
    uint32_t     *indices;      // plain triangles
    float         min[3], max[3];   // around everything that is drawn
} GuMesh;

// True if data starts like a model. (Some .msh records hold only placement notes.)
bool gu_mesh_is_model(const void *data, size_t size);
// NULL if the data is damaged. The result does not point into data.
GuMesh *gu_mesh_load(const void *data, size_t size);
void    gu_mesh_free(GuMesh *m);
