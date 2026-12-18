#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include <strings.h>
#include "gu_fight_table.h"

#define LIST(a, file) { a, (int)(sizeof(a) / sizeof(a[0])), file, false }
static struct { GuAttack *all; int count; const char *file; bool read; } LISTS[GU_FIGHTS] = {
    { 0, 0, 0, false },
    LIST(VANR, "vanr"), LIST(VANR_HEAVY, "vanr"), LIST(VANR_BOSS, "vanr"), LIST(GUARD, "cck"),
    LIST(GUARD_HEAVY, "cck"), LIST(SILVER, "cck"), LIST(SILVER_HEAVY, "cck"), LIST(MANFRED, "cck"),
    LIST(GABE, "gabe"), LIST(SHANNA, "shannaray"), LIST(VS_BOSS, "vandalsquadboss"), LIST(MIKE, "whitemike"),
    LIST(SPLEEN, "spleen"), LIST(KRY, "kry1"), LIST(JANITOR, "janitor"), LIST(DIP, "dip"),
    LIST(MEAT, "meatworker"), LIST(WELDER, "welder"), LIST(CHIEF, "policechief"), LIST(DOG, "dog"),
    LIST(VANDAL_SQUAD, "vandalsquad"), LIST(SECURITY, "securityguard"), LIST(WORKBUM, "workbum"), LIST(CONWORKER, "conworker"),
    LIST(TRANE, "trane"),
};

const GuAttack *gu_fight_attacks(GuFightKind kind, int *count) { *count = LISTS[kind].count; return LISTS[kind].all; }

int gu_fight_find(GuFightKind kind, const char *name)
{
    for (int i = 0; i < LISTS[kind].count; i++) if (!strcmp(LISTS[kind].all[i].name, name)) return i;
    return -1;
}

// ---- what the player's own game says of each move ----

static int cells(const char *line, const char *end, char out[][48], int most)     // one line of a csv: quoted cells may hold commas
{
    int n = 0, k = 0;
    bool quoted = false;
    for (const char *p = line; p < end && n < most; p++) {
        if (*p == '"') quoted = !quoted;
        else if (*p == ',' && !quoted) { out[n][k] = 0; n++; k = 0; }
        else if (*p != '\r' && k < 47) out[n][k++] = *p;
    }
    if (n < most) { out[n][k] = 0; n++; }
    for (int i = 0; i < n; i++) {                                       // without spaces around
        char *c = out[i], *e = c + strlen(c);
        while (e > c && e[-1] == ' ') *--e = 0;
        size_t lead = strspn(c, " ");
        if (lead) memmove(c, c + lead, strlen(c + lead) + 1);
    }
    return n;
}

static void read_moves(int list, const char *text, size_t size)
{
    static char c[40][48];
    const char *p = text, *end = text + size;
    int level = -1, damage = -1, range = -1, bias = -1, found = 0;
    for (int line = 0; p < end; line++) {
        const char *stop = memchr(p, '\n', (size_t)(end - p));
        if (!stop) stop = end;
        int n = cells(p, stop, c, 40);
        p = stop + 1;
        if (!line) {                                                    // the names of the columns
            for (int i = 0; i < n; i++) {
                if (!strcasecmp(c[i], "PowerLvl")) level = i;
                else if (!strcasecmp(c[i], "Damage")) damage = i;
                else if (!strcasecmp(c[i], "Range")) range = i;
                else if (!strcasecmp(c[i], "Bias")) bias = i;
            }
            if (level < 0 || damage < 0 || range < 0 || bias < 0) return;
            continue;
        }
        if (!c[0][0] || !strncmp(c[0], "//", 2)) continue;
        for (int k = 0; k < LISTS[list].count; k++) {
            GuAttack *a = &LISTS[list].all[k];
            if (strcmp(a->name, c[0])) continue;
            int near_ = 0, far_ = 0;
            if (range < n) sscanf(c[range], "%d , %d", &near_, &far_);
            a->level = (uint8_t)(level < n ? atoi(c[level]) : 0);
            a->damage = (uint8_t)(damage < n ? atoi(c[damage]) : 0);
            a->near_ = near_;
            a->far_ = far_;
            a->bias = (uint8_t)(bias < n ? atoi(c[bias]) : 0);
            found++;
        }
    }
    LISTS[list].read = found > 0;
}

void gu_fight_load(const GuPakRecord *records, int count)
{
    char name[96];
    for (int list = 1; list < GU_FIGHTS; list++) {
        if (LISTS[list].read) continue;                                 // the same in every level
        snprintf(name, sizeof(name), "meshes\\chars\\common\\a_%s.csv", LISTS[list].file);
        for (int i = 0; i < count; i++)
            if (records[i].size && !strcasecmp(records[i].name, name)) { read_moves(list, (const char *)records[i].data, records[i].size); break; }
    }
}
