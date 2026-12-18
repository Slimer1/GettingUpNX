// The pages of the black book: the lists of designs, the legends, and the credits (F:\SrcRhapsody\GGame_Rhapsody\ShellBlackbookScreen.cpp,
// 0x31fd00-0x324900). menu.c runs the plainer ones itself, blackbook_main, _mission, _freeform and _pre_credits.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include "gu_screen.h"
#include "gu_book.h"

enum { IN_UP = 1, IN_DOWN = 2, IN_LEFT = 4, IN_RIGHT = 8, IN_A = 16, IN_B = 32, IN_X = 64, IN_Y = 128, IN_START = 256, IN_QUIT = 512,
       IN_LAST = 1024, IN_NEXT = 2048 };           // IN_LAST, IN_NEXT: pages, the Xbox's triggers

typedef struct {
    const char *(*string)(const char *name);
    void (*click)(void), (*page)(void), (*choose)(void), (*wrong)(void);      // sounds
    void (*say)(const char *text);
    int (*reached)(void);       // the furthest level of the saved game, in gameinfo\\missionlist.txt: designs of later levels are locked
    bool (*found)(const char *prefix, const char *name);   // something found in the saved game: a legend met ("Legend_", "Ces"), a secret
} GuBookHost;

bool book_open(const char *screen, GuItem *root, const GuBookHost *host);       // true if it is one of these
void book_close(void);                          // before the screen goes
void book_credits(const char *file);            // whose: below the game's folder, without .txt. Before book_open
bool book_input(unsigned in);                   // false: he leaves this screen
bool book_update(float seconds);                // loads pictures, so not between gu_gpu_begin and gu_gpu_end. False: the credits are over
bool book_draws(const GuItem *o, float x, float y);     // true if it has drawn that one, or it is on another page
void book_draw_over(void);
