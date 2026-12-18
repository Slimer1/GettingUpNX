// Heat haze: the air over fires, exhausts and hot surfaces wobbles.
//   F:\Slayer\Engine\ERender\R_D3D\D3D_BufferHeatHaze.cpp (FUN_002071b0)
// The game does it the same way: it copies the finished picture, lays a grid of 16-pixel cells over the screen, moves the
// grid's corners near hot things and draws the copy back through it. What is hot: particle templates with their haze
// flag (29 fire and flare ones), mesh effects with "Distortion", and level surfaces of the heat-haze kind (GU_SURF_HEAT_HAZE).
// Portable: uses gu_gpu only.
#pragma once
#include <stdbool.h>

void gu_haze_clear(void);                                       // at the start of each frame
// Something hot this frame: where (the world), how far around it, 0 to 1 how much
void gu_haze_add(const float *at, float radius, float strength);
// After everything in the world and before the HUD
void gu_haze_draw(const float *toScreen, float seconds);       // toScreen NULL: only the whole-screen wobble
// The whole picture wobbles by up to this many pixels (gu_screenfx.h: HeatHaze). 0 = only around hot things
void gu_haze_screen(float pixels, float speed);
void gu_haze_enable(bool on);                                   // the start-up screen's "Screen effects"
int  gu_haze_count(void);                                       // sources this frame, for the check
