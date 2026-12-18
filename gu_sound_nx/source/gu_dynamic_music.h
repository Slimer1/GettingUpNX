// The music that follows the action, from F:\SrcRhapsody\GGame_Rhapsody\IAudioMusicDynamic.cpp.
// Each area of a level has its own set of tracks. The game says what is going on and the music follows.
#pragma once
#include "gu_sound.h"

typedef enum {
    GU_MOOD_NONE, GU_MOOD_STEALTH, GU_MOOD_FIGHT, GU_MOOD_CRISIS, GU_MOOD_VICTORY, GU_MOOD_DEMISE, GU_MOODS
} GuMood;

typedef struct {
    const char *track;              // "SFC_FHT_01", NULL = none
    const char *pickup;             // short lead-in, may be NULL
    float volume, fadeIn, fadeOut;  // 0..100, seconds
    bool  loop;
} GuMoodTrack;

// Up to 5 choices per mood. Like the Xbox, the list ends at the first empty one.
typedef struct { GuMoodTrack choice[GU_MOODS][5]; } GuMusicSet;

// Switches to another area's set; whatever is playing fades out. NULL stops the music.
void gu_dynamic_music_set(const GuMusicSet *set);
// Call once per frame. A change of mood fades the old track out and a random choice in. The music keeps
// going while the mood stays the same; a track that does not loop plays once.
// What the Xbox used (0x363eb0): demise when dead, crisis below 30% health, victory when the last
// opponent of a fight of two or more is beaten.
void gu_dynamic_music_update(GuMood mood);
GuVoice gu_dynamic_music_voice(void);
