// Software version of gu_gpu.h for the PC. Runs the real app code and saves what it draws.
//   <program> <script> <output prefix>   with the game folder as GU_ROOT
// Script: a letter per frame: A B X Y, < > ^ v (d-pad), L R, [ ] (ZL ZR), . (nothing), * (save a picture),
// w s a d (left stick), i k j l (right stick)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <switch.h>
#include "../source/gu_gpu.h"

static uint8_t s_fb[GU_SCREEN_W * GU_SCREEN_H * 3];
static float   s_z[GU_SCREEN_W * GU_SCREEN_H], s_m[16];
static struct { uint8_t *px; uint32_t w, h, size; } s_tex[4096];
static int s_count, s_blend, s_sample, s_depth, s_at = -1, s_shots;
static const char *s_script, *s_prefix;

void host_script(const char *script, const char *prefix) { s_script = script; s_prefix = prefix; }
void (*g_hostFrame)(void);          // called once a frame, if set
bool appletMainLoop(void) { if (g_hostFrame) g_hostFrame(); return s_script[++s_at] != 0; }
u64 armGetSystemTick(void) { const char *ms = getenv("GU_FRAME_MS"); return (u64)(s_at + 2) * (ms ? atoi(ms) * 1000000u : 16666667u); }     // flying is quicker with 100
u64 padGetButtonsDown(PadState *p)
{
    static const char k[] = "ABXYLR[]+<>^v";
    const char *c = strchr(k, s_script[s_at]);
    static const struct { char key; u64 press; } WITH[] = {      // pressed while another is held, see below
        { '5', HidNpadButton_Right }, { '6', HidNpadButton_Up }, { '7', HidNpadButton_X }, { '8', HidNpadButton_Y }, { 't', HidNpadButton_Right }, { 'u', HidNpadButton_Left }, { 'S', HidNpadButton_L },
        { 'K', HidNpadButton_X }, { 'T', HidNpadButton_Y }, { 'O', HidNpadButton_X | HidNpadButton_A } };
    (void)p;
    for (size_t i = 0; i < sizeof(WITH) / sizeof(WITH[0]); i++) if (WITH[i].key == s_script[s_at]) return s_at && s_script[s_at - 1] == s_script[s_at] && strchr("SKTO", s_script[s_at]) ? 0 : WITH[i].press;
    return c ? (u64)1 << (c - k) : 0;
}

static char held(void) { int n = s_at; while (n > 0 && s_script[n] == '*') n--; return s_script[n] ? s_script[n] : '.'; }          // a picture does not let go of anything
u64 padGetButtons(PadState *p)
{
    static const struct { const char *keys; u64 held; } HOLD[] = {
        { "567890()", HidNpadButton_ZR },                       // with 5 to 8 right, up, X or Y pressed; with the others the stick to the left, right, up, down
        { "e1234", HidNpadButton_ZR | HidNpadButton_X },        // e, 1 to 4: the stick alone, left, right, up, down
        { "P", HidNpadButton_B }, { "Q", HidNpadButton_ZL },    // while walking ahead
        { "rtu", HidNpadButton_R },                             // t, u: right, left pressed
        { "S", HidNpadButton_L }, { "K", HidNpadButton_X }, { "T", HidNpadButton_Y }, { "O", HidNpadButton_ZL | HidNpadButton_X | HidNpadButton_A } };
    for (size_t i = 0; i < sizeof(HOLD) / sizeof(HOLD[0]); i++) if (strchr(HOLD[i].keys, held())) return HOLD[i].held | padGetButtonsDown(p);
    return padGetButtonsDown(p);
}

HidAnalogStickState padGetStickPos(PadState *p, int i)
{
    HidAnalogStickState s = { 0, 0 };
    const char *keys = i ? "ljik" : "daws", *c = strchr(keys, !i && (held() == 'P' || held() == 'Q') ? 'w' : held());
    int n = c && *c ? (int)(c - keys) : -1;
    (void)p;
    if (!i && held() >= '1' && held() <= '4') n = "1023"[held() - '1'] - '0';
    if (!i && strchr("90()", held())) n = (int)(strchr("90()", held()) - "90()");       // L and the stick: right, left, up, down
    if (n == 0 || n == 1) s.x = n ? -32767 : 32767;
    if (n == 2 || n == 3) s.y = n == 3 ? -32767 : 32767;
    return s;
}

