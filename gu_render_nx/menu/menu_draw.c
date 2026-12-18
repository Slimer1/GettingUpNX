// Pictures, fonts and drawing for the menu. See menu_draw.h.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "menu_draw.h"
#include "gu_pak.h"
#include "gu_font.h"
#include "gu_file.h"

#define SHELL_PAK "pak\\res_m_rhapsody_shell.pak"
#define SCALE 1.5f          // 640x480 on a screen 720 high
#define LEFT  160.0f        // the black bar on each side
#define FONTS 17           // 15 and 16 come with the levels that use them

static uint8_t     *s_pak;
static GuPakRecord *s_record;
static int          s_records;

typedef struct { char file[120]; int gpu, width, height; } Picture;
static Picture s_picture[900];
static int     s_pictures, s_keptPictures, s_keptTextures;

static GuFont s_font[FONTS];
static int    s_fontTexture[FONTS];

// ---- files ----

bool menu_files_open(void)
{
    size_t size, at = 0;
    void *p;
    if (!gu_file_load(SHELL_PAK, &p, &size, 0)) return false;
    s_pak = p;
    int room = 0;
    GuPakRecord r;
    while (gu_pak_next(s_pak, size, &at, &r)) {
        if (s_records == room) {
            GuPakRecord *more = realloc(s_record, (size_t)(room += 512) * sizeof(r));
            if (!more) return false;
            s_record = more;
        }
        s_record[s_records++] = r;
    }
    return s_records > 0;
}

void menu_files_close(void)
{
    free(s_record);
    free(s_pak);
    s_record = NULL;
    s_pak = NULL;
    s_records = s_pictures = s_keptPictures = 0;
}

const void *menu_file(const char *name, size_t *size)
{
    const GuPakRecord *r = gu_pak_find(s_record, s_records, name);
    if (!r || !r->size) return NULL;
    *size = r->size;
    return r->data;
}

// ---- pictures ----

static const Picture *load_picture(const char *file)        // below interfc\, without .stx
{
    for (int i = 0; i < s_pictures; i++) if (!strcmp(s_picture[i].file, file)) return &s_picture[i];
    if (s_pictures == (int)(sizeof(s_picture) / sizeof(s_picture[0])) || strlen(file) >= sizeof(s_picture[0].file)) return NULL;
    char path[200];
    size_t size;
    GuTexture t;
    snprintf(path, sizeof(path), "interfc\\%s.stx", file);
    void *loose = NULL;
    const void *data = menu_file(path, &size);
    if (!data && gu_file_load(path, &loose, &size, 0)) data = loose;        // rarely used screens keep theirs outside the pak
    Picture *p = &s_picture[s_pictures];
    memset(p, 0, sizeof(*p));
    if (data && gu_texture_parse(data, size, &t) && (p->gpu = gu_gpu_texture(&t)) != 0) {
        p->width = (int)t.width;
        p->height = (int)t.height;
    }
    free(loose);
    strcpy(p->file, file);          // also remembered when it is missing
    s_pictures++;
    return p;
}

int menu_picture(const char *file, int *width, int *height)
{
    const Picture *p = load_picture(file);
    if (width) *width = p ? p->width : 0;
    if (height) *height = p ? p->height : 0;
    return p ? p->gpu : 0;
}

static const char *button_picture(const char *button)
{
    static const char *list[][2] = {
        { "a", "xbox_abutton01" }, { "b", "xbox_bbutton01" }, { "x", "xbox_xbutton01" }, { "y", "xbox_ybutton01" },
        { "dpad", "dpad" }, { "dpadleftright", "dpad_leftright" }, { "dpadupdown", "dpad_updown" },
    };
    static char file[80];
    for (unsigned i = 0; i < sizeof(list) / sizeof(list[0]); i++)
        if (!strcmp(list[i][0], button)) { snprintf(file, sizeof(file), "front_end\\controls\\s_c_%s", list[i][1]); return file; }
    return NULL;
}

