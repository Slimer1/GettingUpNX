// The levels of the story in order, from gameinfo\missionlist.txt.
#pragma once
#include <stdbool.h>
#include <stddef.h>

typedef struct {
    char map[48];           // M01_HOO_Tranes_Hood_1, which is pak\res_m01_hoo_tranes_hood_1.pak
    int  mission;           // 1 to 12. Mission 12 is the arenas
    char name[64];          // of the string with its name
    char loading[40];       // what its loading picture begins with
    char before[16], after[16];     // story films, empty = none
    bool onlyFilm;          // nothing to play, only a cutscene
    bool listed;            // can be chosen in the mission list
} GuStage;

// Returns how many there are.
int gu_stages_parse(const void *text, size_t size, GuStage *out, int max);
int gu_stages_find(const GuStage *s, int count, const char *map);       // -1 = not there
