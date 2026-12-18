// Pictures, fonts and drawing for the menu. Everything is placed on the game's own 640x480 picture,
// which is shown as large as fits, with black bars left and right. Colours are 0xRRGGBBAA.
#pragma once
#include "gu_gpu.h"
#include "gu_font.h"
#include "gu_screen.h"

// The shell's pak stays in memory while the menu runs.
bool        menu_files_open(void);
void        menu_files_close(void);
const void *menu_file(const char *name, size_t *size);          // NULL if it is not in the pak

// Not between begin and end. Pictures loaded after menu_keep_pictures go with menu_free_pictures.
int  menu_picture(const char *file, int *width, int *height);   // below interfc\, without .stx. 0 if missing
void menu_load_pictures(GuItem *o);                             // of an item and everything below it
void menu_keep_pictures(void);
void menu_free_pictures(void);

bool          menu_load_fonts(void);
void          menu_set_font(int font, const void *txt, size_t size, int gpu);      // one more, its picture already loaded. NULL = away with it
const GuFont *menu_font(int font);
uint32_t      menu_color(int number, float alpha);              // the game's numbered text colours

void menu_draw_picture(int gpu, float x, float y, float w, float h, float degrees, int flips, uint32_t rgba, bool add);
// rgba: upper left, upper right, lower left, lower right. flips: 1 = left-right, 2 = up-down
void menu_draw_corners(int gpu, float x, float y, float w, float h, float degrees, int flips, const uint32_t rgba[4], bool add);
void menu_draw_box(float x, float y, float w, float h, uint32_t rgba);
void menu_draw_bars(void);
void menu_draw_film(int gpu, float u, float v, float bright);   // u, v: how much of the texture is used

float menu_text_width(int font, const char *s);
void  menu_draw_text(int font, float x, float y, const char *s, uint32_t rgba, float sx, float sy, float degrees);
// Breaks lines at spaces. align 1 = each line centred on x. Returns the number of lines; alpha 0 only measures.
int   menu_draw_wrapped(int font, float x, float y, const char *s, uint32_t rgba, float maxWidth, float lineHeight, int align, float *widest);
// The same for a page that lies askew, and only count lines of it, from line first on. Returns how many there are in all
int   menu_draw_part(int font, float x, float y, const char *s, uint32_t rgba, float maxWidth, float lineHeight, float degrees, int first, int count);
