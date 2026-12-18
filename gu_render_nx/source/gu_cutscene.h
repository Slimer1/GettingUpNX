// Getting Up's cutscenes that play inside levels. cinematics\mNN\cin_mNN_XXX.cin has the camera and everybody's movement
// (long ones keep it in a loose .dlc file), the .xbl_xml of the same name what else happens. The voices, music and noises
// of one are a single sound file, music\CIN_MNN_XXX.wma.
// Portable: no Switch calls, so the PC check runs the same code.
#pragma once
#include "gu_anim.h"

#define GU_CUTSCENE_FPS 60.0f

typedef struct {                // a person or thing that moves
    char node[64];              // its name here
    char mesh[160];             // the pak record of its model, if the cutscene says
    char object[64];            // or the object of the level that it is
} GuCutsceneActor;

typedef enum {
    GU_CUT_TEXT, GU_CUT_PICTURE,
    GU_CUT_HIDE,                // the actor called name, or shows it again
    GU_CUT_HIDE_OBJECT,         // the same for an object of the level
    GU_CUT_OVERLAY,             // something over the whole screen: name is a sequence in gameinfo\hudmesh.xml
    GU_CUT_FX                   // particles start or stop: font is the number into GuCutscene.fx
} GuCutEventKind;

typedef struct {
    GuCutEventKind kind;
    int      frame;
    bool     on;
    float    x, y;              // on the game's 640x480 picture
    float    seconds, fadeIn, fadeOut;
    int      font;
    uint32_t color;             // A,R,G,B
    char     name[80];          // of the string, picture, actor or object
} GuCutEvent;

// Particles that go with an actor (CinEvent_LoadFX): its spray, breath, sparks. CinEvent_TriggerFX starts and stops them
typedef struct {
    char actor[64];             // GuCutsceneActor.node
    char effect[64];            // IDS_FX_..., which gameinfo\strings\fx_strings.str turns into a particle group
    char handle[48];            // what TriggerFX calls it
    char attach[48];            // the bone of the actor's model it comes out of, such as ATT-fx01
} GuCutFx;

typedef struct {
    char             name[32];  // cin_m01_000
    int              frames;
    GuCutsceneActor *actors;
    GuAnim          *clips;
    GuCutEvent      *events;    // in the file's order
    int              actorCount, clipCount, eventCount;
    GuCutFx         *fx;
    int              fxCount;
    bool             hidesPlayer;
    // The rest is for the functions below
    int              shots, rotations, positions, zooms, seen;
    uint32_t         shotAt, rotationAt, positionAt, zoomAt, seenAt;
    uint8_t         *data;
} GuCutscene;

// data: the .cin record or the .dlc file. events: the .xbl_xml, or NULL. Copies what it needs.
bool gu_cutscene_load(const char *name, const void *data, size_t size, const void *events, size_t eventSize, GuCutscene *out);
void gu_cutscene_free(GuCutscene *c);

typedef struct { float eye[3], right[3], up[3], ahead[3], wide; } GuCutCamera;      // wide: how many degrees it sees from left to right
bool gu_cutscene_camera(const GuCutscene *c, float frame, GuCutCamera *out);        // false if it has none: the game goes on under it
// Which clip moves this actor now and which frame of it, or -1 while it cannot be seen.
int  gu_cutscene_clip(const GuCutscene *c, int actor, float frame, float *clipFrame);
bool gu_cutscene_hidden(const GuCutscene *c, GuCutEventKind kind, const char *name, float frame);