bool gu_gpu_init(void)
{
    uint32_t white[16]; memset(white, 255, sizeof(white));
    GuTexture t = { .format = GU_TEX_BGRA8, .width = 4, .height = 4, .mips = 1, .mip = { (uint8_t *)white } };
    gu_gpu_texture(&t);
    gu_gpu_screen_texture();          // the screen's copy, kept like white
    return true;
}
void gu_gpu_exit(void) {}
int gu_gpu_texture(const GuTexture *t)
{
    if (s_count == 4096) return 0;
    s_tex[s_count].w = t->width; s_tex[s_count].h = t->height; s_tex[s_count].size = 0;
    for (int i = 0; i < t->mips; i++) s_tex[s_count].size += gu_texture_mip_size(t, i);
    s_tex[s_count].px = malloc(t->width * t->height * 4);
    gu_texture_decode(t, 0, s_tex[s_count].px);
    return s_count++;
}
int gu_gpu_video(int w, int h)
{
    s_tex[s_count].w = w; s_tex[s_count].h = h; s_tex[s_count].size = w * h * 4; s_tex[s_count].px = calloc(w * h, 4);
    return s_count++;
}
void gu_gpu_video_picture(int t, const uint8_t *p, int w, int h)
{
    if (t > 0) for (int y = 0; y < h; y++) memcpy(s_tex[t].px + y * s_tex[t].w * 4, p + y * w * 4, w * 4);
}
static int s_screenTex;
int gu_gpu_screen_texture(void)
{
    if (!s_screenTex && s_count < 4096) { s_tex[s_count].w = GU_SCREEN_W; s_tex[s_count].h = GU_SCREEN_H; s_tex[s_count].size = 0; s_tex[s_count].px = calloc(GU_SCREEN_W * GU_SCREEN_H, 4); s_screenTex = s_count++; }
    return s_screenTex;
}
void gu_gpu_screen_copy(void)
{
    if (!s_screenTex) return;
    for (int i = 0; i < GU_SCREEN_W * GU_SCREEN_H; i++) { memcpy(s_tex[s_screenTex].px + 4 * i, s_fb + 3 * i, 3); s_tex[s_screenTex].px[4 * i + 3] = 255; }
}
int gu_gpu_texture_mark(void) { return s_count; }
void gu_gpu_texture_free_to(int m) { if (s_screenTex && m <= s_screenTex) m = s_screenTex + 1; while (s_count > m) free(s_tex[--s_count].px); }
uint32_t gu_gpu_texture_bytes(void) { uint32_t n = 0; for (int i = 0; i < s_count; i++) n += s_tex[i].size; return n; }

void gu_gpu_begin(float r, float g, float b)
{
    for (int i = 0; i < GU_SCREEN_W * GU_SCREEN_H; i++) {
        s_fb[3 * i] = (uint8_t)(r * 255); s_fb[3 * i + 1] = (uint8_t)(g * 255); s_fb[3 * i + 2] = (uint8_t)(b * 255); s_z[i] = 1.0f;
    }
    gu_gpu_matrix(NULL);
    gu_gpu_mesh_bones(NULL, 0);
    gu_gpu_mesh_lighting(&(GuLighting){ .lamp = 1.0f });
}
void gu_gpu_end(void)
{
    if (s_script[s_at] != '*') return;
    char n[300]; sprintf(n, "%s%d.ppm", s_prefix, s_shots++);
    FILE *f = fopen(n, "wb"); fprintf(f, "P6\n%d %d\n255\n", GU_SCREEN_W, GU_SCREEN_H); fwrite(s_fb, 1, sizeof(s_fb), f); fclose(f);
}
void gu_gpu_clear_depth(void) { for (int i = 0; i < GU_SCREEN_W * GU_SCREEN_H; i++) s_z[i] = 1.0f; }
void gu_gpu_matrix(const float *m)
{
    static const float pixels[16] = { 2.0f / GU_SCREEN_W, 0, 0, 0,   0, -2.0f / GU_SCREEN_H, 0, 0,   0, 0, 1, 0,   -1, 1, 0, 1 };
    memcpy(s_m, m ? m : pixels, sizeof(s_m));
}
void gu_gpu_state(GuBlend b, GuSampling s, bool d) { s_blend = b; s_sample = s; s_depth = d; }
void gu_gpu_depth_write(bool on) { if (s_depth) s_depth = on ? 1 : 2; }

