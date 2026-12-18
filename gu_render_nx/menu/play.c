// Plays a level. See play.h.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <math.h>
#include "follow.h"
#include "gu_sound.h"
#include "gu_logic.h"
#include "gu_people.h"
#include "gu_graffiti.h"
#include "gu_scene.h"
#include "level_sound.h"
#include "menu_draw.h"
#include "play.h"
#include "gu_screenfx.h"
#include "gu_haze.h"

#define MAX_PICTURES 4
#define SOUND_DELAY  0.05f      // what is mixed now is heard this much later

static GuWorld        s_world;
static GuPlayer       s_me;
static FollowCamera   s_camera;
static const GuStage *s_stage;
static GuPlayOptions *s_options;
static struct { char name[80]; int gpu, width, height; } s_picture[MAX_PICTURES];      // that cutscenes show
static int            s_pictures;

// The cutscene that is running. One without a camera only writes over the picture while the level is played
static struct { int at; float time, frame; GuVoice sound; float waited; bool camera; } s_show;
static int   s_next;            // of the ones the level begins with
static int   s_spot;            // 0 = the start, then the checkpoints
static bool  s_begun;           // the level's own logic runs. It waits for the cutscenes the level begins with
static struct { int at, thing; bool last; } s_film[8];         // cutscenes the level wants to show
static int   s_films;
static struct { int thing; bool last; } s_asked;                // who asked for the one that is running. -1 = nobody
static struct { char text[400]; float left, shown; } s_tip;
static bool  s_over;            // he has reached the end of the level
static float s_dying, s_hurt, s_shake, s_shakeSize;             // seconds left. s_dying: until he is back
static struct { char text[300]; float left, shown; } s_task;     // what he is to do next
static float s_saved;            // seconds for which it still says so
static float s_fade, s_shown;   // black that goes away, and how long he has been playing

// ---- the loading picture ----

static void draw_loading(int left, int right)
{
    const float y = 112 * 14 / 15.0f, h = 256 * 14 / 15.0f;
    gu_gpu_begin(0, 0, 0);
    if (left && right) {
        menu_draw_picture(left, 0, y, 320, h, 0, 0, 0xffffffff, false);
        menu_draw_picture(right, 319.5f, y, 320.5f, h, 0, 0, 0xffffffff, false);
    }
    const char *name = s_options->string(s_stage->name);
    menu_draw_text(6, 320 - menu_text_width(6, name) / 2, 375, name, 0xf4f3f0ff, 1, 1, 0);
    menu_draw_text(5, 320 - menu_text_width(5, "LOADING") / 2, 415, "LOADING", 0xa0a0a0ff, 1, 1, 0);
    gu_gpu_end();
}

static int load_picture(const GuPakRecord *records, int count, const char *name, int *width, int *height)
{
    const GuPakRecord *r = gu_pak_find(records, count, name);
    GuTexture t;
    if (!r || !gu_texture_parse(r->data, r->size, &t)) return 0;
    if (width) { *width = (int)t.width; *height = (int)t.height; }
    return gu_gpu_texture(&t);
}

// While the level's files are in memory: what only they have
static void take_files(const GuPakRecord *records, int count)
{
    static const char *const FONTS[2] = { "font_opcredits_gb01", "font_opcredits_gl01" };
    char path[120];
    int half[2];
    for (int i = 0; i < 2; i++) {
        snprintf(path, sizeof(path), "interfc\\loadingscreensfinal\\%s%c.stx", s_stage->loading, 'a' + i);
        half[i] = load_picture(records, count, path, NULL, NULL);
    }
    if (half[0] && half[1]) draw_loading(half[0], half[1]);
    for (int i = 0; i < 2; i++) {
        snprintf(path, sizeof(path), "interfc\\fonts\\%s.txt", FONTS[i]);
        const GuPakRecord *r = gu_pak_find(records, count, path);
        snprintf(path, sizeof(path), "interfc\\fonts\\%s.stx", FONTS[i]);
        if (r) menu_set_font(15 + i, r->data, r->size, load_picture(records, count, path, NULL, NULL));
    }
    for (int i = 0; i < count; i++) {
        const char *end = strrchr(records[i].name, '.');
        if (end && !strcasecmp(end, ".ddb") && records[i].size) level_sound_talk(records[i].name, records[i].data, records[i].size);
    }
    for (int i = 0; i < s_world.cutsceneCount; i++) {
        const GuCutscene *c = &s_world.cutscenes[i].film;
        for (int k = 0; k < c->eventCount && s_pictures < MAX_PICTURES; k++) {
            if (c->events[k].kind != GU_CUT_PICTURE) continue;
            snprintf(path, sizeof(path), "%s.stx", c->events[k].name);
            strcpy(s_picture[s_pictures].name, c->events[k].name);
            s_picture[s_pictures].gpu = load_picture(records, count, path, &s_picture[s_pictures].width, &s_picture[s_pictures].height);
            if (s_picture[s_pictures].gpu) s_pictures++;
        }
    }
}

// ---- cutscenes ----

