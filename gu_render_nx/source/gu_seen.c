#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "gu_seen.h"

#define SQUARE 96.0f
#define MAX_SQUARES 1024

bool gu_seen_add(GuSeen *s, const GuMesh *m, int batch, const float *t)
{
    const GuMeshBatch *b = &m->batches[batch];
    for (uint32_t i = 0; i + 2 < b->indexCount; i += 3) {
        float p[3][3];
        for (int k = 0; k < 3; k++) {
            const float *v = m->vertices[m->indices[b->firstIndex + i + k]].pos;
            for (int c = 0; c < 3; c++) p[k][c] = t ? v[0] * t[c] + v[1] * t[3 + c] + v[2] * t[6 + c] + t[9 + c] : v[c];
        }
        float a[3], d[3], n[3];
        for (int c = 0; c < 3; c++) { a[c] = p[1][c] - p[0][c]; d[c] = p[2][c] - p[0][c]; }
        n[0] = a[1] * d[2] - a[2] * d[1]; n[1] = a[2] * d[0] - a[0] * d[2]; n[2] = a[0] * d[1] - a[1] * d[0];
        float l = sqrtf(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
        if (!(l > 1 && l < 1e12f) || fabsf(n[1]) > 0.5f * l) continue;          // nothing, or a floor
        bool sane = true;
        for (int k = 0; k < 9; k++) sane &= fabsf(p[k / 3][k % 3]) < 1e6f;
        if (!sane) continue;
        if (s->count == s->room) {
            int room = s->room ? s->room * 2 : 4096;
            void *more = realloc(s->corners, (size_t)room * sizeof(*s->corners));
            if (!more) return false;
            s->corners = more;
            s->room = room;
        }
        memcpy(s->corners[s->count++], p, sizeof(p));
    }
    return true;
}

static void squares(const GuSeen *s, int i, int *from, int *to)
{
    const int size[2] = { s->across, s->deep };
    for (int k = 0; k < 2; k++) {
        float low = 1e9f, high = -1e9f;
        for (int c = 0; c < 3; c++) { low = fminf(low, s->corners[i][c][2 * k]); high = fmaxf(high, s->corners[i][c][2 * k]); }
        from[k] = (int)fminf((float)size[k] - 1, fmaxf(0, (low - s->low[k] - 16) / SQUARE));
        to[k] = (int)fminf((float)size[k] - 1, (high - s->low[k] + 16) / SQUARE);
    }
}

bool gu_seen_sort(GuSeen *s)
{
    float high[2] = { -1e9f, -1e9f };
    if (!s->count) return true;
    s->low[0] = s->low[1] = 1e9f;
    for (int i = 0; i < s->count; i++) for (int c = 0; c < 3; c++) for (int k = 0; k < 2; k++) {
        s->low[k] = fminf(s->low[k], s->corners[i][c][2 * k]);
        high[k] = fmaxf(high[k], s->corners[i][c][2 * k]);
    }
    s->across = (int)fminf(MAX_SQUARES, (high[0] - s->low[0]) / SQUARE + 1);    // what is farther goes to the last one
    s->deep = (int)fminf(MAX_SQUARES, (high[1] - s->low[1]) / SQUARE + 1);
    int all = s->across * s->deep, from[2], to[2];
    s->first = calloc((size_t)all + 2, sizeof(int));
    if (!s->first) return false;
    for (int pass = 0; pass < 2; pass++) {
        for (int i = 0; i < s->count; i++) {
            squares(s, i, from, to);
            for (int z = from[1]; z <= to[1]; z++) for (int x = from[0]; x <= to[0]; x++) {
                int *n = &s->first[z * s->across + x + 1];
                if (pass) s->list[(*n)++] = i; else n[1]++;
            }
        }
        if (pass) break;
        for (int i = 1; i <= all + 1; i++) s->first[i] += s->first[i - 1];     // first[i + 1] is now where i begins, and ends as where it ends
        s->list = malloc(((size_t)s->first[all + 1] + 1) * sizeof(int));
        if (!s->list) return false;
    }
    return true;
}

bool gu_seen_at(const GuSeen *s, const float *at, const float *out, float deep, float *off)
{
    if (!s->list) return false;
    float fx = (at[0] - s->low[0]) / SQUARE, fz = (at[2] - s->low[1]) / SQUARE, best = 1e9f;
    int x = fx < 0 ? 0 : fx >= s->across ? s->across - 1 : (int)fx, z = fz < 0 ? 0 : fz >= s->deep ? s->deep - 1 : (int)fz;
    for (int q = s->first[z * s->across + x]; q < s->first[z * s->across + x + 1]; q++) {
        const float (*p)[3] = (const float (*)[3])s->corners[s->list[q]];
        float a[3], d[3], w[3], n[3];
        for (int c = 0; c < 3; c++) { a[c] = p[1][c] - p[0][c]; d[c] = p[2][c] - p[0][c]; w[c] = at[c] - p[0][c]; }
        n[0] = a[1] * d[2] - a[2] * d[1]; n[1] = a[2] * d[0] - a[0] * d[2]; n[2] = a[0] * d[1] - a[1] * d[0];
        float l = sqrtf(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]), faces = (n[0] * out[0] + n[1] * out[1] + n[2] * out[2]) / l;
        if (fabsf(faces) < 0.8f) continue;
        float before = -(w[0] * n[0] + w[1] * n[1] + w[2] * n[2]) / l / faces;          // along out, from the place to the surface
        if (fabsf(before) > deep || fabsf(before) >= fabsf(best)) continue;
        for (int c = 0; c < 3; c++) w[c] += out[c] * before;
        float aa = a[0] * a[0] + a[1] * a[1] + a[2] * a[2], ad = a[0] * d[0] + a[1] * d[1] + a[2] * d[2], dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        float wa = w[0] * a[0] + w[1] * a[1] + w[2] * a[2], wd = w[0] * d[0] + w[1] * d[1] + w[2] * d[2], all = aa * dd - ad * ad;
        float u = (dd * wa - ad * wd) / all, v = (aa * wd - ad * wa) / all;
        if (u < -0.005f || v < -0.005f || u + v > 1.005f) continue;
        best = before;
    }
    if (best > 1e8f) return false;
    if (off) *off = best;
    return true;
}

void gu_seen_free(GuSeen *s)
{
    free(s->corners); free(s->first); free(s->list);
    memset(s, 0, sizeof(*s));
}
