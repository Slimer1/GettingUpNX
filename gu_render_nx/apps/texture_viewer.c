// Texture viewer for Getting Up on Switch: every texture in the game, drawn by the GPU.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <math.h>
#include <dirent.h>
#include "viewer.h"

#define COLS 8
#define ROWS 4
#define PAGE (COLS * ROWS)
#define TILE 136

// A folder of .stx files, or one .pak
typedef struct { char path[200]; bool pak; } Source;
static Source *s_src;
static int     s_srcCount;

// What the open source contains: file names, or positions in the pak held in memory
static struct { char (*names)[96]; size_t *at; uint8_t *pak; size_t pakSize; int count, room; } s_list;

static struct { GuTexture t; int id; } s_shown[PAGE];
static int    s_shownFirst = -1, s_shownCount, s_baseMark;

// ---- finding and loading ----

static bool is_stx(const char *n) { size_t l = strlen(n); return l > 4 && !strcasecmp(n + l - 4, ".stx"); }

static void add_source(const char *path, bool pak)
{
    if (s_srcCount == 512) return;
    Source *s = &s_src[s_srcCount++];
    snprintf(s->path, sizeof(s->path), "%s", path);
    s->pak = pak;
}

static void find_sources(const char *dir)
{
    char native[GU_PATH_MAX], sub[200];
    if (!gu_path_to_native(dir, native, sizeof(native))) return;
    DIR *d = opendir(native);
    if (!d) return;
    bool textures = false;
    for (struct dirent *e; (e = readdir(d)); ) {
        if (e->d_name[0] == '.') continue;
        size_t l = strlen(e->d_name);
        if (snprintf(sub, sizeof(sub), "%s\\%s", dir, e->d_name) >= (int)sizeof(sub)) continue;
        if (e->d_type == DT_DIR) find_sources(sub);
        else if (is_stx(e->d_name)) textures = true;
        else if (l > 4 && !strcasecmp(e->d_name + l - 4, ".pak")) add_source(sub, true);
    }
    closedir(d);
    if (textures) add_source(dir, false);
}

static int by_path(const void *a, const void *b)
{
    const Source *x = a, *y = b;
    return x->pak != y->pak ? x->pak - y->pak : strcasecmp(x->path, y->path);
}
static int by_name(const void *a, const void *b) { return strcasecmp(a, b); }

static void open_source(const Source *s)
{
    free(s_list.names); free(s_list.at); free(s_list.pak);
    memset(&s_list, 0, sizeof(s_list));
    s_shownFirst = -1;
    if (s->pak) {
        void *data;
        if (!gu_file_load(s->path, &data, &s_list.pakSize, 0)) return;
        s_list.pak = data;
        s_list.at = malloc(sizeof(size_t) * 4096);
        GuTexture t;
        for (size_t at = 0; s_list.count < 4096 && gu_texture_next(data, s_list.pakSize, &at, &t); )
            s_list.at[s_list.count++] = at - t.recordSize;
        return;
    }
    char native[GU_PATH_MAX];
    s_list.names = malloc(96 * 4096);
    DIR *d = gu_path_to_native(s->path, native, sizeof(native)) ? opendir(native) : NULL;
    if (!d) return;
    for (struct dirent *e; (e = readdir(d)) && s_list.count < 4096; )
        if (is_stx(e->d_name) && strlen(e->d_name) < 96) strcpy(s_list.names[s_list.count++], e->d_name);
    closedir(d);
    qsort(s_list.names, (size_t)s_list.count, 96, by_name);
}

// Reads item i. *hold is memory to free when finished with t (NULL for paks).
static bool get_item(const Source *s, int i, GuTexture *t, void **hold)
{
    *hold = NULL;
    if (s->pak) return gu_texture_parse(s_list.pak + s_list.at[i], s_list.pakSize - s_list.at[i], t);
    char path[300];
    size_t size;
    snprintf(path, sizeof(path), "%s\\%s", s->path, s_list.names[i]);
    if (!gu_file_load(path, hold, &size, 0)) { *hold = NULL; return false; }
    return gu_texture_parse(*hold, size, t);
}

static void show_page(const Source *s, int first)
{
    gu_gpu_texture_free_to(s_baseMark);
    s_shownFirst = first;
    s_shownCount = 0;
    for (int i = first; i < s_list.count && s_shownCount < PAGE; i++, s_shownCount++) {
        void *hold;
        bool ok = get_item(s, i, &s_shown[s_shownCount].t, &hold);
        if (!ok) memset(&s_shown[s_shownCount].t, 0, sizeof(GuTexture));
        s_shown[s_shownCount].id = ok ? gu_gpu_texture(&s_shown[s_shownCount].t) : 0;
        free(hold);
    }
}

// ---- 3D ----

