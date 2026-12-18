// One object of a level on its way into gu_logic.h. Only for gu_level.c, as gu_read.h has very short names.
#pragma once
#include "gu_read.h"
#include "gu_logic.h"

// gu_graffiti.c: a property of an ITaggingArea and the like. False = not one of its
bool gu_graffiti_read(GuLogic *g, In *in, GuThing *t, Text property, In value);

// What a person brings along. The file of its model (without folder and ending), NULL = nothing. Then it becomes a thing, too
const char *gu_logic_brings(const GuLogic *g, int thing);
int gu_logic_bring(GuLogic *g, In *in, int thing, int object);

// body: its properties. object, climb: numbers into the level's, -1 = none. number: of a checkpoint. Returns its number
int gu_logic_read(GuLogic *g, In *in, Text kind, In body, const float *matrix, int object, int climb, int number);
