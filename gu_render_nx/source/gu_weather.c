// Weather. See gu_weather.h.
#include <math.h>
#include <string.h>
#include "gu_weather.h"
#include "gu_gpu.h"
#include "gu_screenfx.h"

#define MAX_DROPS   900
#define MAX_FLAKES  700
#define MAX_PUFFS   40
#define MAX_SPLASH  48
#define GRID        32          // cells across the roof grid
#define CELL        48.0f       // units a cell
#define RAYS        40          // cells looked at a frame
#define PI          3.14159265f

typedef struct { float pos[3]; float phase; } Drop;
typedef struct { float pos[3], age, life, size, spin; } Puff;
typedef struct { float pos[3], age; } Splash;
typedef struct { int ix, iz; float top; bool known; } Cell;    // top: the first thing under the sky. -1e9 = nothing

// How much falls now goes between the least and the most, every few seconds; so does the wind
typedef struct { float now, aim, wait; float wind[2], windAim[2], windWait; } Moods;

static Drop   s_drop[MAX_DROPS];
static Drop   s_flake[MAX_FLAKES];
static Puff   s_puff[MAX_PUFFS];
static Splash s_splash[MAX_SPLASH];
static int    s_splashAt;
static Cell   s_cell[GRID * GRID];
static int    s_rayAt;
static Moods  s_mood[3];
static GuWeatherNow s_now[3];
static bool   s_on[3];
static bool   s_seeded[3];
static float  s_clock;
static int    s_drawn;
static uint32_t s_rng = 0x2545f491u;

// Its own numbers, so the rest of the game's chances stay as they were
static float rnd(void) { s_rng = s_rng * 1664525u + 1013904223u; return (float)(s_rng >> 8) / 16777216.0f; }
static float between(float a, float b) { return a + (b - a) * rnd(); }

void gu_weather_clear(void)
{
    memset(s_cell, 0, sizeof(s_cell));
    memset(s_mood, 0, sizeof(s_mood));
    memset(s_seeded, 0, sizeof(s_seeded));
    memset(s_splash, 0, sizeof(s_splash));
    memset(s_on, 0, sizeof(s_on));
    s_drawn = 0;
}

static void step_mood(Moods *m, const GuWeatherNow *w, float seconds)
{
    const float *v = w->v;
    if ((m->wait -= seconds) <= 0) {
        float lo = v[GU_WEATHER_LEAST] < v[GU_WEATHER_AMOUNT] ? v[GU_WEATHER_LEAST] : v[GU_WEATHER_AMOUNT];
        m->aim = between(lo, v[GU_WEATHER_AMOUNT]);
        m->wait = between(v[GU_WEATHER_CHANGE_MIN] > 0.5f ? v[GU_WEATHER_CHANGE_MIN] : 0.5f, v[GU_WEATHER_CHANGE_MAX] > 0.5f ? v[GU_WEATHER_CHANGE_MAX] : 0.5f);
    }
    if ((m->windWait -= seconds) <= 0) {   // about the way it is set, gusting between half and all of its strength
        float a = (v[GU_WEATHER_WIND] + between(-20, 20)) * PI / 180, s = v[GU_WEATHER_WIND_STRENGTH] * between(0.5f, 1);
        m->windAim[0] = cosf(a) * s;
        m->windAim[1] = sinf(a) * s;
        m->windWait = between(v[GU_WEATHER_WIND_MIN] > 0.5f ? v[GU_WEATHER_WIND_MIN] : 0.5f, v[GU_WEATHER_WIND_MAX] > 0.5f ? v[GU_WEATHER_WIND_MAX] : 0.5f);
    }
    float f = seconds * 0.5f > 1 ? 1 : seconds * 0.5f;
    m->now += (m->aim - m->now) * f;
    for (int k = 0; k < 2; k++) m->wind[k] += (m->windAim[k] - m->wind[k]) * f;
}