static void stop_show(void)
{
    if (s_show.sound) gu_sound_stop(s_show.sound, 0.3f);
    level_sound_film(NULL);
    memset(&s_show, 0, sizeof(s_show));
    s_show.at = s_world.showing = -1;
}

static void start_show(int i)
{
    GuSoundParams p;
    char name[32];
    stop_show();
    if (i < 0) return;
    GuCutCamera c;
    s_show.at = i;
    s_show.camera = gu_cutscene_camera(&s_world.cutscenes[i].film, 0, &c);
    if (s_show.camera) s_world.showing = i;
    snprintf(name, sizeof(name), "%s", s_world.cutscenes[i].film.name);
    for (char *q = name; *q; q++) if (*q >= 'a' && *q <= 'z') *q -= 32;
    gu_sound_default_params(&p);
    p.volume = 100;
    s_show.sound = gu_music_play(name, NULL, &p);
    level_sound_film(name);
}

static bool step_show(float dt)         // false when it is over
{
    if (s_show.at < 0) return false;
    gu_screenfx_step(dt);                   // the weather goes on in cutscenes too
    if (s_show.sound && gu_sound_playing(s_show.sound)) {
        float heard = gu_music_time(s_show.sound);
        if (heard > 0) {                // the picture follows the sound. Small differences are evened out over a few frames
            float off = heard - SOUND_DELAY - s_show.time - dt;
            s_show.time += dt + (fabsf(off) > 0.15f ? off : off * 0.1f);
            if (s_show.time < 0) s_show.time = 0;
        } else if ((s_show.waited += dt) > 1.5f) s_show.time += dt;      // the card is slow: go on without it
    } else s_show.time += dt;
    s_show.frame = s_world.showTime = s_show.time * GU_CUTSCENE_FPS;
    return s_show.frame < s_world.cutscenes[s_show.at].film.frames;
}

static uint32_t faded(uint32_t argb, float a)
{
    uint32_t alpha = (uint32_t)((argb >> 24) * (a < 0 ? 0 : a > 1 ? 1 : a) + 0.5f);
    return argb << 8 | alpha;
}

static void draw_show(void)             // what is written over it
{
    if (s_show.at < 0) return;
    const GuCutscene *c = &s_world.cutscenes[s_show.at].film;
    float black = 0;
    for (int i = 0; i < c->eventCount; i++) {
        const GuCutEvent *e = &c->events[i];
        float t = (s_show.frame - e->frame) / GU_CUTSCENE_FPS;
        if (e->kind != GU_CUT_OVERLAY || t < 0 || !e->on) continue;
        if (!strcasecmp(e->name, "Title_black")) black = 1;
        if (!strcasecmp(e->name, "Title_fadeoff")) black = 1 - t;
    }
    if (black > 0) menu_draw_box(-107, 0, 854, 480, (uint32_t)(black * 255));
    for (int i = 0; i < c->eventCount; i++) {
        const GuCutEvent *e = &c->events[i];
        float t = (s_show.frame - e->frame) / GU_CUTSCENE_FPS, a = 1;
        if ((e->kind != GU_CUT_TEXT && e->kind != GU_CUT_PICTURE) || t < 0 || t >= e->seconds) continue;
        if (t < e->fadeIn) a = t / e->fadeIn;
        if (e->seconds - t < e->fadeOut) a = (e->seconds - t) / e->fadeOut;
        if (e->kind == GU_CUT_TEXT) {
            const char *s = s_options->string(e->name);
            menu_draw_text(e->font, e->x - menu_text_width(e->font, s) / 2, e->y, s, faded(e->color, a), 1, 1, 0);
        } else for (int k = 0; k < s_pictures; k++)
            if (!strcmp(s_picture[k].name, e->name)) {
                menu_draw_picture(s_picture[k].gpu, e->x, e->y, (float)s_picture[k].width, (float)s_picture[k].height, 0, 0, faded(e->color, a), false);
                break;
            }
    }
}

static int opening(int i)               // the cutscenes the level begins with, one after the other. -1 = no more
{
    if (i < s_world.level->filmCount) return gu_world_find_cutscene(&s_world, s_world.level->films[i]);
    if (!s_world.level->filmCount && s_stage->onlyFilm && i < s_world.cutsceneCount) return i;
    return -1;
}

// The level is told how a cutscene it asked for ended, and gets its next one
static void answer_film(GuFilmEnd how)
{
    if (s_asked.thing >= 0 && s_asked.last) gu_logic_film(s_world.level->logic, s_asked.thing, how);
    if (how != GU_FILM_RUNS) s_asked.thing = -1;
}

static bool more_openings(void) { return s_next < (s_world.level->filmCount ? s_world.level->filmCount : s_stage->onlyFilm ? s_world.cutsceneCount : 0); }

static void next_opening(void)          // starts the next one that is there, or none
{
    stop_show();
    while (more_openings() && s_show.at < 0) start_show(opening(s_next++));
    while (s_films && s_show.at < 0) {
        int at = s_film[0].at;
        s_asked.thing = s_film[0].thing;
        s_asked.last = s_film[0].last;
        memmove(s_film, s_film + 1, (size_t)--s_films * sizeof(s_film[0]));
        start_show(at);
        if (s_show.at < 0) answer_film(GU_FILM_OVER);           // not there: as if it had been shown
        else if (!s_show.camera) answer_film(GU_FILM_RUNS);
    }
}

