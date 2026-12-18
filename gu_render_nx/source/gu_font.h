// The game's bitmap fonts: interfc\fonts\*.txt says where each character is in the matching .stx.
#pragma once
#include <stdbool.h>
#include <stddef.h>

typedef struct {
    int texWidth, texHeight;        // size the numbers below refer to
    int cellWidth, cellHeight;
    int spaceWidth, spacing;
    struct { short x0, y0, x1, y1; } ch[256];       // x1 = 0: not in the font
} GuFont;

bool gu_font_parse(const char *text, size_t size, GuFont *f);
// Works out one character's width on screen including the gap after it, 0 if it has none.
int  gu_font_advance(const GuFont *f, unsigned char c);
