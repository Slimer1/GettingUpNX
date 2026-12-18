// The game's texts: gameinfo\strings\*.str has lines of [NAME]text. Also the subtitles of the films.
#pragma once
#include <stdbool.h>
#include <stddef.h>

typedef struct GuStrings GuStrings;

GuStrings  *gu_strings_parse(const void *file, size_t size);    // keeps its own copy. NULL only if memory runs out
void        gu_strings_free(GuStrings *s);
const char *gu_strings_find(const GuStrings *s, const char *name);      // NULL if it is not there

typedef struct { float start, length; char speaker[40], text[48]; } GuSubtitle;     // names of strings
// cinematic_dialog.csv: film name and more, start, length, speaker, text. Returns how many this film has.
int gu_subtitles(const void *csv, size_t size, const char *film, GuSubtitle *out, int max);
