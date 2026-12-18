#include <switch.h>
#include <deko3d.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_gpu.h"
#include "gu_vsh_dksh.h"
#include "gu_fsh_dksh.h"
#include "mesh_vsh_dksh.h"
#include "mesh_fsh_dksh.h"

#define FRAMES       2
#define MAX_TEXTURES 4096
#define SAMPLERS     3
#define MAX_DRAWS    8000
#define CODE_SIZE    0x10000
#define CMD_SIZE     0x400000       // per frame
#define VTX_SIZE     0x400000       // per frame
#define STAGING_SIZE 0x1000000
#define TEXTURE_SIZE 0x6000000      // 96 MB at most, taken in pages as needed
#define PAGE_SIZE    0x800000
#define MAX_PAGES    16
#define UBO_SIZE     0x100
#define GEO_SIZE     0x2000000      // 32 MB: corners from the bottom, triangles from the top

static DkDevice    s_dev;
static DkQueue     s_queue;
static DkSwapchain s_swap;
static DkMemBlock  s_fbMem, s_codeMem, s_cmdMem, s_vtxMem, s_dataMem, s_stagingMem, s_geoMem;
static DkImage     s_fb[FRAMES], s_depth;
static DkShader    s_vsh, s_fsh, s_meshVsh, s_meshFsh;
static DkCmdBuf    s_cmd, s_upload;
static DkFence     s_fence[FRAMES];
static int         s_frame, s_slot;
static bool        s_dirty;         // new texture descriptors since the last frame
typedef struct { DkMemBlock mem; DkImage image; uint32_t width, height; int texture; } Video;
static Video       s_video[2];         // mem NULL = free
static DkImage     s_screen;           // a copy of the picture, for heat haze
static int         s_screenTex;

typedef struct { int page; uint32_t end; } Tex;
static Tex s_tex[MAX_TEXTURES];
static int s_texCount;
static struct { DkMemBlock mem; uint32_t size, used; } s_page[MAX_PAGES];
static int  s_pages;
static void free_pages(int keep);

#define BONES_SIZE   (GU_MAX_BONES * 48)
_Static_assert(BONES_SIZE % DK_UNIFORM_BUF_ALIGNMENT == 0, "uniform buffers start on this boundary");
static uint32_t s_vtxAt, s_boneAt, s_draws, s_geoBytes, s_geoIndices;
enum { PIPE_FLAT, PIPE_MESH };
enum { DEPTH_OFF, DEPTH_ON, DEPTH_TEST_ONLY };
static float s_transform[44], s_surface[12];
static struct { int pipe, texture, second, lightMap, blend, sample, depth, cull; uint32_t vertex, color; } s_want, s_have;

// s_dataMem: image descriptors, sampler descriptors, three uniform buffers, then the upload's commands
#define DATA_SAMPLERS (MAX_TEXTURES * sizeof(DkImageDescriptor))
#define DATA_UBO      ((DATA_SAMPLERS + SAMPLERS * sizeof(DkSamplerDescriptor) + 0xff) & ~0xffu)
#define DATA_MESH_UBO (DATA_UBO + UBO_SIZE)
#define DATA_SURF_UBO (DATA_UBO + 2 * UBO_SIZE)
#define DATA_UPLOAD   ((DATA_UBO + 3 * UBO_SIZE + 0xfff) & ~0xfffu)
#define UPLOAD_SIZE   0x10000

static uint32_t align_up(uint32_t v, uint32_t a) { return (v + a - 1) & ~(a - 1); }

static void on_debug(void *user, const char *context, DkResult result, const char *message)
{
    (void)user;
    FILE *f = fopen("sdmc:/switch/gu_render.log", "a");
    if (f) { fprintf(f, "deko3d %d in %s: %s\n", result, context, message ? message : ""); fclose(f); }
    if (result != DkResult_Success) diagAbortWithResult(MAKERESULT(Module_Libnx, LibnxError_ShouldNotHappen));
}

static DkMemBlock make_block(uint32_t size, uint32_t flags)
{
    DkMemBlockMaker m;
    dkMemBlockMakerDefaults(&m, s_dev, align_up(size, DK_MEMBLOCK_ALIGNMENT));
    m.flags = flags;
    return dkMemBlockCreate(&m);
}

static uint32_t load_shader(DkShader *s, const void *data, uint32_t size, uint32_t at)
{
    memcpy((uint8_t *)dkMemBlockGetCpuAddr(s_codeMem) + at, data, size);
    DkShaderMaker m;
    dkShaderMakerDefaults(&m, s_codeMem, at);
    dkShaderInitialize(s, &m);
    return align_up(at + size, DK_SHADER_CODE_ALIGNMENT);
}

