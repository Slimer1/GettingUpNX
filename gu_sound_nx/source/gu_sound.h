// Switch replacement for Getting Up's Xbox sound layer, reverse engineered from default.xbe:
//   F:\Slayer\Engine\ESound\XBoxSound.cpp, gensound.cpp
// The Xbox hands compressed sounds to its audio chip; here gu_sound_mix() decodes and mixes them.
// Everything except gu_audio_out.c is portable, so the PC test runs the same code.
#pragma once
#include <stdint.h>
#include <stdbool.h>

#define GU_MAX_VOICES 24            // 0x213390 sets the limit to 0x18
#define GU_MIX_RATE   48000

// Categories, as passed to the game's play call. They pick the volume slider.
// Anything else counts as an effect. Negative ones (music) may replace another sound when full.
#define GU_SOUND_EFFECT 0
#define GU_SOUND_VOICE  0x20
#define GU_SOUND_MUSIC  ((int32_t)0x80000040)

typedef struct GuSample GuSample;
typedef struct GuDialogue GuDialogue;
typedef uint32_t GuVoice;           // 0 = none

typedef struct {
    float volume;                   // 0..100
    float pitch;                    // 1 = normal
    float fadeIn, fadeOut;          // seconds
    bool  loop, muted;
    bool  noLimit;                  // skip the "same sound" limit below
    bool  is3D;
    bool  keepOutOfRange;           // otherwise a 3D sound stops when the listener is past maxDist
    float pos[3];                   // inches, like the game
    float minDist, maxDist;         // full volume inside min, silent at max
    float occlusion;                // volume in percent while something blocks the sound, 0 = not blocked
} GuSoundParams;

bool gu_sound_init(void);
void gu_sound_exit(void);
void gu_sound_default_params(GuSoundParams *p);

// Loads a whole .wxb through the file layer. NULL if it is missing or not Xbox ADPCM.
GuSample *gu_sample_load(const char *gamePath);
// Starts loading one dialogue line in 64 KB pieces, as the game does (0x215710). It can be played
// straight away and is heard once loaded. NULL if there is no such line.
GuSample *gu_dialogue_load(GuDialogue *d, const char *line);
bool  gu_sample_ready(const GuSample *s);
bool  gu_sample_failed(const GuSample *s);
float gu_sample_length(const GuSample *s);      // seconds, 0 until ready
void  gu_sample_free(GuSample *s);              // also stops every voice using it (0x214560)

// dialogue\all_dialogue*.rpx
GuDialogue *gu_dialogue_open(const char *gamePath);
void        gu_dialogue_close(GuDialogue *d);   // free its samples first
int         gu_dialogue_count(const GuDialogue *d);
const char *gu_dialogue_name(const GuDialogue *d, int i);

// Returns 0 when refused: all voices busy, or too many copies of this sound (0x214710): never two
// within 3 updates of each other, and past 3 copies the farthest one fades out, or the new one is
// refused if it is not clearly closer.
GuVoice gu_sound_play(GuSample *s, const GuSoundParams *p, int32_t category);
void  gu_sound_stop(GuVoice v, float fadeSeconds);   // negative = the sound's own fadeOut (0x214be0)
void  gu_sound_stop_all(void);
bool  gu_sound_playing(GuVoice v);
int   gu_sound_count(void);
void  gu_sound_set_volume(GuVoice v, float volume);
void  gu_sound_set_pitch(GuVoice v, float pitch);
void  gu_sound_set_pos(GuVoice v, const float pos[3]);
void  gu_sound_set_occlusion(GuVoice v, float percent);
void  gu_sound_pause(GuVoice v, bool paused);

// Streams music\<name>.wma from the card, and frees it when it stops.
// intro (or NULL) is played first and runs straight into the track with no gap; only the track loops.
// Use the gu_sound_ calls on the result. 0 if a file is missing, or all voices are busy with music.
GuVoice gu_music_play(const char *name, const char *intro, const GuSoundParams *p);
float    gu_music_time(GuVoice v);      // seconds into the current file (the Xbox's "PS")
float    gu_music_length(GuVoice v);    // length of the current file ("LN")
uint32_t gu_music_gaps(void);           // times a track ran dry because the card was too slow

// Sound from elsewhere, such as a film. feed is called by the mixer, so from another thread: it adds count samples a
// channel (48000 a second, left and right taking turns, full scale 32768) to out and must not call gu_sound_ functions.
// NULL stops it; once this returns the old one is not called any more.
void gu_sound_set_feed(void (*feed)(void *user, float *out, int count), void *user);

// Volume sliders, 0..1
void gu_sound_set_sliders(float master, float effects, float voices, float music);
// Until this is called, 3D sounds are silent, as on the Xbox. Left-handed axes: x right, y up, z forward.
void gu_sound_set_listener(const float pos[3], const float forward[3], const float up[3]);
// Call once per frame with the time since the last call.
void gu_sound_update(float seconds);

// Fills stereo frames at GU_MIX_RATE. Called by the audio thread.
void gu_sound_mix(int16_t *out, int frames);

// Volume 0..1 to hundredths of a decibel, -6000..0 (0x213890)
int gu_sound_millibels(float volume);

// ---- Switch output (gu_audio_out.c) ----
bool gu_audio_out_start(void);
void gu_audio_out_stop(void);
float gu_audio_out_load(void);      // share of the available time spent mixing, 0..1
