// Getting Up's drawing layer for the Switch, on deko3d. Stands in for the Xbox's Direct3D 8
// (F:\Slayer\Engine\ERender\R_D3D). So far: textures, blending, depth and one basic shader.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include "gu_texture.h"
#include "gu_anim.h"

#define GU_SCREEN_W 1280
#define GU_SCREEN_H 720

typedef struct { float pos[3]; float uv[2]; uint8_t color[4]; } GuVertex;   // color is R,G,B,A

typedef enum { GU_BLEND_NONE, GU_BLEND_ALPHA, GU_BLEND_ADD } GuBlend;
typedef enum { GU_SAMPLE_CLAMP, GU_SAMPLE_REPEAT, GU_SAMPLE_PIXELS } GuSampling;

// Problems are written to sdmc:/switch/gu_render.log.
bool gu_gpu_init(void);
void gu_gpu_exit(void);

// Copies a texture to the GPU and returns its id, or 0 (plain white) if it did not fit.
// Not between begin and end.
int  gu_gpu_texture(const GuTexture *t);
// Textures come and go together, as levels do: free everything made after the mark.
int  gu_gpu_texture_mark(void);
void gu_gpu_texture_free_to(int mark);
uint32_t gu_gpu_texture_bytes(void);
// A texture for moving pictures, of up to width x height. There can be two at a time. 0 if it did not fit.
int  gu_gpu_video(int width, int height);
// Puts a new picture (rows of R,G,B,A) in its top left corner. Only between begin and the first drawing.
void gu_gpu_video_picture(int texture, const uint8_t *rgba, int width, int height);

void gu_gpu_begin(float r, float g, float b);
void gu_gpu_clear_depth(void);      // what is drawn next covers everything so far
void gu_gpu_end(void);              // shows the frame; waits for the screen

// 16 numbers, column by column. NULL = draw in pixels, 0,0 at the top left.
void gu_gpu_matrix(const float *toScreen);
void gu_gpu_state(GuBlend blend, GuSampling sample, bool depth);
// false: what is drawn next is hidden behind nearer things but does not hide what comes later (particles).
// gu_gpu_state turns writing on again.
void gu_gpu_depth_write(bool on);
// The picture drawn so far, as a texture the size of the screen: heat haze bends it (gu_haze.h). Made by gu_gpu_init;
// gu_gpu_screen_copy fills it, between gu_gpu_begin and gu_gpu_end. 0 = there is none.
int  gu_gpu_screen_texture(void);
void gu_gpu_screen_copy(void);
void gu_gpu_triangles(int texture, const GuVertex *v, int count);

// ---- models ----

typedef struct { uint32_t vertex, color, index; } GuGeometry;      // places in the GPU's geometry memory

// Copies a model's corners and triangles to the GPU. False if they did not fit. Not between begin and end.
bool gu_gpu_geometry(const GuMesh *m, GuGeometry *g);
// Other colours (B,G,R,A) for the same corners: put the result in a copy of the GuGeometry, as color.
bool gu_gpu_colors(const uint8_t *colors, uint32_t count, uint32_t *color);
uint32_t gu_gpu_geometry_bytes(void);
void gu_gpu_geometry_free_all(void);

typedef struct {
    int     texture, second, lightMap;  // 0 = none. How second is used depends on shine, overlay and mirror
    GuBlend blend;              // anything but NONE leaves the depth buffer alone
    float   cutout;             // pixels with less alpha than this are dropped
    float   lit;                // 1 = lit, 0 = always full brightness
    float   glow;               // 1 = full brightness where alpha is high (lit windows)
    float   shine;              // adds second, looked up by which way the surface faces
    float   overlay;            // covers with second, at the corners' second texture position
    float   mirror;             // covers with second, looked up by which way the surface faces
    float   faded;              // 1 = invisible
    float   vertexAlpha;        // 1 = the texture's alpha does not make it see-through
    float   scroll[2];          // added to the texture position
    bool    twoSided;           // also seen from behind
    bool    lightMapUv3;        // the light map uses the third texture position, not the second
} GuSurface;

typedef struct {
    float   baked;              // 1 = the corners' colours are light
    float   ambient[3];         // added to that
    float   lamp;               // a made-up lamp, for what has no baked light
    float   fogColor[3], fogFrom, fogTo, fogAmount;     // amount 0 = no fog
} GuLighting;

// For the meshes drawn next. Every frame starts with the lamp only.
void gu_gpu_mesh_lighting(const GuLighting *l);

// Both are 16 numbers, column by column. toView turns normals.
void gu_gpu_mesh_matrices(const float *toScreen, const float *toView);
// Moves the bones of the meshes drawn next: matrices of 4 rows of 3, as gu_anim_pose makes them.
// NULL = as modelled, which is also how every frame starts.
void gu_gpu_mesh_bones(const float (*m)[12], int count);
void gu_gpu_mesh(const GuGeometry *g, uint32_t firstIndex, uint32_t count, const GuSurface *s);