static void make_targets(void)
{
    DkImageLayoutMaker m;
    DkImageLayout color, depth;
    dkImageLayoutMakerDefaults(&m, s_dev);
    m.flags = DkImageFlags_UsageRender | DkImageFlags_UsagePresent | DkImageFlags_Usage2DEngine;     // 2D engine: copied for heat haze
    m.format = DkImageFormat_RGBA8_Unorm;
    m.dimensions[0] = GU_SCREEN_W;
    m.dimensions[1] = GU_SCREEN_H;
    dkImageLayoutInitialize(&color, &m);
    m.flags = DkImageFlags_UsageRender | DkImageFlags_HwCompression;
    m.format = DkImageFormat_Z24S8;
    dkImageLayoutInitialize(&depth, &m);

    uint32_t ca = dkImageLayoutGetAlignment(&color), da = dkImageLayoutGetAlignment(&depth);
    uint32_t cs = align_up((uint32_t)dkImageLayoutGetSize(&color), ca), at = align_up(cs * FRAMES, da);
    s_fbMem = make_block(at + (uint32_t)dkImageLayoutGetSize(&depth), DkMemBlockFlags_GpuCached | DkMemBlockFlags_Image);
    DkImage const *list[FRAMES];
    for (int i = 0; i < FRAMES; i++) {
        dkImageInitialize(&s_fb[i], &color, s_fbMem, cs * i);
        list[i] = &s_fb[i];
    }
    dkImageInitialize(&s_depth, &depth, s_fbMem, at);
    DkSwapchainMaker sm;
    dkSwapchainMakerDefaults(&sm, s_dev, nwindowGetDefault(), list, FRAMES);
    s_swap = dkSwapchainCreate(&sm);
}

static void make_samplers(void)
{
    DkSamplerDescriptor *d = (DkSamplerDescriptor *)((uint8_t *)dkMemBlockGetCpuAddr(s_dataMem) + DATA_SAMPLERS);
    for (int i = 0; i < SAMPLERS; i++) {
        DkSampler s;
        dkSamplerDefaults(&s);
        s.minFilter = s.magFilter = i == GU_SAMPLE_PIXELS ? DkFilter_Nearest : DkFilter_Linear;
        s.mipFilter = i == GU_SAMPLE_PIXELS ? DkMipFilter_None : DkMipFilter_Linear;
        for (int k = 0; k < 3; k++) s.wrapMode[k] = i == GU_SAMPLE_REPEAT ? DkWrapMode_Repeat : DkWrapMode_ClampToEdge;
        if (i == GU_SAMPLE_REPEAT) s.maxAnisotropy = 4.0f;      // streets seen at a low angle
        dkSamplerDescriptorInitialize(&d[i], &s);
    }
}

static bool texture_room(uint32_t size, uint32_t align, uint32_t *at);

bool gu_gpu_init(void)
{
    remove("sdmc:/switch/gu_render.log");
    DkDeviceMaker dm;
    dkDeviceMakerDefaults(&dm);
    dm.cbDebug = on_debug;
    s_dev = dkDeviceCreate(&dm);
    if (!s_dev) return false;

    const uint32_t shared = DkMemBlockFlags_CpuUncached | DkMemBlockFlags_GpuCached;
    s_codeMem    = make_block(CODE_SIZE, shared | DkMemBlockFlags_Code);
    s_cmdMem     = make_block(CMD_SIZE * FRAMES, shared);
    s_vtxMem     = make_block(VTX_SIZE * FRAMES, shared);
    s_dataMem    = make_block(DATA_UPLOAD + UPLOAD_SIZE, shared);
    s_stagingMem = make_block(STAGING_SIZE, shared);
    s_geoMem     = make_block(GEO_SIZE, shared);
    if (!s_geoMem || !s_codeMem || !s_cmdMem || !s_vtxMem || !s_dataMem || !s_stagingMem) return false;

    uint32_t at = load_shader(&s_vsh, gu_vsh_dksh, gu_vsh_dksh_size, 0);
    at = load_shader(&s_fsh, gu_fsh_dksh, gu_fsh_dksh_size, at);
    at = load_shader(&s_meshVsh, mesh_vsh_dksh, mesh_vsh_dksh_size, at);
    load_shader(&s_meshFsh, mesh_fsh_dksh, mesh_fsh_dksh_size, at);

    DkCmdBufMaker cm;
    dkCmdBufMakerDefaults(&cm, s_dev);
    s_cmd = dkCmdBufCreate(&cm);
    s_upload = dkCmdBufCreate(&cm);
    DkQueueMaker qm;
    dkQueueMakerDefaults(&qm, s_dev);
    qm.flags = DkQueueFlags_Graphics;
    s_queue = dkQueueCreate(&qm);

    make_targets();
    make_samplers();
    memset(s_fence, 0, sizeof(s_fence));
    s_frame = 0;
    s_texCount = 0;
    s_geoBytes = s_geoIndices = 0;

    // Texture 0: plain white, for drawing without a picture
    static const uint32_t white[16] = { ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u, ~0u };
    GuTexture t = { .format = GU_TEX_BGRA8, .width = 4, .height = 4, .mips = 1, .mip = { (const uint8_t *)white } };
    gu_gpu_texture(&t);
    // The screen's copy: kept for good, like white
    DkImageLayoutMaker m;
    DkImageLayout layout;
    dkImageLayoutMakerDefaults(&m, s_dev);
    m.flags = DkImageFlags_Usage2DEngine;
    m.format = DkImageFormat_RGBA8_Unorm;
    m.dimensions[0] = GU_SCREEN_W;
    m.dimensions[1] = GU_SCREEN_H;
    dkImageLayoutInitialize(&layout, &m);
    uint32_t bytes = (uint32_t)dkImageLayoutGetSize(&layout), sat;
    if (s_texCount < MAX_TEXTURES && texture_room(bytes, dkImageLayoutGetAlignment(&layout), &sat)) {
        dkImageInitialize(&s_screen, &layout, s_page[s_pages - 1].mem, sat);
        DkImageView view;
        dkImageViewDefaults(&view, &s_screen);
        DkImageDescriptor d;
        dkImageDescriptorInitialize(&d, &view, false, false);
        memcpy((DkImageDescriptor *)dkMemBlockGetCpuAddr(s_dataMem) + s_texCount, &d, sizeof(d));
        s_dirty = true;
        s_page[s_pages - 1].used = sat + bytes;
        s_tex[s_texCount] = (Tex){ s_pages - 1, sat + bytes };
        s_screenTex = s_texCount++;
    }
    return true;
}

