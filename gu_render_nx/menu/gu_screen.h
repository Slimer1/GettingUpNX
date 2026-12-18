// The game's menu screens: interfc\front_end\xml\*.xbl_xml, a compiled tree of items.
// Positions are for a picture of 640x480 and relative to the parent.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef struct {
    int         width, height;      // 0 = the picture's own
    const char *file;               // below interfc\, without .stx
    bool        xboxOnly, ps2Only, pcOnly;
    int         gpu, texWidth, texHeight;       // filled in by whoever loads the pictures
} GuScreenPicture;

typedef struct { const char *title, *artist, *file; bool bonus; } GuScreenSong;

// A design in the black book
typedef struct {
    const char *file;               // in front_end\\tag_art\\, without .stx
    int         width, height, mission;
    int         kind;               // of a piece: 0 = mural, roll-up, throw-up, wheat paste, 4 = wild style. Of a marker: the pen
    int         colors;             // pieces: so many that follow are the same one in other colours
    int         turn, dx, dy, markX, markY;     // freeform: how it lies on the page, and where its mark goes
} GuScreenGraf;

typedef struct GuItem {
    const char *cls, *name;
    float       x, y, alpha;
    const char *up, *down, *left, *right, *next;    // names of other items, and of a screen
    bool        startVisible;
    struct GuItem *parent, **child;
    int         children;
    // Pictures
    GuScreenPicture *picture;
    int         pictures, start;
    bool        flipX, flipY;
    float       scaleX, scaleY;
    int         tilesX, tilesY, gapX, gapY;         // how many more, and the space between
    uint32_t    argb;
    float       corner[4];                          // veils: alpha of upper left, upper right, lower left, lower right
    bool        additive;
    const char *button;
    // Text
    bool        isText;
    int         color, font, rotation;              // degrees. Pictures have a rotation too
    const char *tag;                                // name of a string
    int         maxWidth, lineHeight;
    // Others
    float       transition;                         // screens: seconds
    const char *focus;                              // screens: what is selected first
    int         index;
    const char *symbol, *extra;
    GuScreenSong *song;
    int         songs;
    GuScreenGraf *graf;
    int         grafs, rows, columns, rowStep, columnStep;
    bool        oneColor;                           // the designs are white, to be drawn in any colour
    // For whoever runs the screen
    bool        visible;
    float       ox, oy, fade, timer;
    int         frame, state;
    const char *text;
} GuItem;

typedef struct {
    const char *name;
    GuItem    **item;
    int         items;
    void       *memory;
    const char *problem;            // why it could not be read, for a log
} GuScreen;

// False if the file is damaged or has an item of a kind that isn't known.
bool    gu_screen_parse(const void *file, size_t size, GuScreen *s);
void    gu_screen_free(GuScreen *s);
GuItem *gu_item_find(GuItem *parent, const char *name);         // looks at all levels below it, NULL if none
