// What people call out in a level: taunts, warnings, cries of pain, what Trane says to himself. The lines, whose they are
// and what each is for come from the level's dialogue\m??_dialogue.ddb; how often and how far each kind is heard is the
// game's own table. Every line says which people it is for, such as VL3, and so does every person.
#pragma once
#include "gu_logic.h"
#include "gu_player.h"
#include "gu_sound.h"

void level_voices_read(const void *ddb, size_t size);           // before open. It is copied
void level_voices_open(GuLogic *g, GuDialogue *lines);
void level_voices_close(void);                                  // before the lines are closed
void level_voices_hush(void);
void level_voices_pause(bool paused);
void level_voices_say(const GuDo *d);                           // GU_DO_SAY. Often nothing is said: not again so soon, or too far away
void level_voices_step(const GuPlayer *p, const float *ear, bool busy, float dt);       // busy: somebody tells the story now