int gu_gpu_screen_texture(void) { return s_screenTex; }

void gu_gpu_screen_copy(void)
{
    if (!s_screenTex) return;
    DkImageView from, to;
    dkImageViewDefaults(&from, &s_fb[s_slot]);
    dkImageViewDefaults(&to, &s_screen);
    DkImageRect all = { 0, 0, 0, GU_SCREEN_W, GU_SCREEN_H, 1 };
    dkCmdBufBarrier(s_cmd, DkBarrier_Fragments, 0);
    dkCmdBufBlitImage(s_cmd, &from, &all, &to, &all, 0, 0);
    dkCmdBufBarrier(s_cmd, DkBarrier_Full, DkInvalidateFlags_Image | DkInvalidateFlags_L2Cache);
}

void gu_gpu_exit(void)
{
    if (!s_dev) return;
    if (s_queue) {
        dkQueueWaitIdle(s_queue);
        dkQueueDestroy(s_queue);
        dkCmdBufDestroy(s_upload);
        dkCmdBufDestroy(s_cmd);
        dkSwapchainDestroy(s_swap);
    }
    free_pages(0);
    s_texCount = 0;
    for (int i = 0; i < 2; i++) { if (s_video[i].mem) dkMemBlockDestroy(s_video[i].mem); s_video[i].mem = NULL; }
    DkMemBlock all[] = { s_geoMem, s_stagingMem, s_dataMem, s_vtxMem, s_cmdMem, s_codeMem, s_fbMem };
    for (unsigned i = 0; i < sizeof(all) / sizeof(all[0]); i++) if (all[i]) dkMemBlockDestroy(all[i]);
    dkDeviceDestroy(s_dev);
    s_dev = NULL;
}

// ---- textures ----

static uint32_t page_bytes(void)
{
    uint32_t n = 0;
    for (int i = 0; i < s_pages; i++) n += s_page[i].size;
    return n;
}

// Finds room for a picture, taking more memory from the system if needed.
static bool texture_room(uint32_t size, uint32_t align, uint32_t *at)
{
    if (s_pages) {
        *at = align_up(s_page[s_pages - 1].used, align);
        if ((uint64_t)*at + size <= s_page[s_pages - 1].size) return true;
    }
    uint32_t want = align_up(size > PAGE_SIZE ? size : PAGE_SIZE, DK_MEMBLOCK_ALIGNMENT);
    if (s_pages == MAX_PAGES || want > TEXTURE_SIZE || page_bytes() > TEXTURE_SIZE - want) return false;
    DkMemBlock mem = make_block(want, DkMemBlockFlags_CpuUncached | DkMemBlockFlags_GpuCached | DkMemBlockFlags_Image);
    if (!mem) return false;
    s_page[s_pages].mem = mem;
    s_page[s_pages].size = want;
    s_page[s_pages++].used = 0;
    *at = 0;
    return true;
}

// Puts one level of a picture of 8 rows or fewer where the GPU reads it: in squares of 64 bytes by 8 rows, side by side.
// Returns the memory used.
static uint32_t tile_low(uint8_t *to, const uint8_t *from, uint32_t rowBytes, uint32_t rows)
{
    for (uint32_t y = 0; y < rows; y++)
        for (uint32_t x = 0; x < rowBytes; x += 4)
            memcpy(to + x / 64 * 512 + x % 64 / 32 * 256 + y / 2 * 64 + x % 32 / 16 * 32 + y % 2 * 16 + x % 16, from + y * rowBytes + x, 4);
    return (rowBytes + 63) / 64 * 512;
}

static void free_pages(int keep)
{
    while (s_pages > keep) dkMemBlockDestroy(s_page[--s_pages].mem);
}