void gu_weather_step(float seconds)
{
    if (seconds > 0.1f) seconds = 0.1f;
    s_clock += seconds;
    for (int i = 0; i < 3; i++) {
        s_on[i] = gu_screenfx_weather(i, &s_now[i]);
        if (!s_on[i]) { s_seeded[i] = false; continue; }
        if (!s_seeded[i]) { s_mood[i].wait = s_mood[i].windWait = 0; step_mood(&s_mood[i], &s_now[i], 0); s_mood[i].now = s_mood[i].aim; memcpy(s_mood[i].wind, s_mood[i].windAim, 8); }
        step_mood(&s_mood[i], &s_now[i], seconds);
    }
}

// ---- the roof grid ----

static Cell *cell_of(float x, float z, int *ix, int *iz)
{
    *ix = (int)floorf(x / CELL);
    *iz = (int)floorf(z / CELL);
    return &s_cell[(*ix & (GRID - 1)) + (*iz & (GRID - 1)) * GRID];
}

// Where a drop at x, z stops: the first thing below the sky, or far below if that is not known yet
static float top_at(float x, float z, float low)
{
    int ix, iz;
    const Cell *c = cell_of(x, z, &ix, &iz);
    if (!c->known || c->ix != ix || c->iz != iz) return low;
    return c->top > low ? c->top : low;
}

static void look_up(const GuCollide *col, const float *eye)
{
    if (!col) return;
    int cx = (int)floorf(eye[0] / CELL), cz = (int)floorf(eye[2] / CELL);
    for (int n = 0, tried = 0; n < RAYS && tried < GRID * GRID; tried++) {
        int r = s_rayAt++ % (GRID * GRID);
        int dx = r % GRID - GRID / 2, dz = r / GRID - GRID / 2;
        int ix = cx + dx, iz = cz + dz;
        Cell *c = &s_cell[(ix & (GRID - 1)) + (iz & (GRID - 1)) * GRID];
        if (c->known && c->ix == ix && c->iz == iz) continue;
        float from[3] = { (ix + 0.5f) * CELL, eye[1] + 1500, (iz + 0.5f) * CELL }, move[3] = { 0, -5000, 0 };
        GuHit h;
        gu_collide_look(col, from, move, 2, 2, &h);
        c->ix = ix;
        c->iz = iz;
        c->known = true;
        c->top = h.solid >= 0 && h.part < 1 && !h.inside ? from[1] + move[1] * h.part : -1e9f;
        n++;
    }
}

// ---- drawing ----

static uint8_t byte(float f) { f *= 255; return (uint8_t)(f < 0 ? 0 : f > 255 ? 255 : f); }

static void quad(GuVertex *v, const float *a, const float *x, const float *y, const uint8_t *c, float u0, float u1)
{
    float p[4][3];
    for (int k = 0; k < 3; k++) {
        p[0][k] = a[k] - x[k] - y[k]; p[1][k] = a[k] + x[k] - y[k];
        p[2][k] = a[k] + x[k] + y[k]; p[3][k] = a[k] - x[k] + y[k];
    }
    static const float V[4] = { 1, 1, 0, 0 };
    const int ORDER[6] = { 0, 1, 2, 0, 2, 3 };
    for (int i = 0; i < 6; i++) {
        int j = ORDER[i];
        v[i] = (GuVertex){ { p[j][0], p[j][1], p[j][2] }, { (j == 1 || j == 2) ? u1 : u0, V[j] }, { c[0], c[1], c[2], c[3] } };
    }
}

static void unit(float *v) { float l = sqrtf(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); if (l > 1e-6f) for (int k = 0; k < 3; k++) v[k] /= l; }

// Puts what has gone out of the box around the camera back in on the other side
static void wrap(float *p, const float *eye, float r)
{
    for (int k = 0; k < 3; k += 2) {
        float d = p[k] - eye[k];
        if (d > r) p[k] -= 2 * r * ceilf((d - r) / (2 * r));
        else if (d < -r) p[k] += 2 * r * ceilf((-r - d) / (2 * r));
    }
}

static GuVertex s_v[MAX_DROPS * 6 > MAX_FLAKES * 6 ? MAX_DROPS * 6 : MAX_FLAKES * 6];