static void draw_cube(int tex, float turn, float tilt)
{
    static const float face[6][3][3] = {        // centre, right, up
        { { 0, 0, -1 }, { 1, 0, 0 }, { 0, 1, 0 } },  { { 0, 0, 1 }, { -1, 0, 0 }, { 0, 1, 0 } },
        { { 1, 0, 0 }, { 0, 0, 1 }, { 0, 1, 0 } },   { { -1, 0, 0 }, { 0, 0, -1 }, { 0, 1, 0 } },
        { { 0, 1, 0 }, { 1, 0, 0 }, { 0, 0, 1 } },   { { 0, -1, 0 }, { 1, 0, 0 }, { 0, 0, -1 } } };
    static const uint8_t light[6] = { 255, 170, 215, 190, 240, 130 };
    static const float corner[6][2] = { { -1, 1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { 1, -1 }, { -1, -1 } };
    GuVertex v[36];
    for (int f = 0; f < 6; f++)
        for (int i = 0; i < 6; i++) {
            GuVertex *o = &v[6 * f + i];
            for (int k = 0; k < 3; k++) o->pos[k] = face[f][0][k] + corner[i][0] * face[f][1][k] + corner[i][1] * face[f][2][k];
            o->uv[0] = (corner[i][0] + 1) / 2;
            o->uv[1] = (1 - corner[i][1]) / 2;
            o->color[0] = o->color[1] = o->color[2] = light[f];
            o->color[3] = 255;
        }
    float m[16], view[16];
    static const float centre[3] = { 0, 0, 0 };
    viewer_orbit(m, view, centre, turn, -tilt, 4.2f, 0.1f, 100.0f);
    gu_gpu_matrix(m);
    gu_gpu_state(GU_BLEND_NONE, GU_SAMPLE_REPEAT, true);
    for (int i = 0; i < 36; i++) for (int k = 0; k < 3; k++) v[i].color[k] /= 4;     // a dark cube behind see-through textures
    gu_gpu_triangles(0, v, 36);
    for (int i = 0; i < 36; i++) for (int k = 0; k < 3; k++) v[i].color[k] = light[i / 6];
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_REPEAT, true);
    gu_gpu_triangles(tex, v, 36);
    gu_gpu_matrix(NULL);
}

// ---- main ----

static const char *format_name(const GuTexture *t)
{
    return t->format == GU_TEX_DXT1 ? "DXT1" : t->format == GU_TEX_DXT5 ? "DXT5" : "32-bit";
}