int gu_gpu_texture(const GuTexture *t)
{
    if (s_texCount == MAX_TEXTURES) return 0;
    // Compressed levels under 4 pixels would need partial blocks; nothing visible uses them
    int mips = 1;
    while (mips < t->mips && (t->width >> mips) >= 4 && (t->height >> mips) >= 4) mips++;

    DkImageLayoutMaker m;
    DkImageLayout layout;
    dkImageLayoutMakerDefaults(&m, s_dev);
    m.format = t->format == GU_TEX_DXT1 ? DkImageFormat_RGBA_BC1 : t->format == GU_TEX_DXT5 ? DkImageFormat_RGBA_BC3
                                                                                           : DkImageFormat_BGRA8_Unorm;
    m.dimensions[0] = t->width;
    m.dimensions[1] = t->height;
    m.mipLevels = (uint32_t)mips;
    dkImageLayoutInitialize(&layout, &m);
    uint32_t total = 0, size[GU_TEX_MAX_MIPS];
    bool plain = t->format == GU_TEX_BGRA8 || t->format == GU_TEX_PALETTE;
    for (int i = 0; i < mips; i++) {
        size[i] = plain ? (t->width >> i) * (t->height >> i) * 4 : gu_texture_mip_size(t, i);
        total += align_up(size[i], 0x100);
    }
    if (total > STAGING_SIZE) return 0;
    uint64_t bytes = dkImageLayoutGetSize(&layout);
    uint32_t at;
    if (bytes > TEXTURE_SIZE || !texture_room((uint32_t)bytes, dkImageLayoutGetAlignment(&layout), &at)) return 0;

    DkImage image;
    dkImageInitialize(&image, &layout, s_page[s_pages - 1].mem, at);
    uint8_t *cpu = dkMemBlockGetCpuAddr(s_stagingMem);
    DkGpuAddr gpu = dkMemBlockGetGpuAddr(s_stagingMem);
    dkCmdBufClear(s_upload);
    dkCmdBufAddMemory(s_upload, s_dataMem, DATA_UPLOAD, UPLOAD_SIZE);
    dkCmdBufBarrier(s_upload, DkBarrier_Full, DkInvalidateFlags_L2Cache);   // the staging memory has new contents
    // dkCmdBufCopyBufferToImage stores pictures of 8 rows or fewer as if they were taller: half of the picture ends up
    // outside its memory. Those are written from here. (Found in Eden by reading every picture of the game back.)
    bool low = (plain ? t->height : (t->height + 3) / 4) <= 8;
    uint8_t *tiled = (uint8_t *)dkMemBlockGetCpuAddr(s_page[s_pages - 1].mem) + at;
    uint32_t from = 0;
    for (int i = 0; i < mips; i++) {
        uint32_t n = size[i];
        if (plain) gu_texture_unswizzle(t, i, (uint32_t *)(cpu + from));
        else memcpy(cpu + from, t->mip[i], n);
        if (low) {
            uint32_t w = t->width >> i, h = t->height >> i;
            uint32_t rowBytes = plain ? w * 4 : (w + 3) / 4 * (t->format == GU_TEX_DXT1 ? 8 : 16);
            tiled += tile_low(tiled, cpu + from, rowBytes, plain ? h : (h + 3) / 4);
            from += align_up(n, 0x100);
            continue;
        }
        DkImageView view;
        dkImageViewDefaults(&view, &image);
        view.mipLevelOffset = (uint8_t)i;
        view.mipLevelCount = 1;
        DkCopyBuf src = { gpu + from, 0, 0 };
        DkImageRect to = { 0, 0, 0, t->width >> i, t->height >> i, 1 };
        dkCmdBufCopyBufferToImage(s_upload, &src, &view, &to, 0);
        from += align_up(n, 0x100);
    }
    dkQueueSubmitCommands(s_queue, dkCmdBufFinishList(s_upload));
    dkQueueWaitIdle(s_queue);

    DkImageView view;
    dkImageViewDefaults(&view, &image);
    DkImageDescriptor d;
    dkImageDescriptorInitialize(&d, &view, false, false);
    memcpy((DkImageDescriptor *)dkMemBlockGetCpuAddr(s_dataMem) + s_texCount, &d, sizeof(d));
    s_dirty = true;
    s_page[s_pages - 1].used = at + (uint32_t)bytes;
    s_tex[s_texCount] = (Tex){ s_pages - 1, at + (uint32_t)bytes };
    return s_texCount++;
}

int gu_gpu_video(int width, int height)
{
    uint32_t size = (uint32_t)width * (uint32_t)height * 4, at;
    Video *v = !s_video[0].mem ? &s_video[0] : &s_video[1];
    if (v->mem) return 0;
    if (s_texCount == MAX_TEXTURES || width < 16 || height < 16 || width > 1280 || height > 720) return 0;
    DkImageLayoutMaker m;
    DkImageLayout layout;
    dkImageLayoutMakerDefaults(&m, s_dev);
    m.format = DkImageFormat_RGBA8_Unorm;
    m.dimensions[0] = (uint32_t)width;
    m.dimensions[1] = (uint32_t)height;
    dkImageLayoutInitialize(&layout, &m);
    uint32_t bytes = (uint32_t)dkImageLayoutGetSize(&layout);
    if (!texture_room(bytes, dkImageLayoutGetAlignment(&layout), &at)) return 0;
    v->mem = make_block(size * FRAMES, DkMemBlockFlags_CpuUncached | DkMemBlockFlags_GpuCached);
    if (!v->mem) return 0;
    v->width = (uint32_t)width;
    v->height = (uint32_t)height;
    v->texture = s_texCount;
    dkImageInitialize(&v->image, &layout, s_page[s_pages - 1].mem, at);
    DkImageView view;
    dkImageViewDefaults(&view, &v->image);
    DkImageDescriptor d;
    dkImageDescriptorInitialize(&d, &view, false, false);
    memcpy((DkImageDescriptor *)dkMemBlockGetCpuAddr(s_dataMem) + s_texCount, &d, sizeof(d));
    s_dirty = true;
    s_page[s_pages - 1].used = at + bytes;
    s_tex[s_texCount] = (Tex){ s_pages - 1, at + bytes };
    return s_texCount++;
}

