#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_file.h"
#include "gu_saves.h"

static const char NOW[] = "U:\\saves.txt", BEFORE[] = "U:\\saves.old", FIRST[] = "Getting Up saves 1";

GuSave gu_saves[GU_SAVES];
int    gu_saveCount;

static bool write_text(const char *path, const char *text)
{
    FILE *f = gu_fopen(path, "wb");
    if (!f) return false;
    bool ok = fwrite(text, 1, strlen(text), f) == strlen(text);
    return fclose(f) == 0 && ok;
}

static char *read_text(const char *path)        // NULL if it is not there, or not all of it
{
    void *file;
    size_t size;
    if (!gu_file_exists(path) || !gu_file_load(path, &file, &size, 8000)) return NULL;
    char *t = malloc(size + 1);
    if (t) {
        memcpy(t, file, size);
        t[size] = 0;
        if (strncmp(t, FIRST, strlen(FIRST)) || size < 4 || strcmp(t + size - 4, "end\n")) { free(t); t = NULL; }
    }
    free(file);
    return t;
}

void gu_saves_load(void)
{
    char *t = read_text(NOW);
    if (!t) t = read_text(BEFORE);
    gu_saveCount = 0;
    if (!t) return;
    for (char *p = strchr(t, '\n'); p && gu_saveCount < GU_SAVES; p = strchr(p + 1, '\n')) {
        GuSave s = { 0 };
        char rest[80] = "";
        if (sscanf(p + 1, "%47s %d %d %79[^\n]", s.map, &s.spot, &s.seconds, rest) != 4 || s.spot < 0) continue;
        char *name = rest;
        if (*rest == '+') {                                         // the furthest level, then the name
            name = strchr(rest, ' ');
            if (!name) continue;
            *name++ = 0;
            snprintf(s.best, sizeof(s.best), "%.47s", rest + 1);
        } else snprintf(s.best, sizeof(s.best), "%s", s.map);
        snprintf(s.name, sizeof(s.name), "%s", name);
        gu_saves[gu_saveCount++] = s;
    }
    free(t);
}

bool gu_saves_keep(void)
{
    char now[1200];
    size_t n = (size_t)snprintf(now, sizeof(now), "%s\n", FIRST);
    for (int i = 0; i < gu_saveCount; i++) {
        const GuSave *s = &gu_saves[i];
        n += (size_t)snprintf(now + n, sizeof(now) - n, "%s %d %d +%s %s\n", s->map, s->spot, s->seconds, *s->best ? s->best : s->map, s->name);
    }
    snprintf(now + n, sizeof(now) - n, "end\n");
    if (!gu_file_exists(NOW)) gu_file_make_dir("U:\\");
    char *was = read_text(NOW);
    if (was) { write_text(BEFORE, was); free(was); }
    return write_text(NOW, now);
}

int gu_saves_find(const char *name)
{
    for (int i = 0; i < gu_saveCount; i++) if (!strcmp(gu_saves[i].name, name)) return i;
    return -1;
}

int gu_saves_add(const char *name)
{
    if (gu_saveCount == GU_SAVES) return -1;
    GuSave *s = &gu_saves[gu_saveCount];
    memset(s, 0, sizeof(*s));
    snprintf(s->name, sizeof(s->name), "%s", name);
    return gu_saveCount++;
}

void gu_saves_remove(int i)
{
    if (i < 0 || i >= gu_saveCount) return;
    memmove(gu_saves + i, gu_saves + i + 1, (size_t)(--gu_saveCount - i) * sizeof(GuSave));
}
