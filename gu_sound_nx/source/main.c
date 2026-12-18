// Test app for the Getting Up sound layer on Switch. Plays the game's effects, dialogue and music.
#include <switch.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "gu_file.h"
#include "gu_adpcm.h"
#include "gu_sound.h"
#include "gu_dynamic_music.h"

static const char *k_sfx[] = {
#include "sfx_list.inc"
};
static const char *k_music[] = {
#include "music_list.inc"
};
#define MUSIC_COUNT ((int)(sizeof(k_music) / sizeof(k_music[0])))
#define SFX_COUNT ((int)(sizeof(k_sfx) / sizeof(k_sfx[0])))
#define ROWS 22
#define KEEP 32         // samples kept loaded

enum { EFFECTS, DIALOGUE, MUSIC, LISTS };
static const char *k_lists[] = { "Effect", "Dialogue", "Music" };
static const char *k_moods[] = { "off", "sneaking", "fight", "crisis", "victory", "knocked out" };

// The Still Free Crew tracks. In the game each area picks its own set.
static const GuMusicSet k_set = { {
    [GU_MOOD_STEALTH] = { { "SFC_STH_01", NULL, 100, 1, 1, true }, { "SFC_STH_02", NULL, 100, 1, 1, true } },
    [GU_MOOD_FIGHT]   = { { "SFC_FHT_01", "SFC_FHT_01-PICKUP", 100, 0, 0.5f, true },
                          { "SFC_FHT_02", "SFC_FHT_02-PICKUP", 100, 0, 0.5f, true } },
    [GU_MOOD_CRISIS]  = { { "SFC_CRS_01", NULL, 100, 0, 0.5f, true },
                          { "SFC_CRS_02", "SFC_CRS_02-PICKUP", 100, 0, 0.5f, true } },
    [GU_MOOD_VICTORY] = { { "SFC_VTY_01", NULL, 100, 0, 0.5f, false }, { "SFC_VTY_02", NULL, 100, 0, 0.5f, false },
                          { "SFC_VTY_03", NULL, 100, 0, 0.5f, false } },
    [GU_MOOD_DEMISE]  = { { "SFC_DME_01", NULL, 100, 0, 0.5f, false }, { "SFC_DME_02", NULL, 100, 0, 0.5f, false },
                          { "SFC_DME_03", NULL, 100, 0, 0.5f, false } },
} };

static const char *k_roots[] = { "sdmc:/switch/GettingUp", "sdmc:/GettingUp" };
static PadState s_pad;
static GuDialogue *s_dlg;

// Recently used samples, so replaying one doesn't read the card again. Oldest goes first.
static struct { bool dialogue; int index; GuSample *s; } s_keep[KEEP];
static int s_keepAt;

static GuSample *get_sample(bool dialogue, int index)
{
    for (int i = 0; i < KEEP; i++)
        if (s_keep[i].s && s_keep[i].dialogue == dialogue && s_keep[i].index == index) return s_keep[i].s;
    GuSample *s;
    if (dialogue) s = gu_dialogue_load(s_dlg, gu_dialogue_name(s_dlg, index));
    else {
        char path[96];
        snprintf(path, sizeof(path), "sfx\\%s.wxb", k_sfx[index]);
        s = gu_sample_load(path);
    }
    if (!s) return NULL;
    gu_sample_free(s_keep[s_keepAt].s);
    s_keep[s_keepAt].dialogue = dialogue;
    s_keep[s_keepAt].index = index;
    s_keep[s_keepAt].s = s;
    s_keepAt = (s_keepAt + 1) % KEEP;
    return s;
}

static int count_music(void)
{
    int n = 0;
    for (int i = 0; i < MUSIC_COUNT; i++) {
        char path[96];
        snprintf(path, sizeof(path), "music\\%s.wma", k_music[i]);
        n += gu_file_exists(path);
    }
    return n;
}

