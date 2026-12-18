// Screen effects. See gu_screenfx.h.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include "gu_screenfx.h"
#include "gu_gpu.h"
#include "gu_haze.h"
#include "gu_texture.h"
#include "gu_weather.h"

enum { BLOOM, FOG, FEEDBACK, CCTV, RADIAL, BLUR, FADE, HAZE, DEPTH, RAIN, SNOW, SMOKE, KINDS };
static const char *const KIND[KINDS] = { "Bloom", "Fog", "Feedback", "ClosedCircuitTV", "RadialBlur", "FullScreenBlur", "FullScreenFade", "HeatHaze", "DepthBlur",
    "WeatherRain", "WeatherSnow", "WeatherFog" };
#define VALUES 10
#define MAX_ENTRIES 96

typedef struct {
    int   kind;
    bool  global, on;           // global: set at the start. on: it switches its kind on, else off
    char  name[40];
    float seconds, v[VALUES];
    int   texture[2];           // CCTV: the noise and the bars. 0 = none
    char  sound[40];            // rain: what is heard
} Entry;

// What each kind shows now: its values go from what they were to the entry's, and so does how much it shows
typedef struct {
    bool  set;
    float from[VALUES], to[VALUES], now[VALUES];
    float wFrom, wTo, w;        // how much it shows, 0 to 1
    float t, len;
    int   texture[2];
    char  sound[40];
} State;

static Entry *s_e;
static int    s_count;
static State  s_k[KINDS];
static float  s_clock, s_noiseAt;
static float  s_noise[2];       // where the noise picture is taken from
static int    s_weatherTex[GU_WEATHER_TEXTURES];   // WeatherTextures: snow, rain, rain sheet, splash, fog. 0 = none
static bool   s_weatherTexSet;

static const GuPakRecord *s_records;
static int s_recordCount;

static int texture_of(const char *name)
{
    char path[160];
    snprintf(path, sizeof(path), "%s.stx", name);
    const GuPakRecord *r = gu_pak_find(s_records, s_recordCount, path);
    if (!r || !r->size) {
        snprintf(path, sizeof(path), "interfc\\gui\\%s.stx", name);
        r = gu_pak_find(s_records, s_recordCount, path);
    }
    if (!r || !r->size) {                       // the weather's are in textures\particlesynth\...
        size_t n = strlen(name);
        for (int i = 0; i < s_recordCount && (!r || !r->size); i++) {
            const char *f = s_records[i].name;
            size_t l = strlen(f);
            if (l > n + 4 && f[l - n - 5] == '\\' && !strncasecmp(f + l - n - 4, name, n) && !strcasecmp(f + l - 4, ".stx")) r = &s_records[i];
        }
    }
    GuTexture t;
    return r && r->size && gu_texture_parse(r->data, r->size, &t) ? gu_gpu_texture(&t) : 0;
}

static uint32_t u32_at(const uint8_t *p) { return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }
static float f32_at(const uint8_t *p) { uint32_t u = u32_at(p); float f; memcpy(&f, &u, 4); return isfinite(f) ? f : 0; }

// An entry starts with its kind and its name, each a u32 length and the letters. -1 if none starts at p
static int kind_at(const uint8_t *p, const uint8_t *end)
{
    if (end - p < 9) return -1;
    uint32_t n = u32_at(p);
    for (int k = 0; k < KINDS; k++) {
        if (n != strlen(KIND[k]) || (size_t)(end - p) < 8 + n || memcmp(p + 4, KIND[k], n)) continue;
        uint32_t m = u32_at(p + 4 + n);
        if (m && m < 40 && (size_t)(end - p) >= 8 + n + m) return k;
    }
    return -1;
}

// WeatherTextures: it has no name, so kind_at does not see it
static bool textures_at(const uint8_t *p, const uint8_t *end) { return end - p >= 27 && u32_at(p) == 15 && !memcmp(p + 4, "WeatherTextures", 15) && u32_at(p + 19) == 0; }

// A string of the values: a u32 length and the letters. Its length, or -1
static int string_at(const uint8_t *p, const uint8_t *end, char *out, size_t room)
{
    if (end - p < 4) return -1;
    uint32_t n = u32_at(p);
    if (n > 120 || (size_t)(end - p) < 4 + n) return -1;
    size_t c = n < room - 1 ? n : room - 1;
    memcpy(out, p + 4, c);
    out[c] = 0;
    return (int)(4 + n);
}

