#include <string.h>
#include <stdlib.h>
#include "gu_font.h"

// Reads n whole numbers from *p, staying on its line.
static bool numbers(const char **p, const char *end, int *out, int n)
{
    for (int i = 0; i < n; i++) {
        while (*p < end && (**p == ' ' || **p == '\t')) ++*p;
        if (*p == end || **p < '0' || **p > '9') return false;
        int v = 0;
        while (*p < end && **p >= '0' && **p <= '9' && v < 10000) v = v * 10 + *(*p)++ - '0';
        out[i] = v;
    }
    return true;
}

static void next_line(const char **p, const char *end)
{
    while (*p < end && **p != '\n') ++*p;
    if (*p < end) ++*p;
}

bool gu_font_parse(const char *p, size_t size, GuFont *f)
{
    const char *end = p + size;
    int v[6];
    memset(f, 0, sizeof(*f));
    for (int i = 0; i < 3; i++) {
        if (!numbers(&p, end, v + 2 * i, 2)) return false;
        next_line(&p, end);
    }
    f->texWidth = v[0];   f->texHeight = v[1];
    f->cellWidth = v[2];  f->cellHeight = v[3];
    f->spaceWidth = v[4]; f->spacing = v[5];
    while (p < end) {                   // the character itself, then its box
        unsigned char c = (unsigned char)*p++;
        if (numbers(&p, end, v, 4)) {
            f->ch[c].x0 = (short)v[0]; f->ch[c].y0 = (short)v[1];
            f->ch[c].x1 = (short)v[2]; f->ch[c].y1 = (short)v[3];
        }
        next_line(&p, end);
    }
    return f->texWidth > 0 && f->texHeight > 0;
}

int gu_font_advance(const GuFont *f, unsigned char c)
{
    if (c == ' ') return f->spaceWidth > f->cellWidth / 4 ? f->spaceWidth : f->cellWidth / 4;     // the one of the legends' texts has 2, which nobody can read
    return f->ch[c].x1 ? f->ch[c].x1 - f->ch[c].x0 + 1 + f->spacing : 0;
}
