// Particle effects: fire, smoke, steam, sparks, dust, drips, hits and the flash of a finished piece.
//   F:\SrcCore\GCore\GObjects\IFXGroup.cpp, TFXParticleTemplate.cpp, TFXParticleInstance.cpp, TModAttribute.cpp,
//   F:\Slayer\Engine\EParticle\EParticleSynthImplement.cpp
// The level's pak has them all:
//   effects\<name>.pgp             a group: which templates start when, where and how big ("EventMapVer" entries)
//   effects\particle\<dir>\<n>.ptm a template: how particles are made, how they move and look (TFXParticleTemplate)
//   effects\tablemods.cmf          curves the templates can use, 64 steps each
// Every number of a template is a "ModAttribute": minimum, maximum and up to three functions of time or chance
// that pick between them. Mesh templates (.mtm: traffic lights, the intuition marks) are not drawn yet.
// Portable: no Switch calls apart from gu_gpu, so the PC check runs the same code.
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "gu_pak.h"

// Reads every group and template of a level, and puts their textures on the GPU. Not between gu_gpu_begin and end.
// Replaces what was there before.
bool gu_particles_load(const GuPakRecord *records, int count);
void gu_particles_free(void);
int  gu_particles_groups(void);                         // how many groups were read
int  gu_particles_templates(void);
int  gu_particles_mesh_templates(void);                  // .mtm read, with their models

// "Effects\Fire_Barrel", "effects\fire_barrel.pgp" or "fire_barrel". -1 = not in this level.
int  gu_particles_find(const char *group);

// Starts a group. m: 12 numbers, rows right, up, forward, position. material: for impacts, the surface that was hit
// (the game's numbers: 3 concrete, 4 glass, 9 solid metal, 16 wood, 17 dirt, 19 flesh, 23 brick...), -1 = an
// ordinary trigger. Returns a handle, or -1 when there was no room.
int  gu_particles_start(int group, const float *m, float scale, int material);
void gu_particles_move(int handle, const float *m);    // it goes with something
void gu_particles_stop(int handle);                     // untriggered: stops making particles; those there fade away
void gu_particles_tint(int handle, const uint8_t *rgb); // spray paint: the colour of the can
// Particles a second for its templates whose rate the game sets while it plays ("-program": the spray of a can)
void gu_particles_rate(int handle, float perSecond);
bool gu_particles_alive(int handle);
// Once, at a place: hits, dust, landings. dir (or NULL) is where its "up" points: away from a wall that was hit.
void gu_particles_burst(const char *group, const float *at, const float *dir, float scale);

void gu_particles_step(float seconds);
// toView turns the camera's sideways and up into the world's. Draws see-through, after everything else.
void gu_particles_draw(const float *toScreen, const float *toView, const float *eye);

typedef struct { int systems, particles, drawn, meshes, hot, hotMeshes; } GuParticleStats;    // hot: systems and mesh templates that make heat haze
void gu_particles_stats(GuParticleStats *s);