// The entries of one list, the Global group first. Each entry's values run up to the next one, so a longer one
// (the intro's bloom, with its weather) is read as far as it is known
static void read_list(const uint8_t *data, size_t size)
{
    const uint8_t *end = data + size, *p = data;
    int group = 0;              // 1 Global, 2 Triggerable
    while (p < end && s_count < MAX_ENTRIES) {
        if (end - p >= 15 && u32_at(p) == 6 && !memcmp(p + 4, "Global", 6)) { if (!group) group = 1; p += 10; continue; }
        if (end - p >= 15 && u32_at(p) == 11 && !memcmp(p + 4, "Triggerable", 11)) { group = 2; p += 15; continue; }
        if (group && textures_at(p, end)) {
            const uint8_t *q = p + 27;
            for (int i = 0; i < GU_WEATHER_TEXTURES; i++) {
                char name[64];
                int n = string_at(q, end, name, sizeof(name));
                if (n < 0) break;
                q += n;
                if (!s_weatherTexSet && *name) s_weatherTex[i] = texture_of(name);   // the level's own, read first
            }
            s_weatherTexSet = true;
            p = q;
            continue;
        }
        int k = kind_at(p, end);
        if (k < 0 || !group) { p++; continue; }
        Entry *e = &s_e[s_count];
        memset(e, 0, sizeof(*e));
        e->kind = k;
        e->global = group == 1;
        p += 4 + strlen(KIND[k]);
        string_at(p, end, e->name, sizeof(e->name));
        p += 4 + u32_at(p);
        const uint8_t *next = p;
        while (next < end && kind_at(next, end) < 0 && !textures_at(next, end) && !(end - next >= 15 && u32_at(next) == 11 && !memcmp(next + 4, "Triggerable", 11))) next++;
        if (next - p < 8) { p = next; continue; }
        e->seconds = f32_at(p);
        e->on = u32_at(p + 4) != 0;
        const uint8_t *v = p + 8;
        char text[2][64] = { "", "" };
        switch (k) {
        case BLOOM: {               // u32, the quality ("Low", "High"), then four: 0, and a colour
            int n = next - v >= 8 ? string_at(v + 4, next, text[0], sizeof(text[0])) : -1;
            if (n > 0 && next - (v + 4 + n) >= 16) for (int i = 0; i < 4; i++) e->v[i] = f32_at(v + 4 + n + 4 * i);
            break;
        }
        case FOG: case HAZE:        // six: from, to, amount, colour. Haze: three sizes, then how much, how quick and how wide
            for (int i = 0; i < 6 && next - v >= 4 * (i + 1); i++) e->v[i] = f32_at(v + 4 * i);
            break;
        case FEEDBACK: case BLUR:   // one: how much
            if (next - v >= 4) e->v[0] = f32_at(v);
            break;
        case CCTV: {                // three: how much, how bright, how often it changes; the noise and the bars
            for (int i = 0; i < 3 && next - v >= 4 * (i + 1); i++) e->v[i] = f32_at(v + 4 * i);
            int n = next - v >= 12 ? string_at(v + 12, next, text[0], sizeof(text[0])) : -1;
            if (n > 0) string_at(v + 12 + n, next, text[1], sizeof(text[1]));
            break;
        }
        case RADIAL:                // two: how much larger, across and up; the picture it is shaped by
            for (int i = 0; i < 2 && next - v >= 4 * (i + 1); i++) e->v[i] = f32_at(v + 4 * i);
            break;
        case FADE:                  // four: how much, and the colour
            for (int i = 0; i < 4 && next - v >= 4 * (i + 1); i++) e->v[i] = f32_at(v + 4 * i);
            break;
        case RAIN: case SNOW:       // with fog or not; how much, at least, every so many seconds; the wind: which way, how strong, every so
                                    // many seconds; rain: its sound; how much fog. See GU_WEATHER_... for where each goes
            if (next - v >= 36) {
                e->v[GU_WEATHER_FOG_ON] = u32_at(v) ? 1.0f : 0.0f;
                for (int i = 0; i < 8; i++) e->v[i] = f32_at(v + 4 + 4 * i);
                const uint8_t *q = v + 36;
                if (k == RAIN) { int n = string_at(q, next, e->sound, sizeof(e->sound)); q += n > 0 ? n : 0; }
                e->v[GU_WEATHER_FOG] = next - q >= 4 ? f32_at(q) : 1.0f;
            }
            break;
        case SMOKE:                 // the wind: which way, how strong, every so many seconds; how much
            if (next - v >= 20) {
                for (int i = 0; i < 4; i++) e->v[GU_WEATHER_WIND + i] = f32_at(v + 4 * i);
                e->v[GU_WEATHER_AMOUNT] = e->v[GU_WEATHER_LEAST] = f32_at(v + 16);
                e->v[GU_WEATHER_FOG] = 1;
            }
            break;
        default: break;
        }
        for (int i = 0; i < 2; i++) if (*text[i] && k == CCTV) e->texture[i] = texture_of(text[i]);
        s_count++;
        p = next;
    }
}

