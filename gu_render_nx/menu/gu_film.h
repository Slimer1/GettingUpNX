// Plays a film from movies\...: decodes ahead on a thread of its own and keeps the picture with the sound.
// The sound goes through gu_sound's mixer.
#pragma once
#include <stdint.h>
#include <stdbool.h>

typedef struct GuFilm GuFilm;

// track picks the language of films that have several; others ignore it. One film at a time. NULL if it can't be read.
GuFilm *gu_film_open(const char *gamePath, int track);
void    gu_film_close(GuFilm *f);
// Once a frame. Returns a new picture (rows of R,G,B,A) when it is time for one, otherwise NULL. Valid until the next call.
const uint8_t *gu_film_update(GuFilm *f, float dt);
void    gu_film_size(const GuFilm *f, int *width, int *height);
float   gu_film_time(const GuFilm *f);          // seconds, 0 until it starts
float   gu_film_length(const GuFilm *f);
bool    gu_film_done(const GuFilm *f);
int     gu_film_late(const GuFilm *f);          // pictures left out to keep up