static void rain(const float *eye, const float *to, const float *up, float seconds)
{
    const GuWeatherNow *w = &s_now[0];
    const Moods *m = &s_mood[0];
    const float R = 520, FALL = 700;
    int want = (int)(MAX_DROPS * m->now * w->shown);
    if (want > MAX_DROPS) want = MAX_DROPS;
    float vel[3] = { m->wind[0] * 220, -FALL, m->wind[1] * 220 };
    if (!s_seeded[0]) {
        for (int i = 0; i < MAX_DROPS; i++) s_drop[i] = (Drop){ { eye[0] + between(-R, R), eye[1] + between(-250, 650), eye[2] + between(-R, R) }, rnd() };
        s_seeded[0] = true;
    }
    int n = 0;
    uint8_t c[4] = { 205, 215, 230, byte(0.7f) };
    float len = 0.032f * FALL;
    for (int i = 0; i < want; i++) {
        Drop *d = &s_drop[i];
        for (int k = 0; k < 3; k++) d->pos[k] += vel[k] * seconds;
        wrap(d->pos, eye, R);
        float stop = top_at(d->pos[0], d->pos[2], eye[1] - 300);
        if (d->pos[1] < stop || d->pos[1] > eye[1] + 900) {
            if (d->pos[1] < stop && stop > eye[1] - 290 && w->texture[GU_WEATHER_SPLASH_TEX]) {   // it lands where it can be seen
                Splash *s = &s_splash[s_splashAt++ % MAX_SPLASH];
                s->pos[0] = d->pos[0]; s->pos[1] = stop + 1; s->pos[2] = d->pos[2]; s->age = 0;
            }
            d->pos[0] = eye[0] + between(-R, R);
            d->pos[2] = eye[2] + between(-R, R);
            d->pos[1] = eye[1] + between(400, 700);
            if (top_at(d->pos[0], d->pos[2], -1e9f) > eye[1] + 700) d->pos[1] = eye[1] - 1000;   // under a roof: none there
            continue;
        }
        // stretched along its fall as seen from here
        float at[3] = { d->pos[0] - eye[0], d->pos[1] - eye[1], d->pos[2] - eye[2] }, along[3], side[3];
        float far2 = at[0] * at[0] + at[1] * at[1] + at[2] * at[2];
        if (far2 < 20 * 20 || at[0] * to[0] + at[1] * to[1] + at[2] * to[2] < 0) continue;     // behind the camera
        memcpy(along, vel, 12);
        unit(along);
        side[0] = along[1] * at[2] - along[2] * at[1]; side[1] = along[2] * at[0] - along[0] * at[2]; side[2] = along[0] * at[1] - along[1] * at[0];
        unit(side);
        float width = 0.6f + sqrtf(far2) * 0.0015f, x[3], y[3];
        for (int k = 0; k < 3; k++) { x[k] = side[k] * width; y[k] = along[k] * len * 0.5f; }
        quad(&s_v[n], d->pos, x, y, c, 0, 1);
        n += 6;
    }
    (void)up;
    if (n) {
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
        gu_gpu_depth_write(false);
        gu_gpu_triangles(w->texture[GU_WEATHER_RAIN_TEX], s_v, n);
    }
    s_drawn += n / 6;
}

static void splashes(const float *right, const float *up, float seconds)
{
    const int tex = s_now[0].texture[GU_WEATHER_SPLASH_TEX];
    int n = 0;
    for (int i = 0; i < MAX_SPLASH; i++) {
        Splash *s = &s_splash[i];
        if (s->age >= 0.25f) continue;
        s->age += seconds;
        if (s->age >= 0.25f || !tex) continue;
        float size = 3 + s->age * 16, x[3], y[3];
        uint8_t c[4] = { 220, 225, 235, byte(0.6f * (1 - s->age / 0.25f)) };
        for (int k = 0; k < 3; k++) { x[k] = right[k] * size; y[k] = up[k] * size * 0.5f; }
        float at[3] = { s->pos[0], s->pos[1] + size * 0.4f, s->pos[2] };
        quad(&s_v[n], at, x, y, c, 0, 1);
        n += 6;
    }
    if (n) {
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
        gu_gpu_depth_write(false);
        gu_gpu_triangles(tex, s_v, n);
    }
}

