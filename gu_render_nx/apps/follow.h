// The camera behind Trane, used by the level viewer and the game.
#pragma once
#include "viewer.h"
#include "gu_world.h"

#define GU_EYES 8.0f            // how far a person's eyes are below the top of their head

typedef struct {
    float eye[3], turn, tilt;
    float centre[3], away;      // what it circles, and how far from it there was room
    float idle;                 // how long the right stick has not been touched
    float back;                 // seconds in which it still goes to behind him, because he asked for it
    bool  flicked;              // the left stick, while the inventory is open
} FollowCamera;

GuPlace follow_place(const GuWorld *w);
// In place of follow_step while he paints: looks at the wall. False if he does not.
bool follow_paint(const GuWorld *w, FollowCamera *c, float dt);
// spot: 0 = where the level begins, then its checkpoints. False if there is no ground to stand on.
bool follow_start(const GuWorld *w, int spot, FollowCamera *c, GuPlayer *p);
// Puts him somewhere else. m: like an object's matrix
bool follow_put(const GuWorld *w, const float *m, FollowCamera *c, GuPlayer *p);
// side: the left stick, which makes the camera turn a little after him
void follow_step(const GuWorld *w, FollowCamera *c, const GuPlayer *p, bool eyes, float side, float dt);
// What the buttons do: the original's controls. L is its black button and R its white one, ZL and ZR are its triggers.
// places: A, B, X and Y stay where they are on an Xbox controller. Else they keep their letters.
void follow_buttons(bool places);
void follow_read(FollowCamera *c, u64 down, u64 held, float x, float y, GuControl *in, GuUse *use);      // x, y: the left stick
// The game's texts name its commands: \\{COMMAND_USE}. False if it is about something that cannot be done
bool follow_words(const char *from, char *to, size_t size);
// The camera of a scene that the level plays itself (gu_scene.h). False if none runs.
bool follow_scene(const GuWorld *w, float *toScreen, float *toView, float *eye, float farthest);
// A dark spot on the ground under him, to see where a jump will end. The game has a real shadow there.
void follow_spot(const GuWorld *w, const GuPlayer *p, const float *toScreen);
void follow_sense(const GuWorld *w, const FollowCamera *c, const float *toScreen);       // what intuition shows