// Loads every effect from the card and checks each block leads to the next one.
static int check_effects(void)
{
    int bad = 0;
    for (int i = 0; i < SFX_COUNT && appletMainLoop(); i++) {
        char path[96];
        void *data;
        size_t size;
        GuWav w;
        snprintf(path, sizeof(path), "sfx\\%s.wxb", k_sfx[i]);
        bool ok = gu_file_load(path, &data, &size, 0);
        if (ok) {
            int16_t pcm[GU_ADPCM_SAMPLES];
            ok = gu_wav_parse(data, size, &w);
            for (uint32_t b = 0; ok && b + 1 < w.blocks; b++)
                ok = gu_adpcm_decode(w.data + b * GU_ADPCM_BLOCK, pcm) == w.data[(b + 1) * GU_ADPCM_BLOCK + 2];
            free(data);
        }
        bad += !ok;
        if (i % 16 == 0) { printf("\rChecking effects: %d of %d", i, SFX_COUNT); consoleUpdate(NULL); }
    }
    return bad;
}

int main(int argc, char **argv)
{
    consoleInit(NULL);
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    padInitializeDefault(&s_pad);
    printf("Getting Up - Switch sound test\n\n");

    bool found = false, sound = false;
    for (int i = 0; i < 2 && !found; i++) {
        if (!gu_file_init(k_roots[i])) break;
        found = gu_file_exists("vars_xbox.cfg");
        if (!found) gu_file_exit();
    }
    int bad = 0, songs = 0;
    if (!found) printf("Game files not found in %s\n", k_roots[0]);
    else {
        bad = check_effects();
        songs = count_music();
        s_dlg = gu_dialogue_open("dialogue\\all_dialogue.rpx");
        sound = gu_sound_init() && gu_audio_out_start();
        if (!sound) printf("\nCould not start the audio output.\n");
    }
    if (!sound) {
        printf("\n+ = exit\n");
        while (appletMainLoop()) {
            padUpdate(&s_pad);
            if (padGetButtonsDown(&s_pad) & HidNpadButton_Plus) break;
            consoleUpdate(NULL);
        }
        if (found) gu_file_exit();
        consoleExit(NULL);
        return 0;
    }

    static const float origin[3] = { 0, 0, 0 }, forward[3] = { 0, 0, 1 }, up[3] = { 0, 1, 0 };
    gu_sound_set_listener(origin, forward, up);

    gu_dynamic_music_set(&k_set);
    GuMood mood = GU_MOOD_NONE;
    int list = EFFECTS, cursor[LISTS] = { 0 };
    float pitch = 1.0f, angle = 0.0f;
    GuVoice last = 0, orbit = 0, song = 0;
    const char *note = "";
    u64 then = armGetSystemTick();
    consoleClear();

    while (appletMainLoop()) {
        u64 now = armGetSystemTick();
        float dt = armTicksToNs(now - then) / 1e9f;
        then = now;
        padUpdate(&s_pad);
        u64 down = padGetButtonsDown(&s_pad), held = padGetButtons(&s_pad);
        if (down & HidNpadButton_Plus) break;
        if (down & HidNpadButton_Minus) {
            list = (list + 1) % LISTS;
            if (list == DIALOGUE && !s_dlg) list = MUSIC;
        }

        int count = list == DIALOGUE ? gu_dialogue_count(s_dlg) : list == MUSIC ? MUSIC_COUNT : SFX_COUNT;
        int *c = &cursor[list];
        if (down & HidNpadButton_Up) *c -= 1;
        if (down & HidNpadButton_Down) *c += 1;
        if (down & HidNpadButton_Left) *c -= ROWS;
        if (down & HidNpadButton_Right) *c += ROWS;
        if (down & (HidNpadButton_Up | HidNpadButton_Down)) *c = (*c + count) % count;
        *c = *c < 0 ? 0 : *c >= count ? count - 1 : *c;

        pitch = held & HidNpadButton_L ? 0.7f : held & HidNpadButton_R ? 1.4f : 1.0f;
        gu_sound_set_pitch(last, pitch);

        GuSoundParams p;
        gu_sound_default_params(&p);
        p.pitch = pitch;
        int32_t cat = list == DIALOGUE ? GU_SOUND_VOICE : GU_SOUND_EFFECT;
        if (list == MUSIC) {
            if (down & (HidNpadButton_A | HidNpadButton_X)) {
                mood = GU_MOOD_NONE;
                gu_sound_stop(song, 1.0f);
                p.pitch = 1.0f;
                p.loop = (down & HidNpadButton_X) != 0;
                song = gu_music_play(k_music[*c], NULL, &p);
                note = song ? "" : "could not open that track (is the music folder on the card?)";
            }
        } else if (down & (HidNpadButton_A | HidNpadButton_X | HidNpadButton_Y)) {
            GuSample *s = get_sample(list == DIALOGUE, *c);
            if (!s) note = "could not load that sound";
            else {
                if (down & HidNpadButton_X) { p.loop = true; p.fadeIn = 0.5f; }
                if (down & HidNpadButton_Y) {       // circles the listener
                    gu_sound_stop(orbit, 0.2f);
                    p.loop = p.is3D = p.noLimit = true;
                    angle = 0.0f;
                    p.pos[2] = 150.0f;
                }
                GuVoice v = gu_sound_play(s, &p, cat);
                note = v ? "" : "refused: too many of this sound, or 24 playing";
                if (v) last = v;
                if (v && (down & HidNpadButton_Y)) orbit = v;
            }
        }
        if (down & HidNpadButton_B) { gu_sound_stop_all(); mood = GU_MOOD_NONE; note = ""; }
        if (down & (HidNpadButton_ZR | HidNpadButton_ZL)) {
            mood = down & HidNpadButton_ZL ? GU_MOOD_NONE : mood % (GU_MOODS - 1) + 1;
            gu_sound_stop(song, 1.0f);
            song = 0;
        }
        gu_dynamic_music_update(mood);

        // Left stick pushes the circling sound away, up to past its 1000 inch limit
        HidAnalogStickState st = padGetStickPos(&s_pad, 0);
        float dist = 150.0f + (st.y > 3000 ? st.y / 32767.0f * 900.0f : 0.0f);
        angle += dt * 1.5f;
        float pos[3] = { sinf(angle) * dist, 0.0f, cosf(angle) * dist };
        gu_sound_set_pos(orbit, pos);
        gu_sound_update(dt);

        printf("\x1b[1;1HGetting Up - Switch sound test     effects: %d of %d OK   music: %d of %d\x1b[K\n",
               SFX_COUNT - bad, SFX_COUNT, songs, MUSIC_COUNT);
        printf("A play   X loop   Y circle around you (left stick up = farther)   B stop all\x1b[K\n");
        printf("L / R slower / faster   D-pad move   - effects/dialogue/music   + exit\x1b[K\n");
        printf("ZR music that follows the action (next mood)   ZL off\x1b[K\n\n");
        int top = *c / ROWS * ROWS;
        for (int i = top; i < top + ROWS; i++) {
            if (i < count) printf("%s %s\x1b[0m\x1b[K\n", i == *c ? "\x1b[32m >" : "  ", list == DIALOGUE ? gu_dialogue_name(s_dlg, i) : list == MUSIC ? k_music[i] : k_sfx[i]);
            else printf("\x1b[K\n");
        }
        printf("\n%s %d of %d\x1b[K\n", k_lists[list], *c + 1, count);
        GuVoice tune = mood ? gu_dynamic_music_voice() : song;
        if (gu_sound_playing(tune)) printf("Music: %5.1f of %.1f s   mood: %s   gaps: %u\x1b[K\n", gu_music_time(tune), gu_music_length(tune), k_moods[mood], gu_music_gaps());
        else printf("Music: -   mood: %s   gaps: %u\x1b[K\n", k_moods[mood], gu_music_gaps());
        printf("Playing: %2d of %d   mixer load: %4.1f%%   %s\x1b[K\n", gu_sound_count(), GU_MAX_VOICES, gu_audio_out_load() * 100, note);
        if (gu_sound_playing(orbit)) printf("Circling at %.0f inches, %s\x1b[K", dist, fabsf(pos[0]) < dist * 0.4f ? (pos[2] > 0 ? "ahead" : "behind") : pos[0] > 0 ? "right" : "left");
        else printf("\x1b[K");
        consoleUpdate(NULL);
    }

    gu_audio_out_stop();
    for (int i = 0; i < KEEP; i++) gu_sample_free(s_keep[i].s);
    gu_sound_exit();
    gu_dialogue_close(s_dlg);
    gu_file_exit();
    consoleExit(NULL);
    return 0;
}