static void fetch(int t, float u, float v, float *o)
{
    int w = (int)s_tex[t].w, h = (int)s_tex[t].h;
    float x = u * w, y = v * h;
    bool near_ = s_sample == GU_SAMPLE_PIXELS;
    if (!near_) { x -= 0.5f; y -= 0.5f; }
    int ix = (int)floorf(x), iy = (int)floorf(y);
    float fx = near_ ? 0 : x - ix, fy = near_ ? 0 : y - iy;
    for (int c = 0; c < 4; c++) o[c] = 0;
    for (int k = 0; k < 4; k++) {
        int a = ix + (k & 1), b = iy + (k >> 1);
        float f = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy);
        if (s_sample == GU_SAMPLE_REPEAT) { a = ((a % w) + w) % w; b = ((b % h) + h) % h; }
        a = a < 0 ? 0 : a >= w ? w - 1 : a; b = b < 0 ? 0 : b >= h ? h - 1 : b;
        for (int c = 0; c < 4; c++) o[c] += f * s_tex[t].px[4 * (b * w + a) + c] / 255.0f;
    }
}

static GuMeshVertex *s_gv; static uint32_t *s_gi, s_gvn, s_gin, s_gcn; static uint8_t (*s_gc)[4]; static GuLighting s_light;
void gu_gpu_mesh_lighting(const GuLighting *l) { s_light = *l; }
static float s_meshScreen[16], s_meshView[16];
static float s_bones[GU_MAX_BONES][12]; static int s_boneCount;
void gu_gpu_mesh_bones(const float (*m)[12], int n) { s_boneCount = m ? n : 0; if (m) memcpy(s_bones, m, (size_t)n * 48); }
static void skin(GuMeshVertex *o, float *nrm)
{
    float p[3] = { 0 }, n[3] = { 0 }, all = 0;
    for (int i = 0; i < 4; i++) { float w = o->weight[i] / 255.0f; if (!w || !s_boneCount) continue; all += w; const float *m = s_bones[o->bone[i]];
        for (int c = 0; c < 3; c++) { p[c] += w * (o->pos[0] * m[c] + o->pos[1] * m[3 + c] + o->pos[2] * m[6 + c] + m[9 + c]); n[c] += w * (nrm[0] * m[c] + nrm[1] * m[3 + c] + nrm[2] * m[6 + c]); } }
    if (all > 0) { for (int c = 0; c < 3; c++) p[c] /= all; memcpy(o->pos, p, 12); memcpy(nrm, n, 12); }
}
static const GuSurface *s_surf;        // set while a model is drawn: the mesh shader, done by hand
typedef struct { GuVertex v; float nrm[3], uv2[2], uv3[2], light[4], pos[3]; } Corner;
static const Corner *s_corner;