// ---- the list that + opens ----

typedef enum { DO_RESUME, DO_RESTART, DO_CHECKPOINT, DO_FILMS, DO_BUTTONS, DO_SAVE, DO_NEXT, DO_MENU, DO_FILM } Choice;
static struct { bool open, films; int at; } s_pause;
typedef struct { Choice what; int film; char text[80]; } Line;

static int pause_lines(const GuStage *next, Line *l)
{
    int n = 0;
    if (s_pause.films) {
        for (int i = 0; i < s_world.cutsceneCount && n < 8; i++) {
            const GuCutscene *c = &s_world.cutscenes[i].film;
            if (!c->rotations) continue;
            l[n] = (Line){ DO_FILM, i, "" };
            snprintf(l[n].text, sizeof(l[n].text), "Cutscene %d   %d:%02d", n + 1, c->frames / 3600, c->frames / 60 % 60);
            n++;
        }
        return n;
    }
    l[n++] = (Line){ DO_RESUME, 0, "Resume" };
    l[n++] = (Line){ DO_RESTART, 0, "Restart level" };
    if (s_world.level->checkpointCount) {
        l[n] = (Line){ DO_CHECKPOINT, 0, "" };
        snprintf(l[n].text, sizeof(l[n].text), "Next checkpoint   %d of %d", s_spot, s_world.level->checkpointCount);
        n++;
    }
    bool films = false;
    for (int i = 0; i < s_world.cutsceneCount; i++) films |= s_world.cutscenes[i].film.rotations > 0;
    if (films) l[n++] = (Line){ DO_FILMS, 0, "Cutscenes of this level" };
    l[n] = (Line){ DO_BUTTONS, 0, "" };
    snprintf(l[n].text, sizeof(l[n].text), "Buttons: same %s as Xbox", s_options->samePlaces ? "places" : "letters");
    n++;
    if (s_options->keep) l[n++] = (Line){ DO_SAVE, 0, "Save game" };
#ifdef GU_UNLOCKED
    if (next) l[n++] = (Line){ DO_NEXT, 0, "Next level" };         // test build only
#endif
    l[n++] = (Line){ DO_MENU, 0, "Main menu" };
    return n;
}

static void draw_pause(const GuStage *next)
{
    Line l[10];
    int n = pause_lines(next, l);
    menu_draw_box(-107, 0, 854, 480, 0x000000b0);
    menu_draw_text(6, 60, 60, s_options->string(s_stage->name), 0xf4f3f0ff, 1, 1, 0);
    for (int i = 0; i < n; i++) {
        if (i == s_pause.at) menu_draw_box(56, 129 + i * 28.0f, 300, 24, 0xf6b76040);
        menu_draw_text(5, 66, 134 + i * 28.0f, l[i].text, i == s_pause.at ? 0xf6b760ff : 0xc0c0c0ff, 1, 1, 0);
    }
    static const char *const HELP[] = {
        "Left stick   walk, climb", "Right stick   look around", "\\{COMMAND_JUMP}   jump, climb onto, jump away", "\\{COMMAND_USE}   use, take; hold to push; let go", "Run and \\{COMMAND_USE}   roll",
        "\\{COMMAND_PUNCH}   punch      \\{COMMAND_KICK}   kick", "Three in a row, the last one held: harder", "\\{COMMAND_JUMP} + \\{COMMAND_PUNCH}   grab; from behind: knock out", "Weapon: \\{COMMAND_PUNCH}, \\{COMMAND_KICK} hit; hold \\{COMMAND_KICK} to throw", "\\{COMMAND_STALK}   sneak, block, duck", "Hold \\{COMMAND_RELOAD}   graffiti. \\{COMMAND_PUNCH} paints, D-pad chooses", "\\{COMMAND_BLOCK}   intuition; hold to look through his eyes", "Hold \\{COMMAND_INVENTORY}   inventory: left, right" };
    for (int i = 0; i < 13 && !s_pause.films; i++) {
        char line[100];
        if (follow_words(HELP[i], line, sizeof(line))) menu_draw_text(5, 385, 128 + i * 22.0f, line, 0x909090ff, 0.78f, 1, 0);
    }
    menu_draw_text(5, 66, 420, s_pause.films ? "A   watch      B   back" : "A   select      B   resume", 0x909090ff, 1, 1, 0);
}

// ---- the level ----

static float stick(int v) { return abs(v) > 3000 ? v / 32767.0f : 0; }

static void go_to_spot(int spot)        // everything in the level is as it was at the beginning
{
    stop_show();
    s_films = 0;
    s_asked.thing = -1;
    s_begun = s_over = false;
    s_dying = s_hurt = s_shake = 0;
    gu_screenfx_set("Global-Death_Off");                       // every kind that dying set
    s_tip.left = s_task.left = 0;
    level_sound_silence();
    gu_logic_start(s_world.level->logic, -1, NULL, 0);          // doors closed again, before he is put anywhere
    s_spot = spot;
    s_shown = 0;
    s_fade = 1;
    if (!follow_start(&s_world, spot, &s_camera, &s_me) && spot) follow_start(&s_world, s_spot = 0, &s_camera, &s_me);
}

