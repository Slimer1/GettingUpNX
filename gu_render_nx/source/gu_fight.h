// What people can do in a fight: their attacks, as the game's own tables and code have them.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_pak.h"
#include <stdint.h>

typedef enum { GU_AT_STANDING, GU_AT_LOW, GU_AT_LYING, GU_AT_HELPLESS } GuAttackAt;    // who it is for: anyone, dogs, those who lie down, those who are dazed
#define GU_LEFT_HAND  1
#define GU_RIGHT_HAND 2
#define GU_LEFT_FOOT  4
#define GU_RIGHT_FOOT 8

typedef struct {
    const char *name, *anim;
    float   rate;               // of the animation
    int     from, to;           // the frames in which it hits. 0, 0 = the table does not say
    uint8_t limbs;
    uint8_t level;              // 1 to 4: how hard. 4 cannot be blocked
    uint8_t damage;
    int     near_, far_;        // how far away someone may be when it starts
    int     reach;              // how far away he is when it hits: the attacker steps closer until then
    uint8_t bias;               // the higher, the more often
    uint8_t at;                 // GuAttackAt
    uint8_t opens;              // can be the first of a series
    int     after;              // from this frame on, one of next may follow
    int     next[4];            // numbers in the same list, -1 = none
} GuAttack;

typedef enum {
    GU_FIGHT_NONE, GU_FIGHT_VANR, GU_FIGHT_VANR_HEAVY, GU_FIGHT_VANR_BOSS, GU_FIGHT_GUARD, GU_FIGHT_GUARD_HEAVY, GU_FIGHT_SILVER, GU_FIGHT_SILVER_HEAVY, GU_FIGHT_MANFRED,
    GU_FIGHT_GABE, GU_FIGHT_SHANNA, GU_FIGHT_VS_BOSS, GU_FIGHT_MIKE, GU_FIGHT_SPLEEN, GU_FIGHT_KRY, GU_FIGHT_JANITOR, GU_FIGHT_DIP, GU_FIGHT_MEAT, GU_FIGHT_WELDER,
    GU_FIGHT_CHIEF, GU_FIGHT_DOG, GU_FIGHT_VANDAL_SQUAD, GU_FIGHT_SECURITY, GU_FIGHT_WORKBUM, GU_FIGHT_CONWORKER, GU_FIGHT_TRANE, GU_FIGHTS
} GuFightKind;

const GuAttack *gu_fight_attacks(GuFightKind kind, int *count);
int gu_fight_find(GuFightKind kind, const char *name);          // -1 = not there
// How hard each move hits, its damage, range and how often it is chosen, from the meshes\chars\common\a_*.csv the level's paks
// hold (the player's own game). Each list is read from the first level that has its file.
void gu_fight_load(const GuPakRecord *records, int count);
