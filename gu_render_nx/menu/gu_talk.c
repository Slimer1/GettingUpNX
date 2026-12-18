// See gu_talk.h. The file has cameras, then the lines, then the speakers. One line:
//   u16 number, u16 ?, u16 the number of the next line or ffff, u16 ?, u16 speaker,
//   text name, text file, float time, 8 bytes, text conversation, 4 bytes, text condition, and more that is not needed here.
// The file is named after the occasion, the speaker, sometimes the one he speaks to, and a number: TNTVL2___000GEN.
// A text is its length (u32) and its letters. Only the first line of a conversation has the conversation's name.
// In cutscenes the time is 1000 + seconds from the start. Two people who talk at once have two conversations: CIN_x and CIN_x_TWO (or _TV).
#include <stdlib.h>
#include <string.h>
#include "gu_talk.h"

#define NONE 0xffff
#define MOST 128                // lines in one conversation

typedef struct { uint16_t next; float time; const char *name, *talk, *file, *when; uint32_t nameSize, talkSize, fileSize, whenSize; bool told; } Line;

static uint32_t u16(const uint8_t *p) { return p[0] | (uint32_t)p[1] << 8; }
static uint32_t u32(const uint8_t *p) { return u16(p) | u16(p + 2) << 16; }

// Two or more capitals (or digits), then two or more digits
static bool is_name(const uint8_t *p, uint32_t n)
{
    if (n < 4 || n > 10) return false;
    for (uint32_t i = 0; i < n; i++) if (!(p[i] >= '0' && p[i] <= '9') && !(i < 4 && p[i] >= 'A' && p[i] <= 'Z')) return false;
    return p[0] >= 'A' && p[n - 1] <= '9' && p[n - 2] <= '9';
}

static size_t read_line(const uint8_t *d, size_t size, size_t at, uint32_t *number, Line *l)     // at: of its name. Returns where it ends, 0 = there is none
{
    if (at < 10 || size - at < 8) return 0;
    uint32_t n = u32(d + at), m;
    if (n > 10 || size - at < 8 + (size_t)n || !is_name(d + at + 4, n)) return 0;
    size_t p = at + 4 + n;
    m = u32(d + p);
    if (m > 40 || size - p < 4 + (size_t)m + 16) return 0;
    p += 4 + m;
    uint32_t talk = u32(d + p + 12);
    if (talk > 64 || size - p < 16 + (size_t)talk) return 0;
    *number = u16(d + at - 10);
    l->next = (uint16_t)u16(d + at - 6);
    memcpy(&l->time, d + p, 4);
    l->name = (const char *)d + at + 4;
    l->nameSize = n;
    l->talk = (const char *)d + p + 16;
    l->talkSize = talk;
    l->file = (const char *)d + at + 8 + n;
    l->fileSize = m;
    l->when = NULL;
    l->whenSize = 0;
    l->told = false;
    p += 16 + talk;
    if (size - p >= 8 && u32(d + p + 4) < 64 && size - p >= 8 + (size_t)u32(d + p + 4)) { l->when = (const char *)d + p + 8; l->whenSize = u32(d + p + 4); }
    return p;
}

static bool film_of(const Line *l, char *film, size_t size)
{
    uint32_t n = l->talkSize;
    if (n < 5 || n >= size) return false;
    for (uint32_t i = 0; i < n; i++) film[i] = l->talk[i] >= 'a' && l->talk[i] <= 'z' ? l->talk[i] - 32 : l->talk[i];
    film[n] = 0;
    if (strncmp(film, "CIN_", 4)) return false;
    if (n > 8 && !strcmp(film + n - 4, "_TWO")) film[n - 4] = 0;
    else if (n > 7 && !strcmp(film + n - 3, "_TV")) film[n - 3] = 0;
    return true;
}

static int by_time(const void *a, const void *b)
{
    const GuTalk *x = a, *y = b;
    int c = strcmp(x->film, y->film);
    return c ? c : x->time < y->time ? -1 : x->time > y->time ? 1 : strcmp(x->line, y->line);
}

static Line *read_all(const uint8_t *d, size_t size)        // by their numbers
{
    Line *lines = calloc(NONE, sizeof(Line));
    if (!lines) return NULL;
    for (size_t at = 10; at + 8 < size; ) {
        uint32_t number;
        Line l;
        size_t end = read_line(d, size, at, &number, &l);
        if (!end) { at++; continue; }
        if (number != NONE) lines[number] = l;
        at = end;
    }
    return lines;
}

int gu_talk_read(const void *ddb, size_t size, GuTalk **out)
{
    int count = 0, room = 0;
    Line *lines = read_all(ddb, size);
    GuTalk *all = NULL;
    *out = NULL;
    if (!lines) return 0;
    for (int i = 0; i < NONE; i++) {
        char film[32];
        if (!lines[i].name || !film_of(&lines[i], film, sizeof(film))) continue;
        int k = i;
        for (int n = 0; k != NONE && lines[k].name && n < MOST; n++, k = lines[k].next) {
            const Line *l = &lines[k];
            if (count == room) {
                GuTalk *more = realloc(all, (size_t)(room = room * 2 + 32) * sizeof(GuTalk));
                if (!more) { free(all); free(lines); return 0; }
                all = more;
            }
            GuTalk *t = &all[count++];
            memset(t, 0, sizeof(*t));
            strcpy(t->film, film);
            memcpy(t->line, l->name, l->nameSize);
            t->time = l->time >= 1000 && l->time < 2000 ? l->time - 1000 : 0;       // the few without a time begin with the film
        }
    }
    free(lines);
    if (count) qsort(all, (size_t)count, sizeof(GuTalk), by_time);
    *out = all;
    return count;
}

int gu_talk_shouts(const void *ddb, size_t size, GuShout **out)
{
    int count = 0;
    Line *lines = read_all(ddb, size);
    *out = NULL;
    if (!lines) return 0;
    for (int i = 0; i < NONE; i++) if (lines[i].name && lines[i].talkSize)
        for (int k = i, n = 0; k != NONE && lines[k].name && !lines[k].told && n < MOST; n++, k = lines[k].next) lines[k].told = true;
    GuShout *all = malloc(NONE * sizeof(GuShout)), *less;
    for (int i = 0; all && i < NONE; i++) {
        const Line *l = &lines[i];
        GuShout *t = &all[count];
        if (!l->name || l->told || l->fileSize < 9 || !memcmp(l->file, "CIN", 3) || !memcmp(l->file, "EVT", 3)) continue;
        memset(t, 0, sizeof(*t));
        memcpy(t->what, l->file, 3);
        memcpy(t->who, l->file + 3, 3);
        memcpy(t->line, l->name, l->nameSize);
        const char *open = l->when ? memchr(l->when, '(', l->whenSize) : NULL;
        if (open && !memcmp(l->when, "EnemyIsA", 8)) {
            size_t n = 0;
            for (open++; open < l->when + l->whenSize && *open != ')' && n + 1 < sizeof(t->only); open++) if (*open != ' ') t->only[n++] = *open;
        } else if (l->whenSize) continue;           // for something else that is not known here
        count++;
    }
    free(lines);
    less = count ? realloc(all, (size_t)count * sizeof(GuShout)) : NULL;
    if (!count) free(all);
    *out = less ? less : count ? all : NULL;
    return count;
}
