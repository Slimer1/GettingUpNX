// Getting Up's textures: .stx files, and the same records inside pak\*.pak.
//   F:\Slayer\Standard\StdImage*.cpp, F:\Slayer\Engine\ERender\R_D3D\D3D_Texture.cpp
// Layout: 260-byte header ("STX", version 4), 128-byte block ("BIR"), then the mip levels, largest first.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef enum {                  // the Xbox's own numbers
    GU_TEX_BGRA8 = 0,           // stored in the Xbox GPU's swizzled order
    GU_TEX_PALETTE = 1,         // a byte per pixel, each a colour in the palette. Swizzled too
    GU_TEX_DXT1  = 3,
    GU_TEX_DXT5  = 4
} GuTexFormat;

#define GU_TEX_MAX_MIPS 11

typedef struct {
    char        name[33];
    GuTexFormat format;
    uint32_t    width, height;
    uint32_t    artWidth, artHeight;    // size of the picture before it was fitted to a power of two
    int         mips;
    const uint8_t *mip[GU_TEX_MAX_MIPS];    // inside the memory passed to gu_texture_parse
    const uint8_t *palette;                 // 256 x B,G,R,A, only for GU_TEX_PALETTE
    size_t      recordSize;                 // whole record, header included
} GuTexture;

// False unless p starts with a complete, sane texture record.
bool gu_texture_parse(const void *p, size_t size, GuTexture *t);
// Finds the next texture in a pak that is in memory. Start with *at = 0; false when there are no more.
bool gu_texture_next(const void *pak, size_t size, size_t *at, GuTexture *t);

uint32_t gu_texture_mip_size(const GuTexture *t, int mip);      // bytes
// Rearranges a GU_TEX_BGRA8 or GU_TEX_PALETTE level into ordinary rows of B,G,R,A.
void gu_texture_unswizzle(const GuTexture *t, int mip, uint32_t *out);
// Decodes one level of any format to R,G,B,A bytes.
void gu_texture_decode(const GuTexture *t, int mip, uint8_t *rgba);
