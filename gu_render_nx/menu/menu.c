// Getting Up's front end: start-up films, start screen, subway lobby, main menu, options, story films, iPod.
// Screens come from the game's own files (gu_screen.h); this is what the classes in default.xbe do with them
// (0x305b90-0x327c50). It starts the levels too: see play.h. The black book: black_book.h. Saved games: gu_saves.h.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "viewer.h"
#include "gu_sound.h"
#include "gu_film.h"
#include "gu_strings.h"
#include "menu_draw.h"
#include "play.h"
#include "black_book.h"
#include "gu_update.h"
#include "gu_saves.h"
#include "gu_file.h"

#define TWO_PI 6.2831853f

// ---- shared state ----

static GuStrings *s_strings;
static float      s_dt, s_time;
static bool       s_quit;

static GuScreen s_screen, s_popups;
static GuItem  *s_root, *s_focus;
static char     s_name[40], s_from[40];     // the screen showing, and the one before it
static float    s_screenTime, s_fadeIn;
static int      s_phase;                    // of the start screen
static float    s_phaseTime;
static GuItem  *s_sub, *s_subOwner;         // open list on the right of the main menu
static bool     s_codes;                    // the keyboard is for cheat codes
static char     s_playerName[16];
static bool     s_capital;

static GuStage  s_stages[64];
static int      s_stageCount, s_play = -1;  // the level to start once no film is left. -1 = none
static bool     s_filmBefore;               // its story film has been shown
static int      s_game = -1;                // the saved game that is being played, -1 = none
static int      s_spot;                     // the checkpoint to start from, the first time
static int      s_slot;                     // which line of the list of games
static u64      s_since;                    // when its time was last counted
static char     s_return[40];               // the screen that leaving a level goes back to
static struct { int stage; float time, length; } s_launch = { -1, 0, 0 };     // the picture goes black first
static struct { GuItem *mission; int count, at; float time; bool closing; } s_row;    // mission select: the levels of one mission

static struct { bool subtitles, vibration, autosave, invertVertical, invertHorizontal, samePlaces, checkUpdates, skipIntro, screenEffects, showFps; int music, effects, voice; } s_option;
static void default_options(void)
{
    memset(&s_option, 0, sizeof(s_option));
    s_option.subtitles = s_option.vibration = s_option.autosave = s_option.checkUpdates = s_option.screenEffects = true;
    s_option.music = s_option.effects = s_option.voice = 40;
}
// What he has set and chosen lies in _user\settings.txt, next to the game's files. One line for each: its name, and its value
static const struct { const char *name; bool *on; int *value; } k_kept[] = {
    { "subtitles", &s_option.subtitles, NULL }, { "vibration", &s_option.vibration, NULL }, { "autosave", &s_option.autosave, NULL },
    { "invertVertical", &s_option.invertVertical, NULL }, { "invertHorizontal", &s_option.invertHorizontal, NULL }, { "samePlaces", &s_option.samePlaces, NULL },
    { "checkUpdates", &s_option.checkUpdates, NULL }, { "skipIntro", &s_option.skipIntro, NULL }, { "screenEffects", &s_option.screenEffects, NULL },
    { "showFps", &s_option.showFps, NULL },
    { "music", NULL, &s_option.music }, { "effects", NULL, &s_option.effects }, { "voice", NULL, &s_option.voice } };
#define KEPT (int)(sizeof(k_kept) / sizeof(k_kept[0]))
static char s_kept[2000];

static void settings_text(char *out, size_t size)
{
    size_t n = 0;
    for (int i = 0; i < KEPT; i++) n += (size_t)snprintf(out + n, size - n, "%s %d\n", k_kept[i].name, k_kept[i].on ? *k_kept[i].on : *k_kept[i].value);
    for (int i = 0; i < GU_BOOK_LISTS * GU_BOOK_PICKS; i++) {
        const char *pick = gu_book.pick[i / GU_BOOK_PICKS][i % GU_BOOK_PICKS];
        if (*pick) n += (size_t)snprintf(out + n, size - n, "book%d %s\n", i, pick);
    }
}

static void keep_settings(void)             // only writes when something is different
{
    char now[sizeof(s_kept)];
    settings_text(now, sizeof(now));
    if (!strcmp(now, s_kept)) return;
    strcpy(s_kept, now);
    if (!gu_file_exists("U:\\settings.txt")) gu_file_make_dir("U:\\");
    FILE *f = gu_fopen("U:\\settings.txt", "wb");
    if (!f) return;
    fwrite(now, 1, strlen(now), f);
    fclose(f);
}

static void load_settings(void)
{
    void *file;
    size_t size;
    char name[40], value[40];
    if (gu_file_load("U:\\settings.txt", &file, &size, 4000)) {
        char *t = malloc(size + 1);
        if (t) { memcpy(t, file, size); t[size] = 0; }
        for (char *p = t; p && sscanf(p, "%39s %39s", name, value) == 2; p = strchr(p, '\n'), p = p ? p + 1 : NULL) {
            int n = atoi(value), slot;
            for (int i = 0; i < KEPT; i++) {
                if (strcmp(name, k_kept[i].name)) continue;
                if (k_kept[i].on) *k_kept[i].on = n != 0; else *k_kept[i].value = n < 0 ? 0 : n > 40 ? 40 : n;
            }
            if (sscanf(name, "book%d", &slot) == 1 && slot >= 0 && slot < GU_BOOK_LISTS * GU_BOOK_PICKS && strlen(value) < sizeof(gu_book.pick[0][0]))
                strcpy(gu_book.pick[slot / GU_BOOK_PICKS][slot % GU_BOOK_PICKS], value);
        }
        free(t);
        free(file);
    }
    settings_text(s_kept, sizeof(s_kept));
}

static void use_volumes(void) { gu_sound_set_sliders(1, s_option.effects / 40.0f, s_option.voice / 40.0f, s_option.music / 40.0f); }