void menu_load_pictures(GuItem *o)
{
    int n = 0;
    for (int i = 0; i < o->pictures; i++) {
        GuScreenPicture p = o->picture[i];
        if (p.ps2Only || p.pcOnly) { if (i < o->start) o->start--; continue; }
        p.gpu = menu_picture(p.file, &p.texWidth, &p.texHeight);
        if (!p.width) p.width = p.texWidth;
        if (!p.height) p.height = p.texHeight;
        o->picture[n++] = p;
    }
    o->pictures = n;
    if (o->start >= n) o->start = 0;
    if (*o->button) {
        const char *file = button_picture(o->button);
        if (file && o->picture) {                   // the list always has room for one
            GuScreenPicture *p = &o->picture[0];
            memset(p, 0, sizeof(*p));
            p->gpu = menu_picture(file, &p->texWidth, &p->texHeight);
            p->width = p->texWidth;
            p->height = p->texHeight;
            o->pictures = 1;
        }
    }
    for (int i = 0; i < o->children; i++) menu_load_pictures(o->child[i]);
}

void menu_keep_pictures(void) { s_keptPictures = s_pictures; s_keptTextures = gu_gpu_texture_mark(); }

void menu_free_pictures(void)
{
    s_pictures = s_keptPictures;
    gu_gpu_texture_free_to(s_keptTextures);
}

// ---- fonts ----

bool menu_load_fonts(void)
{
    static const char *names[FONTS] = { "stdfont", "newfont_extrasmall_on", "rhapsodyfont", "font_mm_small01", "font_mm_medium01",
        "font_c_small01", "font_mk_large01", "font_mk_small01", "font_ms_largedot01", "font_bb_mm_medium01", "font_50l_sub_small01",
        "font_ip_small01", NULL, NULL, "font_50l_small02", NULL, NULL };
    for (int i = 0; i < FONTS; i++) {
        char file[80];
        size_t size;
        if (!names[i]) continue;
        snprintf(file, sizeof(file), "interfc\\fonts\\%s.txt", names[i]);
        const void *txt = menu_file(file, &size);
        snprintf(file, sizeof(file), "fonts\\%s", names[i]);
        if (txt && gu_font_parse(txt, size, &s_font[i])) s_fontTexture[i] = menu_picture(file, NULL, NULL);
    }
    return s_fontTexture[3] && s_fontTexture[5];
}

void menu_set_font(int font, const void *txt, size_t size, int gpu)
{
    s_fontTexture[font] = txt && gpu && gu_font_parse(txt, size, &s_font[font]) ? gpu : 0;
}

static int usable_font(int font) { return font >= 0 && font < FONTS && s_fontTexture[font] ? font : 5; }

const GuFont *menu_font(int font) { return &s_font[usable_font(font)]; }

uint32_t menu_color(int n, float alpha)
{
    static const uint32_t rgb[] = {
        0xe0e0e0, 0xff0000, 0xffff00, 0x00ff00, 0x0000ff, 0xa4e5ad, 0xdef396, 0xf98c3a, 0xcadf65, 0xf6b760, 0x93a541, 0xcbcbc3,
        0xfefedd, 0xe7ebc0, 0x5b5e3f, 0x258f1e, 0x052003, 0xfdfdfd, 0x347130, 0xb7371d, 0xf0f0f0, 0x3a0e10, 0xff8c00, 0xf4f3f0,
        0x666666, 0x72eaa0, 0xec3d3d, 0xd22323, 0x5f51b9, 0xe9efff, 0x131d3e, 0x6b7686, 0xffab54, 0x474f98, 0xf6f4f2, 0xc37117,
    };
    if (n < 0 || n >= (int)(sizeof(rgb) / sizeof(rgb[0]))) n = 0;
    if (n == 0x15) alpha *= 0.706f;
    alpha = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
    return rgb[n] << 8 | (uint32_t)(alpha * 255 + 0.5f);
}

// ---- drawing ----