bool gu_gpu_geometry(const GuMesh *m, GuGeometry *g)
{
    s_gv = realloc(s_gv, (s_gvn + m->vertexCount + 1) * sizeof(*s_gv)); s_gi = realloc(s_gi, (s_gin + m->indexCount + 1) * 4);
    memcpy(s_gv + s_gvn, m->vertices, m->vertexCount * sizeof(*s_gv)); memcpy(s_gi + s_gin, m->indices, m->indexCount * 4);
    uint8_t *c = malloc(m->vertexCount * 4 + 4); for (uint32_t i = 0; i < m->vertexCount; i++) memcpy(c + 4 * i, m->vertices[i].color, 4);
    gu_gpu_colors(c, m->vertexCount, &g->color); free(c);
    g->vertex = s_gvn; g->index = s_gin; s_gvn += m->vertexCount; s_gin += m->indexCount;
    return true;
}
bool gu_gpu_colors(const uint8_t *c, uint32_t n, uint32_t *at)
{
    s_gc = realloc(s_gc, (s_gcn + n + 1) * 4); memcpy(s_gc + s_gcn, c, n * 4); *at = s_gcn; s_gcn += n;
    return true;
}
uint32_t gu_gpu_geometry_bytes(void) { return s_gvn * (uint32_t)sizeof(GuMeshVertex) + (s_gin + s_gcn) * 4; }
void gu_gpu_geometry_free_all(void) { s_gvn = s_gin = s_gcn = 0; }
void gu_gpu_mesh_matrices(const float *a, const float *b) { memcpy(s_meshScreen, a, 64); memcpy(s_meshView, b, 64); }
void gu_gpu_mesh(const GuGeometry *g, uint32_t first, uint32_t count, const GuSurface *s)
{
    float keep[16]; memcpy(keep, s_m, 64); memcpy(s_m, s_meshScreen, 64);
    s_blend = s->blend; s_sample = GU_SAMPLE_REPEAT; s_depth = s->blend == GU_BLEND_NONE ? 1 : 2; s_surf = s;
    for (uint32_t i = 0; i + 2 < count; i += 3) {
        Corner in[3], out[4]; int n = 0; float d[3];
        for (int k = 0; k < 3; k++) {
            uint32_t at = s_gi[g->index + first + i + k];
            GuMeshVertex ov = s_gv[g->vertex + at], *o = &ov; Corner *q = &in[k]; const uint8_t *col = s_gc[g->color + at];
            float on[3]; for (int c = 0; c < 3; c++) on[c] = o->normal[c] / 127.5f - 1;
            skin(o, on);
            memcpy(q->v.pos, o->pos, 12); for (int c = 0; c < 2; c++) q->v.uv[c] = o->uv[c] + s->scroll[c]; memset(q->v.color, 255, 3); q->v.color[3] = col[3];
            memcpy(q->uv2, o->uv2, 8); memcpy(q->uv3, o->uv3, 8);
            for (int c = 0; c < 3; c++) q->light[c] = col[2 - c] / 255.0f * s_light.baked + s_light.ambient[c];
            q->light[3] = col[3] / 255.0f;
            for (int r = 0; r < 3; r++) { q->nrm[r] = 0; q->pos[r] = s_meshView[12 + r]; for (int c = 0; c < 3; c++) { q->nrm[r] += s_meshView[4 * c + r] * on[c]; q->pos[r] += s_meshView[4 * c + r] * o->pos[c]; } }
            d[k] = s_m[2] * o->pos[0] + s_m[6] * o->pos[1] + s_m[10] * o->pos[2] + s_m[14];
        }
        for (int k = 0; k < 3; k++) {           // cut at the nearest distance
            int e = (k + 1) % 3;
            if (d[k] >= 0) out[n++] = in[k];
            if ((d[k] >= 0) != (d[e] >= 0)) {
                float f = d[k] / (d[k] - d[e]); Corner *q = &out[n++]; *q = in[k];
                #define MIX(m, c) for (int z = 0; z < c; z++) q->m[z] += (in[e].m[z] - in[k].m[z]) * f
                MIX(v.pos, 3); MIX(v.uv, 2); MIX(nrm, 3); MIX(uv2, 2); MIX(uv3, 2); MIX(light, 4); MIX(pos, 3);
            }
        }
        for (int k = 2; k < n; k++) {
            Corner t[3] = { out[0], out[k - 1], out[k] }; GuVertex v[3] = { t[0].v, t[1].v, t[2].v };
            s_corner = t; gu_gpu_triangles(s->texture, v, 3);
        }
    }
    s_surf = NULL; memcpy(s_m, keep, 64);
}
static float clamp1(float f) { return f < 0 ? 0 : f > 1 ? 1 : f; }
static bool shade(float *c, const float *w, const float *inv, float q)
{
    const GuSurface *s = s_surf; float a[14] = { 0 }, around[4], over[4], map[4];
    if (c[3] < s->cutout) return false;
    for (int k = 0; k < 3; k++) { const float *f = s_corner[k].nrm, z = w[k] * inv[k] / q; for (int r = 0; r < 14; r++) a[r] += z * f[r]; }
    const float *uv2 = a + 3, *uv3 = a + 5, *light = a + 7, *pos = a + 11; float *n = a;
    float l = sqrtf(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); if (l > 0) for (int r = 0; r < 3; r++) n[r] /= l;
    float lamp = (0.35f + 0.75f * (0.5f + 0.5f * (n[0] * -0.37f + n[1] * 0.56f + n[2] * -0.74f))) * s_light.lamp;
    fetch(s->second, uv2[0], uv2[1], over); fetch(s->second, n[0] * 0.5f + 0.5f, n[1] * -0.5f + 0.5f, around);
    if (s->lightMapUv3) fetch(s->lightMap, uv3[0], uv3[1], map); else fetch(s->lightMap, uv2[0], uv2[1], map);
    float range = s_light.fogTo - s_light.fogFrom, away = sqrtf(pos[0] * pos[0] + pos[1] * pos[1] + pos[2] * pos[2]);
    float clear = fmaxf(1 - s_light.fogAmount, 1 - clamp1(range > 0 ? (away - s_light.fogFrom) / range : 0)), ta = c[3];
    for (int r = 0; r < 3; r++) {
        float v = 1 + (clamp1(light[r] + lamp) - 1) * s->lit, x = c[r];
        v += (1 - v) * s->glow * ta;
        x += (over[r] - x) * over[3] * s->overlay; x += (around[r] - x) * around[3] * s->mirror;
        x = (x * v + around[r] * ta * s->shine) * map[r];
        c[r] = clamp1(s_light.fogColor[r] * (s->blend != GU_BLEND_ADD) * (1 - clear) + x * clear);
    }
    if (s->vertexAlpha) c[3] = light[3];
    c[3] *= 1 - s->faded;
    return true;
}