static void apply(const Entry *e, bool now)
{
    State *s = &s_k[e->kind];
    memcpy(s->from, s->set ? s->now : e->v, sizeof(s->from));
    memcpy(s->to, e->v, sizeof(s->to));
    if (!e->on) memcpy(s->to, s->from, sizeof(s->to));        // going: it keeps how it looks while it fades
    s->wFrom = s->w;
    s->wTo = e->on ? 1.0f : 0.0f;
    s->t = 0;
    s->len = now ? 0 : e->seconds;
    if (e->on) { s->texture[0] = e->texture[0]; s->texture[1] = e->texture[1]; memcpy(s->sound, e->sound, sizeof(s->sound)); }
    s->set = true;
    if (s->len <= 0.001f) { memcpy(s->now, s->to, sizeof(s->now)); s->w = s->wTo; s->len = 0; }
}

void gu_screenfx_load(const GuPakRecord *records, int count, const void *level, size_t levelSize)
{
    gu_screenfx_free();
    s_records = records;
    s_recordCount = count;
    s_e = calloc(MAX_ENTRIES, sizeof(Entry));
    if (!s_e) return;
    const GuPakRecord *g = gu_pak_find(records, count, "levels\\sfx\\global_sfx.xbl_xml");
    if (level) read_list(level, levelSize);         // the level's own first: its names are found first
    if (g && g->size) read_list(g->data, g->size);
    for (int i = s_count - 1; i >= 0; i--) if (s_e[i].global && !s_k[s_e[i].kind].set) apply(&s_e[i], true);   // the level's own win
    s_records = NULL;
    s_recordCount = 0;
}

void gu_screenfx_free(void)
{
    free(s_e);
    s_e = NULL;
    s_count = 0;
    memset(s_k, 0, sizeof(s_k));
    memset(s_weatherTex, 0, sizeof(s_weatherTex));
    s_weatherTexSet = false;
}

bool gu_screenfx_set(const char *name)
{
    char kind[40] = "";
    if (!strncasecmp(name, "SFX_", 4)) name += 4;
    const char *colon = strchr(name, ':');
    if (colon) { size_t n = (size_t)(colon - name) < sizeof(kind) - 1 ? (size_t)(colon - name) : sizeof(kind) - 1; memcpy(kind, name, n); kind[n] = 0; name = colon + 1; }
    int want = -1;
    for (int k = 0; *kind && k < KINDS; k++) if (!strcasecmp(kind, KIND[k])) want = k;
    if (*kind && want < 0) return false;                       // a kind there is none of
    bool found = false;
    unsigned done = 0;
    for (int i = 0; i < s_count; i++) {
        const Entry *e = &s_e[i];
        if ((want >= 0 && e->kind != want) || strcasecmp(e->name, name) || (done >> e->kind & 1)) continue;
        apply(e, false);
        done |= 1u << e->kind;                                  // the level's own, if both have one
        found = true;
    }
    if (!found && strncasecmp(name, "Global-", 7)) {         // "EndLevelBloom" is the global list's "Global-EndLevelBloom"
        char full[64];
        snprintf(full, sizeof(full), "%s%s%s:Global-%s", *kind ? "SFX_" : "", kind, *kind ? "" : "", name);
        return gu_screenfx_set(*kind ? full : full + 1);
    }
    return found;
}