static void keep(bool asked) { if (s_options->keep && s_options->keep(s_spot, asked)) s_saved = 2; }

static void begin(void)
{
    s_begun = true;
    keep(false);
    s_world.level->logic->had = s_options->had;
    gu_logic_start(s_world.level->logic, s_spot, s_world.level->films, s_world.level->filmCount);
}

static void die(void)
{
    if (s_dying <= 0) {
        s_dying = 1.6f;
        static const char *const DOWN[] = { "Global-Death_Bloom", "Global-Death_Fog", "Global-Death", "Global-Death_Blur" };     // as the game: washed out, grainy, blurred
        for (int i = 0; i < 4; i++) gu_screenfx_set(DOWN[i]);
    }
}

static void answer_level(void)          // does what the level asks for
{
    GuLogic *g = s_world.level->logic;
    GuDo d;
    float m[12];
    while (!s_over && gu_logic_next(g, &d)) switch (d.kind) {
    case GU_DO_SOUND: case GU_DO_SOUND_STOP: case GU_DO_NOISE: case GU_DO_SAY: level_sound_do(&d); break;
    case GU_DO_OBJECTIVE:
        if (!follow_words(s_options->string(d.text), s_task.text, sizeof(s_task.text))) break;
        s_task.left = d.seconds;
        s_task.shown = 0;
        break;
    case GU_DO_UNLOCK:
        if (s_options->unlock) s_options->unlock(d.text);
        if (!strncmp(d.text, "Legend_", 7)) follow_words(s_options->string("IDS_LEGEND_UNLOCKED"), s_tip.text, sizeof(s_tip.text));
        else snprintf(s_tip.text, sizeof(s_tip.text), "%s", !strncmp(d.text, "IPod_Song_", 10) ? "A new song for the iPod" : "A secret for the black book");
        s_tip.left = 3;
        s_tip.shown = 0;
        break;
    case GU_DO_TIP:
        if (!follow_words(s_options->string(d.text), s_tip.text, sizeof(s_tip.text))) break;
        s_tip.left = d.seconds < 3 ? 3 : d.seconds;
        s_tip.shown = 0;
        break;
    case GU_DO_FILM:
        if (s_films == (int)(sizeof(s_film) / sizeof(s_film[0]))) { if (d.amount > 0) gu_logic_film(g, d.thing, GU_FILM_OVER); break; }
        s_film[s_films].at = gu_world_find_cutscene(&s_world, d.text);
        s_film[s_films].thing = d.thing;
        s_film[s_films++].last = d.amount > 0;
        break;
    case GU_DO_MOVED:
        gu_logic_place(g, d.thing, m);
        follow_put(&s_world, m, &s_camera, &s_me);
        if (!gu_scene_runs(g)) s_fade = 1;
        break;
    case GU_DO_CHECKPOINT: s_spot = d.thing; keep(false); break;
    case GU_DO_HURT: s_hurt = 0.6f; break;
    case GU_DO_DIED: s_hurt = 0.6f; die(); break;
    case GU_DO_NEXT: s_over = true; break;
    case GU_DO_SHAKE: s_shake = d.seconds; s_shakeSize = d.amount; break;
    case GU_DO_SCREENFX: gu_screenfx_set(d.text); break;
    default: break;
    }
    if (s_films && (s_show.at < 0 || !s_show.camera)) {         // one that only writes over the picture gives way
        if (s_show.at >= 0) answer_film(GU_FILM_OVER);
        next_opening();
        if (s_show.camera) s_fade = 1;
    }
}

static void step_level(u64 down, u64 held, float dt)
{
    HidAnalogStickState l = padGetStickPos(&g_pad, 0), r = padGetStickPos(&g_pad, 1);
    float x = stick(l.x), y = stick(l.y);
    GuLogic *g = s_world.level->logic;
    GuControl in;
    GuUse use;
    GuPlace w = follow_place(&s_world);
    s_camera.turn -= dt * 2.2f * stick(r.x) * (s_options->invertHorizontal ? -1 : 1);
    s_camera.tilt -= dt * 1.6f * stick(r.y) * (s_options->invertVertical ? -1 : 1);
    s_camera.idle = stick(r.x) || stick(r.y) ? 0 : s_camera.idle + dt;
    if (s_camera.tilt > 1.2f) s_camera.tilt = 1.2f;
    if (s_camera.tilt < -1.2f) s_camera.tilt = -1.2f;
    follow_buttons(s_options->samePlaces);
    follow_read(&s_camera, down, held, x, y, &in, &use);
    if (gu_scene_runs(g)) s_camera.idle = 2;
    if (s_dying > 0) { in = (GuControl){ 0 }; use = (GuUse){ 0 }; }
    if (use.use && !g->prompt && s_me.doing == GU_ON_FOOT && !x && !y) s_camera.back = 0.6f;
    gu_logic_step(s_world.level->logic, &s_me, &use, dt);
    gu_logic_control(g, &s_me, &in);
    gu_player_step(&s_me, &w, &in, dt);
    if (!follow_paint(&s_world, &s_camera, dt)) follow_step(&s_world, &s_camera, &s_me, g->senses > 0.35f, x, dt);
    if (s_me.body.pos[1] < s_world.level->collide->lowest - 400.0f) die();       // fell out of the level
    answer_level();
    s_tip.left -= dt;
    s_tip.shown += dt;
    s_task.left -= dt;
    s_task.shown += dt;
    s_hurt -= dt;
    s_shake -= dt;
    gu_screenfx_step(dt);
    if (s_dying > 0 && (s_dying -= dt) <= 0) go_to_spot(s_spot);
}

