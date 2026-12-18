#include <stdlib.h>
#include <string.h>
#include "gu_strings.h"

typedef struct { const char *name, *text; } Entry;
struct GuStrings { char *file; Entry *entry; int count; };

static int compare(const void *a, const void *b) { return strcmp(((const Entry *)a)->name, ((const Entry *)b)->name); }

GuStrings *gu_strings_parse(const void *file, size_t size)
{
    GuStrings *s = calloc(1, sizeof(*s));
    if (!s || !(s->file = malloc(size + 1))) { free(s); return NULL; }
    memcpy(s->file, file, size);
    s->file[size] = 0;
    for (size_t i = 0; i < size; i++) if (!s->file[i]) s->file[i] = ' ';
    int max = 0;
    for (char *p = s->file; *p; p++) max += *p == '[';
    if (!(s->entry = malloc((size_t)(max + 1) * sizeof(Entry)))) { gu_strings_free(s); return NULL; }
    for (char *line = s->file, *next; line && *line; line = next) {
        next = strchr(line, '\n');
        if (next) *next++ = 0;
        size_t n = strlen(line);
        if (n && line[n - 1] == '\r') line[n - 1] = 0;
        char *end = *line == '[' ? strchr(line, ']') : NULL;
        if (!end || s->count == max) continue;
        *end++ = 0;
        while (*end == ' ') end++;
        s->entry[s->count++] = (Entry){ line + 1, end };
    }
    qsort(s->entry, (size_t)s->count, sizeof(Entry), compare);
    return s;
}

void gu_strings_free(GuStrings *s)
{
    if (!s) return;
    free(s->entry);
    free(s->file);
    free(s);
}

const char *gu_strings_find(const GuStrings *s, const char *name)
{
    Entry key = { name, NULL }, *e = s && s->count ? bsearch(&key, s->entry, (size_t)s->count, sizeof(Entry), compare) : NULL;
    return e ? e->text : NULL;
}

// Copies the part up to the next comma or line end, without spaces around it, and moves *p past it.
static void field(const char **p, const char *end, char *to, size_t size)
{
    size_t n = 0;
    while (*p < end && **p == ' ') ++*p;
    for (; *p < end && **p != ',' && **p != '\r' && **p != '\n'; ++*p) if (n + 1 < size) to[n++] = **p;
    while (n && to[n - 1] == ' ') n--;
    to[n] = 0;
    if (*p < end && **p == ',') ++*p;
}

int gu_subtitles(const void *csv, size_t size, const char *film, GuSubtitle *out, int max)
{
    const char *p = csv, *end = p + size;
    size_t n = strlen(film);
    int count = 0;
    while (p < end && count < max) {
        char name[80], start[16], length[16];
        GuSubtitle *t = &out[count];
        field(&p, end, name, sizeof(name));
        field(&p, end, start, sizeof(start));
        field(&p, end, length, sizeof(length));
        field(&p, end, t->speaker, sizeof(t->speaker));
        field(&p, end, t->text, sizeof(t->text));
        while (p < end && *p != '\n') p++;
        if (p < end) p++;
        if (strncmp(name, film, n) || (name[n] && name[n] != ':' && name[n] != ' ')) continue;
        t->start = (float)atof(start);
        t->length = (float)atof(length);
        count++;
    }
    return count;
}