void gu_screenfx_step(float seconds)
{
    s_clock += seconds;
    gu_weather_step(seconds);
    for (int k = 0; k < KINDS; k++) {
        State *s = &s_k[k];
        if (!s->set) continue;
        float f = 1;
        if (s->len > 0) { s->t += seconds; f = s->t >= s->len ? 1 : s->t / s->len; if (f >= 1) s->len = 0; }
        for (int i = 0; i < VALUES; i++) s->now[i] = s->from[i] + (s->to[i] - s->from[i]) * f;
        s->w = s->wFrom + (s->wTo - s->wFrom) * f;
    }
    const State *c = &s_k[CCTV];
    float often = fabsf(c->now[2]);
    if (often < 1) often = 12;
    if (s_clock - s_noiseAt > 1 / often || s_clock < s_noiseAt) {
        s_noiseAt = s_clock;
        s_noise[0] = (float)rand() / (float)RAND_MAX;
        s_noise[1] = (float)rand() / (float)RAND_MAX;
    }
}

void gu_screenfx_fog(const GuLevelFog *level, GuLevelFog *out)
{
    const State *s = &s_k[FOG];
    *out = *level;
    if (!s->set) return;
    out->on = s->w > 0.01f && s->now[1] > s->now[0];
    out->from = s->now[0];
    out->to = s->now[1];
    out->amount = s->now[2] * s->w;
    memcpy(out->color, s->now + 3, 12);
}

static bool showing(int k) { return s_k[k].set && s_k[k].w > 0.01f; }

static uint8_t byte(float f) { f *= 255; return (uint8_t)(f < 0 ? 0 : f > 255 ? 255 : f); }

// The whole screen, a picture on it: u0, v0 to u1, v1 of it, moved by dx, dy pixels
static void cover(int texture, float u0, float v0, float u1, float v1, float dx, float dy, const float *rgba)
{
    uint8_t c[4] = { byte(rgba[0]), byte(rgba[1]), byte(rgba[2]), byte(rgba[3]) };
    float x0 = dx, y0 = dy, x1 = GU_SCREEN_W + dx, y1 = GU_SCREEN_H + dy;
    GuVertex v[6] = {
        { { x0, y0, 0 }, { u0, v0 }, { c[0], c[1], c[2], c[3] } }, { { x1, y0, 0 }, { u1, v0 }, { c[0], c[1], c[2], c[3] } }, { { x1, y1, 0 }, { u1, v1 }, { c[0], c[1], c[2], c[3] } },
        { { x0, y0, 0 }, { u0, v0 }, { c[0], c[1], c[2], c[3] } }, { { x1, y1, 0 }, { u1, v1 }, { c[0], c[1], c[2], c[3] } }, { { x0, y1, 0 }, { u0, v1 }, { c[0], c[1], c[2], c[3] } } };
    gu_gpu_triangles(texture, v, 6);
}

// The picture, larger by sx, sy about the middle, seen more the farther from the middle: a blur of speed
static void radial(int screen, float sx, float sy, float amount)
{
    enum { C = 16, R = 9 };
    static GuVertex v[C * R * 6];
    int n = 0;
    for (int r = 0; r < R; r++) for (int c = 0; c < C; c++) {
        GuVertex k[4];
        for (int j = 0; j < 4; j++) {
            float x = (float)(c + (j & 1)) / C, y = (float)(r + (j >> 1)) / R, dx = x - 0.5f, dy = y - 0.5f;
            float d = (sqrtf(dx * dx + dy * dy) - 0.25f) / 0.45f;    // nothing in the middle, most in the corners
            if (d < 0) d = 0;
            k[j] = (GuVertex){ { x * GU_SCREEN_W, y * GU_SCREEN_H, 0 }, { 0.5f + dx / sx, 0.5f + dy / sy }, { 255, 255, 255, byte(amount * (d > 1 ? 1 : d * d)) } };
        }
        v[n++] = k[0]; v[n++] = k[1]; v[n++] = k[3];
        v[n++] = k[0]; v[n++] = k[3]; v[n++] = k[2];
    }
    gu_gpu_triangles(screen, v, n);
}

