#include <stdlib.h>
#include "gu_dynamic_music.h"

static GuMusicSet s_set;
static bool       s_on;
static GuMood     s_mood;
static GuVoice    s_voice;

static void stop(void)
{
    gu_sound_stop(s_voice, -1.0f);      // the track's own fade
    s_voice = 0;
    s_mood = GU_MOOD_NONE;
}

void gu_dynamic_music_set(const GuMusicSet *set)
{
    stop();
    s_on = set != NULL;
    if (set) s_set = *set;
}

void gu_dynamic_music_update(GuMood mood)
{
    if (!s_on || mood == s_mood || (unsigned)mood >= GU_MOODS) return;
    stop();
    s_mood = mood;
    const GuMoodTrack *t = s_set.choice[mood];
    int count = 0;
    while (count < 5 && t[count].track) count++;
    if (mood == GU_MOOD_NONE || !count) return;
    t += rand() % count;
    GuSoundParams p;
    gu_sound_default_params(&p);
    p.volume = t->volume;
    p.fadeIn = t->fadeIn;
    p.fadeOut = t->fadeOut;
    p.loop = t->loop;
    s_voice = gu_music_play(t->track, t->pickup, &p);
    // A missing lead-in should not cost the whole track
    if (!s_voice && t->pickup) s_voice = gu_music_play(t->track, NULL, &p);
}

GuVoice gu_dynamic_music_voice(void) { return s_voice; }
