#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_stages.h"

static bool same(const char *a, const char *b)
{
    for (;; a++, b++) {
        int x = *a, y = *b;
        if (x >= 'A' && x <= 'Z') x += 32;
        if (y >= 'A' && y <= 'Z') y += 32;
        if (x != y) return false;
        if (!x) return true;
    }
}

// What follows key in the line, up to a space or quote. "" if it is not there.
static const char *value(const char *line, const char *key, char *out, size_t room)
{
    const char *p = strstr(line, key);
    size_t n = 0;
    if (p) for (p += strlen(key); p[n] && p[n] != ' ' && p[n] != '"' && p[n] != '\t' && n + 1 < room; n++) out[n] = p[n];
    out[n] = 0;
    return out;
}

static void film_name(const char *path, char *out, size_t room)        // movies\english\M04_010.bik
{
    const char *file = strrchr(path, '\\');
    size_t n = file ? strlen(file + 1) : 0;
    out[0] = 0;
    if (n > 4 && n - 4 < room) { memcpy(out, file + 1, n - 4); out[n - 4] = 0; }
}

int gu_stages_parse(const void *text, size_t size, GuStage *out, int max)
{
    const char *p = text, *end = p + size;
    int count = 0;
    while (p < end && count < max) {
        char line[600], word[120];
        const char *stop = memchr(p, '\n', (size_t)(end - p));
        size_t n = (size_t)((stop ? stop : end) - p);
        if (n >= sizeof(line)) n = sizeof(line) - 1;
        memcpy(line, p, n);
        line[n] = 0;
        if (n && line[n - 1] == '\r') line[n - 1] = 0;
        p = stop ? stop + 1 : end;
        const char *q = line;
        if (strncmp(line, "EXEC ", 5)) continue;
        for (int i = 0; i < 4 && q; i++) { q = strchr(q, '"'); if (q) q++; }      // "title" "" map "values"
        if (!q) continue;
        GuStage *s = &out[count];
        memset(s, 0, sizeof(*s));
        if (sscanf(q, "%47s", s->map) != 1 || s->map[0] == '"') continue;
        s->mission = atoi(value(line, "Mission:", word, sizeof(word)));
        if (strstr(line, "VersusMap:true")) s->mission = 12;
        value(line, "LoadName:", s->name, sizeof(s->name));
        value(line, "loadScreenPrefix:", s->loading, sizeof(s->loading));
        film_name(value(line, "v_outromovie:", word, sizeof(word)), s->after, sizeof(s->after));
        film_name(value(line, "loadparams=type;0|", word, sizeof(word)), s->before, sizeof(s->before));
        s->onlyFilm = strstr(line, "CinematicLoad:true") != NULL;
        s->listed = strstr(line, "Thumbnail:") != NULL;
        count++;
    }
    return count;
}

int gu_stages_find(const GuStage *s, int count, const char *map)
{
    for (int i = 0; i < count; i++) if (same(s[i].map, map)) return i;
    return -1;
}