static void snow(const float *eye, const float *to, const float *right, const float *up, float seconds)
{
    const GuWeatherNow *w = &s_now[1];
    const Moods *m = &s_mood[1];
    const float R = 420;
    int want = (int)(MAX_FLAKES * m->now * w->shown);
    if (want > MAX_FLAKES) want = MAX_FLAKES;
    if (!s_seeded[1]) {
        for (int i = 0; i < MAX_FLAKES; i++) s_flake[i] = (Drop){ { eye[0] + between(-R, R), eye[1] + between(-200, 400), eye[2] + between(-R, R) }, rnd() * 2 * PI };
        s_seeded[1] = true;
    }
    int n = 0;
    uint8_t c[4] = { 255, 255, 255, byte(0.9f) };
    for (int i = 0; i < want; i++) {
        Drop *d = &s_flake[i];
        float sway = sinf(s_clock * 1.3f + d->phase) * 14;
        d->pos[0] += (m->wind[0] * 70 + sway * cosf(d->phase)) * seconds;
        d->pos[2] += (m->wind[1] * 70 + sway * sinf(d->phase)) * seconds;
        d->pos[1] -= (38 + 10 * sinf(d->phase * 3)) * seconds;
        wrap(d->pos, eye, R);
        float stop = top_at(d->pos[0], d->pos[2], eye[1] - 250);
        if (d->pos[1] < stop || d->pos[1] > eye[1] + 700) {
            d->pos[0] = eye[0] + between(-R, R);
            d->pos[2] = eye[2] + between(-R, R);
            d->pos[1] = eye[1] + between(300, 450);
            if (top_at(d->pos[0], d->pos[2], -1e9f) > eye[1] + 450) d->pos[1] = eye[1] - 1000;
            continue;
        }
        float at[3] = { d->pos[0] - eye[0], d->pos[1] - eye[1], d->pos[2] - eye[2] };
        if (at[0] * to[0] + at[1] * to[1] + at[2] * to[2] < 10) continue;
        float size = 1.1f + 0.5f * sinf(d->phase * 7), x[3], y[3];
        for (int k = 0; k < 3; k++) { x[k] = right[k] * size; y[k] = up[k] * size; }
        quad(&s_v[n], d->pos, x, y, c, 0, 1);
        n += 6;
    }
    if (n) {
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
        gu_gpu_depth_write(false);
        gu_gpu_triangles(w->texture[GU_WEATHER_SNOW_TEX], s_v, n);
    }
    s_drawn += n / 6;
}

// Smoke, and the mist that comes with rain and snow: large soft puffs drifting with the wind
static void smoke(const float *eye, const float *right, const float *up, float seconds)
{
    float amount = 0, wind[2] = { 0, 0 };
    int tex = 0;
    for (int i = 0; i < 3; i++) {
        if (!s_on[i]) continue;
        const GuWeatherNow *w = &s_now[i];
        float a = i == 2 ? s_mood[2].now * w->v[GU_WEATHER_FOG] * w->shown
                         : (w->v[GU_WEATHER_FOG_ON] > 0.5f ? w->v[GU_WEATHER_FOG] * w->shown * 0.35f : 0);
        if (a > amount) { amount = a; memcpy(wind, s_mood[i].wind, 8); }
        if (w->texture[GU_WEATHER_FOG_TEX]) tex = w->texture[GU_WEATHER_FOG_TEX];
    }
    if (amount < 0.01f || !tex) { for (int i = 0; i < MAX_PUFFS; i++) s_puff[i].life = 0; return; }
    const float R = 1300;
    int n = 0;
    for (int i = 0; i < MAX_PUFFS; i++) {
        Puff *p = &s_puff[i];
        p->age += seconds;
        if (p->age >= p->life) {
            p->pos[0] = eye[0] + between(-R, R); p->pos[2] = eye[2] + between(-R, R); p->pos[1] = eye[1] + between(-120, 260);
            bool first = p->life <= 0;
            p->life = between(8, 16);
            p->age = first ? between(0, p->life * 0.6f) : 0;       // the first ones are already there
            p->size = between(220, 420); p->spin = between(-0.15f, 0.15f);
        }
        p->pos[0] += wind[0] * 400 * seconds;
        p->pos[2] += wind[1] * 400 * seconds;
        wrap(p->pos, eye, R);
        float f = p->age / p->life, fade = f < 0.2f ? f / 0.2f : f > 0.7f ? (1 - f) / 0.3f : 1;
        float at[3] = { p->pos[0] - eye[0], p->pos[1] - eye[1], p->pos[2] - eye[2] }, far_ = sqrtf(at[0] * at[0] + at[1] * at[1] + at[2] * at[2]);
        float near_ = far_ < p->size ? far_ / p->size : 1;           // thins out as the camera goes into it
        uint8_t c[4] = { 255, 255, 255, byte(0.16f * amount * fade * near_) };
        if (c[3] < 1) continue;
        float a = p->spin * (s_clock + i * 7), cs = cosf(a), sn = sinf(a), x[3], y[3];
        for (int k = 0; k < 3; k++) { x[k] = (right[k] * cs + up[k] * sn) * p->size; y[k] = (up[k] * cs - right[k] * sn) * p->size; }
        quad(&s_v[n], p->pos, x, y, c, 0, 1);
        n += 6;
    }
    if (n) {
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
        gu_gpu_depth_write(false);
        gu_gpu_triangles(tex, s_v, n);
    }
    s_drawn += n / 6;
}

