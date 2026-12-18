// Finding the way around things, for people who walk. The game has no map of its own in the files that says where one can
// go, so the ground is tried in steps. A search is spread over many frames, and there is one at a time.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_level.h"

#define GU_PATH_POINTS 24

typedef enum { GU_WAY_WALK, GU_WAY_HOP, GU_WAY_UP, GU_WAY_DOWN } GuWayHow;      // a jump over or onto something or down from it; up or down a pipe or ladder
typedef struct { float at[3]; uint8_t how; int16_t climb; } GuWay;               // how he gets there from the one before. climb: number into GuLevel.climbs

typedef struct GuPathFinder GuPathFinder;

GuPathFinder *gu_path_new(void);
void gu_path_free(GuPathFinder *f);
void gu_path_begin(GuPathFinder *f, const GuLevel *l, const float *from, const float *to, float height, bool climbs);   // height: his own. climbs: he is no dog
// Goes on with it. 0 = not done yet, 1 = there is a way, 2 = only a way that comes closer, -1 = none
int  gu_path_step(GuPathFinder *f, int nodes);
int  gu_path_points(const GuPathFinder *f, GuWay *out);         // at most GU_PATH_POINTS, without the place he is at
// Can he just walk there?
bool gu_path_straight(const GuCollide *c, const float *from, const float *to, float height);