static float random01(void) { return (float)(rand() % 10000) / 10000.0f; }
static float clamp01(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
static bool  is(const GuItem *o, const char *cls) { return !strcmp(o->cls, cls); }
static bool  named(const GuItem *o, const char *name) { return !strcmp(o->name, name); }
static GuItem *find(const char *name) { return s_root ? gu_item_find(s_root, name) : NULL; }

static const char *string(const char *tag)
{
    char n[100];
    if (!tag || !*tag) return "";
    const char *t = gu_strings_find(s_strings, tag);
    if (!t && strlen(tag) < 90) { snprintf(n, sizeof(n), "%s_XBOX", tag); t = gu_strings_find(s_strings, n); }
    return t ? t : "";
}

// ---- sounds ----

enum { SND_SCROLL = 0, SND_CLICK = 5, SND_SELECTB, SND_FLICKER, SND_OPTION, SND_OPTIONB, SND_BUZZ, SND_STATIC, SND_STEP,
       SND_WRONG = SND_STEP + 6, SND_CONFIRM, SND_SWITCH, SND_PAGE, SND_WHOOSH, SOUNDS };
static const char *k_sound[SOUNDS] = { "option_scroll_2", "option_scroll_3", "option_scroll_4", "option_scroll_5", "option_scroll_6",
    "click", "selectb", "light_flicker", "option", "optionb", "light_buzz", "tv_static", "footstep_subway_1", "footstep_subway_2",
    "footstep_subway_3", "footstep_subway_4", "footstep_subway_5", "footstep_subway_6", "wrong", "button_confirm", "switchb",
    "page_turn", "cam_whoosh_6" };
static GuSample *s_sample[SOUNDS];
static GuVoice   s_ambient, s_passing, s_song;
static int       s_songNumber = -1;

static void play(int sound)
{
    GuSoundParams p;
    gu_sound_default_params(&p);
    if (s_sample[sound]) gu_sound_play(s_sample[sound], &p, GU_SOUND_EFFECT);
}

static void play_move(void) { play(SND_CLICK); }        // for the list inside levels
static void play_choose(void) { play(SND_SELECTB); }
static void play_page(void) { play(SND_PAGE); }
static void play_wrong(void) { play(SND_WRONG); }

static void load_sounds(void)
{
    char path[100];
    for (int i = 0; i < SOUNDS; i++) {
        snprintf(path, sizeof(path), "sfx\\%s.wxb", k_sound[i]);
        s_sample[i] = gu_sample_load(path);
    }
}

static GuVoice music(const char *file, bool loop, float volume)
{
    GuSoundParams p;
    gu_sound_default_params(&p);
    p.loop = loop;
    p.volume = volume;
    p.fadeIn = loop ? 1.0f : 0;
    p.fadeOut = 0.5f;
    return gu_music_play(file, NULL, &p);
}

static void ambient(bool on)
{
    if (on && !gu_sound_playing(s_ambient)) s_ambient = music("ambient_shell_subway_station", true, 100);
    if (!on) { gu_sound_stop(s_ambient, 0.5f); gu_sound_stop(s_passing, 0.5f); s_ambient = s_passing = 0; }
}

static void hush(bool quiet)        // while a film plays
{
    gu_sound_pause(s_ambient, quiet);
    gu_sound_pause(s_passing, quiet);
    gu_sound_pause(s_song, quiet);
}

// ---- controls ----

static unsigned read_input(void)
{
    static unsigned held;
    static float wait;
    padUpdate(&g_pad);
    u64 k = padGetButtons(&g_pad);
    HidAnalogStickState st = padGetStickPos(&g_pad, 0);
    unsigned in = (k & HidNpadButton_A ? IN_A : 0) | (k & HidNpadButton_B ? IN_B : 0) | (k & HidNpadButton_X ? IN_X : 0) |
                  (k & HidNpadButton_Y ? IN_Y : 0) | (k & HidNpadButton_Plus ? IN_START : 0) | (k & HidNpadButton_Minus ? IN_QUIT : 0) |
                  (k & (HidNpadButton_ZL | HidNpadButton_L) ? IN_LAST : 0) | (k & (HidNpadButton_ZR | HidNpadButton_R) ? IN_NEXT : 0);
    if (k & HidNpadButton_Up || st.y > 18000) in |= IN_UP;
    if (k & HidNpadButton_Down || st.y < -18000) in |= IN_DOWN;
    if (k & HidNpadButton_Left || st.x < -18000) in |= IN_LEFT;
    if (k & HidNpadButton_Right || st.x > 18000) in |= IN_RIGHT;
    unsigned fresh = in & ~held, ways = in & 15;
    if (ways && ways == (held & 15)) {          // a held direction repeats
        if ((wait -= s_dt) < 0) { fresh |= ways; wait = 0.11f; }
    } else wait = 0.4f;
    held = in;
    return fresh;
}

// ---- films ----

static GuFilm    *s_film;
static int        s_filmTexture;
static bool       s_filmSkip, s_filmShown;
static float      s_filmU, s_filmV;
static struct { char name[16]; bool skip; } s_queue[8];
static int        s_queued;
static char       s_goTo[40];               // screen to open after the films. Empty = stay
static GuSubtitle s_subtitle[64];
static int        s_subtitles;

static void queue_film(const char *name, bool skip)
{
    if (s_queued == 8) return;
    snprintf(s_queue[s_queued].name, sizeof(s_queue[0].name), "%s", name);
    s_queue[s_queued++].skip = skip;
}

static bool next_film(void)                 // false when there are no more
{
    while (s_queued) {
        char path[80], name[16];
        strcpy(name, s_queue[0].name);
        s_filmSkip = s_queue[0].skip;
        memmove(s_queue, s_queue + 1, (size_t)(--s_queued) * sizeof(s_queue[0]));
        snprintf(path, sizeof(path), "movies\\English\\%s.bik", name);
        if (!(s_film = gu_film_open(path, 0))) continue;
        int w, h;
        size_t size;
        gu_film_size(s_film, &w, &h);
        if (w > 640 || h > 480) { gu_film_close(s_film); s_film = NULL; continue; }
        s_filmU = w / 640.0f;
        s_filmV = h / 480.0f;
        s_filmShown = false;
        const void *csv = menu_file("gameinfo\\strings\\cinematic_dialog.csv", &size);
        s_subtitles = csv ? gu_subtitles(csv, size, name, s_subtitle, 64) : 0;
        hush(true);
        return true;
    }
    return false;
}

static void draw_subtitle(void)
{
    if (!s_option.subtitles || !s_film) return;
    float t = gu_film_time(s_film);
    for (int i = s_subtitles - 1; i >= 0; i--) {            // the latest one counts
        const GuSubtitle *u = &s_subtitle[i];
        if (t < u->start || t >= u->start + u->length) continue;
        char line[600];
        const char *who = string(u->speaker), *text = string(u->text);
        if (!*text) return;
        snprintf(line, sizeof(line), "%s%s%s", who, *who ? ": " : "", text);
        int lines = menu_draw_wrapped(5, 320, 0, line, 0, 520, 18, 1, NULL);
        float y = 440 - lines * 18.0f;
        menu_draw_wrapped(5, 321.5f, y + 1.5f, line, 0x000000ff, 520, 18, 1, NULL);
        menu_draw_wrapped(5, 320, y, line, 0xf4f3f0ff, 520, 18, 1, NULL);
        return;
    }
}

// ---- items ----

static bool is_choice(const GuItem *o)      // the lines of the flip board
{
    static const char *list[] = { "MainMenuSelection", "MainMenuSubSelection", "MovieUnlockButton", "BarSelection", "OptionsToggle",
                                  "ResolutionToggle", "StatisticsDisplay", "TotalReputationDisplay" };
    for (unsigned i = 0; i < sizeof(list) / sizeof(list[0]); i++) if (is(o, list[i])) return true;
    return false;
}

enum { FLIP_HIDDEN, FLIP_WAIT, FLIP_IN, FLIP_SHOWN, FLIP_OUT };     // state of a choice
#define FLIP_STEP 0.05f

static void flip(GuItem *list, bool in)
{
    int count = 0;
    for (int i = 0; i < list->children; i++) {
        GuItem *o = list->child[i];
        if (!is_choice(o) || o->index == -1) continue;
        if (in) { o->state = FLIP_WAIT; o->timer = random01() * 0.25f; }
        else if (o->state != FLIP_HIDDEN) { o->state = FLIP_OUT; o->timer = 0; }
        count++;
    }
    if (count) play(SND_SCROLL + (count > 5 ? 4 : count - 1));
}

static void show_text(const char *name, bool on)
{
    GuItem *o = find(name);
    if (o) o->visible = on;
}

static void set_focus(GuItem *o)
{
    if (s_focus == o) return;
    s_focus = o;
    if (!o) return;
    if (is_choice(o)) o->fade = 0;      // how long the yellow panel has been turning
    if (is(o, "LobbyNavigationButton")) play(SND_BUZZ);
}

static bool can_focus(const GuItem *o) { return is_choice(o) ? o->index != -1 && o->state != FLIP_HIDDEN && o->state != FLIP_OUT : true; }

static const char *way_of(const GuItem *o, unsigned way)
{
    return way == IN_UP ? o->up : way == IN_DOWN ? o->down : way == IN_LEFT ? o->left : o->right;
}

static bool move_focus(unsigned way)
{
    GuItem *o = s_focus;
    for (int i = 0; o && i < 12; i++) {             // passes over what is not there
        const char *to = way_of(o, way);
        if (!*to) return false;
        GuItem *n = o->parent ? gu_item_find(o->parent, to) : NULL;
        if (!n) n = find(to);
        if (!n || n == s_focus) return false;
        if (can_focus(n)) { set_focus(n); return true; }
        o = n;
    }
    return false;
}

static float s_shake, s_shakeTime;          // the passing train shakes the screen
static struct { int left, done; float wait; bool off; } s_flicker;

static void start_flicker(void)
{
    if (s_flicker.left || !find("BackgroundA_Alt")) return;
    s_flicker.left = 15 + rand() % 20;
    s_flicker.done = 0;
    s_flicker.wait = 0;
    if (!gu_sound_playing(s_passing)) s_passing = music("subway_passby_shell", false, 100);
}

static void update_flicker(void)
{
    if (s_shake > 0) { s_shake -= s_dt; s_shakeTime += s_dt; }
    if (!s_flicker.left || (s_flicker.wait -= s_dt) > 0) return;
    s_flicker.off = !s_flicker.off;
    s_flicker.wait = 0.02f + random01() * 0.08f;
    s_flicker.left--;
    if (++s_flicker.done == 15) {
        GuItem *t = find("Train");
        if (t && !t->state) { t->state = 1; t->ox = 700; t->visible = true; s_shake = 1.6f; }
    }
    if (!s_flicker.left) s_flicker.off = false;
    else if (s_flicker.off) play(SND_FLICKER);
    static const char *alt[] = { "BackgroundA_Alt", "BackgroundB_Alt", "BackgroundC_Alt" };
    for (int i = 0; i < 3; i++) show_text(alt[i], s_flicker.off);
}

static int s_step;
static float s_stepWait;
static void update_walker(GuItem *o)
{
    bool start = is(o, "StartScreenWalkingFigure");
    float stride = start ? 160.0f / 3 : 160.0f;
    if (start && s_phase < 10) return;
    if (o->state == 0) {
        if (!o->timer) o->timer = start ? 1 + random01() * 5 : 5 + random01() * 15;
        if ((o->timer -= s_dt) > 0) return;
        o->state = rand() % 2 ? 1 : -1;
        o->ox = o->state > 0 ? -536.0f : 1200.0f;
        o->frame = 0;
        o->timer = 0;
        o->visible = true;
        return;
    }
    if ((o->timer += s_dt) >= 0.6f) {
        o->timer -= 0.6f;
        o->frame = (o->frame + 1) % (o->pictures ? o->pictures : 1);
        o->ox += stride * o->state;
    }
    if (o->x + o->ox > -200 && o->x + o->ox < 640 && (s_stepWait -= s_dt) <= 0) {
        play(SND_STEP + s_step);
        s_step = (s_step + 1) % 6;
        s_stepWait = 0.75f;
    }
    if (o->ox < -540 || o->ox > 1200) { o->state = 0; o->timer = 0; o->visible = false; }
}

static void update_item(GuItem *o)
{
    if (is(o, "WalkingFigure") || is(o, "StartScreenWalkingFigure")) update_walker(o);
    else if (is(o, "MovingTrain") && o->state) {
        o->ox -= 3200 * s_dt;
        float w = o->pictures ? (float)o->picture[0].width * 3 : 768;
        if (o->ox < -3 * (2 * w + 300)) { o->state = 0; o->visible = false; }
    } else if (is_choice(o)) {
        o->timer += o->state == FLIP_WAIT ? -s_dt : s_dt;
        if (o->state == FLIP_WAIT && o->timer <= 0) { o->state = FLIP_IN; o->timer = 0; }
        if (o->state == FLIP_IN && o->timer >= 3 * FLIP_STEP) o->state = FLIP_SHOWN;
        if (o->state == FLIP_OUT && o->timer >= 3 * FLIP_STEP) o->state = FLIP_HIDDEN;
        if (o == s_focus && o->state == FLIP_SHOWN) o->fade += s_dt;
    } else if (is(o, "LobbyNavigationButton")) {        // the other signs flicker now and then
        bool on = o == s_focus;
        if (!on) {
            if (o->timer <= -0.3f || !o->timer) o->timer = 5 + random01() * 9;
            float before = o->timer;
            o->timer -= s_dt;
            if (o->timer < 0) on = (int)(o->timer * 20) % 2 == 0;
            if (before >= 0 && o->timer < 0) play(SND_FLICKER);
        }
        for (int i = 0; i < o->children; i++) o->child[i]->visible = named(o->child[i], "TurnOn") ? on : o == s_focus;
        o->color = named(o, "Preview") ? (o == s_focus ? 0x11 : 0x12) : o == s_focus ? 0xd : 0xe;
    } else if (is(o, "BlackBookNavigationButton") || is(o, "CreditsNavigationButton") || is(o, "FreeformNavigationButton")) {
        for (int i = 0; i < o->children; i++) if (named(o->child[i], "XImage")) o->child[i]->visible = o == s_focus;
    } else if (is(o, "SelectMissionNavigation")) {
        char map[60];
        snprintf(map, sizeof(map), "%sMap", o->name);
        show_text(map, o == s_focus);
        o->visible = o != s_focus || fmodf(s_time, 0.6f) < 0.4f;
        for (int i = 0; i < o->children; i++) o->child[i]->fade = o == s_focus;
    } else if (is(o, "MagazineStandNavigationButton")) {
        for (int i = 0; i < o->children; i++) {
            GuItem *c = o->child[i];
            c->visible = named(c, "MagazineVeil") ? o != s_focus : named(c, "LockedCover") ? false : o == s_focus;
        }
    } else if (is(o, "KioskLetterButton") || is(o, "FinishButton") || is(o, "ClearButton") || is(o, "DeleteButton") ||
               is(o, "SpaceBarButton") || is(o, "ShiftButton") || is(o, "CapsLockButton")) {
        for (int i = 0; i < o->children; i++)
            if (strstr(o->child[i]->name, "Frame") && o->child[i]->pictures > 1) {
                GuItem *c = o->child[i];
                c->frame = o == s_focus;
                c->ox = (c->picture[0].width - c->picture[c->frame].width) / 2.0f;      // the lit one has a margin
            }
    }
    for (int i = 0; i < o->children; i++) update_item(o->child[i]);
}

// ---- drawing items ----

static void draw_picture_item(const GuItem *o, int frame, float x, float y, float sx, float sy, float alpha, bool add, int flips)
{
    if (frame < 0 || frame >= o->pictures) return;
    const GuScreenPicture *p = &o->picture[frame];
    uint32_t c = (o->argb << 8) | (uint32_t)(clamp01(alpha * (o->argb >> 24) / 255.0f) * 255 + 0.5f);
    menu_draw_picture(p->gpu, x, y, p->width * o->scaleX * sx, p->height * o->scaleY * sy, (float)o->rotation, flips, c, add);
}

static const char *toggle_text(const GuItem *o, bool **value)
{
    static const struct { const char *name; bool *on; } list[] = {
        { "Subtitles", &s_option.subtitles }, { "Vibration", &s_option.vibration }, { "Autosave", &s_option.autosave },
        { "ThirdPersonVertical", &s_option.invertVertical }, { "ThirdPersonHorizontal", &s_option.invertHorizontal } };
    for (unsigned i = 0; i < sizeof(list) / sizeof(list[0]); i++) {
        if (!named(o, list[i].name)) continue;
        if (value) *value = list[i].on;
        return string(*list[i].on ? "IDS_SHELL_ON" : "IDS_SHELL_OFF");
    }
    if (value) *value = NULL;
    return "";
}

static int *bar_value(const GuItem *o)
{
    return named(o, "Music") ? &s_option.music : named(o, "Effects") ? &s_option.effects : &s_option.voice;
}

static void draw_bar(int value, float x, float y, float alpha, bool focused)
{
    static const char *file[5] = { "front_end\\mainmenu\\s_mm_bar_5_on", "front_end\\mainmenu\\s_mm_bar_1_on", "front_end\\mainmenu\\s_mm_bar_5_off",
                                   "front_end\\mainmenu\\s_mm_bar_1_off", "front_end\\mainmenu\\s_mm_bar_1_select" };
    uint32_t c = 0xffffff00 | (uint32_t)(clamp01(alpha) * 255);
    float at = x;
    int on = value > 0 ? value - 1 : 0, off = 40 - value;
    for (int i = 0; i < on / 5; i++, at += 30) menu_draw_picture(menu_picture(file[0], 0, 0), at, y, 32, 32, 0, 0, c, false);
    for (int i = 0; i < on % 5; i++, at += 6) menu_draw_picture(menu_picture(file[1], 0, 0), at, y, 32, 32, 0, 0, c, false);
    if (value > 0) {
        float grow = focused ? (cosf(s_time * 8) + 1) * 0.5f * 4 : 0;
        menu_draw_picture(menu_picture(file[focused ? 4 : 1], 0, 0), at, y - grow / 2, 32, 32 + grow, 0, 0, c, false);
        at += 6;
    }
    for (int i = 0; i < off / 5; i++, at += 30) menu_draw_picture(menu_picture(file[2], 0, 0), at, y, 32, 32, 0, 0, c, false);
    for (int i = 0; i < off % 5; i++, at += 6) menu_draw_picture(menu_picture(file[3], 0, 0), at, y, 32, 32, 0, 0, c, false);
}

static void draw_choice(const GuItem *o, float x, float y)
{
    if (o->state == FLIP_HIDDEN || o->state == FLIP_WAIT) return;
    bool focused = o == s_focus, shown = o->state == FLIP_SHOWN;
    int frame = (int)(o->timer / FLIP_STEP);
    if (frame > 2) frame = 2;
    float alpha = shown ? 1 : o->state == FLIP_IN ? (frame + 1) * 0.25f : 1 - (frame + 1) * 0.25f;
    float glow = (cosf(s_time * 4) + 1) * 0.5f;
    for (int i = 0; i < o->children; i++) {
        const GuItem *c = o->child[i];
        float cx = x + c->x, cy = y + c->y;
        if (strstr(c->name, "RedLight")) {
            if (focused && shown) draw_picture_item(c, 0, cx, cy, 1, 1, c->alpha * glow, is(c, "AdditiveBlendingTexture"), 0);
        } else if (strstr(c->name, "Flipper")) {
            if (strstr(c->name, "Yellow")) {
                int f = (int)(o->fade / FLIP_STEP);
                if (focused && shown && f < 3) draw_picture_item(c, f, cx, cy, 1, 1, c->alpha, false, 0);
            } else if (!shown) draw_picture_item(c, frame, cx, cy, 1, 1, c->alpha, false, 0);
        } else if (is(c, "PipBar")) {
            if (shown) draw_bar(*bar_value(o), cx, cy, focused ? 1 : 0.5f, focused);
        } else if (c->isText) {
            const char *t = named(c, "ToggleText") ? is(o, "ResolutionToggle") ? "" : toggle_text(o, NULL) : string(c->tag);
            if (named(c, "ToggleText") && gu_item_find((GuItem *)o, "Invert"))
                cx += menu_text_width(c->font, string(gu_item_find((GuItem *)o, "Invert")->tag));
            menu_draw_text(c->font, cx, cy, t, menu_color(c->color, alpha * (focused ? 1 : 0.5f)), 1, 1, 0);
        }
    }
    const char *t = string(o->tag);
    if (is(o, "MainMenuSelection")) x += 75 - menu_text_width(o->font, t) / 2;
    menu_draw_text(o->font, x, y, t, menu_color(o->color, alpha), 1, 1, 0);
    if (is(o, "StatisticsDisplay") || is(o, "TotalReputationDisplay"))
        menu_draw_text(o->font, x + 290 - menu_text_width(o->font, "0"), y, "0", menu_color(o->color, alpha), 1, 1, 0);
}

static void draw_clock(float x, float y)
{
    static int minutes = -1;
    if (minutes < 0) minutes = rand() % 720;
    int m = (minutes + (int)(s_time / 10)) % 720, h = m / 60 ? m / 60 : 12;
    int digit[4] = { h / 10, h % 10, m % 60 / 10, m % 10 };
    char file[64];
    for (int i = 0; i < 4; i++) {
        snprintf(file, sizeof(file), "front_end\\mainmenu\\s_mm_digitalclock_%d", digit[i]);
        if (i || digit[0]) menu_draw_picture(menu_picture(file, NULL, NULL), x + i * 16 + (i > 1 ? 6 : 0), y, 32, 32, 0, 0, ~0u, false);
    }
}

// The levels of a mission: a green line grows down and to the right, and a dot appears for each as it passes
static void draw_row(const GuItem *o, float x, float y)
{
    if (!s_row.mission || s_row.mission != o->parent || !o->pictures) return;
    float t = s_row.time, step = o->picture[0].width * o->scaleX + o->gapX, blink = (cosf(8 * s_time) + 1) / 2;
    const GuItem *down = gu_item_find((GuItem *)o, "VerticalGreenLine"), *along = gu_item_find((GuItem *)o, "HorizontalGreenLine"), *ring = gu_item_find((GuItem *)o, "GreenCircle");
    float all = step * (s_row.count - 1), far = clamp01((t - 0.1f) / 0.2f) * all;
    if (down) draw_picture_item(down, 0, x + down->x, y + down->y, 1, clamp01(t * 10), 1, false, 0);
    if (along && along->pictures && far > 0) draw_picture_item(along, 0, x + along->x, y + along->y, far / along->picture[0].width, 1, 1, false, 0);
    for (int i = 0; i < s_row.count; i++)
        if (t > 0.1f && step * i <= far + 0.5f) draw_picture_item(o, 0, x + step * i, y, 1, 1, i == s_row.at ? blink : 1, false, 0);
    if (ring && t >= 0.3f) draw_picture_item(ring, 0, x + ring->x + step * s_row.at, y + ring->y, 1, 1, 1, false, 0);
}

static struct { int from, to; float time; } s_trane = { 0, 0, 1 };
static bool s_book, s_bookFromMission;       // black_book.c runs this screen; the book lies on the floor of the train

static void draw_item(const GuItem *o, float px, float py);

#define SLOT_HIGH 27.0f
static int slots(void) { return gu_saveCount + !strcmp(s_name, "select_game_screen"); }          // there the first is a new one
static int slot_game(int slot) { return slot - !strcmp(s_name, "select_game_screen"); }          // -1 = a new one

static void draw_games(const GuItem *o, float x, float y)
{
    int n = slots();
    for (int i = 0; i < o->children; i++) draw_item(o->child[i], x, y + s_slot * SLOT_HIGH);
    for (int i = 0; i < n || !i; i++) {
        const char *t = i >= n ? string("IDS_SHELL_EMPTY") : slot_game(i) < 0 ? string("IDS_SHELL_NEW_GAME") : gu_saves[slot_game(i)].name;
        menu_draw_text(o->font, x, y + i * SLOT_HIGH, t, menu_color(o->color, i == s_slot ? 1 : 0.6f), o->scaleX, o->scaleY, 0);
    }
    if (s_slot >= n || slot_game(s_slot) < 0) return;
    const GuSave *s = &gu_saves[slot_game(s_slot)];
    int stage = gu_stages_find(s_stages, s_stageCount, s->map);
    char line[80];
    float top = 112;
    if (stage >= 0) top += 22 * menu_draw_wrapped(5, 330, top, string(s_stages[stage].name), menu_color(5, 1), 200, 22, 0, NULL);
    if (s->spot) snprintf(line, sizeof(line), "Checkpoint %d", s->spot);
    else snprintf(line, sizeof(line), "Start of the level");
    menu_draw_text(5, 330, top, line, menu_color(5, 0.8f), 1, 1, 0);
    snprintf(line, sizeof(line), "%d:%02d h", s->seconds / 3600, s->seconds / 60 % 60);
    menu_draw_text(5, 330, top + 22, line, menu_color(5, 0.8f), 1, 1, 0);
}

static void draw_item(const GuItem *o, float px, float py)
{
    float x = px + o->x + o->ox, y = py + o->y + o->oy;
    if (is_choice(o)) { draw_choice(o, x, y); return; }
    if ((is(o, "NewScreenItem") || is(o, "HeaderInfo")) && !o->visible) return;
    if (is(o, "SelectMissionSubNavigation")) { draw_row(o, x, y); return; }
    if (is(o, "SaveGameList") || is(o, "LoadGameList")) { draw_games(o, x, y); return; }
    if (s_book && book_draws(o, x, y)) return;
    for (int i = 0; i < o->children; i++) draw_item(o->child[i], x, y);     // children lie below their parent
    if (is(o, "Clock")) { draw_clock(x, y); return; }
    if (is(o, "MapLauncher")) return;               // the black before a level: see draw_screen
    if (is(o, "GameNameText")) {
        char t[20];
        snprintf(t, sizeof(t), "%s%s", s_playerName, fmodf(s_time, 1) < 0.5f ? "_" : "");
        menu_draw_text(6, x, y, t, menu_color(0xa, 1), 1, 1, 0);
        return;
    }
    if (!o->visible) return;
    float alpha = o->alpha * o->fade;
    if (o->isText) {
        char one[2] = { 0, 0 };
        const char *t = o->text ? o->text : *o->tag ? string(o->tag) : o->symbol;
        if (is(o, "KioskLetterButton") && strlen(t) == 1) { one[0] = s_capital && *t >= 'a' && *t <= 'z' ? *t - 32 : *t; t = one; }
        if (o->maxWidth && o->rotation) menu_draw_part(o->font, x, y, t, menu_color(o->color, alpha), (float)o->maxWidth, (float)o->lineHeight, -(float)o->rotation, 0, 20);
        else if (o->maxWidth) menu_draw_wrapped(o->font, x, y, t, menu_color(o->color, alpha), (float)o->maxWidth, (float)o->lineHeight, o->parent && is(o->parent, "StartScreenMonitor"), NULL);
        else menu_draw_text(o->font, x, y, t, menu_color(o->color, alpha), o->scaleX, o->scaleY, -(float)o->rotation);     // text turns the other way
        return;
    }
    if (!o->pictures && is(o, "ButtonIcon") && strstr(o->button, "trigger")) menu_draw_text(5, x + 6, y + 5, *o->button == 'l' ? "ZL" : "ZR", menu_color(7, alpha), 1, 1, 0);     // there is no picture of those
    if (!o->pictures) return;
    if (is(o, "DarkeningVeil")) {
        uint32_t c[4];
        for (int i = 0; i < 4; i++) c[i] = (uint32_t)(clamp01(o->corner[i] * alpha) * 255 + 0.5f);
        menu_draw_corners(o->picture[0].gpu, x, y, o->picture[0].width * o->scaleX, o->picture[0].height * o->scaleY, 0, 0, c, false);
    } else if (is(o, "WalkingFigure") || is(o, "StartScreenWalkingFigure")) {
        bool start = is(o, "StartScreenWalkingFigure");
        float stride = start ? 160.0f / 3 : 160.0f, f = o->timer / 0.6f, s = start ? (1 - clamp01((o->x + o->ox) / 640)) * 0.35f + 0.5f : 1;
        float down = start ? (0.85f - s) * -50 : 0;
        for (int i = 0; i < 2; i++)
            draw_picture_item(o, (o->frame + i) % o->pictures, x + i * stride * o->state, y + down, s, s, alpha * (i ? f : 1 - f), false, o->state < 0);
    } else if (is(o, "MovingTrain")) {
        float w = o->picture[0].width * 3.0f;
        for (int i = 0; i < 6; i++)
            draw_picture_item(o, i % 2, x + (i / 2) * (2 * w + 300) + (i % 2) * w, y, 3, 1, alpha * 0.5f, o->additive, 0);
    } else if (is(o, "AnimatingTrane")) {               // his reflection changes pose now and then. "additive" = the main one
        float f = clamp01(s_trane.time);
        if (f < 1) draw_picture_item(o, s_trane.from % o->pictures, x, y, 1, 1, alpha * (1 - f), !o->additive, 0);
        draw_picture_item(o, s_trane.to % o->pictures, x, y, 1, 1, alpha * f, !o->additive, 0);
    } else if (o->tilesX || o->tilesY) {
        const GuScreenPicture *p = &o->picture[0];
        for (int i = 0; i <= o->tilesY; i++)
            for (int k = 0; k <= o->tilesX; k++)
                draw_picture_item(o, 0, x + k * (p->width * o->scaleX + o->gapX), y + i * (p->height * o->scaleY + o->gapY), 1, 1, alpha, false, o->flipX | o->flipY << 1);
    } else
        draw_picture_item(o, o->frame, x, y, 1, 1, alpha, is(o, "AdditiveBlendingTexture"), o->flipX | o->flipY << 1);
}

// ---- pop-ups ----

typedef enum { ASK_NOTHING, ASK_EXIT, ASK_RESTORE, ASK_QUIT, ASK_REPLACE, ASK_DELETE, ASK_CONTINUE } Ask;
static struct { GuItem *item; const char *text; Ask ask; bool yes, closing; float time; int rows; } s_popup;

static void reset_item(GuItem *o)
{
    o->visible = o->startVisible;
    o->fade = 1;
    o->frame = o->start;
    for (int i = 0; i < o->children; i++) reset_item(o->child[i]);
}

static void popup(const char *text, Ask ask)
{
    const char *name = ask ? "ChoicePopup" : "DefaultPopup";
    for (int i = 0; i < s_popups.items; i++) if (named(s_popups.item[i], name)) s_popup.item = s_popups.item[i];
    s_popup.text = text;
    s_popup.ask = ask;
    s_popup.closing = false;
    s_popup.yes = ask == ASK_CONTINUE;
    s_popup.time = 0;
    s_popup.rows = menu_draw_wrapped(3, 0, 0, text, 0, 400, 24, 0, NULL) + (ask != ASK_NOTHING);
    if (s_popup.rows < 2) s_popup.rows = 2;
    float more = 24.0f * (s_popup.rows - 1);
    for (int i = 0; s_popup.item && i < s_popup.item->children; i++) {
        GuItem *c = s_popup.item->child[i];
        if (!strncmp(c->name, "Middle", 6)) c->tilesY = s_popup.rows - 1;
        else if (named(c, "LeftVeil") || named(c, "RightVeil")) c->scaleY = (50 + more) / 50;
        else if (strncmp(c->name, "Top", 3)) c->oy = more;
    }
    play(SND_SELECTB);
}

static void popup_wrong(const char *text) { play(SND_WRONG); popup(text, ASK_NOTHING); }

static void draw_popup(void)
{
    GuItem *o = s_popup.item;
    if (!o) return;
    float a = clamp01(s_popup.time * 4), wide;
    menu_draw_box(0, 0, 640, 480, (uint32_t)(a * 0.5f * 255));
    for (int i = 0; i < o->children; i++) o->child[i]->fade = a;
    float x = o->x, y = o->y - 200 * (1 - a) * (1 - a);
    for (int i = 0; i < o->children; i++) draw_item(o->child[i], x, y);
    menu_draw_wrapped(o->font, 0, 0, s_popup.text, 0, 400, 24, 0, &wide);
    menu_draw_wrapped(o->font, x - wide / 2, y, s_popup.text, menu_color(o->color, a), 400, 24, 0, NULL);
    if (s_popup.ask) {
        float row = y + 24.0f * (s_popup.rows - 1);
        menu_draw_text(o->font, x - 60, row, string("IDS_SHELL_YES"), menu_color(s_popup.yes ? 8 : o->color, a * (s_popup.yes ? 1 : 0.25f)), 1, 1, 0);
        menu_draw_text(o->font, x + 60, row, string("IDS_SHELL_NO"), menu_color(s_popup.yes ? o->color : 8, a * (s_popup.yes ? 0.25f : 1)), 1, 1, 0);
    }
}

// ---- iPod ----

static struct { GuItem *item; int state, at, count; float time; } s_ipod;       // state: 0 = away, 1 = coming, 2 = there, 3 = going
static bool found_in_game(const char *prefix, const char *name);
static bool freeform_open(const char *screen);
#define IPOD_LINES 6

static void ipod_select(int at)
{
    const GuScreenSong *g = &s_ipod.item->song[at];
    GuItem *title = gu_item_find(s_ipod.item, "SongDescription"), *artist = gu_item_find(s_ipod.item, "ArtistDescription");
    s_ipod.at = at;
    if (title) title->text = string(g->title);
    if (!artist) return;
    artist->text = string(g->artist);
    if (title) artist->oy = 13.0f * (menu_draw_wrapped(title->font, 0, 0, title->text, 0, (float)title->maxWidth, 13, 0, NULL) - 1);   // below a long title
}

// The songs he can choose: the first five, and each that he has picked up in a level. 14 and 52 are in no level
static GuScreenSong *s_allSongs;
static int s_allSongCount;
static void ipod_songs(void)
{
    s_ipod.count = 0;
    for (int k = 0; k < s_allSongCount; k++) {
        char n[16];
        snprintf(n, sizeof(n), "%d_", k + 1);
        bool open = k < 5 || k + 1 == 14 || k + 1 == 52 || found_in_game("IPod_Song_", n);
        if (open) s_ipod.item->song[s_ipod.count++] = s_allSongs[k];
    }
    if (s_ipod.at >= s_ipod.count) s_ipod.at = 0;
}

static void ipod_open(void)
{
    if (!s_ipod.item) return;
    ipod_songs();
    s_ipod.state = 1;
    play(SND_WHOOSH);
    ipod_select(s_ipod.at);
    GuItem *box = gu_item_find(s_ipod.item, "SelectionBox");
    if (box && box->pictures) box->frame = box->pictures - 1;       // the one for a lit screen
}

static void ipod_play(int at)
{
    gu_sound_stop(s_song, 0.3f);
    if (s_songNumber == at && gu_sound_playing(s_song)) { s_songNumber = -1; s_song = 0; return; }       // again = stop
    s_song = music(s_ipod.item->song[at].file, false, 100);
    s_songNumber = s_song ? at : -1;
    if (!s_song) play(SND_WRONG);
}

static void ipod_input(unsigned in)
{
    if (s_ipod.state != 2) return;
    if (in & IN_UP && s_ipod.at > 0) { ipod_select(s_ipod.at - 1); play(SND_CLICK); }
    if (in & IN_DOWN && s_ipod.at + 1 < s_ipod.count) { ipod_select(s_ipod.at + 1); play(SND_CLICK); }
    if (in & IN_A) { play(SND_CLICK); ipod_play(s_ipod.at); }
    if (in & (IN_B | IN_Y)) { s_ipod.state = 3; play(SND_WHOOSH); }
}

static void ipod_draw(void)
{
    GuItem *o = s_ipod.item;
    s_ipod.time += s_ipod.state == 1 ? s_dt : s_ipod.state == 3 ? -s_dt : 0;
    if (s_ipod.time >= 0.5f) { s_ipod.time = 0.5f; s_ipod.state = 2; }
    if (s_ipod.time <= 0 && s_ipod.state == 3) { s_ipod.time = 0; s_ipod.state = 0; }
    if (!s_ipod.state) return;
    float away = (cosf(s_ipod.time * TWO_PI) + 1) * 0.5f;
    menu_draw_box(0, 0, 640, 480, (uint32_t)((1 - away) * 0.5f * 255));
    GuItem *body = gu_item_find(o, "IPodLocation"), *list = gu_item_find(o, "SongListLocation");
    body->ox = -200 * away;
    body->oy = 400 * away;
    for (int i = 0; i < o->children; i++) {
        GuItem *c = o->child[i];
        c->fade = c == body ? 1 : 1 - away;
        draw_item(c, 0, 0);
    }
    if (!list) return;
    const float lean = 6, a = lean * 0.01745329f;
    float x = body->ox + list->x, y = body->oy + list->y;
    for (int i = s_ipod.at; i < s_ipod.count && i < s_ipod.at + IPOD_LINES; i++) {           // the chosen song is always at the top
        char t[40];
        snprintf(t, sizeof(t), "%s", string(o->song[i].title));
        if (strlen(t) > 18) strcpy(t + 15, "...");
        int line = i - s_ipod.at;
        float lx = x - line * 20 * sinf(a), ly = y + line * 20 * cosf(a);
        bool playing = i == s_songNumber && gu_sound_playing(s_song);
        menu_draw_text(o->font, lx, ly, t, menu_color(i == s_ipod.at ? 0x1d : playing ? 0x1b : 0x1c, 1), 1, 1, lean);
    }
}

// ---- going from screen to screen ----

static const char *transition_film(const char *from, const char *to)
{
    static const char *list[][3] = {
        { "start_screen", "pre_main_menu", "01_Start" },
        { "pre_main_menu", "select_game_screen", "04_Lob" }, { "pre_main_menu", "load_game_screen", "04_Lob" },
        { "pre_main_menu", "keyboard_screen", "04_Lob" }, { "pre_main_menu", "chapter_preview", "02_Lob" }, { "pre_main_menu", "main_menu", "04B_Lob" },
        { "chapter_preview", "pre_main_menu", "02_Lob_B" }, { "select_game_screen", "pre_main_menu", "04_Lob_B" },
        { "load_game_screen", "pre_main_menu", "04_Lob_B" }, { "keyboard_screen", "pre_main_menu", "04_Lob_B" },
        { "select_game_screen", "main_menu", "05_Mem" }, { "load_game_screen", "main_menu", "05_Mem" }, { "keyboard_screen", "main_menu", "05_Mem" },
        { "main_menu", "keyboard_screen", "05_Mem_B" }, { "main_menu", "controls_menu", "06_Flp" }, { "main_menu", "pre_main_menu", "09_Flp" },
        { "main_menu", "mission_select", "07_Flp" }, { "main_menu", "blackbook_main", "14_Flp" }, { "main_menu", "unlocks_list", "10_Flp" },
        { "main_menu", "duel_character", "11_Flp" }, { "main_menu", "conceptart_menu", "13_Flp" }, { "controls_menu", "main_menu", "06_Flp_B" },
        { "mission_select", "main_menu", "07_Flp_B" }, { "mission_select", "blackbook_mission", "08_Mis" }, { "mission_select", "unlocks_list", "15_Mis" },
        { "blackbook_main", "main_menu", "14_Flp_B" }, { "unlocks_list", "main_menu", "10_Flp_B" }, { "unlocks_list", "mission_select", "15_Mis_B" },
        { "duel_character", "main_menu", "11_Flp_B" }, { "conceptart_menu", "main_menu", "13_Flp_B" }, { "blackbook_mission", "mission_select", "08_Mis_B" },
    };
    for (unsigned i = 0; i < sizeof(list) / sizeof(list[0]); i++)
        if (!strcmp(from, list[i][0]) && !strcmp(to, list[i][1])) return list[i][2];
    return NULL;
}

static bool parse_screen(const char *name, GuScreen *s)
{
    char path[120];
    size_t size;
    snprintf(path, sizeof(path), "interfc\\front_end\\xml\\%s.xbl_xml", name);
    const void *file = menu_file(path, &size);
    return file && gu_screen_parse(file, size, s);
}

static void go(const char *to)
{
    // These are read, but need far more than drawing
    static const char *later[] = { "duel_arena" };
    GuScreen test;
    bool ready = true;
    for (int i = 0; i < 1; i++) if (!strcmp(to, later[i])) ready = false;
    if (!ready || !parse_screen(to, &test)) { play(SND_WRONG); popup("That part of the menu is not in the port yet.", ASK_NOTHING); return; }
    if (!freeform_open(to)) { gu_screen_free(&test); popup_wrong(string("IDS_SHELL_NO_FREEFORM_UNLOCKED")); return; }
    gu_screen_free(&test);
    const char *film = transition_film(s_name, to);
    if (film) queue_film(film, true);
    snprintf(s_goTo, sizeof(s_goTo), "%s", to);
}

static void group(const char *suffix, bool on, float alpha)         // the start screen's backgrounds
{
    for (int i = 0; s_root && i < s_root->children; i++) {
        GuItem *o = s_root->child[i];
        if (strncmp(o->name, "Background", 10) || !o->name[10] || strcmp(o->name + 11, suffix)) continue;
        o->visible = on;
        o->fade = alpha;
    }
}

static void fit_labels(GuItem *o)               // the black behind the book's titles is as long as they are
{
    for (int i = 0; i < o->children; i++) {
        GuItem *c = o->child[i];
        if (o->isText && named(c, "Label") && c->pictures && c->picture[0].width) c->scaleX = (menu_text_width(o->font, string(o->tag)) + 24) / c->picture[0].width;
        fit_labels(c);
    }
}

static int reached(void);
static bool found_in_game(const char *prefix, const char *name)    // in the saved game: legends met, songs and secrets picked up
{
#ifdef GU_UNLOCKED
    (void)prefix; (void)name;
    return true;
#else
    return gu_saves_found(s_game, prefix, name);
#endif
}
static const GuBookHost k_bookHost = { string, play_move, play_page, play_choose, play_wrong, popup_wrong, reached, found_in_game };

static void open_screen(const char *name)
{
    keep_settings();
    s_book = false;
    book_close();
    GuScreen next;
    if (!parse_screen(name, &next) || !next.items) return;
    GuItem *was = s_focus;
    char last[40], lastSub[40];
    snprintf(last, sizeof(last), "%s", was ? was->name : "");
    snprintf(lastSub, sizeof(lastSub), "%s", s_sub ? s_sub->name : "");
    static char mainFocus[40], mainSub[40], mainOwner[40];
    if (!strcmp(s_name, "main_menu")) {             // so that coming back finds the same place
        strcpy(mainFocus, last);
        strcpy(mainSub, lastSub);
        snprintf(mainOwner, sizeof(mainOwner), "%s", s_subOwner ? s_subOwner->name : "");
    }
    gu_screen_free(&s_screen);
    menu_free_pictures();
    s_screen = next;
    s_root = s_screen.item[0];
    strcpy(s_from, s_name);
    snprintf(s_name, sizeof(s_name), "%s", name);
    s_focus = s_sub = s_subOwner = NULL;
    s_screenTime = s_phaseTime = s_fadeIn = 0;
    s_phase = 0;
    memset(&s_row, 0, sizeof(s_row));
    s_launch.stage = -1;
    memset(&s_flicker, 0, sizeof(s_flicker));
    s_shake = 0;
    reset_item(s_root);
    menu_load_pictures(s_root);
    static const char *early[] = { "5_on", "1_on", "5_off", "1_off", "1_select" };
    char file[80];
    for (int i = 0; i < 10 && find("Clock"); i++) {
        snprintf(file, sizeof(file), "front_end\\mainmenu\\s_mm_digitalclock_%d", i);
        menu_picture(file, NULL, NULL);
    }
    for (int i = 0; i < 5 && find("PipBar"); i++) {
        snprintf(file, sizeof(file), "front_end\\mainmenu\\s_mm_bar_%s", early[i]);
        menu_picture(file, NULL, NULL);
    }
    GuItem *o = find("PS2Controls");
    if (o) o->visible = false;
    if ((o = find("PCControls"))) o->visible = false;
    static const char *absent[] = { "Voices", "Resolution" };     // not on the Xbox's menus in this language
    for (int i = 0; i < 2; i++) if ((o = find(absent[i])) && is_choice(o)) o->index = -1;
    for (int i = 0; i < s_root->children; i++)
        if (is(s_root->child[i], "MovingTrain") && !s_root->child[i]->startVisible) s_root->child[i]->state = 0;
    if (!strcmp(name, "main_menu")) {
        flip(find("MainMenu"), true);
        GuItem *sub = !strcmp(s_from, "pre_main_menu") ? NULL : find(mainSub), *owner = sub ? find(mainOwner) : NULL;
        if (sub && owner) {
            s_sub = sub;
            s_subOwner = owner;
            flip(sub, true);
            show_text("BackButton", true);
            show_text("BackText", true);
        }
        o = strcmp(s_from, "pre_main_menu") ? find(mainFocus) : NULL;
        set_focus(o ? o : find("Select"));
    } else {
        if ((o = find("MainMenu"))) flip(o, true);
        set_focus(*s_root->focus ? find(s_root->focus) : NULL);
    }
    if (!strcmp(name, "conceptart_menu") && (o = find("SelectionBox"))) { o->ox = 72; o->oy = 114; }
    show_text("Player1SelectionBox", false);
    show_text("Player2SelectionBox", false);
    if (!strcmp(name, "start_screen")) { group("", true, 1); ambient(false); }
    else ambient(true);
    if (!strcmp(name, "keyboard_screen")) { s_playerName[0] = 0; s_capital = true; }
    if (!strcmp(name, "pre_main_menu")) { show_text("ExitButton", true); show_text("ExitText", true); }
    if (!strcmp(name, "select_game_screen") || !strcmp(name, "load_game_screen")) show_text("HeaderInfo", false);
    s_slot = 0;
    if (!strcmp(name, "mission_select")) { show_text("BlackbookButton", true); show_text("BlackbookText", true); }
    if (!strcmp(s_from, "main_menu")) s_bookFromMission = false;
    if (!strcmp(s_from, "mission_select")) s_bookFromMission = true;
    for (int i = 0; i < s_root->children; i++) if (is(s_root->child[i], "BlackBookBackground") && s_root->child[i]->pictures > 1) s_root->child[i]->frame = s_bookFromMission;
    if (!strncmp(name, "blackbook_", 10)) fit_labels(s_root);
    if (!strncmp(name, "blackbook_", 10)) s_book = book_open(name, s_root, &k_bookHost);
}

// ---- each screen's own behaviour ----

static void update_start_screen(void)
{
    float t = s_phaseTime += s_dt;
    GuItem *veil = find("ScreenVeil"), *monitor = find("Monitor");
    int was = s_phase;
    if (!veil || !monitor) return;
    switch (s_phase) {
    case 0: veil->fade = 1; if (t > 0.5f) { group("_On", true, 0.35f); play(SND_FLICKER); s_phase++; } break;
    case 1: if (t > 0.1f) { group("_On", false, 0); s_phase++; } break;
    case 2: if (t > 0.1f) { group("_On", true, 0.5f); play(SND_FLICKER); s_phase++; } break;
    case 3: if (t > 0.1f) { group("_On", false, 0); s_phase++; } break;
    case 4: if (t > 0.1f) { group("_On", true, 0); play(SND_FLICKER); s_phase++; } break;
    case 5: group("_On", true, clamp01(2 * t)); veil->corner[2] = veil->corner[3] = clamp01(1 - 2 * t); if (t > 0.5f) { play(SND_BUZZ); s_phase++; } break;
    case 6: group("_On", true, (cosf(40 * t) + 0.5f) * 0.1f + 0.85f); if (t > 1.5f) { group("_On", true, 1); group("_On2", true, 0); ambient(true); s_phase++; } break;
    case 7: group("_On2", true, clamp01(2 * t)); if (t > 0.5f) { group("_On", false, 0); s_phase++; } break;
    case 8: if (t > 0.5f) { play(SND_STATIC); s_phase++; } break;
    case 9: if (t > 0.7f) s_phase++; break;
    }
    if (s_phase != was) s_phaseTime = 0;
    float m = s_phase < 9 ? -1 : s_phase == 9 ? s_phaseTime : 10;      // how long the monitor has been on
    float fade = clamp01((m - 0.1f) * 2), flicker = (cosf(30 * s_time) + 0.5f) * 0.05f + 0.9f;
    for (int i = 0; i < monitor->children; i++) {
        GuItem *c = monitor->child[i];
        c->visible = m >= 0 && (named(c, "Screen") || m > 0.1f);
        c->fade = named(c, "Screen") ? 1 : fade * flicker;
        if (named(c, "Screen") && c->pictures) {                        // it unrolls from its middle
            c->scaleY = clamp01(m * 10);
            c->oy = c->picture[0].height * (1 - c->scaleY) / 2;
        }
        if (named(c, "ScanBar")) {
            c->oy = fmodf(s_time * 40, 65);
            c->fade *= 1 - fabsf(c->oy - 32.5f) / 32.5f;
        }
    }
    if (s_phase == 10 && s_phaseTime > 30) { queue_film("M01_001", true); strcpy(s_goTo, "start_screen"); s_phaseTime = 0; }    // nobody there
}

// ---- starting levels ----

static void launch(int stage, float seconds)
{
    if (stage < 0) { popup("That level is not in the list of levels.", ASK_NOTHING); return; }
    play(SND_CONFIRM);
    s_launch.stage = stage;
    s_launch.time = 0;
    s_launch.length = seconds;
    snprintf(s_return, sizeof(s_return), "%s", s_name);
}

// How far the saved game has come: the last level that can be chosen. The test build (GU_UNLOCKED) has them all
static int reached(void)
{
#ifdef GU_UNLOCKED
    return s_stageCount;
#else
    int at = s_game >= 0 ? gu_stages_find(s_stages, s_stageCount, *gu_saves[s_game].best ? gu_saves[s_game].best : gu_saves[s_game].map) : -1;
    if (at < 0) for (at = 0; at < s_stageCount && !s_stages[at].listed; at++) {}        // a new game: the first level only
    return at;
#endif
}

// What the levels report found: kept with the saved game at once, as the Xbox does
static void got_unlock(const char *what) { if (s_game >= 0) gu_saves_unlock(s_game, what); }
#ifdef GU_UNLOCKED
static bool had_unlock(const char *what) { (void)what; return false; }        // the test build: every pickup is there
#else
static bool had_unlock(const char *what) { return s_game >= 0 && gu_saves_has(s_game, what); }
#endif

// The game's tools come mission by mission: markers, aerosol and stickers in the first, stencils in the second, posters in the third
static bool freeform_open(const char *screen)
{
    static const struct { const char *screen; int mission; } KIND[] = {
        { "blackbook_markers", 1 }, { "blackbook_aerosol", 1 }, { "blackbook_stickers", 1 }, { "blackbook_stencils", 2 }, { "blackbook_posters", 3 } };
    int last = reached(), mission = last < s_stageCount ? s_stages[last].mission : 99;
    for (size_t i = 0; i < sizeof(KIND) / sizeof(KIND[0]); i++) if (!strcmp(screen, KIND[i].screen)) return mission >= KIND[i].mission;
    return true;
}

// The six concept art collections: each once a level of gameinfo\missionlist.txt is behind him, as the game checks them
static bool art_open(int k)
{
    static const int AFTER[6] = { 2, 10, 17, 23, 29, 34 };
    return k < 0 || k >= 6 || reached() > AFTER[k];
}

static int stage_of(int mission, int n)         // the nth level of a mission that can be chosen, -1 = there are no more
{
    int last = reached();
    for (int i = 0; i < s_stageCount; i++) if (s_stages[i].mission == mission && s_stages[i].listed && (i <= last || mission >= 12) && !n--) return i;
    return -1;
}

static int row_mission(void) { return s_row.mission ? atoi(s_row.mission->name + 7) : 0; }      // "Mission7"

static void open_row(GuItem *o)
{
    memset(&s_row, 0, sizeof(s_row));
    s_row.mission = o;
    while (stage_of(row_mission(), s_row.count) >= 0) s_row.count++;
    if (!s_row.count) { s_row.mission = NULL; play(SND_WRONG); return; }
    play(SND_OPTIONB);
}

static void row_input(unsigned in)
{
    int by = in & IN_RIGHT ? 1 : in & IN_LEFT ? -1 : 0;
    if (s_row.closing || s_row.time < 0.3f) return;
    if (by && s_row.at + by >= 0 && s_row.at + by < s_row.count) { s_row.at += by; s_screenTime = 3; play(SND_CLICK); }
    if (in & (IN_A | IN_START)) launch(stage_of(row_mission(), s_row.at), 3);
    else if (in & IN_B) { s_row.closing = true; play(SND_SELECTB); }
}

static void update_launch(void)
{
    if (s_row.mission) {
        s_row.time = s_row.closing ? fminf(s_row.time, 0.3f) - s_dt : s_row.time + s_dt;
        char name[60];
        snprintf(name, sizeof(name), "%sMap", s_row.mission->name);
        GuItem *map = find(name);
        for (int i = 0, n = 0; map && i < map->children; i++)
            if (named(map->child[i], "Dot")) map->child[i]->fade = n++ == s_row.at && !s_row.closing ? (cosf(8 * s_time) + 1) / 2 : 1;
        if (s_row.time < 0) s_row.mission = NULL;
    }
    if (s_launch.stage < 0) return;
    s_launch.time += s_dt;
    GuItem *t = s_launch.length > 2 ? find("Train") : NULL;             // the train leaves
    if (t && t->pictures) {
        float wide = t->picture[0].width * t->scaleX + t->gapX;
        t->ox -= 300 * s_launch.time * s_dt;
        if (wide > 0 && t->ox < -wide) t->ox += wide;
    }
    if (s_launch.time < s_launch.length) return;
    s_play = s_launch.stage;
    s_filmBefore = s_spot > 0;
    s_launch.stage = -1;
}

static void count_time(void)
{
    u64 now = armGetSystemTick();
    if (s_game >= 0) gu_saves[s_game].seconds += (int)(armTicksToNs(now - s_since) / 1000000000ull);
    s_since = now;
}

// Where he is now. Going back to an earlier level does not change how far he is, unless he asks for it
static bool keep_game(int spot, bool asked)
{
    if (s_game < 0 || s_play < 0 || s_stages[s_play].mission >= 12) return false;
    GuSave *s = &gu_saves[s_game];
    int was = gu_stages_find(s_stages, s_stageCount, s->map);
    if (!asked && (!s_option.autosave || s_play < was || (s_play == was && s->spot == spot))) return false;
    count_time();
    snprintf(s->map, sizeof(s->map), "%s", s_stages[s_play].map);
    s->spot = spot;
    if (gu_stages_find(s_stages, s_stageCount, s->best) < s_play) memcpy(s->best, s->map, sizeof(s->best));     // further than ever
    return gu_saves_keep();
}

static void play_stage(void)
{
    const GuStage *now = &s_stages[s_play], *next = s_play + 1 < s_stageCount && now->mission < 12 && now[1].mission < 12 ? now + 1 : NULL;
    if (now->before[0] && !s_filmBefore) { s_filmBefore = true; queue_film(now->before, true); return; }
    GuPlayOptions o = { s_option.invertVertical, s_option.invertHorizontal, s_option.subtitles, s_option.effects / 40.0f, s_option.voice / 40.0f, s_option.music / 40.0f,
                        string, s_option.samePlaces, play_move, play_choose, s_spot, s_game >= 0 && now->mission < 12 ? keep_game : NULL, got_unlock, had_unlock, s_option.screenEffects, s_option.showFps };
    s_spot = 0;
    s_since = armGetSystemTick();
    ambient(false);
    gu_sound_stop(s_song, 0.3f);
    s_songNumber = -1;
    GuPlayEnd end = gu_play(now, next, &o);
    s_option.samePlaces = o.samePlaces;
    count_time();
    keep_settings();
    s_root = NULL;                              // its pictures are gone
    s_filmBefore = false;
    use_volumes();
    if (end == GU_PLAY_EXIT) { s_quit = true; return; }
    if (end == GU_PLAY_NEXT) {
        if (now->after[0]) queue_film(now->after, true);
        if (next) { s_play++; keep_game(0, false); return; }
    }
    s_play = -1;
    snprintf(s_goTo, sizeof(s_goTo), "%s", s_return);
    if (end == GU_PLAY_FAILED) popup("This level could not be loaded. Is its file in the pak folder?", ASK_NOTHING);
}

static void close_sub(void)
{
    flip(s_sub, false);
    if (named(s_sub, "StatisticsSubMenu")) {
        GuItem *title = find("Title");
        if (title) title->text = NULL;
    }
    show_text("SelectButton", true); show_text("SelectText", true);
    show_text("BackButton", false); show_text("BackText", false);
    set_focus(s_subOwner);
    s_sub = s_subOwner = NULL;
}

static void open_sub(const char *name)
{
    GuItem *sub = find(name);
    if (!sub || !sub->children) return;
    s_subOwner = s_focus;
    s_sub = sub;
    flip(sub, true);
    if (named(sub, "StatisticsSubMenu")) {
        GuItem *title = find("Title");
        if (title) title->text = string("IDS_SHELL_CURRENT_PROGRESS");
        show_text("SelectButton", false); show_text("SelectText", false);
    }
    show_text("BackButton", true); show_text("BackText", true);
    set_focus(sub->child[0]);
}

static void back(void)
{
    static const char *list[][2] = {
        { "chapter_preview", "pre_main_menu" }, { "select_game_screen", "pre_main_menu" }, { "load_game_screen", "pre_main_menu" },
        { "controls_menu", "main_menu" }, { "camera_menu", "main_menu" }, { "audio_menu", "main_menu" }, { "display_menu", "main_menu" },
        { "movies_menu", "main_menu" }, { "mission_select", "main_menu" }, { "blackbook_main", "main_menu" }, { "unlocks_list", "main_menu" },
        { "duel_character", "main_menu" }, { "conceptart_menu", "main_menu" },
        { "blackbook_pieces", "blackbook_mission" }, { "blackbook_freeform", "blackbook_mission" }, { "blackbook_credits", "blackbook_pre_credits" },
        { "blackbook_stickers", "blackbook_freeform" }, { "blackbook_markers", "blackbook_freeform" }, { "blackbook_aerosol", "blackbook_freeform" },
        { "blackbook_stencils", "blackbook_freeform" }, { "blackbook_posters", "blackbook_freeform" },
    };
    if (s_sub) { close_sub(); play(SND_SELECTB); return; }
    if (!strcmp(s_name, "pre_main_menu")) { popup("Are you sure you would like to leave the game?", ASK_QUIT); return; }
    if (!strcmp(s_name, "main_menu")) { popup(string("IDS_SHELL_EXIT_CONFIRM"), ASK_EXIT); return; }
    if (!strcmp(s_name, "keyboard_screen")) { play(SND_SELECTB); go(s_codes ? "main_menu" : "select_game_screen"); return; }
    play(SND_SELECTB);
    if (!strcmp(s_name, "blackbook_mission") && s_bookFromMission) { go("mission_select"); return; }
    if (!strcmp(s_name, "unlocks_list") && !strcmp(s_from, "mission_select")) { go("mission_select"); return; }
    for (unsigned i = 0; i < sizeof(list) / sizeof(list[0]); i++)
        if (!strcmp(s_name, list[i][0])) { go(list[i][1]); return; }
    go(!strncmp(s_name, "blackbook_", 10) ? "blackbook_main" : "main_menu");
}

static void type(const char *t)
{
    size_t n = strlen(s_playerName);
    if (n < 12 && strlen(t) == 1) {
        s_playerName[n] = s_capital && *t >= 'a' && *t <= 'z' ? *t - 32 : *t;
        s_playerName[n + 1] = 0;
        if (n == 0 && !s_codes) s_capital = false;
        play(SND_CLICK);
    } else play(SND_WRONG);
}

static void new_game(int i)
{
    if (i < 0) { popup_wrong(string("IDS_SHELL_SAVING_FAILED_PC")); return; }
    s_game = i;
    s_spot = 0;
    gu_saves[i].spot = gu_saves[i].seconds = 0;
    gu_saves_forget(i);                     // a new game: nothing found yet
    snprintf(gu_saves[i].map, sizeof(gu_saves[i].map), "%s", s_stages[0].map);
    snprintf(gu_saves[i].best, sizeof(gu_saves[i].best), "%s", s_stages[0].map);
    gu_saves_keep();
    launch(0, 0.5f);
    queue_film("M01_001", true);            // it starts with the first story film
    strcpy(s_return, "main_menu");
}

static void accept(void)
{
    static const char *films[6] = { "M01_001", "M04_010", "M07_000", "M08_000", "M09_000", "M11_010" };
    GuItem *o = s_focus;
    if (!o) return;
    if (is_choice(o) && o->state != FLIP_SHOWN) return;
    if (is(o, "MovieUnlockButton")) {
        static const int MISSION[6] = { 1, 4, 7, 8, 9, 11 };
        int last = reached(), seen = last < s_stageCount ? s_stages[last].mission : 99;
        if (o->index >= 0 && o->index < 6 && MISSION[o->index] <= seen) { play(SND_OPTIONB); queue_film(films[o->index], true); }
        else play(SND_WRONG);
    } else if (is(o, "ConceptArtUnlockButton") && !art_open(o->index)) popup_wrong("Play further in the story to open this collection.");
    else if (named(o, "Options") && is(o, "MainMenuSelection")) { play(SND_OPTIONB); open_sub("OptionsSubMenu"); }
    else if (named(o, "Unlocks") && is(o, "MainMenuSelection")) { play(SND_OPTIONB); open_sub("UnlocksSubMenu"); }
    else if (named(o, "Statistics") && is(o, "MainMenuSelection")) { play(SND_OPTIONB); open_sub("StatisticsSubMenu"); }
    else if (named(o, "Exit") && is(o, "MainMenuSelection")) popup(string("IDS_SHELL_EXIT_CONFIRM"), ASK_EXIT);
    else if (named(o, "Restore")) popup(string("IDS_SHELL_RESTORE_DEFAULTS_CONFIRM"), ASK_RESTORE);
    else if (is(o, "KioskLetterButton")) type(o->symbol);
    else if (is(o, "SpaceBarButton")) type(" ");
    else if (is(o, "ShiftButton") || is(o, "CapsLockButton")) { s_capital = !s_capital; play(SND_SWITCH); }
    else if (is(o, "DeleteButton")) { size_t n = strlen(s_playerName); if (n) s_playerName[n - 1] = 0; play(SND_CLICK); }
    else if (is(o, "ClearButton")) { s_playerName[0] = 0; play(SND_CLICK); }
    else if (is(o, "FinishButton")) {
        if (!s_playerName[0]) play(SND_WRONG);
        else if (s_codes) { play(SND_WRONG); popup("Codes are not in the port yet.", ASK_NOTHING); }
        else if (gu_saves_find(s_playerName) >= 0) popup(string("IDS_SHELL_CONFIRM_REPLACE"), ASK_REPLACE);
        else new_game(gu_saves_add(s_playerName));
    } else if (is(o, "SaveGameList")) {
        if (slot_game(s_slot) >= 0) {
            snprintf(s_playerName, sizeof(s_playerName), "%s", gu_saves[slot_game(s_slot)].name);
            popup(string("IDS_SHELL_CONFIRM_REPLACE"), ASK_REPLACE);
        } else if (gu_saveCount == GU_SAVES) popup_wrong(string("IDS_SHELL_SAVING_FAILED_PC"));
        else { play(SND_CONFIRM); s_codes = false; go("keyboard_screen"); }
    } else if (is(o, "LoadGameList")) {
        int i = slot_game(s_slot), stage = i < gu_saveCount ? gu_stages_find(s_stages, s_stageCount, gu_saves[i].map) : -1;
        if (i >= gu_saveCount) popup_wrong(string("IDS_SHELL_SAVED_GAME_EMPTY"));
        else if (stage < 0) popup_wrong(string("IDS_SHELL_LOADING_FAILED_XBOX"));
        else {
            static char ask[160];
            if (gu_saves[i].spot) snprintf(ask, sizeof(ask), "Continue with %s, checkpoint %d?  No goes to the main menu.", string(s_stages[stage].name), gu_saves[i].spot);
            else snprintf(ask, sizeof(ask), "Continue with %s?  No goes to the main menu.", string(s_stages[stage].name));
            popup(ask, ASK_CONTINUE);
        }
    }
    else if (is(o, "MagazineStandNavigationButton")) launch(gu_stages_find(s_stages, s_stageCount, o->extra), 0.5f);
    else if (is(o, "SelectMissionNavigation")) open_row(o);
    else if (*o->next) {
        if (is(o, "CreditsNavigationButton")) book_credits(o->symbol);
        play(is(o, "LobbyNavigationButton") ? SND_CONFIRM : SND_OPTIONB);
        if (!strcmp(o->next, "keyboard_screen")) s_codes = true;
        go(o->next);
    } else if (strncmp(s_name, "unlocks", 7)) popup("That part of the menu is not in the port yet.", ASK_NOTHING);
}

static void change_value(int by)
{
    GuItem *o = s_focus;
    if (!o || o->state != FLIP_SHOWN) return;
    if (is(o, "BarSelection")) {
        int *v = bar_value(o), was = *v;
        *v = *v + by < 0 ? 0 : *v + by > 40 ? 40 : *v + by;
        use_volumes();
        if (*v != was) play(SND_OPTION);
    } else if (is(o, "OptionsToggle")) {
        bool *on;
        toggle_text(o, &on);
        if (on) { *on = !*on; play(SND_SWITCH); }
    }
}

static void screen_input(unsigned in)
{
    bool start = !strcmp(s_name, "start_screen");
    if (start) {
        if (!(in & (IN_A | IN_START))) return;
        if (s_phase < 10) {                         // straight to the end of the lights
            s_phase = 10; s_phaseTime = 0;
            group("_On", false, 0); group("_On2", true, 1);
            GuItem *v = find("ScreenVeil");
            if (v) v->corner[2] = v->corner[3] = 0;
            ambient(true);
            return;
        }
        play(SND_OPTIONB);
        go("pre_main_menu");
        return;
    }
    if (s_launch.stage >= 0) return;
    if (s_row.mission) { row_input(in); return; }
    if (s_book) { if (!book_input(in)) back(); return; }
    if (!strcmp(s_name, "mission_select") && in & (IN_Y | IN_NEXT)) { play(SND_OPTIONB); go(in & IN_Y ? "blackbook_mission" : "unlocks_list"); return; }
    if (in & IN_Y && find("IPodButton")) { ipod_open(); return; }
    if (s_focus && (is(s_focus, "SaveGameList") || is(s_focus, "LoadGameList"))) {
        int by = in & IN_UP ? -1 : in & IN_DOWN ? 1 : 0;
        if (by && s_slot + by >= 0 && s_slot + by < slots()) { s_slot += by; play(SND_CLICK); }
        if (in & IN_X && slot_game(s_slot) >= 0 && slot_game(s_slot) < gu_saveCount) { popup(string("IDS_SHELL_CONFIRM_DELETE"), ASK_DELETE); return; }
        if (by) return;
    }
    unsigned way = in & IN_UP ? IN_UP : in & IN_DOWN ? IN_DOWN : in & IN_LEFT ? IN_LEFT : in & IN_RIGHT ? IN_RIGHT : 0;
    if (way && s_focus) {
        if (is(s_focus, "BarSelection") || is(s_focus, "OptionsToggle")) {
            if (way & (IN_LEFT | IN_RIGHT)) { change_value(way == IN_LEFT ? -1 : 1); return; }
        }
        bool sign = is(s_focus, "LobbyNavigationButton");
        if (move_focus(way) && !sign) play(is_choice(s_focus) ? SND_SCROLL : is(s_focus, "MagazineStandNavigationButton") ? SND_PAGE : SND_CLICK);
    }
    if (in & (IN_A | IN_START)) accept();
    else if (in & IN_B) back();
}

static void update_screen(void)
{
    s_screenTime += s_dt;
    if ((s_trane.time += s_dt) > 10) { s_trane.time = 0; s_trane.from = s_trane.to; s_trane.to += 1 + rand() % 2; }
    float was = s_screenTime - s_dt;
    update_item(s_root);
    if (s_book && !book_update(s_dt) && !*s_goTo && !s_popup.item) back();     // the credits are over
    update_launch();
    if (!strcmp(s_name, "start_screen")) update_start_screen();
    if (was < 2.5f && s_screenTime >= 2.5f && find("Train")) start_flicker();
    update_flicker();
    // The yellow bars lie behind the chosen line
    bool sub = s_focus && is(s_focus, "MainMenuSubSelection"), stats = s_sub && named(s_sub, "StatisticsSubMenu");
    static const char *bar[3] = { "LeftYellowBar", "RightYellowBarA", "RightYellowBarB" };
    for (int i = 0; i < 3; i++) {
        GuItem *b = find(bar[i]);
        if (!b) continue;
        const GuItem *on = s_focus && is_choice(s_focus) ? s_focus : NULL;
        bool split = !strcmp(s_name, "main_menu");
        if (split && i == 0 && s_sub) on = s_subOwner;
        if (split && i && !sub && !stats) on = NULL;
        b->visible = on && on->state == FLIP_SHOWN && (on != s_focus || on->fade >= 3 * FLIP_STEP);
        if (on) { b->ox = on->x; b->oy = on->y; }
    }
    if (!strcmp(s_name, "pre_main_menu") && s_focus) {      // the view moves over to the news stand
        GuItem *all = find("ScreenContainer"), *label = find("PreviewText");
        bool there = named(s_focus, "Preview");
        if (all) {
            all->timer = clamp01(all->timer + (there ? s_dt : -s_dt) * 2);
            all->ox = 68 - 138 * sinf(all->timer * TWO_PI / 4);      // where the films before and after have it
        }
        if (label) label->color = there ? 0xf : 0x10;
    }
    GuItem *m = find("MissionName");
    if (m && s_focus && is(s_focus, "MagazineStandNavigationButton")) {
        m->text = string(s_focus->symbol);
        m->ox = -menu_text_width(m->font, m->text) / 2;
    }
    if ((m = find("ScrollingText")) && s_focus && is(s_focus, "SelectMissionNavigation")) {      // runs through its strip
        int stage = s_row.mission && !s_row.closing ? stage_of(row_mission(), s_row.at) : -1;
        m->text = string(stage >= 0 ? s_stages[stage].name : s_focus->symbol);
        float wide = menu_text_width(m->font, m->text) + 290;
        m->ox = 290 - fmodf(s_screenTime * 60, wide);
    }
}

static void draw_screen(void)
{
    float x = 0, y = 0;
    if (s_shake > 0) { x = cosf(25 * s_shakeTime) * 0.6f; y = cosf(30 * s_shakeTime) * 0.75f; }
    for (int i = 0; i < s_screen.items; i++) draw_item(s_screen.item[i], x, y);
    if (s_book) book_draw_over();
    s_fadeIn += s_dt;
    if (s_fadeIn < 0.25f) menu_draw_box(0, 0, 640, 480, (uint32_t)((1 - s_fadeIn * 4) * 255));
    if (s_launch.stage >= 0) menu_draw_box(0, 0, 640, 480, (uint32_t)(clamp01((s_launch.time - s_launch.length / 3) / (s_launch.length * 2 / 3)) * 255));
}

static void popup_input(unsigned in)
{
    if (s_popup.time < 0.25f) return;
    if (s_popup.ask && in & (IN_LEFT | IN_RIGHT)) { s_popup.yes = (in & IN_LEFT) != 0; play(SND_CLICK); }
    if (!(in & (IN_A | IN_B | IN_START))) return;
    bool yes = s_popup.ask && s_popup.yes && !(in & IN_B);
    Ask ask = s_popup.ask;
    s_popup.item = NULL;
    play(SND_SELECTB);
    if (!yes && ask == ASK_CONTINUE && !(in & IN_B)) { s_game = slot_game(s_slot); go("main_menu"); }
    if (!yes) return;
    if (ask == ASK_REPLACE) new_game(gu_saves_find(s_playerName));
    if (ask == ASK_DELETE) {
        int i = slot_game(s_slot);
        gu_saves_remove(i);
        gu_saves_keep();
        s_game = -1;
        if (s_slot && s_slot >= slots()) s_slot--;
    }
    if (ask == ASK_CONTINUE) {
        s_game = slot_game(s_slot);
        s_spot = gu_saves[s_game].spot;
        launch(gu_stages_find(s_stages, s_stageCount, gu_saves[s_game].map), 0.5f);
        strcpy(s_return, "main_menu");
    }
    if (ask == ASK_EXIT) go("pre_main_menu");
    if (ask == ASK_RESTORE) {             // the game's own options; the start-up screen's stay
        bool u = s_option.checkUpdates, i = s_option.skipIntro, e = s_option.screenEffects, f = s_option.showFps;
        default_options();
        s_option.checkUpdates = u; s_option.skipIntro = i; s_option.screenEffects = e; s_option.showFps = f;
        use_volumes();
    }
    if (ask == ASK_QUIT) s_quit = true;
}

// ---- the program ----

static bool load_all(const char **why)
{
    size_t size;
    void *file;
    *why = "Could not read pak\\res_m_rhapsody_shell.pak";
    if (!menu_files_open()) return false;
    *why = "Could not read gameinfo\\strings\\strings.str";
    if (!gu_file_load("gameinfo\\strings\\strings.str", &file, &size, 0)) return false;
    s_strings = gu_strings_parse(file, size);
    free(file);
    if (!s_strings) return false;
    *why = "Could not load the menu's fonts";
    if (!menu_load_fonts()) return false;
    const void *list = menu_file("gameinfo\\missionlist.txt", &size);
    if (list) s_stageCount = gu_stages_parse(list, size, s_stages, (int)(sizeof(s_stages) / sizeof(s_stages[0])));
    s_filmTexture = gu_gpu_video(640, 480);
    *why = "Could not read the menu screens";
    if (!parse_screen("popup_messages", &s_popups)) return false;
    for (int i = 0; i < s_popups.items; i++) {
        GuItem *o = s_popups.item[i];
        if (is(o, "IPodPopup")) {
            s_ipod.item = o;
            for (int k = 0; k < o->songs; k++) if (!o->song[k].bonus) o->song[s_ipod.count++] = o->song[k];
            s_allSongs = malloc(sizeof(GuScreenSong) * (size_t)(s_ipod.count ? s_ipod.count : 1));
            if (s_allSongs) { memcpy(s_allSongs, o->song, sizeof(GuScreenSong) * (size_t)s_ipod.count); s_allSongCount = s_ipod.count; }
        }
        if (is(o, "IPodPopup") || is(o, "DefaultPopup") || is(o, "ChoicePopup")) { reset_item(o); menu_load_pictures(o); }
    }
    menu_keep_pictures();
    return true;
}

// ---- the start-up screen: updates and the port's settings, before the game's films ----

enum { L_START, L_UPDATE, L_CHECK, L_INTRO, L_EFFECTS, L_FPS, L_SUBTITLES, L_VIBRATION, L_INVERT_V, L_INVERT_H, L_MUSIC, L_SOUND, L_VOICE, L_EXIT, L_COUNT };

static void launcher_line(int i, char *out, size_t size)
{
    static const char *ON[2] = { "Off", "On" };
    GuUpdateState st = gu_update_state();
    switch (i) {
    case L_START:     snprintf(out, size, "Start the game"); break;
    case L_UPDATE:
        if (st == GU_UPDATE_NEWER) snprintf(out, size, "Download version %s", gu_update_version());
        else if (st == GU_UPDATE_DONE) snprintf(out, size, "Exit, then start the port again to use it");
        else if (st == GU_UPDATE_CHECKING || st == GU_UPDATE_LOADING) snprintf(out, size, "Please wait...");
        else snprintf(out, size, "Check for updates now");
        break;
    case L_CHECK:     snprintf(out, size, "Check for updates at start: %s", ON[s_option.checkUpdates]); break;
    case L_INTRO:     snprintf(out, size, "Skip the intro films: %s", ON[s_option.skipIntro]); break;
    case L_EFFECTS:   snprintf(out, size, "Screen effects (glow, heat haze): %s", ON[s_option.screenEffects]); break;
    case L_FPS:       snprintf(out, size, "Show frame rate: %s", ON[s_option.showFps]); break;
    case L_SUBTITLES: snprintf(out, size, "Subtitles: %s", ON[s_option.subtitles]); break;
    case L_VIBRATION: snprintf(out, size, "Vibration: %s", ON[s_option.vibration]); break;
    case L_INVERT_V:  snprintf(out, size, "Invert camera up/down: %s", ON[s_option.invertVertical]); break;
    case L_INVERT_H:  snprintf(out, size, "Invert camera left/right: %s", ON[s_option.invertHorizontal]); break;
    case L_MUSIC:     snprintf(out, size, "Music volume: %d", s_option.music * 10 / 4); break;
    case L_SOUND:     snprintf(out, size, "Sound effects volume: %d", s_option.effects * 10 / 4); break;
    case L_VOICE:     snprintf(out, size, "Voice volume: %d", s_option.voice * 10 / 4); break;
    default:          snprintf(out, size, "Exit"); break;
    }
}

static void launcher_status(char *out, size_t size)
{
    switch (gu_update_state()) {
    case GU_UPDATE_IDLE:     snprintf(out, size, "Updates not checked. Choose \"Check for updates now\"."); break;
    case GU_UPDATE_CHECKING: snprintf(out, size, "Checking GitHub for a newer version..."); break;
    case GU_UPDATE_OFFLINE:  snprintf(out, size, "Not connected to the internet: updates not checked."); break;
    case GU_UPDATE_LATEST:   snprintf(out, size, "This is the newest version (%s on GitHub).", gu_update_version()); break;
    case GU_UPDATE_NEWER:    snprintf(out, size, "Version %s is out. Choose \"Download\" to get it.", gu_update_version()); break;
    case GU_UPDATE_LOADING:  snprintf(out, size, "Downloading version %s: %d%%", gu_update_version(), (int)(gu_update_progress() * 100)); break;
    case GU_UPDATE_DONE:     snprintf(out, size, "Version %s is downloaded. Start the port again to use it.", gu_update_version()); break;
    default:                 snprintf(out, size, "Update failed: %s", gu_update_error()); break;
    }
}

static void launcher_change(int i, int way)          // way: -1 left, 1 right or A
{
    bool *flag = i == L_CHECK ? &s_option.checkUpdates : i == L_INTRO ? &s_option.skipIntro : i == L_EFFECTS ? &s_option.screenEffects :
                 i == L_FPS ? &s_option.showFps : i == L_SUBTITLES ? &s_option.subtitles : i == L_VIBRATION ? &s_option.vibration :
                 i == L_INVERT_V ? &s_option.invertVertical : i == L_INVERT_H ? &s_option.invertHorizontal : NULL;
    int *level = i == L_MUSIC ? &s_option.music : i == L_SOUND ? &s_option.effects : i == L_VOICE ? &s_option.voice : NULL;
    if (flag) { *flag = !*flag; play(SND_CLICK); }
    else if (level) {
        int was = *level;
        *level = *level + way * 4 < 0 ? 0 : *level + way * 4 > 40 ? 40 : *level + way * 4;
        if (*level != was) { use_volumes(); play(SND_CLICK); }
    }
}

// Returns false when he chose to exit
static bool launcher(void)
{
    int at = L_START;
    bool told = false;
    if (s_option.checkUpdates) gu_update_check();
    u64 last = armGetSystemTick();
    while (appletMainLoop()) {
        u64 now = armGetSystemTick();
        s_dt = armTicksToNs(now - last) / 1e9f;
        last = now;
        if (s_dt > 0.1f) s_dt = 0.1f;
        s_time += s_dt;
        unsigned in = read_input();
        gu_sound_update(s_dt);
        GuUpdateState st = gu_update_state();
        if (st == GU_UPDATE_NEWER && !told) { at = L_UPDATE; told = true; }      // a new version: the cursor goes to it
        if (in & IN_UP) { at = (at + L_COUNT - 1) % L_COUNT; play(SND_CLICK); }
        if (in & IN_DOWN) { at = (at + 1) % L_COUNT; play(SND_CLICK); }
        if (in & (IN_LEFT | IN_RIGHT)) launcher_change(at, in & IN_LEFT ? -1 : 1);
        if (in & IN_A) {
            if (at == L_START) { play(SND_OPTIONB); keep_settings(); return true; }
            if (at == L_EXIT) { keep_settings(); return false; }
            if (at == L_UPDATE) {
                if (st == GU_UPDATE_NEWER) { play(SND_OPTIONB); gu_update_download(); }
                else if (st == GU_UPDATE_DONE) { keep_settings(); return false; }
                else if (st != GU_UPDATE_CHECKING && st != GU_UPDATE_LOADING) { play(SND_OPTIONB); gu_update_check(); }
                else play(SND_WRONG);
            } else launcher_change(at, 1);
        }
        if (in & IN_START && st != GU_UPDATE_LOADING) { play(SND_OPTIONB); keep_settings(); return true; }

        char line[160];
        gu_gpu_begin(0.05f, 0.05f, 0.06f);
        menu_draw_box(-107, 0, 854, 64, 0x202024ff);
        menu_draw_text(5, 20, 22, "GETTING UP for Nintendo Switch", 0xf4f3f0ff, 1.1f, 1.1f, 0);
#ifdef GU_UNLOCKED
        snprintf(line, sizeof(line), "Version %s, test build: everything unlocked", gu_update_current());
#else
        snprintf(line, sizeof(line), "Version %s", gu_update_current());
#endif
        menu_draw_text(5, 22, 46, line, 0x909090ff, 0.75f, 0.75f, 0);
        launcher_status(line, sizeof(line));
        uint32_t colour = st == GU_UPDATE_FAILED ? 0xff7060ff : st == GU_UPDATE_NEWER || st == GU_UPDATE_DONE ? 0x80e070ff : 0xc0c0c0ff;
        menu_draw_text(5, 20, 86, line, colour, 0.8f, 0.8f, 0);
        if (st == GU_UPDATE_LOADING) {
            menu_draw_box(20, 96, 600, 6, 0x303034ff);
            menu_draw_box(20, 96, 600 * gu_update_progress(), 6, 0x80e070ff);
        }
        for (int i = 0; i < L_COUNT; i++) {
            float y = 126 + i * 21.5f + (i > L_UPDATE ? 8 : 0) + (i == L_EXIT ? 8 : 0);
            if (i == at) menu_draw_box(14, y - 3, 612, 21, 0x3a3a44ff);
            launcher_line(i, line, sizeof(line));
            bool dim = i == L_UPDATE && (st == GU_UPDATE_CHECKING || st == GU_UPDATE_LOADING);
            menu_draw_text(5, 26, y, line, i == at ? 0xffd040ff : dim ? 0x707070ff : 0xe0e0e0ff, 0.82f, 0.82f, 0);
        }
        menu_draw_text(5, 20, 452, "Up/Down: choose   Left/Right or A: change   +: start the game", 0x808080ff, 0.7f, 0.7f, 0);
        menu_draw_bars();
        gu_gpu_end();
    }
    return false;
}

int main(int argc, char **argv)
{
    (void)argc; (void)argv;
    if (!viewer_start("Menu")) return 0;
    const char *why = NULL;
    bool ok = load_all(&why), sound = false;
    if (ok) {
        srand((unsigned)(armGetSystemTick() ^ (armGetSystemTick() >> 20)));
        default_options();
        load_settings();
        gu_saves_load();
        sound = gu_sound_init();
        if (sound) { load_sounds(); use_volumes(); gu_audio_out_start(); }
        bool start = true;
#ifdef GU_HOST
        start = !getenv("GU_START") || !strcmp(getenv("GU_START"), "launcher");
#endif
        if (start && !launcher()) s_quit = true;
        if (!s_option.skipIntro) {
            queue_film("Legal", false);
            queue_film("GrafDis", false);
            queue_film("atari", true);
            queue_film("EckoLogo", true);
            queue_film("Collectv", true);
        }
        strcpy(s_goTo, "start_screen");
#ifdef GU_HOST
        if (getenv("GU_START") && strcmp(getenv("GU_START"), "launcher")) { s_queued = 0; strcpy(s_goTo, getenv("GU_START")); }     // PC check: begin anywhere
        if (getenv("GU_STAGE")) { s_play = gu_stages_find(s_stages, s_stageCount, getenv("GU_STAGE")); strcpy(s_return, "main_menu"); }
#endif
    }
    u64 last = armGetSystemTick();
    while (appletMainLoop() && !s_quit) {
        u64 now = armGetSystemTick();
        s_dt = armTicksToNs(now - last) / 1e9f;
        last = now;
        if (s_dt > 0.1f) s_dt = 0.1f;
        s_time += s_dt;
        unsigned in = read_input();
        if (!ok) {
            if (in & IN_START) break;
            gu_gpu_begin(0, 0, 0);
            viewer_text(60, 320, 0xffffff, why);
            viewer_text(60, 360, 0xffffff, "+ = exit");
            gu_gpu_end();
            continue;
        }
        gu_sound_update(s_dt);

        const uint8_t *picture = NULL;
        if (s_film) {
            picture = gu_film_update(s_film, s_dt);
            if (gu_film_done(s_film) || (s_filmSkip && in & (IN_A | IN_B | IN_START))) {
                gu_film_close(s_film);
                s_film = NULL;
                picture = NULL;
            }
            in = 0;
        }
        if (!s_film && s_launch.stage < 0 && (s_queued || *s_goTo || s_play >= 0)) {
            if (!next_film()) {
                if (s_play >= 0) play_stage();
                else {
                    if (*s_goTo) open_screen(s_goTo);
                    *s_goTo = 0;
                }
                s_fadeIn = 0;
                last = armGetSystemTick();          // loading is not part of the animation
            }
            if (!s_film) hush(false);
            in = 0;
        }
        if (!s_film && s_root) {
            if (s_popup.item) { s_popup.time += s_dt; popup_input(in); }
            else if (s_ipod.state) ipod_input(in);
            else if (in) screen_input(in);
            update_screen();
        }

        gu_gpu_begin(0, 0, 0);
        if (picture) {
            int w, h;
            gu_film_size(s_film, &w, &h);
            gu_gpu_video_picture(s_filmTexture, picture, w, h);
            s_filmShown = true;
        }
        if (s_film) {
            if (s_filmShown) { menu_draw_film(s_filmTexture, s_filmU, s_filmV, 1); draw_subtitle(); }
        } else if (s_root) {
            draw_screen();
            if (s_popup.item) draw_popup();
            else if (s_ipod.state) ipod_draw();
            menu_draw_bars();
        }
        gu_gpu_end();
    }
    if (s_film) gu_film_close(s_film);
    gu_update_stop();
    if (ok) keep_settings();
    book_close();
    if (sound) {
        gu_audio_out_stop();
        for (int i = 0; i < SOUNDS; i++) gu_sample_free(s_sample[i]);
        gu_sound_exit();
    }
    gu_screen_free(&s_screen);
    gu_screen_free(&s_popups);
    gu_strings_free(s_strings);
    menu_files_close();
    viewer_stop();
    return 0;
}
