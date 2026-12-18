// What gu_people.c and gu_graffiti.c need from gu_logic.c.
#pragma once
#include "gu_logic.h"

void gu_logic_send(GuLogic *g, int thing, int source, bool untrigger);
void gu_logic_send_all(GuLogic *g, GuRange r, int source, bool untrigger);
void gu_logic_hurt_player(GuLogic *g, float amount, int by);
void gu_logic_kill(GuLogic *g, int thing);
void gu_logic_hurt(GuLogic *g, int thing, float amount);        // a person or something that can break
void gu_people_test_grab(GuLogic *g, int person);               // for the check: he tries it now
const char *gu_people_test_special(GuLogic *g, int person, int n);       // the same for one of gu_special.h. NULL = there are no more, "" = not his, "?" = not in this level
void gu_logic_hush(GuLogic *g);                                 // nobody says anything any more
void gu_logic_ghost(GuLogic *g, int thing, bool on);
void gu_logic_noise(GuLogic *g, const char *file, const float *at, float volume);
void gu_logic_say(GuLogic *g, int person, const char *what);     // what: see GU_DO_SAY. It has to last
bool gu_logic_there(const GuLogic *g, int thing);
void gu_logic_path(const GuLogic *g, int thing, float time, float *out);      // where its path has it at that time
void gu_logic_path_events(GuLogic *g, int thing, float from, float to);       // what lies on it between these, counted from its start
float gu_logic_chance(GuLogic *g);                              // 0 to 1