static void draw_level(float dt)
{
    float toScreen[16], toView[16], matrix[12], farthest = s_world.level->farClip < 20000.0f ? 20000.0f : s_world.level->farClip;
    GuLevelFog fog;
    gu_screenfx_fog(&s_world.fog, &fog);
    const GuLevelFog *f = &fog;
    GuWorldStats n;
    GuCutCamera c;
    if (f->on) gu_gpu_begin(f->color[0] * f->amount, f->color[1] * f->amount, f->color[2] * f->amount);
    else gu_gpu_begin(0, 0, 0);
    gu_world_movie(&s_world, dt);
    gu_world_particles(&s_world, dt);
    if (s_show.at >= 0 && s_show.camera) {
        if (gu_cutscene_camera(&s_world.cutscenes[s_show.at].film, s_show.frame, &c)) {
            viewer_look(toScreen, toView, c.eye, c.right, c.up, c.ahead, 0, c.wide, 4.0f, farthest);
            gu_world_draw(&s_world, toScreen, toView, c.eye, NULL, &n);
            if (s_options->screenEffects) gu_screenfx_draw();
        }
        return;
    }
    GuPlace w = follow_place(&s_world);
    bool seen = s_world.hasTrane && s_camera.away > 30;
    if (seen) gu_player_pose(&s_me, &w, dt, matrix);
    GuWorldPerson trane = { matrix, s_me.pose.shown };
    float eye[3];
    memcpy(eye, s_camera.eye, sizeof(eye));
    if (s_shake > 0) for (int k = 0; k < 2; k++) eye[k] += s_shakeSize * sinf(s_shake * (61 + 23 * k)) * (s_shake < 0.5f ? s_shake * 2 : 1);
    bool scene = follow_scene(&s_world, toScreen, toView, eye, farthest);
    if (scene && !seen && s_world.hasTrane) gu_player_pose(&s_me, &w, dt, matrix);
    if (!scene) viewer_orbit(toScreen, toView, eye, s_camera.turn, s_camera.tilt, 0, 4.0f, farthest);
    gu_world_draw(&s_world, toScreen, toView, eye, seen || (scene && s_world.hasTrane) ? &trane : NULL, &n);
    if (s_options->screenEffects) gu_screenfx_draw();
    if (seen) follow_spot(&s_world, &s_me, toScreen);
    if (!scene) follow_sense(&s_world, &s_camera, toScreen);
}

static void draw_lines(float bottom, const char *text, uint32_t rgb, float a)     // in the middle, ending above bottom
{
    float width, high = 18.0f * menu_draw_wrapped(5, 320, 0, text, 0, 480, 18, 1, &width);
    menu_draw_box(320 - width / 2 - 10, bottom - high - 6, width + 20, high + 10, (uint32_t)(a * 144));
    menu_draw_wrapped(5, 320, bottom - high, text, rgb | (uint32_t)(a * 255), 480, 18, 1, NULL);
}

static void draw_fight(const GuLogic *g)        // how well the one he faces is
{
    const GuPeople *w = g->people;
    if (w->foe < 0 || s_dying > 0) return;
    const GuPerson *a = &w->all[w->foe];
    if (a->foe == GU_NOBODY || a->health <= 0) return;
    float full = gu_people_health(a);
    menu_draw_box(496, 24, 124, 10, 0x000000a0);
    menu_draw_box(498, 26, 120 * a->health / full, 6, w->guarding ? 0xf6b760ff : 0xd03020ff);
}

static const char *const TOOLS[GU_FREE_KINDS] = { "Marker", "Poster", "Stencil", "Sticker", "Spray can", "Glass etching" };

static void draw_tagging(const GuFreeform *f)
{
    char line[120];
    snprintf(line, sizeof(line), "%s   %d of %d", TOOLS[f->kind], f->design[f->kind] + 1, f->many[f->kind]);
    draw_lines(40, line, f->fits ? 0xf6b76000 : 0xd0302000, 1);
    follow_words(f->glued ? "\\{COMMAND_KICK}   Squeegee it on" : f->kind == GU_FREE_POSTER ? "\\{COMMAND_PUNCH}   Glue      D-pad left, right   design" : "\\{COMMAND_PUNCH}   Tag      D-pad left, right   design      up, down   colour", line, sizeof(line));
    draw_lines(68, f->fits ? line : "No room here", 0xc0c0c000, 1);
}