void gu_gpu_triangles(int tex, const GuVertex *v, int count)
{
    if (s_script[s_at] != '*') return;          // nobody will see this frame
    if (tex < 0 || tex >= s_count) tex = 0;
    for (int i = 0; i + 2 < count; i += 3) {
        float p[3][4], sx[3], sy[3];
        bool skip = false;
        for (int k = 0; k < 3; k++) {
            for (int r = 0; r < 4; r++) p[k][r] = s_m[r] * v[i + k].pos[0] + s_m[4 + r] * v[i + k].pos[1] + s_m[8 + r] * v[i + k].pos[2] + s_m[12 + r];
            if (p[k][3] < 1e-4f) skip = true;       // gu_gpu_mesh has cut these already
            sx[k] = (p[k][0] / p[k][3] + 1) * GU_SCREEN_W / 2; sy[k] = (1 - p[k][1] / p[k][3]) * GU_SCREEN_H / 2;
        }
        float area = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0]);
        if (skip || area == 0 || (s_surf && !s_surf->twoSided && area > 0)) continue;
        int x0 = (int)fmaxf(0, floorf(fminf(sx[0], fminf(sx[1], sx[2])))), x1 = (int)fminf(GU_SCREEN_W - 1, ceilf(fmaxf(sx[0], fmaxf(sx[1], sx[2]))));
        int y0 = (int)fmaxf(0, floorf(fminf(sy[0], fminf(sy[1], sy[2])))), y1 = (int)fminf(GU_SCREEN_H - 1, ceilf(fmaxf(sy[0], fmaxf(sy[1], sy[2]))));
        for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
            float X = x + 0.5f, Y = y + 0.5f, w[3];
            w[0] = ((sx[1] - X) * (sy[2] - Y) - (sx[2] - X) * (sy[1] - Y)) / area;
            w[1] = ((sx[2] - X) * (sy[0] - Y) - (sx[0] - X) * (sy[2] - Y)) / area;
            w[2] = 1 - w[0] - w[1];
            if (w[0] < 0 || w[1] < 0 || w[2] <= 0) continue;
            float z = 0, q = 0, a[6] = { 0 }, c[4];
            for (int k = 0; k < 3; k++) {
                float f = w[k] / p[k][3]; q += f; z += w[k] * p[k][2] / p[k][3];
                a[0] += f * v[i + k].uv[0]; a[1] += f * v[i + k].uv[1];
                for (int n = 0; n < 4; n++) a[2 + n] += f * v[i + k].color[n] / 255.0f;
            }
            int at = y * GU_SCREEN_W + x;
            if (z < 0 || z > 1 || (s_depth && z > s_z[at])) continue;
            fetch(tex, a[0] / q, a[1] / q, c);
            for (int n = 0; n < 4; n++) c[n] *= a[2 + n] / q;
            if (s_surf) { float inv[3] = { 1 / p[0][3], 1 / p[1][3], 1 / p[2][3] }; if (!shade(c, w, inv, q)) continue; }
            if (s_depth == 1) s_z[at] = z;
            for (int n = 0; n < 3; n++) {
                float d = s_fb[3 * at + n] / 255.0f;
                d = s_blend == GU_BLEND_NONE ? c[n] : s_blend == GU_BLEND_ADD ? d + c[n] * c[3] : c[n] * c[3] + d * (1 - c[3]);
                s_fb[3 * at + n] = (uint8_t)(fminf(d, 1) * 255 + 0.5f);
            }
        }
    }
}