void gu_weather_draw(const GuCollide *c, const float *toScreen, const float *toView, const float *eye)
{
    static float last;
    float seconds = s_clock - last;
    last = s_clock;
    if (seconds < 0 || seconds > 0.1f) seconds = 0;
    s_drawn = 0;
    bool any = s_on[0] || s_on[1] || s_on[2];
    for (int i = 0; i < MAX_SPLASH && !any; i++) any = s_splash[i].age < 0.25f;
    if (!any) return;
    if (s_on[0] || s_on[1]) look_up(c, eye);
    float right[3] = { toView[0], toView[4], toView[8] }, up[3] = { toView[1], toView[5], toView[9] }, to[3] = { -toView[2], -toView[6], -toView[10] };
    unit(right); unit(up); unit(to);
    gu_gpu_matrix(toScreen);
    smoke(eye, right, up, seconds);
    if (s_on[0]) rain(eye, to, up, seconds);
    splashes(right, up, seconds);
    if (s_on[1]) snow(eye, to, right, up, seconds);
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
}

void gu_weather_draw_screen(void)
{
    if (!s_on[0]) return;
    int tex = s_now[0].texture[GU_WEATHER_SHEET_TEX];
    float a = s_mood[0].now * s_now[0].shown * 0.1f;
    if (!tex || a < 0.005f) return;
    gu_gpu_matrix(NULL);
    gu_gpu_state(GU_BLEND_ADD, GU_SAMPLE_REPEAT, false);
    for (int layer = 0; layer < 2; layer++) {
        float s = layer ? 1.6f : 1.0f, y = fmodf(s_clock * (layer ? 2.3f : 1.7f), 1.0f), x = s_mood[0].wind[0] * 0.05f * s_clock;
        uint8_t c[4] = { byte(a), byte(a), byte(a * 1.1f), 255 };
        float u0 = x, u1 = x + 2 * s, v0 = -y, v1 = -y + s;
        GuVertex v[6] = {
            { { 0, 0, 0 }, { u0, v0 }, { c[0], c[1], c[2], c[3] } }, { { GU_SCREEN_W, 0, 0 }, { u1, v0 }, { c[0], c[1], c[2], c[3] } },
            { { GU_SCREEN_W, GU_SCREEN_H, 0 }, { u1, v1 }, { c[0], c[1], c[2], c[3] } },
            { { 0, 0, 0 }, { u0, v0 }, { c[0], c[1], c[2], c[3] } }, { { GU_SCREEN_W, GU_SCREEN_H, 0 }, { u1, v1 }, { c[0], c[1], c[2], c[3] } },
            { { 0, GU_SCREEN_H, 0 }, { u0, v1 }, { c[0], c[1], c[2], c[3] } } };
        gu_gpu_triangles(tex, v, 6);
    }
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
}

const char *gu_weather_sound(float *loud)
{
    *loud = 0;
    if (!s_on[0] || !s_now[0].sound || !*s_now[0].sound) return NULL;
    *loud = s_now[0].shown * (0.5f + 0.5f * (s_mood[0].now < 1 ? s_mood[0].now : 1));
    return s_now[0].sound;
}

int gu_weather_count(void) { return s_drawn; }
