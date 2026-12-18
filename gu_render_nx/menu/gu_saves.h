// The saved games: _user\saves.txt, next to the game's files. The Xbox keeps more than this; here it is who, where and how long.
// One line for each game: level, checkpoint, seconds, +furthest level, name (saves without the furthest level still load). The last line says "end", so that half a file is noticed;
// saves.old is how it was before. Then one line for each thing found in a game: "unlock <what> <name>".
#pragma once
#include <stdbool.h>

#define GU_SAVES 8

typedef struct {
    char map[48];               // as in GuStage
    int  spot;                  // 0 = the beginning of the level, then its checkpoints
    int  seconds;               // how long he has been playing
    char name[16];
    char best[48];              // the furthest level he has reached: what is unlocked. Earlier saves: as map
} GuSave;

extern GuSave gu_saves[GU_SAVES];
extern int    gu_saveCount;

void gu_saves_load(void);
bool gu_saves_keep(void);                       // writes them all
int  gu_saves_find(const char *name);           // -1 = nobody is called that
int  gu_saves_add(const char *name);            // -1 = there is no room left
void gu_saves_remove(int i);                    // and what was found in it

// What has been found in a saved game: legends met, iPod songs and secrets picked up (GU_DO_UNLOCK of the levels)
bool gu_saves_has(int i, const char *what);
bool gu_saves_found(int i, const char *prefix, const char *name);   // something that begins with prefix, then name. Case ignored
void gu_saves_unlock(int i, const char *what);  // keeps the saves at once
void gu_saves_forget(int i);                    // a new game under the same name