void gu_gpu_video_picture(int texture, const uint8_t *rgba, int width, int height)
{
    const Video *v = s_video[0].mem && s_video[0].texture == texture ? &s_video[0] : &s_video[1];
    if (!v->mem || v->texture != texture || width <= 0 || height <= 0 || (uint32_t)width > v->width || (uint32_t)height > v->height) return;
    uint32_t from = (uint32_t)s_frame * v->width * v->height * 4;       // the GPU may still be reading the other one
    memcpy((uint8_t *)dkMemBlockGetCpuAddr(v->mem) + from, rgba, (size_t)width * (size_t)height * 4);
    DkImageView view;
    dkImageViewDefaults(&view, &v->image);
    DkCopyBuf src = { dkMemBlockGetGpuAddr(v->mem) + from, 0, 0 };
    DkImageRect to = { 0, 0, 0, (uint32_t)width, (uint32_t)height, 1 };
    dkCmdBufBarrier(s_cmd, DkBarrier_Full, DkInvalidateFlags_L2Cache);
    dkCmdBufCopyBufferToImage(s_cmd, &src, &view, &to, 0);
    dkCmdBufBarrier(s_cmd, DkBarrier_Full, DkInvalidateFlags_Image | DkInvalidateFlags_L2Cache);
}

int gu_gpu_texture_mark(void) { return s_texCount; }

void gu_gpu_texture_free_to(int mark)
{
    if (mark < 1 || mark >= s_texCount) return;     // white always stays
    if (mark <= s_screenTex) mark = s_screenTex + 1;       // and so does the screen's copy
    dkQueueWaitIdle(s_queue);
    for (int i = 0; i < 2; i++) if (s_video[i].mem && s_video[i].texture >= mark) { dkMemBlockDestroy(s_video[i].mem); s_video[i].mem = NULL; }
    s_texCount = mark;
    free_pages(s_tex[mark - 1].page + 1);
    s_page[s_pages - 1].used = s_tex[mark - 1].end;
}

uint32_t gu_gpu_texture_bytes(void)
{
    uint32_t n = 0;
    for (int i = 0; i < s_pages; i++) n += s_page[i].used;
    return n;
}

// ---- drawing ----

void gu_gpu_begin(float r, float g, float b)
{
    dkFenceWait(&s_fence[s_frame], -1);
    dkCmdBufClear(s_cmd);
    dkCmdBufAddMemory(s_cmd, s_cmdMem, (uint32_t)s_frame * CMD_SIZE, CMD_SIZE);
    s_slot = dkQueueAcquireImage(s_queue, s_swap);
    s_vtxAt = s_draws = 0;
    s_boneAt = VTX_SIZE;

    if (s_dirty) {
        dkCmdBufBarrier(s_cmd, DkBarrier_Full,
                        DkInvalidateFlags_Image | DkInvalidateFlags_Descriptors | DkInvalidateFlags_L2Cache);
        s_dirty = false;
    }
    DkImageView color, depth;
    dkImageViewDefaults(&color, &s_fb[s_slot]);
    dkImageViewDefaults(&depth, &s_depth);
    dkCmdBufBindRenderTarget(s_cmd, &color, &depth);
    DkViewport vp = { 0, 0, GU_SCREEN_W, GU_SCREEN_H, 0, 1 };
    DkScissor sc = { 0, 0, GU_SCREEN_W, GU_SCREEN_H };
    dkCmdBufSetViewports(s_cmd, 0, &vp, 1);
    dkCmdBufSetScissors(s_cmd, 0, &sc, 1);
    dkCmdBufClearColorFloat(s_cmd, 0, DkColorMask_RGBA, r, g, b, 1.0f);
    dkCmdBufClearDepthStencil(s_cmd, true, 1.0f, 0xff, 0);

    DkGpuAddr data = dkMemBlockGetGpuAddr(s_dataMem);
    dkCmdBufBindImageDescriptorSet(s_cmd, data, MAX_TEXTURES);
    dkCmdBufBindSamplerDescriptorSet(s_cmd, data + DATA_SAMPLERS, SAMPLERS);
    dkCmdBufBindUniformBuffer(s_cmd, DkStage_Fragment, 0, data + DATA_SURF_UBO, UBO_SIZE);
    dkCmdBufBindUniformBuffer(s_cmd, DkStage_Fragment, 1, data + DATA_MESH_UBO, UBO_SIZE);

    DkColorWriteState cw;
    dkColorWriteStateDefaults(&cw);
    dkCmdBufBindColorWriteState(s_cmd, &cw);

    memset(&s_have, 0xff, sizeof(s_have));          // nothing is set yet
    memset(&s_want, 0, sizeof(s_want));
    memset(s_surface, 0xff, sizeof(s_surface));
    gu_gpu_mesh_lighting(&(GuLighting){ .lamp = 1.0f });
    gu_gpu_mesh_bones(NULL, 0);
    gu_gpu_matrix(NULL);
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
}

