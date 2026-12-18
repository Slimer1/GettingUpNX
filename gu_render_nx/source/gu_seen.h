// The upright surfaces that are really drawn in a level. The collision also has walls that nobody can see.
// Portable.
#pragma once
#include "gu_mesh.h"

typedef struct {
    float (*corners)[3][3];
    int    count, room;
    int   *first, *list;        // which are in each square of a grid: list[first[i]] up to list[first[i + 1]]
    int    across, deep;
    float  low[2];
} GuSeen;

// Adds the triangles of one surface. matrix: as a GuLevelObject's, NULL = none. The mesh needs its corners still.
bool gu_seen_add(GuSeen *s, const GuMesh *m, int batch, const float *matrix);
bool gu_seen_sort(GuSeen *s);               // once, after the last was added
// Is there a surface at this place that faces out (or away), no more than deep before or behind it? off: how far before, or NULL.
bool gu_seen_at(const GuSeen *s, const float *at, const float *out, float deep, float *off);
void gu_seen_free(GuSeen *s);
