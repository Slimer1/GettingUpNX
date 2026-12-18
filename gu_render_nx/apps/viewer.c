#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "viewer.h"
#include "gu_font.h"

PadState g_pad;
static GuFont s_font;
static int    s_fontTex;

float viewer_text(float x, float y, uint32_t rgb, const char *s)
{
    GuVertex v[6 * 160];
    int n = 0;
    uint8_t r = rgb >> 16, g = rgb >> 8, b = (uint8_t)rgb;
    for (; *s && n < 6 * 160; s++) {
        unsigned char c = (unsigned char)*s;
        if (c >= 'a' && c <= 'z' && !s_font.ch[c].x1) c -= 32;       // the small font only has capitals
        if (c != ' ' && s_font.ch[c].x1) {
            float u0 = s_font.ch[c].x0, v0 = s_font.ch[c].y0, w = s_font.ch[c].x1 - u0 + 1, h = s_font.ch[c].y1 - v0 + 1;
            float q[4][4] = { { x, y, u0, v0 }, { x + w, y, u0 + w, v0 }, { x + w, y + h, u0 + w, v0 + h }, { x, y + h, u0, v0 + h } };
            static const int order[6] = { 0, 1, 2, 0, 2, 3 };
            for (int i = 0; i < 6; i++) {
                float *p = q[order[i]];
                v[n++] = (GuVertex){ { p[0], p[1], 0 }, { p[2] / s_font.texWidth, p[3] / s_font.texHeight }, { r, g, b, 255 } };
            }
        }
        x += gu_font_advance(&s_font, c);
    }
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_PIXELS, false);
    gu_gpu_triangles(s_fontTex, v, n);
    return x;
}

void viewer_rect(int tex, float x, float y, float w, float h, float u, float v, uint32_t rgb)
{
    uint8_t r = rgb >> 16, g = rgb >> 8, b = (uint8_t)rgb;
    GuVertex q[4] = { { { x, y, 0 }, { 0, 0 }, { r, g, b, 255 } }, { { x + w, y, 0 }, { u, 0 }, { r, g, b, 255 } },
                      { { x + w, y + h, 0 }, { u, v }, { r, g, b, 255 } }, { { x, y + h, 0 }, { 0, v }, { r, g, b, 255 } } };
    GuVertex t[6] = { q[0], q[1], q[2], q[0], q[2], q[3] };
    gu_gpu_triangles(tex, t, 6);
}

static bool load_font(void)
{
    void *txt, *stx;
    size_t n, m;
    GuTexture t;
    bool ok = gu_file_load("interfc\\fonts\\font_mm_small01.txt", &txt, &n, 0);
    if (!ok) return false;
    ok = gu_font_parse(txt, n, &s_font);
    free(txt);
    if (!ok || !gu_file_load("interfc\\fonts\\font_mm_small01.stx", &stx, &m, 0)) return false;
    ok = gu_texture_parse(stx, m, &t) && (s_fontTex = gu_gpu_texture(&t)) != 0;
    free(stx);
    return ok;
}

static bool stop_with_message(const char *title, const char *why)
{
    consoleInit(NULL);
    printf("Getting Up - %s\n\n%s\n\n+ = exit\n", title, why);
    while (appletMainLoop()) {
        padUpdate(&g_pad);
        if (padGetButtonsDown(&g_pad) & HidNpadButton_Plus) break;
        consoleUpdate(NULL);
    }
    consoleExit(NULL);
    return false;
}

bool viewer_start(const char *title)
{
    static const char *roots[] = { "sdmc:/switch/GettingUp", "sdmc:/GettingUp" };
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    padInitializeDefault(&g_pad);
    bool found = false;
    for (int i = 0; i < 2 && !found; i++) {
        if (!gu_file_init(roots[i])) break;
        found = gu_file_exists("vars_xbox.cfg");
        if (!found) gu_file_exit();
    }
    if (!found) return stop_with_message(title, "Game files not found in sdmc:/switch/GettingUp");
    bool gpu = gu_gpu_init();
    if (gpu && load_font()) return true;
    viewer_stop();
    return stop_with_message(title, gpu ? "Could not load interfc\\fonts\\font_mm_small01" : "Could not start the GPU.");
}

void viewer_stop(void)
{
    gu_gpu_exit();
    gu_file_exit();
}

void viewer_look(float *toScreen, float *toView, const float *eye, const float *right, const float *up, const float *ahead, float away, float wide, float nearest, float farthest)
{
    const float *axis[3] = { right, up, ahead };
    float r[3][4], f = 1.0f / tanf(wide * 3.14159265f / 360.0f), a = (float)GU_SCREEN_W / GU_SCREEN_H, q = farthest / (farthest - nearest);
    for (int i = 0; i < 3; i++) {
        r[i][3] = i == 2 ? away : 0;
        for (int k = 0; k < 3; k++) { r[i][k] = axis[i][k]; r[i][3] -= axis[i][k] * eye[k]; }
    }
    for (int k = 0; k < 4; k++) {
        for (int i = 0; i < 3; i++) toView[4 * k + i] = r[i][k];
        toView[4 * k + 3] = k == 3;
        toScreen[4 * k + 0] = r[0][k] * f;
        toScreen[4 * k + 1] = r[1][k] * f * a;
        toScreen[4 * k + 2] = r[2][k] * q - (k == 3 ? nearest * q : 0);
        toScreen[4 * k + 3] = r[2][k];
    }
}

void viewer_orbit(float *toScreen, float *toView, const float *centre, float turn, float tilt, float away, float nearest, float farthest)
{     // away 0: the camera is at centre
    float ahead[3], right[3], s = sinf(turn), c = cosf(turn), S = sinf(tilt), up[3] = { -S * s, cosf(tilt), S * c };
    viewer_ahead(turn, tilt, ahead, right);
    viewer_look(toScreen, toView, centre, right, up, ahead, away, 79.31f, nearest, farthest);      // 50 from top to bottom
}

void viewer_ahead(float turn, float tilt, float *ahead, float *right)
{
    float c = cosf(turn), s = sinf(turn), C = cosf(tilt), S = sinf(tilt);
    ahead[0] = -C * s; ahead[1] = -S; ahead[2] = C * c;
    right[0] = c; right[1] = 0; right[2] = s;
}