void gu_gpu_clear_depth(void)
{
    dkCmdBufClearDepthStencil(s_cmd, true, 1.0f, 0xff, 0);
}

void gu_gpu_matrix(const float *m)
{
    static const float pixels[16] = { 2.0f / GU_SCREEN_W, 0, 0, 0,   0, -2.0f / GU_SCREEN_H, 0, 0,   0, 0, 1, 0,   -1, 1, 0, 1 };
    dkCmdBufPushConstants(s_cmd, dkMemBlockGetGpuAddr(s_dataMem) + DATA_UBO, UBO_SIZE, 0, sizeof(pixels), m ? m : pixels);
}

void gu_gpu_state(GuBlend blend, GuSampling sample, bool depth)
{
    s_want.blend = blend;
    s_want.sample = sample;
    s_want.depth = depth ? DEPTH_ON : DEPTH_OFF;
}

void gu_gpu_depth_write(bool on)
{
    if (s_want.depth != DEPTH_OFF) s_want.depth = on ? DEPTH_ON : DEPTH_TEST_ONLY;
}

static void bind_pipe(int pipe)
{
    static const DkVtxAttribState flat[] = {
        { .bufferId = 0, .offset = offsetof(GuVertex, pos),   .size = DkVtxAttribSize_3x32, .type = DkVtxAttribType_Float },
        { .bufferId = 0, .offset = offsetof(GuVertex, uv),    .size = DkVtxAttribSize_2x32, .type = DkVtxAttribType_Float },
        { .bufferId = 0, .offset = offsetof(GuVertex, color), .size = DkVtxAttribSize_4x8,  .type = DkVtxAttribType_Unorm },
    };
    static const DkVtxAttribState mesh[] = {
        { .bufferId = 0, .offset = offsetof(GuMeshVertex, pos),    .size = DkVtxAttribSize_3x32, .type = DkVtxAttribType_Float },
        { .bufferId = 0, .offset = offsetof(GuMeshVertex, normal), .size = DkVtxAttribSize_4x8, .type = DkVtxAttribType_Unorm },
        { .bufferId = 0, .offset = offsetof(GuMeshVertex, uv),     .size = DkVtxAttribSize_2x32, .type = DkVtxAttribType_Float },
        { .bufferId = 0, .offset = offsetof(GuMeshVertex, uv2),    .size = DkVtxAttribSize_2x32, .type = DkVtxAttribType_Float },
        { .bufferId = 0, .offset = offsetof(GuMeshVertex, uv3),    .size = DkVtxAttribSize_2x32, .type = DkVtxAttribType_Float },
        { .bufferId = 0, .offset = offsetof(GuMeshVertex, weight), .size = DkVtxAttribSize_4x8, .type = DkVtxAttribType_Unorm },
        { .bufferId = 0, .offset = offsetof(GuMeshVertex, bone),   .size = DkVtxAttribSize_4x8, .type = DkVtxAttribType_Uint },
        { .bufferId = 1, .offset = 0, .size = DkVtxAttribSize_4x8, .type = DkVtxAttribType_Unorm },
    };
    static const DkVtxBufferState flatSize = { sizeof(GuVertex), 0 }, meshSize[2] = { { sizeof(GuMeshVertex), 0 }, { 4, 0 } };
    bool m = pipe == PIPE_MESH;
    DkShader const *sh[] = { m ? &s_meshVsh : &s_vsh, m ? &s_meshFsh : &s_fsh };
    dkCmdBufBindShaders(s_cmd, DkStageFlag_GraphicsMask, sh, 2);
    dkCmdBufBindUniformBuffer(s_cmd, DkStage_Vertex, 0, dkMemBlockGetGpuAddr(s_dataMem) + (m ? DATA_MESH_UBO : DATA_UBO), UBO_SIZE);
    dkCmdBufBindVtxAttribState(s_cmd, m ? mesh : flat, m ? 8 : 3);
    dkCmdBufBindVtxBufferState(s_cmd, m ? meshSize : &flatSize, m ? 2 : 1);
    if (m) {
        dkCmdBufBindIdxBuffer(s_cmd, DkIdxFormat_Uint32, dkMemBlockGetGpuAddr(s_geoMem));
        s_have.vertex = ~0u;                        // apply_state binds the corners
    } else dkCmdBufBindVtxBuffer(s_cmd, 0, dkMemBlockGetGpuAddr(s_vtxMem) + (uint32_t)s_frame * VTX_SIZE, VTX_SIZE);
}