void gu_screenfx_draw(void)
{
    int screen = gu_gpu_screen_texture();
    bool copied = false;
    gu_weather_draw_screen();
    gu_gpu_matrix(NULL);
    if (showing(HAZE)) {                    // the whole picture wobbles: the ghost yard
        const State *s = &s_k[HAZE];
        gu_haze_screen(s->now[3] * 10 * s->w, s->now[4] > 0 ? s->now[4] : 0.5f);
        gu_haze_draw(NULL, 1.0f / 30);
        gu_haze_screen(0, 0);
        copied = true;
    }
    gu_gpu_matrix(NULL);
    if (screen && showing(FEEDBACK) && !copied && gu_haze_count() == 0) {      // the last picture stays a while: trails
        float c[4] = { 1, 1, 1, s_k[FEEDBACK].now[0] * 0.6f * s_k[FEEDBACK].w };
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
        cover(screen, 0, 0, 1, 1, 0, 0, c);
    }
    if (screen && (showing(BLUR) || showing(RADIAL) || showing(BLOOM))) { gu_gpu_screen_copy(); copied = true; }
    if (screen && showing(BLUR)) {
        float a = s_k[BLUR].now[0] * s_k[BLUR].w;
        static const float AT[4][2] = { { 3, 0 }, { -3, 0 }, { 0, 3 }, { 0, -3 } };
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
        for (int i = 0; i < 4; i++) { float c[4] = { 1, 1, 1, a / (float)(i + 2) }; cover(screen, 0, 0, 1, 1, AT[i][0], AT[i][1], c); }
    }
    if (screen && showing(RADIAL)) {
        const State *s = &s_k[RADIAL];
        float sx = s->now[0] > 0.5f ? s->now[0] : 1, sy = s->now[1] > 0.5f ? s->now[1] : 1;
        if (fabsf(sx - 1) > 0.001f || fabsf(sy - 1) > 0.001f) {
            gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
            radial(screen, sx, sy, 0.35f * s->w);  // one light pass: the camera's is a zoom of 3 %
        }
    }
    if (screen && showing(BLOOM)) {         // what is bright shines over its edges
        const State *s = &s_k[BLOOM];
        float c[4] = { s->now[1] * 0.45f * s->w, s->now[2] * 0.45f * s->w, s->now[3] * 0.45f * s->w, 1 };
        if (c[0] + c[1] + c[2] > 0.01f) {
            gu_gpu_state(GU_BLEND_ADD, GU_SAMPLE_CLAMP, false);
            float h[4] = { c[0] * 0.5f, c[1] * 0.5f, c[2] * 0.5f, 1 };
            cover(screen, 0, 0, 1, 1, 2, 2, h);
            cover(screen, 0, 0, 1, 1, -2, -2, h);
        }
    }
    if (showing(CCTV)) {                    // grain, and the bars of a bad picture
        const State *s = &s_k[CCTV];
        float a = s->now[0] * s->w * 0.3f;
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_REPEAT, false);
        if (s->texture[0] && a > 0.005f) { float c[4] = { 1, 1, 1, a }; cover(s->texture[0], s_noise[0], s_noise[1], s_noise[0] + 5, s_noise[1] + 3, 0, 0, c); }
        if (s->texture[1] && a > 0.005f) { float c[4] = { 1, 1, 1, a * 0.8f }, y = fmodf(s_clock * 0.3f, 1); cover(s->texture[1], 0, y, 1, y + 1, 0, 0, c); }
    }
    if (showing(FADE)) {
        const State *s = &s_k[FADE];
        float c[4] = { s->now[1], s->now[2], s->now[3], s->now[0] * s->w };
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
        if (c[3] > 0.005f) cover(0, 0, 0, 1, 1, 0, 0, c);
    }
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
}

int gu_screenfx_count(void) { return s_count; }

bool gu_screenfx_weather(int which, GuWeatherNow *out)
{
    static const int K[3] = { RAIN, SNOW, SMOKE };
    memset(out, 0, sizeof(*out));
    if (which < 0 || which > 2) return false;
    const State *s = &s_k[K[which]];
    memcpy(out->texture, s_weatherTex, sizeof(out->texture));
    if (!s->set) return false;
    memcpy(out->v, s->now, sizeof(out->v));
    out->shown = s->w;
    out->sound = s->sound;
    return s->w > 0.001f;
}

unsigned gu_screenfx_on(void)
{
    unsigned on = 0;
    for (int k = 0; k < KINDS; k++) if (showing(k)) on |= 1u << k;
    return on;
}