static void draw_challenge(const GuLogic *g)    // how many tags so far, and the time left
{
    const GuFreeform *f = &g->graffiti->free;
    char line[80];
    if (f->challenge < 0) return;
    const GuThing *t = &g->things[f->challenge];
    const GuThingNow *n = &g->now[f->challenge];
    if (n->running) {
        int left = t->seconds > 0 ? (int)ceilf(t->seconds - n->time) : 0;
        int at = snprintf(line, sizeof(line), "Tags   %d of %d", n->count, t->count);
        if (left > 0) snprintf(line + at, sizeof(line) - (size_t)at, "      %d:%02d", left / 60, left % 60);
        draw_lines(100, line, left > 0 && left < 10 ? 0xd0302000 : 0xf6b76000, 1);
    } else if (f->news < 4 && t->count > 1)
        draw_lines(100, s_options->string(f->won ? "IDS_FREEFORM_CHALLENGE_WON" : "IDS_FREEFORM_CHALLENGE_FAILED"), 0xf6b76000, f->news > 3 ? 4 - f->news : 1);
}

static void draw_painting(const GuLogic *g)
{
    const GuGraffiti *a = g->graffiti;
    char line[120];
    if (a->at >= 0) {
        const GuTag *t = &a->tags[a->at];
        float done = t->done / 0.85f;
        menu_draw_box(218, 446, 204, 12, 0x000000a0);
        menu_draw_box(220, 448, 200 * (done > 1 ? 1 : done), 8, 0xf6b760ff);
        menu_draw_box(218, 461, 204, 6, 0x000000a0);
        menu_draw_box(220, 462, 200 * a->pressure, 4, a->pressure < 0.2f ? 0xd03020ff : 0x80b0ffff);
        if (t->time < 6 && follow_words("Hold \\{COMMAND_PUNCH} to spray, left stick moves the can. Let go of \\{COMMAND_RELOAD} to stop", line, sizeof(line))) draw_lines(70, line, 0xf6b76000, 1);
    } else if (a->free.on) draw_tagging(&a->free);
    else if (a->news < 4) {
        snprintf(line, sizeof(line), "You got up!%s%s", a->newsFast ? "   Fast" : "", a->newsClean ? "   Clean" : "");
        draw_lines(250, line, 0xf6b76000, a->news > 3 ? 4 - a->news : 1);
    }
    draw_challenge(g);
    if (s_task.left > 0) {
        float w, f = s_task.shown < 0.4f ? s_task.shown / 0.4f : s_task.left < 0.5f ? s_task.left * 2 : 1;
        int lines = menu_draw_wrapped(5, 320, 0, s_task.text, 0, 420, 18, 1, &w);
        menu_draw_box(310 - w / 2, 122, w + 20, 18.0f * lines + 26, (uint32_t)(f * 160));
        menu_draw_text(5, 320 - menu_text_width(5, "OBJECTIVE") / 2, 127, "OBJECTIVE", 0xf6b76000 | (uint32_t)(f * 255), 1, 1, 0);
        menu_draw_wrapped(5, 320, 146, s_task.text, 0xf4f3f000 | (uint32_t)(f * 255), 420, 18, 1, NULL);
    }
}

static void draw_bag(const GuFreeform *f)       // what he can tag with
{
    int n = 0;
    for (int i = 0; i < GU_FREE_KINDS; i++) n += f->many[i] > 0;
    if (!n) { draw_lines(410, "Nothing to tag with in this level", 0xf4f3f000, 1); return; }
    float x = 320 - n * 42.0f;
    for (int i = 0; i < GU_FREE_KINDS; i++) {
        if (!f->many[i]) continue;
        const GuFreeArt *a = &f->art[f->first[i] + f->design[i]];
        float size = 64 / fmaxf(a->width, a->height);
        menu_draw_box(x, 280, 80, 80, i == f->kind ? 0xf6b760c0 : 0x000000a0);
        menu_draw_box(x + 3, 283, 74, 74, i == f->kind ? 0x303030ff : 0x202020c0);
        menu_draw_picture(a->texture, x + 40 - a->width * size / 2, 320 - a->height * size / 2, a->width * size, a->height * size, 0, 0, i == f->kind ? 0xffffffff : 0xffffff80, false);
        x += 84;
    }
    draw_lines(256, TOOLS[f->kind], 0xf6b76000, 1);
}