// Sends whatever differs between s_want and what the GPU has.
static void apply_state(void)
{
    if (s_want.pipe != s_have.pipe) bind_pipe(s_want.pipe);
    if (s_want.blend != s_have.blend) {
        DkColorState cs;
        dkColorStateDefaults(&cs);
        dkColorStateSetBlendEnable(&cs, 0, s_want.blend != GU_BLEND_NONE);
        dkCmdBufBindColorState(s_cmd, &cs);
        DkBlendState bs;
        dkBlendStateDefaults(&bs);
        if (s_want.blend == GU_BLEND_ADD)
            dkBlendStateSetFactors(&bs, DkBlendFactor_SrcAlpha, DkBlendFactor_One, DkBlendFactor_One, DkBlendFactor_Zero);
        dkCmdBufBindBlendState(s_cmd, 0, &bs);
    }
    if (s_want.cull != s_have.cull || (s_want.depth == DEPTH_TEST_ONLY) != (s_have.depth == DEPTH_TEST_ONLY)) {
        DkRasterizerState rs;
        dkRasterizerStateDefaults(&rs);
        // See-through surfaces often lie exactly on a wall. Seen at a low angle, rounding can still put them behind it
        rs.depthBiasEnableMask = s_want.depth == DEPTH_TEST_ONLY ? DkPolygonFlag_All : 0;
        dkCmdBufSetDepthBias(s_cmd, -1.0f, 0.0f, -0.25f);
        rs.cullMode = s_want.cull ? DkFace_Back : DkFace_None;
        rs.frontFace = DkFrontFace_CCW;
        dkCmdBufBindRasterizerState(s_cmd, &rs);
    }
    if (s_want.depth != s_have.depth) {
        DkDepthStencilState ds;
        dkDepthStencilStateDefaults(&ds);
        ds.depthTestEnable = s_want.depth != DEPTH_OFF;
        ds.depthWriteEnable = s_want.depth == DEPTH_ON;
        ds.depthCompareOp = DkCompareOp_Lequal;         // Direct3D's default
        dkCmdBufBindDepthStencilState(s_cmd, &ds);
    }
    if (s_want.texture != s_have.texture || s_want.sample != s_have.sample)
        dkCmdBufBindTexture(s_cmd, DkStage_Fragment, 0, dkMakeTextureHandle((uint32_t)s_want.texture, (uint32_t)s_want.sample));
    if (s_want.second != s_have.second || (s_want.sample != s_have.sample))
        dkCmdBufBindTexture(s_cmd, DkStage_Fragment, 1, dkMakeTextureHandle((uint32_t)s_want.second, GU_SAMPLE_REPEAT));
    if (s_want.lightMap != s_have.lightMap)
        dkCmdBufBindTexture(s_cmd, DkStage_Fragment, 2, dkMakeTextureHandle((uint32_t)s_want.lightMap, GU_SAMPLE_CLAMP));
    if (s_want.pipe == PIPE_MESH && (s_want.vertex != s_have.vertex || s_want.color != s_have.color)) {
        DkGpuAddr geo = dkMemBlockGetGpuAddr(s_geoMem);
        DkBufExtents e[2] = { { geo + s_want.vertex, GEO_SIZE - s_want.vertex }, { geo + s_want.color, GEO_SIZE - s_want.color } };
        dkCmdBufBindVtxBuffers(s_cmd, 0, e, 2);
    }
    s_have = s_want;
}

static int valid_texture(int id) { return id < 0 || id >= s_texCount ? 0 : id; }

void gu_gpu_triangles(int texture, const GuVertex *v, int count)
{
    uint32_t size = (uint32_t)count * sizeof(GuVertex);
    if (count < 3 || s_draws == MAX_DRAWS || size > s_boneAt - s_vtxAt) return;
    s_want.pipe = PIPE_FLAT;
    s_want.cull = 0;
    s_want.texture = valid_texture(texture);
    apply_state();
    memcpy((uint8_t *)dkMemBlockGetCpuAddr(s_vtxMem) + (uint32_t)s_frame * VTX_SIZE + s_vtxAt, v, size);
    dkCmdBufDraw(s_cmd, DkPrimitive_Triangles, (uint32_t)count, 1, s_vtxAt / sizeof(GuVertex), 0);
    s_vtxAt += size;
    s_draws++;
}

// ---- models ----

static bool geo_room(uint32_t bytes, uint32_t indices)
{
    return s_geoBytes + (uint64_t)bytes + ((uint64_t)s_geoIndices + indices) * 4 <= GEO_SIZE;
}

bool gu_gpu_colors(const uint8_t *colors, uint32_t count, uint32_t *color)
{
    if (count > GEO_SIZE / 4 || !geo_room(count * 4, 0)) return false;
    memcpy((uint8_t *)dkMemBlockGetCpuAddr(s_geoMem) + s_geoBytes, colors, (size_t)count * 4);
    *color = s_geoBytes;
    s_geoBytes += count * 4;
    s_dirty = true;
    return true;
}

