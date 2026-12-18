// What the player has chosen in the black book: four designs of every kind, by the names of their pictures.
// The menu fills it in (menu/black_book.c), gu_freeform.c and gu_graffiti.c use it when they load a level.
#pragma once
#include <stdbool.h>

// In the order of the game's lists (<FreeFormList>)
enum { GU_BOOK_STENCILS, GU_BOOK_MARKERS, GU_BOOK_POSTERS, GU_BOOK_AEROSOL, GU_BOOK_STICKERS, GU_BOOK_PIECES, GU_BOOK_LISTS };
#define GU_BOOK_PICKS 4

typedef struct { char pick[GU_BOOK_LISTS][GU_BOOK_PICKS][32]; } GuBook;       // "" = whatever is newest in that level
extern GuBook gu_book;                  // in gu_graffiti.c