static void corner(GuVertex *v, float x, float y, float u, float t, uint32_t rgba)
{
    *v = (GuVertex){ { LEFT + x * SCALE, y * SCALE, 0 }, { u, t }, { rgba >> 24, rgba >> 16 & 255, rgba >> 8 & 255, rgba & 255 } };
}

// p: upper left, upper right, lower right, lower left
static void quad(GuVertex *v, const float p[4][2], const float uv[4], const uint32_t c[4])
{
    static const int order[6] = { 0, 1, 2, 0, 2, 3 };
    const float q[4][2] = { { uv[0], uv[1] }, { uv[2], uv[1] }, { uv[2], uv[3] }, { uv[0], uv[3] } };
    for (int i = 0; i < 6; i++) { int k = order[i]; corner(&v[i], p[k][0], p[k][1], q[k][0], q[k][1], c[k]); }
}

void menu_draw_corners(int gpu, float x, float y, float w, float h, float degrees, int flips, const uint32_t rgba[4], bool add)
{
    GuVertex v[6];
    float a = degrees * 0.01745329f, c = cosf(a), s = sinf(a), mx = x + w / 2, my = y + h / 2, p[4][2];
    for (int i = 0; i < 4; i++) {
        float dx = i == 1 || i == 2 ? w / 2 : -w / 2, dy = i > 1 ? h / 2 : -h / 2;
        p[i][0] = mx + dx * c - dy * s;
        p[i][1] = my + dx * s + dy * c;
    }
    float uv[4] = { flips & 1 ? 1 : 0, flips & 2 ? 1 : 0, flips & 1 ? 0 : 1, flips & 2 ? 0 : 1 };
    const uint32_t order[4] = { rgba[0], rgba[1], rgba[3], rgba[2] };       // given as rows
    quad(v, p, uv, order);
    gu_gpu_state(add ? GU_BLEND_ADD : GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
    gu_gpu_triangles(gpu, v, 6);
}

void menu_draw_picture(int gpu, float x, float y, float w, float h, float degrees, int flips, uint32_t rgba, bool add)
{
    const uint32_t c[4] = { rgba, rgba, rgba, rgba };
    if (gpu && rgba & 255) menu_draw_corners(gpu, x, y, w, h, degrees, flips, c, add);
}

void menu_draw_box(float x, float y, float w, float h, uint32_t rgba)
{
    const uint32_t c[4] = { rgba, rgba, rgba, rgba };
    menu_draw_corners(0, x, y, w, h, 0, 0, c, false);
}

void menu_draw_bars(void)
{
    menu_draw_box(-LEFT / SCALE, 0, LEFT / SCALE, 480, 255);
    menu_draw_box(640, 0, LEFT / SCALE, 480, 255);
}

void menu_draw_film(int gpu, float u, float v, float bright)
{
    uint8_t b = (uint8_t)(bright * 255);
    GuVertex q[6];
    const float p[4][2] = { { 0, 0 }, { 640, 0 }, { 640, 480 }, { 0, 480 } }, uv[4] = { 0, 0, u, v };
    uint32_t c = (uint32_t)b << 24 | (uint32_t)b << 16 | (uint32_t)b << 8 | 255;
    const uint32_t all[4] = { c, c, c, c };
    quad(q, p, uv, all);
    gu_gpu_state(GU_BLEND_NONE, GU_SAMPLE_CLAMP, false);
    gu_gpu_triangles(gpu, q, 6);
}

static unsigned char letter(const GuFont *f, unsigned char c)
{
    if (c == 0x92 || c == 0x91) c = '\'';           // curly quotes
    if (c == 0x93 || c == 0x94) c = '"';
    if (c >= 'a' && c <= 'z' && !f->ch[c].x1) c -= 32;
    return c;
}

static float width_of(const GuFont *f, const char *s, int n)
{
    float w = 0;
    for (int i = 0; i < n && s[i]; i++) w += gu_font_advance(f, letter(f, (unsigned char)s[i]));
    return w;
}

float menu_text_width(int font, const char *s) { return s ? width_of(menu_font(font), s, 1000) : 0; }

static void draw_letters(int font, float x, float y, const char *s, int count, uint32_t rgba, float sx, float sy, float degrees)
{
    GuVertex v[6 * 200];
    int n = 0;
    font = usable_font(font);
    const GuFont *f = &s_font[font];
    float a = degrees * 0.01745329f, c = cosf(a), si = sinf(a), at = 0;
    const uint32_t color[4] = { rgba, rgba, rgba, rgba };
    if (!(rgba & 255)) return;
    for (int i = 0; i < count && s[i] && n < 6 * 200; i++) {
        unsigned char k = letter(f, (unsigned char)s[i]);
        if (k != ' ' && f->ch[k].x1) {
            float u0 = f->ch[k].x0, v0 = f->ch[k].y0, u1 = f->ch[k].x1 + 1.0f, v1 = f->ch[k].y1 + 1.0f, p[4][2];
            float w = (u1 - u0) * sx, h = (v1 - v0) * sy;
            for (int q = 0; q < 4; q++) {
                float dx = at + (q == 1 || q == 2 ? w : 0), dy = q > 1 ? h : 0;
                p[q][0] = x + dx * c - dy * si;
                p[q][1] = y + dx * si + dy * c;
            }
            const float uv[4] = { u0 / f->texWidth, v0 / f->texHeight, u1 / f->texWidth, v1 / f->texHeight };
            quad(v + n, p, uv, color);
            n += 6;
        }
        at += gu_font_advance(f, k) * sx;
    }
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
    gu_gpu_triangles(s_fontTexture[font], v, n);
}

void menu_draw_text(int font, float x, float y, const char *s, uint32_t rgba, float sx, float sy, float degrees)
{
    if (s) draw_letters(font, x, y, s, 200, rgba, sx, sy, degrees);
}

static int draw_lines(int font, float x, float y, const char *s, uint32_t rgba, float maxWidth, float lineHeight, int align, float *widest, float degrees, int first, int count, int most_)
{
    float si = sinf(degrees * 0.01745329f), co = cosf(degrees * 0.01745329f);
    const GuFont *f = menu_font(font);
    int lines = 0;
    float most = 0;
    if (lineHeight <= 0) lineHeight = (float)f->cellHeight;
    if (maxWidth <= 0) maxWidth = 1e6f;
    while (s && *s && lines < most_) {
        while (*s == ' ') s++;
        int n = 0, fits = 0, skip = 0;
        for (;; n++) {
            bool breakHere = s[n] == '\\' && s[n + 1] == 'n';
            if (!s[n] || s[n] == ' ' || breakHere) {
                if (fits && width_of(f, s, n) > maxWidth) break;
                fits = n;
                if (!s[n] || breakHere) { skip = breakHere ? 2 : 0; break; }
            }
        }
        if (!fits && !skip) break;
        float w = width_of(f, s, fits);
        if (w > most) most = w;
        float down = (lines - first) * lineHeight;
        if (rgba & 255 && lines >= first && lines < first + count) draw_letters(font, (align ? x - w / 2 : x) - down * si, y + down * co, s, fits, rgba, 1, 1, degrees);
        s += fits + skip;
        lines++;
    }
    if (widest) *widest = most;
    return lines;
}

int menu_draw_wrapped(int font, float x, float y, const char *s, uint32_t rgba, float maxWidth, float lineHeight, int align, float *widest)
{
    return draw_lines(font, x, y, s, rgba, maxWidth, lineHeight, align, widest, 0, 0, 20, 20);
}

int menu_draw_part(int font, float x, float y, const char *s, uint32_t rgba, float maxWidth, float lineHeight, float degrees, int first, int count)
{
    return draw_lines(font, x, y, s, rgba, maxWidth, lineHeight, 0, NULL, degrees, first, count, 200);
}