static void draw_play(void)             // what the level has to say
{
    const GuLogic *g = s_world.level->logic;
    char line[64];
    if (s_saved > 0) {
        const char *said = s_options->string("IDS_SHELL_SAVING_PC");
        menu_draw_text(5, 620 - menu_text_width(5, said), 40, said, faded(0xfff4f3f0, fminf(s_saved, 1)), 1, 1, 0);
    }
    if (gu_scene_runs(g)) {                     // only what is said
        float high = 480 * gu_scene_bars(g);
        const char *said = s_options->subtitles ? level_sound_words() : NULL;
        menu_draw_box(-107, 0, 854, high, 0x000000ff);
        menu_draw_box(-107, 480 - high, 854, high, 0x000000ff);
        if (said) draw_lines(472, said, 0xf4f3f000, 1);
        return;
    }
    if (s_hurt > 0) menu_draw_box(-107, 0, 854, 480, 0xb0100000 | (uint32_t)(s_hurt * 130));
    if (g->health < GU_HEALTH && s_dying <= 0) {
        menu_draw_box(20, 24, 124, 10, 0x000000a0);
        menu_draw_box(22, 26, 120 * g->health / GU_HEALTH, 6, g->health < 70 ? 0xd03020ff : 0xf6b760ff);
    }
    if (s_tip.left > 0) {
        float a = s_tip.shown < 0.3f ? s_tip.shown / 0.3f : s_tip.left < 0.5f ? s_tip.left * 2 : 1;
        draw_lines(110, s_tip.text, 0xf4f3f000, a);
    }
    if (g->sense > 0) menu_draw_box(-107, 0, 854, 480, 0x10284000 | (uint32_t)(fminf(g->sense, 1) * 90));
    draw_fight(g);
    draw_painting(g);
    if (g->bag) draw_bag(&g->graffiti->free);
    const char *words = s_options->subtitles ? level_sound_words() : NULL;
    if (words) draw_lines(440, words, 0xf4f3f000, 1);
    if (g->prompt && s_dying <= 0 && !g->bag && follow_words(g->prompt, line, sizeof(line))) {
        draw_lines(words ? 340 : 410, line, 0xf6b76000, 1);
    }
    if (s_dying > 0 && s_dying < 1) menu_draw_box(-107, 0, 854, 480, (uint32_t)((1 - s_dying) * 255));
}

static void draw_missing(void)
{
    bool tags = s_world.level->logic->graffiti->missing > 0;
    if ((!s_world.filmsNotFound && !tags) || s_shown > 8) return;
    menu_draw_box(-107, 0, 854, 30, 0x000000c0);
    menu_draw_text(5, 0, 9, s_world.filmsNotFound ? "Cutscenes missing: copy the cinematics folder to the card" : "Graffiti missing: copy the textures folder to the card", 0xf6b760ff, 1, 1, 0);
}

static void draw_name(void)             // for the first few seconds
{
    float a = s_shown < 1 ? s_shown : 5 - s_shown;
    if (a <= 0 || s_show.at >= 0 || s_pause.open || gu_scene_runs(s_world.level->logic)) return;
    const char *name = s_options->string(s_stage->name);
    menu_draw_text(6, 1.5f, 421.5f, name, faded(0xff000000, a), 1, 1, 0);
    menu_draw_text(6, 0, 420, name, faded(0xfff4f3f0, a), 1, 1, 0);
    menu_draw_text(5, 0, 452, "+   menu and controls", faded(0xffa0a0a0, a), 1, 1, 0);
}

static bool choose(const GuStage *next, GuPlayEnd *end)      // A in the list. True = leave the level
{
    Line l[10];
    int n = pause_lines(next, l);
    if (s_pause.at >= n) return false;
    s_options->choose();
    if (l[s_pause.at].what == DO_FILMS) { s_pause.films = true; s_pause.at = 0; return false; }
    if (l[s_pause.at].what == DO_BUTTONS) { s_options->samePlaces = !s_options->samePlaces; follow_buttons(s_options->samePlaces); return false; }
    s_pause.open = s_pause.films = false;
    switch (l[s_pause.at].what) {
    case DO_RESTART: gu_scene_forget(s_world.level->logic); go_to_spot(0); break;
    case DO_CHECKPOINT: go_to_spot(s_spot % s_world.level->checkpointCount + 1); break;
    case DO_FILM: answer_film(GU_FILM_OVER); start_show(l[s_pause.at].film); break;
    case DO_SAVE: keep(true); break;
    case DO_NEXT: *end = GU_PLAY_NEXT; return true;
    case DO_MENU: *end = GU_PLAY_MENU; return true;
    default: break;
    }
    return false;
}

