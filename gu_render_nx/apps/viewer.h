// What the test viewers share: start-up, text in the game's font, rectangles, a camera.
#pragma once
#include <switch.h>
#include "gu_file.h"
#include "gu_gpu.h"

extern PadState g_pad;

// Finds the game files, starts the GPU and loads the font. If false, a message has been shown: just exit.
bool  viewer_start(const char *title);
void  viewer_stop(void);

float viewer_text(float x, float y, uint32_t rgb, const char *s);       // returns where it ended
void  viewer_rect(int tex, float x, float y, float w, float h, float u, float v, uint32_t rgb);

// A camera that circles the point (cx,cy,cz). x is right, y is up and z goes into the screen, as in
// the game (and Direct3D). Positive tilt looks down.
void  viewer_orbit(float *toScreen, float *toView, const float *centre, float turn, float tilt, float away, float nearest, float farthest);
// With away 0 the camera is at the centre and looks around: this is which way.
void  viewer_ahead(float turn, float tilt, float *ahead, float *right);
// Any camera: three directions of length 1, and how many degrees it sees from left to right.
void  viewer_look(float *toScreen, float *toView, const float *eye, const float *right, const float *up, const float *ahead, float away, float wide, float nearest, float farthest);
