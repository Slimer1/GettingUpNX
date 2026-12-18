// What is heard in a level: effects, ambience, music and what people say. gu_logic.h decides what plays when.
#pragma once
#include "gu_world.h"
#include "gu_logic.h"

void level_sound_open(const GuWorld *w, const char *map);       // map: such as M01_HOO_..., for the texts of what is said
// The level's dialogue\*.ddb, while it is in memory: before level_sound_open. name: of the record
void level_sound_talk(const char *name, const void *ddb, size_t size);
void level_sound_close(void);
void level_sound_silence(void);                                 // before the level begins again
void level_sound_do(const GuDo *d);                             // GU_DO_SOUND, GU_DO_SOUND_STOP, GU_DO_NOISE and GU_DO_SAY
void level_sound_pause(bool paused);
// What is said in a cutscene. It goes on while the level's own sounds are paused
void level_sound_film(const char *film);                        // it begins. NULL = it is over
void level_sound_film_step(float time, bool paused);            // seconds into it
void level_sound_step(const GuPlayer *p, const float *eye, float turn, float dt);
const char *level_sound_words(void);                            // of who is speaking now, or NULL