bool gu_gpu_geometry(const GuMesh *m, GuGeometry *g)
{
    const uint32_t each = sizeof(GuMeshVertex) + 4;
    if (m->vertexCount > GEO_SIZE / each || m->indexCount > GEO_SIZE / 4 || !geo_room(m->vertexCount * each, m->indexCount)) return false;
    uint8_t *cpu = dkMemBlockGetCpuAddr(s_geoMem);
    g->vertex = s_geoBytes;
    g->color = g->vertex + m->vertexCount * sizeof(GuMeshVertex);
    s_geoBytes += m->vertexCount * each;
    s_geoIndices += m->indexCount;
    g->index = GEO_SIZE / 4 - s_geoIndices;
    memcpy(cpu + g->vertex, m->vertices, (size_t)m->vertexCount * sizeof(GuMeshVertex));
    for (uint32_t i = 0; i < m->vertexCount; i++) memcpy(cpu + g->color + 4 * i, m->vertices[i].color, 4);
    memcpy(cpu + (size_t)g->index * 4, m->indices, (size_t)m->indexCount * 4);
    s_dirty = true;
    return true;
}

uint32_t gu_gpu_geometry_bytes(void) { return s_geoBytes + s_geoIndices * 4; }

void gu_gpu_geometry_free_all(void)
{
    dkQueueWaitIdle(s_queue);
    s_geoBytes = s_geoIndices = 0;
}

static void send_transform(uint32_t from, uint32_t count)      // in floats
{
    dkCmdBufPushConstants(s_cmd, dkMemBlockGetGpuAddr(s_dataMem) + DATA_MESH_UBO, UBO_SIZE, from * 4, count * 4, s_transform + from);
}

void gu_gpu_mesh_matrices(const float *toScreen, const float *toView)
{
    memcpy(s_transform, toScreen, 64);
    memcpy(s_transform + 16, toView, 64);
    send_transform(0, 32);
}

void gu_gpu_mesh_lighting(const GuLighting *l)
{
    float range = l->fogTo - l->fogFrom;
    float v[12] = { l->ambient[0], l->ambient[1], l->ambient[2], l->baked, l->fogColor[0], l->fogColor[1], l->fogColor[2], l->lamp,
                    l->fogFrom, range > 0 ? 1.0f / range : 0, l->fogAmount, 0 };
    memcpy(s_transform + 32, v, sizeof(v));
    send_transform(32, 12);
}

void gu_gpu_mesh_bones(const float (*m)[12], int count)
{
    // Kept at the far end of this frame's corner memory: a frame may pose many characters
    if (s_boneAt - s_vtxAt < BONES_SIZE) return;
    s_boneAt -= BONES_SIZE;
    uint32_t at = (uint32_t)s_frame * VTX_SIZE + s_boneAt;
    float *out = (float *)((uint8_t *)dkMemBlockGetCpuAddr(s_vtxMem) + at);
    if (!m) count = 0;
    for (int i = 0; i < GU_MAX_BONES; i++)
        for (int c = 0; c < 3; c++)
            for (int r = 0; r < 4; r++) *out++ = i < count ? m[i][3 * r + c] : (float)(r == c);
    dkCmdBufBindUniformBuffer(s_cmd, DkStage_Vertex, 1, dkMemBlockGetGpuAddr(s_vtxMem) + at, BONES_SIZE);
}

void gu_gpu_mesh(const GuGeometry *g, uint32_t firstIndex, uint32_t count, const GuSurface *s)
{
    if (!count || s_draws == MAX_DRAWS) return;
    s_want.pipe = PIPE_MESH;
    s_want.texture = valid_texture(s->texture);
    s_want.second = valid_texture(s->second);
    s_want.lightMap = valid_texture(s->lightMap);
    s_want.vertex = g->vertex;
    s_want.color = g->color;
    s_want.cull = !s->twoSided;
    s_want.blend = s->blend;
    s_want.sample = GU_SAMPLE_REPEAT;
    s_want.depth = s->blend == GU_BLEND_NONE ? DEPTH_ON : DEPTH_TEST_ONLY;
    apply_state();
    float f[12] = { s->cutout, s->lit, s->glow, s->shine, s->overlay, s->mirror, s->vertexAlpha, s->blend == GU_BLEND_ADD,
                    s->scroll[0], s->scroll[1], s->lightMapUv3, s->faded };
    if (memcmp(f, s_surface, sizeof(f))) {
        memcpy(s_surface, f, sizeof(f));
        dkCmdBufPushConstants(s_cmd, dkMemBlockGetGpuAddr(s_dataMem) + DATA_SURF_UBO, UBO_SIZE, 0, sizeof(f), f);
    }
    dkCmdBufDrawIndexed(s_cmd, DkPrimitive_Triangles, count, 1, g->index + firstIndex, 0, 0);
    s_draws++;
}

void gu_gpu_end(void)
{
    dkCmdBufSignalFence(s_cmd, &s_fence[s_frame], false);
    dkQueueSubmitCommands(s_queue, dkCmdBufFinishList(s_cmd));
    dkQueuePresentImage(s_queue, s_swap, s_slot);
    s_frame = (s_frame + 1) % FRAMES;
}
