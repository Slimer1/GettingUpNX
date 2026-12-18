// Getting Up's bone animations (.bnm, in the animation block of a pak) and posing a model with them.
//   F:\Slayer\Engine\EMesh\CBoneAnim.cpp, CIBone.cpp
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_mesh.h"

#define GU_ANIM_FPS  60.0f
#define GU_MAX_BONES 64         // the game's biggest skeleton has 53

typedef struct {
    const uint8_t *data;        // points into the pak
    char name[33];
    int  frames;                // 60 a second
    int  tracks;                // one per bone that moves
} GuAnim;

typedef struct { char (*names)[33]; int count; } GuBoneNames;

// gameinfo\bonename.txt. Animations call bones by their line number in it.
bool gu_bone_names_load(const void *text, size_t size, GuBoneNames *out);
void gu_bone_names_free(GuBoneNames *n);

// Checks everything once, so that the functions below can trust the data.
bool gu_anim_parse(const void *data, size_t size, GuAnim *out);
int  gu_anim_track_bone(const GuAnim *a, int track);    // line in bonename.txt

typedef struct { float rot[4], pos[3]; bool hasRot, hasPos; } GuAnimKey;    // rot is x,y,z,w
void gu_anim_sample(const GuAnim *a, int track, float frame, GuAnimKey *out);

// Which track moves each bone of the model (-1 = none), and which one is "origin", the movement over the ground.
typedef struct { int16_t track[GU_MAX_BONES], origin; int matched; } GuAnimBinding;
bool gu_anim_bind(const GuAnim *a, const GuBoneNames *names, const GuMesh *m, GuAnimBinding *out);

// One matrix per bone that takes the model's corners to their place at this frame: rows right, up, forward, position,
// used as corner x matrix. The model turns but does not move over the ground. Give where (or NULL) for how far it has gone.
void gu_anim_pose(const GuAnim *a, const GuAnimBinding *b, const GuMesh *m, float frame, float (*out)[12], float where[3]);
// The same, with the right arm as another animation's first frame has it: he holds something. held: NULL = not
void gu_anim_pose_held(const GuAnim *a, const GuAnimBinding *b, const GuAnim *held, const GuAnimBinding *heldBind, const GuMesh *m, float frame, float (*out)[12], float where[3]);

// For things without a skeleton that cutscenes move as one piece: where the model is at this frame.
void gu_anim_place(const GuAnim *a, const GuMesh *m, float frame, float out[12]);