int main(int argc, char **argv)
{
    if (!viewer_start("Switch texture viewer")) return 0;
    s_baseMark = gu_gpu_texture_mark();

    s_src = calloc(512, sizeof(Source));
    find_sources("interfc");
    find_sources("textures");
    find_sources("pak");
    qsort(s_src, (size_t)s_srcCount, sizeof(Source), by_path);

    enum { GRID, SINGLE, CUBE } view = GRID;
    int src = 0, opened = -1, cur = 0, mip = 0, bigId = 0, bigFor = -1, bigMip = -1, bigView = -1;
    float turn = 0.6f, tilt = -0.45f, fps = 60.0f;
    GuTexture bigTex = { 0 };
    u64 then = armGetSystemTick();

    while (appletMainLoop()) {
        u64 now = armGetSystemTick();
        float dt = armTicksToNs(now - then) / 1e9f;
        then = now;
        if (dt > 0.0f) fps = fps * 0.95f + 0.05f / dt;
        padUpdate(&g_pad);
        u64 down = padGetButtonsDown(&g_pad);
        if (down & HidNpadButton_Plus) break;

        int jump = (down & HidNpadButton_R) ? 1 : (down & HidNpadButton_L) ? -1 : (down & HidNpadButton_ZR) ? 10 : (down & HidNpadButton_ZL) ? -10 : 0;
        if (s_srcCount && jump) src = ((src + jump) % s_srcCount + s_srcCount) % s_srcCount;
        if (s_srcCount && src != opened) {
            open_source(&s_src[src]);
            opened = src;
            cur = mip = 0;
            bigFor = -1;
        }
        int step = view == GRID ? COLS : 1, old = cur;
        if (down & HidNpadButton_Left) cur--;
        if (down & HidNpadButton_Right) cur++;
        if (down & HidNpadButton_Up) cur -= step;
        if (down & HidNpadButton_Down) cur += step;
        if (cur < 0 || cur >= s_list.count) cur = old;
        if (cur != old) mip = 0;
        if (s_list.count) {
            if (down & HidNpadButton_A) view = view == GRID ? SINGLE : view;
            if (down & HidNpadButton_Y) view = view == CUBE ? SINGLE : CUBE;
            if (down & HidNpadButton_B) view = view == CUBE ? SINGLE : GRID;
            if (down & HidNpadButton_X && bigTex.mips) mip = (mip + 1) % bigTex.mips;
        } else view = GRID;

        // Textures are loaded here, between frames
        if (view == GRID) {
            bigFor = -1;
            int first = cur / PAGE * PAGE;
            if (s_list.count && s_shownFirst != first) show_page(&s_src[src], first);
        } else if (bigFor != cur || bigMip != mip || bigView != (int)view) {
            void *hold;
            gu_gpu_texture_free_to(s_baseMark);
            s_shownFirst = -1;
            bigId = 0;
            memset(&bigTex, 0, sizeof(bigTex));
            if (get_item(&s_src[src], cur, &bigTex, &hold)) {
                if (mip >= bigTex.mips) mip = 0;
                GuTexture t = bigTex;       // one level at a time, so each can be looked at
                if (view == SINGLE || mip) {
                    t.mip[0] = bigTex.mip[mip];
                    t.width = bigTex.width >> mip ? bigTex.width >> mip : 1;
                    t.height = bigTex.height >> mip ? bigTex.height >> mip : 1;
                    t.mips = 1;
                }
                bigId = gu_gpu_texture(&t);
            }
            free(hold);
            bigFor = cur;
            bigMip = mip;
            bigView = (int)view;
        }

        HidAnalogStickState st = padGetStickPos(&g_pad, 0);
        turn += dt * (st.x / 32767.0f * 3.0f + (abs(st.x) < 3000 && abs(st.y) < 3000 ? 0.5f : 0.0f));
        tilt += dt * st.y / 32767.0f * 2.0f;

        gu_gpu_begin(0.10f, 0.11f, 0.13f);
        char line[256];
        const char *name = s_srcCount ? s_src[src].path : "no textures found";
        snprintf(line, sizeof(line), "%s   (%d of %d)", name, s_srcCount ? src + 1 : 0, s_srcCount);
        viewer_text(40, 14, 0xffb020, line);
        snprintf(line, sizeof(line), "%d of %d   %.0f fps   %.1f MB", s_list.count ? cur + 1 : 0, s_list.count, fps, gu_gpu_texture_bytes() / 1048576.0f);
        viewer_text(950, 14, 0xa0a8b0, line);

        const GuTexture *t = NULL;
        if (view == GRID) {
            for (int i = 0; i < s_shownCount; i++) {
                float x = 40.0f + (i % COLS) * 150, y = 44.0f + (i / COLS) * 152;
                const GuTexture *g = &s_shown[i].t;
                bool on = s_shownFirst + i == cur;
                gu_gpu_state(GU_BLEND_NONE, GU_SAMPLE_CLAMP, false);
                if (on) viewer_rect(0, x - 4, y - 4, TILE + 8, TILE + 8, 1, 1, 0xffb020);
                viewer_rect(0, x, y, TILE, TILE, 1, 1, 0x383c44);
                if (!g->width) continue;
                float k = (float)TILE / (g->width > g->height ? g->width : g->height), w = g->width * k, h = g->height * k;
                gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
                viewer_rect(s_shown[i].id, x + (TILE - w) / 2, y + (TILE - h) / 2, w, h, 1, 1, 0xffffff);
                if (on) t = g;
            }
        } else {
            t = &bigTex;
            if (bigTex.width && view == CUBE) draw_cube(bigId, turn, tilt);
            else if (bigTex.width) {
                float k = 590.0f / bigTex.height, w = bigTex.width * k, h = 590.0f;
                if (w > 1200.0f) { h *= 1200.0f / w; w = 1200.0f; }
                float x = (GU_SCREEN_W - w) / 2, y = 44 + (600 - h) / 2;
                gu_gpu_state(GU_BLEND_NONE, GU_SAMPLE_CLAMP, false);
                for (int j = 0; j * 32 < h; j++)            // chequers show through where it is transparent
                    for (int i = 0; i * 32 < w; i++)
                        viewer_rect(0, x + i * 32, y + j * 32, fminf(32, w - i * 32), fminf(32, h - j * 32), 1, 1, (i + j) & 1 ? 0x585c64 : 0x40444c);
                gu_gpu_state(GU_BLEND_ALPHA, mip ? GU_SAMPLE_PIXELS : GU_SAMPLE_CLAMP, false);
                viewer_rect(bigId, x, y, w, h, 1, 1, 0xffffff);
            }
        }
        if (t && t->width) {
            snprintf(line, sizeof(line), "%s   %u x %u   %s   mip %d of %d", t->name, t->width, t->height, format_name(t), view == GRID ? 1 : mip + 1, t->mips);
            viewer_text(40, 660, 0xffffff, line);
        }
        viewer_text(40, 686, 0xa0a8b0, view == GRID ? "D-pad move   A view   Y cube   L / R next folder or level   ZL / ZR jump 10   + exit"
                                 : view == CUBE ? "Left stick turn   D-pad next   Y / B picture   L / R next folder or level   + exit"
                                                : "D-pad next   X smaller copies   Y cube   B back   L / R next folder or level   + exit");
        gu_gpu_end();
    }
    viewer_stop();
    return 0;
}
