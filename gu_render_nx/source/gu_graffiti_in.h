// What gu_graffiti.c and gu_freeform.c share.
#pragma once
#include <stdlib.h>
#include <string.h>
#include "gu_graffiti.h"

// tagareas.xml is only ever searched for a few words
typedef struct { const char *p, *end; } Xml;

static inline bool next_tag(Xml *x, const char *word, Xml *found)       // "<word ...>"
{
    size_t n = strlen(word);
    for (const char *q = x->p; q && q < x->end; q++) {
        q = memchr(q, '<', (size_t)(x->end - q));
        if (!q || (size_t)(x->end - q) < n + 2) break;
        if (memcmp(q + 1, word, n) || q[n + 1] != ' ') continue;
        const char *e = memchr(q, '>', (size_t)(x->end - q));
        if (!e) break;
        *found = (Xml){ q, e };
        x->p = e;
        return true;
    }
    return false;
}

static inline bool value_of(const Xml *x, const char *name, char *out, size_t size)     // in small letters
{
    size_t n = strlen(name), k = 0;
    for (const char *q = x->p; (size_t)(x->end - q) > n + 3; q++) {
        if (q[0] != ' ' || memcmp(q + 1, name, n) || q[n + 1] != '=' || q[n + 2] != '"') continue;
        for (q += n + 3; q < x->end && *q != '"' && k + 1 < size; q++) out[k++] = (char)(*q >= 'A' && *q <= 'Z' ? *q + 32 : *q);
        break;
    }
    out[k] = 0;
    return k > 0;
}

static inline int number_of(const Xml *x, const char *name, int otherwise) { char s[16]; return value_of(x, name, s, sizeof(s)) ? atoi(s) : otherwise; }

// textures\tag_art\<name><end>.stx, out of the pak or the folder. weight: NULL, or the mean alpha of so many cells
typedef struct { const GuPakRecord *records; int count; } Files;
int gu_graffiti_picture(GuGraffiti *a, const Files *f, const char *name, const char *end, int width, int height, uint8_t *weight);

// Drawing pieces of wall. They are collected: flush() when done, or before anything else is drawn
void gu_graffiti_flush(void);
// left to right and top to bottom as seen from in front: the matrix's x goes to the left there. alpha: of each corner
void gu_graffiti_quad(const float *m, int texture, float left, float right, float top, float bottom, float out, const float *uv, const uint8_t *rgb, const float *alpha);