static GuPlayEnd run(const GuStage *next)
{
    GuPlayEnd end = GU_PLAY_EXIT;
    u64 last = armGetSystemTick();
    int held_ = 0;                      // which way the list is moving
    float wait = 0;
    s_next = 0;
    memset(&s_pause, 0, sizeof(s_pause));
    level_sound_open(&s_world, s_stage->map);
    s_saved = 0;
    int spot = s_options->spot > s_world.level->checkpointCount ? 0 : s_options->spot;
    if (spot) { s_next = 1000; gu_scene_known(s_world.level->logic); }          // he has seen what it begins with
    go_to_spot(spot);
    next_opening();
    while (appletMainLoop()) {
        u64 now = armGetSystemTick();
        float dt = armTicksToNs(now - last) / 1e9f;
        last = now;
        if (dt > 0.1f) dt = 0.1f;
        padUpdate(&g_pad);
        u64 down = padGetButtonsDown(&g_pad), held = padGetButtons(&g_pad);
        HidAnalogStickState st = padGetStickPos(&g_pad, 0);
        gu_sound_update(dt);
        bool film = s_show.at >= 0 && s_show.camera;

        if (s_pause.open) {
            Line l[10];
            int n = pause_lines(next, l);
            int way = (held | down) & HidNpadButton_Down || st.y < -18000 ? 1 : (held | down) & HidNpadButton_Up || st.y > 18000 ? -1 : 0;
            if (way && (way != held_ || (wait -= dt) < 0)) {
                wait = way != held_ ? 0.4f : 0.11f;
                s_pause.at = (s_pause.at + way + n) % n;
                s_options->move();
            }
            held_ = way;
            if (down & HidNpadButton_A) { if (choose(next, &end)) break; }
            else if (down & (HidNpadButton_B | HidNpadButton_Plus)) {
                s_options->move();
                if (s_pause.films && !(down & HidNpadButton_Plus)) { s_pause.films = false; s_pause.at = 0; }
                else s_pause.open = s_pause.films = false;
            }
            dt = 0;                     // everything stands still
            film = false;
        } else if (film) {
            bool skip = s_show.time > 0.3f && down & (HidNpadButton_A | HidNpadButton_B | HidNpadButton_Plus);
            if (!step_show(dt) || skip) {
                s_fade = 1;
                answer_film(skip ? GU_FILM_SKIPPED : GU_FILM_OVER);
                next_opening();
                if (s_show.at < 0 && s_stage->onlyFilm) { end = next ? GU_PLAY_NEXT : GU_PLAY_MENU; break; }
            }
        } else {
            if (!s_begun) begin();
            if (s_show.at >= 0 && !step_show(dt)) { answer_film(GU_FILM_OVER); next_opening(); }
            if (down & HidNpadButton_Plus) { s_pause.open = true; s_pause.at = 0; s_options->choose(); if (s_show.sound) gu_sound_pause(s_show.sound, true); }
            else step_level(down, held, dt);
        }
        if (s_begun && !s_over && !s_films && s_show.at < 0) answer_level();        // what followed the last cutscene
        if (s_over) { end = next ? GU_PLAY_NEXT : GU_PLAY_MENU; break; }
        if (!s_pause.open && s_show.sound) gu_sound_pause(s_show.sound, false);
        if (s_show.at < 0 && !gu_scene_runs(s_world.level->logic)) s_shown += dt;
        s_fade -= dt * 2;
        s_saved -= dt;
        if (s_show.at >= 0) level_sound_film_step(s_show.time, s_pause.open);
        level_sound_pause(s_pause.open || (s_show.at >= 0 && s_show.camera));
        level_sound_step(&s_me, s_camera.eye, s_camera.turn, dt);

        draw_level(dt);
        draw_show();
        if (s_begun && !(s_show.at >= 0 && s_show.camera)) draw_play();
        else if (s_show.at >= 0 && s_options->subtitles && level_sound_words()) draw_lines(440, level_sound_words(), 0xf4f3f000, 1);
        draw_name();
        draw_missing();
        if (s_fade > 0) menu_draw_box(-107, 0, 854, 480, (uint32_t)(s_fade * 255));
        if (s_pause.open) draw_pause(next);
        if (s_options->showFps) {                           // frames in the last half second
            static float spent, rate;
            static int frames;
            char fps[16];
            spent += dt;
            frames++;
            if (spent >= 0.5f) { rate = frames / spent; spent = 0; frames = 0; }
            snprintf(fps, sizeof(fps), "%.0f FPS", rate);
            menu_draw_text(5, -100, 20, fps, 0x80ff80ff, 0.8f, 0.8f, 0);
        }
        gu_gpu_end();
    }
    stop_show();
    level_sound_close();
    return end;
}

GuPlayEnd gu_play(const GuStage *stage, const GuStage *next, GuPlayOptions *options)
{
    char path[100];
    int half[2];
    s_stage = stage;
    s_options = options;
    gu_haze_enable(options->screenEffects);
    follow_buttons(options->samePlaces);
    s_pictures = 0;
    s_show.at = -1;
    s_show.sound = 0;
    menu_free_pictures();
    for (int i = 0; i < 2; i++) {       // a few are not in the level's own file
        snprintf(path, sizeof(path), "loadingscreensfinal\\%s%c", stage->loading, 'a' + i);
        half[i] = menu_picture(path, NULL, NULL);
    }
    draw_loading(half[0], half[1]);
    menu_free_pictures();
    int mark = gu_gpu_texture_mark();
    snprintf(path, sizeof(path), "res_%s.pak", stage->map);
    for (char *q = path; *q; q++) if (*q >= 'A' && *q <= 'Z') *q += 32;
    GuPlayEnd end = gu_world_load(path, mark, &s_world, take_files) ? run(next) : GU_PLAY_FAILED;
    for (int i = 0; i < 2; i++) menu_set_font(15 + i, NULL, 0, 0);
    gu_world_free(&s_world);
    gu_gpu_texture_free_to(mark);
    gu_gpu_geometry_free_all();
    return end;
}
