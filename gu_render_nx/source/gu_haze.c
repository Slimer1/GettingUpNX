// Heat haze. See gu_haze.h.
#include <math.h>
#include <string.h>
#include "gu_haze.h"
#include "gu_gpu.h"

#define MAX_HOT 96
#define CELL    16              // pixels, as the game's grid
#define COLS    (GU_SCREEN_W / CELL)
#define ROWS    (GU_SCREEN_H / CELL)
#define BEND    3.0f            // pixels at most

typedef struct { float at[3], radius, strength; } Hot;
static Hot   s_hot[MAX_HOT];
static int   s_count, s_seen;
static float s_time, s_whole, s_speed = 1;

void gu_haze_screen(float pixels, float speed) { s_whole = pixels > 8 ? 8 : pixels; s_speed = speed > 0 ? speed : 1; }

void gu_haze_clear(void) { s_count = 0; }
int gu_haze_count(void) { return s_seen; }

void gu_haze_add(const float *at, float radius, float strength)
{
    if (s_count == MAX_HOT || radius <= 0 || strength <= 0) return;
    s_hot[s_count++] = (Hot){ { at[0], at[1], at[2] }, radius, strength > 1 ? 1 : strength };
}

// x, y in pixels and how big radius looks there. False if behind the camera or off the screen
static bool on_screen(const float *m, const Hot *h, float *x, float *y, float *r)
{
    float p[4];
    for (int i = 0; i < 4; i++) p[i] = m[i] * h->at[0] + m[4 + i] * h->at[1] + m[8 + i] * h->at[2] + m[12 + i];
    if (p[3] < 1) return false;
    *x = (p[0] / p[3] + 1) * GU_SCREEN_W / 2;
    *y = (1 - p[1] / p[3]) * GU_SCREEN_H / 2;
    *r = h->radius * m[0] / p[3] * GU_SCREEN_W / 2;            // m[0]: how wide the view is
    if (*r < 0) *r = -*r;
    if (*r > GU_SCREEN_H) *r = GU_SCREEN_H;
    return *r > 2 && *x + *r > 0 && *x - *r < GU_SCREEN_W && *y + *r > 0 && *y - *r < GU_SCREEN_H;
}

static bool s_enabled = true;
void gu_haze_enable(bool on) { s_enabled = on; }

void gu_haze_draw(const float *toScreen, float seconds)
{
    if (!s_enabled) return;
    static float bend[ROWS + 1][COLS + 1];       // how much each corner of the grid moves, 0 to 1
    static GuVertex v[6 * 512];
    float sx[MAX_HOT], sy[MAX_HOT], sr[MAX_HOT];
    int n = 0, tex = gu_gpu_screen_texture();
    s_time += seconds;
    s_seen = 0;
    if (!tex) return;
    for (int i = 0; toScreen && i < s_count; i++) if (on_screen(toScreen, &s_hot[i], &sx[n], &sy[n], &sr[n])) { s_hot[n] = s_hot[i]; n++; }
    s_seen = n;
    if (!n && s_whole <= 0) return;
    memset(bend, 0, sizeof(bend));
    if (s_whole > 0) for (int r = 0; r <= ROWS; r++) for (int c = 0; c <= COLS; c++) bend[r][c] = s_whole / BEND;
    for (int i = 0; i < n; i++) {
        int c0 = (int)((sx[i] - sr[i]) / CELL), c1 = (int)((sx[i] + sr[i]) / CELL) + 1, r0 = (int)((sy[i] - sr[i] * 1.5f) / CELL), r1 = (int)((sy[i] + sr[i]) / CELL) + 1;
        if (c0 < 0) c0 = 0;
        if (r0 < 0) r0 = 0;
        if (c1 > COLS) c1 = COLS;
        if (r1 > ROWS) r1 = ROWS;
        for (int r = r0; r <= r1; r++) for (int c = c0; c <= c1; c++) {
            float dx = (float)(c * CELL) - sx[i], ry = (float)(r * CELL) - sy[i], dy = ry * (ry < 0 ? 0.67f : 1.0f);     // it rises: more room above
            float f = 1 - sqrtf(dx * dx + dy * dy) / sr[i];
            if (f > 0) { f *= s_hot[i].strength; if (f > bend[r][c]) bend[r][c] = f; }
        }
    }
    gu_gpu_screen_copy();
    gu_gpu_matrix(NULL);                        // pixels
    gu_gpu_state(GU_BLEND_NONE, GU_SAMPLE_CLAMP, false);
    int q = 0;
    for (int r = 0; r < ROWS; r++) for (int c = 0; c < COLS; c++) {
        if (bend[r][c] <= 0 && bend[r][c + 1] <= 0 && bend[r + 1][c] <= 0 && bend[r + 1][c + 1] <= 0) continue;
        GuVertex k[4];
        for (int j = 0; j < 4; j++) {
            int cc = c + (j & 1), rr = r + (j >> 1);
            float x = (float)(cc * CELL), y = (float)(rr * CELL), b = bend[rr][cc] * BEND, t = s_time * s_speed;
            if (cc == 0 || rr == 0 || cc == COLS || rr == ROWS) b = 0;          // the edges stay put
            // Waves that rise, like the game's: the corners' moves come from their place and the time
            float u = x + b * sinf(t * 9.0f + y * 0.11f + x * 0.03f), w = y + b * cosf(t * 7.0f + y * 0.09f - x * 0.05f) - b * 0.5f;
            k[j] = (GuVertex){ { x, y, 0 }, { u / GU_SCREEN_W, w / GU_SCREEN_H }, { 255, 255, 255, 255 } };
        }
        v[q++] = k[0]; v[q++] = k[1]; v[q++] = k[3];
        v[q++] = k[0]; v[q++] = k[3]; v[q++] = k[2];
        if (q == (int)(sizeof(v) / sizeof(v[0]))) { gu_gpu_triangles(tex, v, q); q = 0; }
    }
    if (q) gu_gpu_triangles(tex, v, q);
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, false);
}
