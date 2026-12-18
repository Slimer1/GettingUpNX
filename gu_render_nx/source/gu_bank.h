// All the animations of a level, found by name, and playing them on any model that has bones of the same names.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_anim.h"
#include "gu_pak.h"

typedef struct { char name[40]; GuAnim anim; } GuBankAnim;      // name: the file's, without folder and ending, in small letters
typedef struct {
    GuBankAnim  *all;           // in the order of their names
    int          count;
    GuBoneNames  names;
    void        *data;
} GuBank;

// Copies them out of the pak. False if there are none or no memory.
bool gu_bank_load(GuBank *b, const GuPakRecord *records, int count);
void gu_bank_free(GuBank *b);
int  gu_bank_find(const GuBank *b, const char *name);           // -1 = not in this level. Capitals do not matter

typedef struct {                // a model as the bank's animations see it
    const GuBank  *bank;
    const GuMesh  *mesh;
    GuAnimBinding *bind;        // one per animation, made when first needed
    uint8_t       *known;       // 0 = not looked at, 1 = fits, 2 = does not
} GuSkin;
bool gu_skin_make(GuSkin *s, const GuBank *b, const GuMesh *mesh);
void gu_skin_free(GuSkin *s);
const GuAnimBinding *gu_skin_bind(GuSkin *s, int anim);         // NULL = it does not fit
// How far the animation goes between two frames: to its left, up and forward.
void gu_skin_way(GuSkin *s, int anim, float from, float to, float way[3]);
float gu_skin_speed(GuSkin *s, int anim);                       // per second, on average

typedef struct {                // what is shown of someone, going softly from one animation to the next
    float shown[GU_MAX_BONES][12], root[12], old[GU_MAX_BONES][12];
    float fade;                 // 1 = still all old
    const GuAnim *held;         // the right arm is as in this one. NULL = not
    const GuAnimBinding *heldBind;
    bool  changed, posed;       // changed: set it when another animation begins
} GuPose;
// matrix: where the model stands. Makes q->shown, one matrix per bone.
bool gu_pose_bone(const GuPose *q, const GuMesh *mesh, const char *name, float at[3]);          // where a bone begins, seen from the model. False: it has none
// Which way the chest looks, seen from the model: to its left, up, ahead. Not only when he stands
bool gu_pose_chest(const GuPose *q, const GuMesh *mesh, float way[3]);
void gu_pose(GuPose *q, const GuAnim *a, const GuAnimBinding *b, const GuMesh *mesh, float frame, const float *matrix, float seconds);
