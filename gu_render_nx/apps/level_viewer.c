// Level viewer for Getting Up on Switch: play Trane in every level of the game, or look around in it.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <math.h>
#include <dirent.h>
#include "viewer.h"
#include "follow.h"
#include "gu_people.h"
#include "gu_logic.h"

#define MAX_LEVELS 100
#define SPEED      350.0f       // flying, per second
#define SHOW_NEAR       2500.0f      // how far solid shapes are shown
#define MAX_SHOWN  90000        // corners

static char    s_paks[MAX_LEVELS][100];
static int     s_count;
static GuWorld s_world;

static int by_text(const void *a, const void *b) { return strcasecmp(a, b); }

static void find_levels(void)
{
    char native[GU_PATH_MAX];
    DIR *d = gu_path_to_native("pak", native, sizeof(native)) ? opendir(native) : NULL;
    if (!d) return;
    for (struct dirent *e; (e = readdir(d)) && s_count < MAX_LEVELS; ) {
        const char *n = e->d_name;
        size_t l = strlen(n);       // res_m01_... are the levels, res_m_rhapsody_shell the menu, _segNN pieces of a level
        if (l > 9 && l < 90 && !strncasecmp(n, "res_m", 5) && n[5] >= '0' && n[5] <= '9' && !strcasecmp(n + l - 4, ".pak") && !strstr(n, "_seg"))
            strcpy(s_paks[s_count++], n);
    }
    closedir(d);
    qsort(s_paks, (size_t)s_count, sizeof(s_paks[0]), by_text);
}

typedef enum { VIEW_BEHIND, VIEW_EYES, VIEW_FLY, VIEWS } View;

// ---- showing what is solid ----

static GuVertex *s_faces, *s_near;      // triangles of every solid shape, and those near the eye
static int      *s_firstFace;           // of each shape

static void forget_faces(void)
{
    free(s_faces); free(s_near); free(s_firstFace);
    s_faces = s_near = NULL; s_firstFace = NULL;
}

static bool make_faces(const GuLevel *l)
{
    const GuCollide *c = l->collide;
    int room = 0, n = 0;
    for (int i = 0; i < c->solidCount; i++) room += c->solids[i].faceCount * 18;
    s_faces = malloc(sizeof(GuVertex) * (size_t)(room + 1));
    s_near = malloc(sizeof(GuVertex) * MAX_SHOWN);
    s_firstFace = malloc(sizeof(int) * (size_t)(c->solidCount + 1));
    if (!s_faces || !s_near || !s_firstFace) { forget_faces(); return false; }
    for (int i = 0; i < c->solidCount; i++) {
        const GuSolid *s = &c->solids[i];
        s_firstFace[i] = n;
        for (int f = 0; f < s->faceCount; f++) {
            float p[32][3];
            int count = gu_collide_face(c, i, f, p, 32);
            const GuPlane *q = &c->planes[s->firstPlane + f];
            float light = 0.8f + 0.12f * q->x + 0.08f * q->z;       // so that edges can be seen
            float lift = q->y >= GU_STEEPEST ? 5.0f : 1.5f;         // what is drawn is often 1 in front of the solid wall, and roads 4 above
            uint8_t rgb[3] = { 255, 150, 40 };                      // a wall
            if (s->unseen) { rgb[0] = 255; rgb[1] = 60; rgb[2] = 220; }
            else if (s->kind == GU_SOLID_BOX) { rgb[0] = 70; rgb[1] = 140; rgb[2] = 255; }
            else if (q->y >= GU_STEEPEST) { rgb[0] = 60; rgb[1] = 230; rgb[2] = 90; }
            else if (s->kind == GU_SOLID_BRUSH) { rgb[0] = 255; rgb[1] = 50; rgb[2] = 40; }
            for (int k = 2; k < count && n + 3 <= room; k++)
                for (int j = 0; j < 3; j++) {
                    GuVertex *v = &s_faces[n++];
                    memset(v, 0, sizeof(*v));
                    const float *at = p[j ? k - 2 + j : 0];
                    v->pos[0] = at[0] + lift * q->x; v->pos[1] = at[1] + lift * q->y; v->pos[2] = at[2] + lift * q->z;
                    for (int a = 0; a < 3; a++) v->color[a] = (uint8_t)(rgb[a] * light);
                    v->color[3] = 110;
                }
        }
    }
    s_firstFace[c->solidCount] = n;
    return true;
}

static void draw_faces(const GuCollide *c, const float *toScreen, const float *eye)
{
    float m[16];
    int n = 0;
    for (int i = 0; i < c->solidCount; i++) {
        const GuSolid *s = &c->solids[i];
        int count = s_firstFace[i + 1] - s_firstFace[i];
        bool away = false;
        for (int k = 0; k < 3; k++) if (s->min[k] > eye[k] + SHOW_NEAR || s->max[k] < eye[k] - SHOW_NEAR) away = true;
        if (away || n + count > MAX_SHOWN) continue;
        memcpy(s_near + n, s_faces + s_firstFace[i], sizeof(GuVertex) * (size_t)count);
        n += count;
    }
    // A little smaller around the eye: that looks the same, but lies just in front of the walls
    memcpy(m, toScreen, sizeof(m));
    for (int k = 0; k < 4; k++) {
        m[12 + k] += 0.004f * (m[k] * eye[0] + m[4 + k] * eye[1] + m[8 + k] * eye[2]);
        for (int i = 0; i < 3; i++) m[4 * i + k] *= 0.996f;
    }
    gu_gpu_matrix(m);
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
    gu_gpu_triangles(0, s_near, n);
    gu_gpu_matrix(NULL);
}

// ---- playing ----

static float stick(int v) { return abs(v) > 3000 ? v / 32767.0f : 0; }

int main(int argc, char **argv)
{
    if (!viewer_start("Switch level viewer")) return 0;
    int mark = gu_gpu_texture_mark(), level = 0, shown = -1, spot = 0;
    find_levels();
    for (int i = 0; i < s_count; i++) if (!strcasecmp(s_paks[i], "res_m01_hoo_tranes_hood_1.pak")) level = i;

    float fps = 60.0f, took = 0;
    bool fog = true, text = true, ok = false, floor_ = false, solid = false;
    FollowCamera cam = { 0 };
    View view = VIEW_BEHIND;
    static GuPlayer me;
    const char *note = "";
    char line[300];
    u64 then = armGetSystemTick();
    while (appletMainLoop()) {
        u64 now = armGetSystemTick();
        float dt = armTicksToNs(now - then) / 1e9f;
        then = now;
        if (dt > 0.0f) fps = fps * 0.95f + 0.05f / dt;
        if (dt > 0.1f) dt = 0.1f;
        padUpdate(&g_pad);
        u64 down = padGetButtonsDown(&g_pad), held = padGetButtons(&g_pad);
        if (down & HidNpadButton_Plus) break;

        int jump = (down & HidNpadButton_R) ? 1 : (down & HidNpadButton_L) ? -1 : 0, go = -1;
        if (s_count && jump) level = (level + jump + s_count) % s_count;
        if (s_count && level != shown) {
            gu_gpu_begin(0, 0, 0);
            snprintf(line, sizeof(line), "Loading %s", s_paks[level]);
            viewer_text(540, 350, 0xffffff, line);
            gu_gpu_end();
            u64 from = armGetSystemTick();
            ok = gu_world_load(s_paks[level], mark, &s_world, NULL);
            took = armTicksToNs(armGetSystemTick() - from) / 1e9f;
            shown = level;
            forget_faces();
            solid = solid && ok && make_faces(s_world.level);
            if (view == VIEW_FLY) view = VIEW_BEHIND;
            go = 0;
            then = armGetSystemTick();
            fps = 60.0f;
        }
        if (ok) {
            int spots = s_world.level->checkpointCount + 1;
            if (down & HidNpadButton_Down) go = 0;
            if (down & HidNpadButton_Right) go = (spot + 1) % spots;
            if (down & HidNpadButton_Left) go = (spot + spots - 1) % spots;
            if (view != VIEW_FLY && me.body.pos[1] < s_world.level->collide->lowest - 400.0f) go = spot;       // fell out of the level
        }
        if (ok && go >= 0) {
            spot = go;
            gu_logic_start(s_world.level->logic, -1, NULL, 0);
            floor_ = follow_start(&s_world, spot, &cam, &me);
            gu_logic_start(s_world.level->logic, spot, s_world.level->films, s_world.level->filmCount);
            if (!floor_) view = VIEW_FLY;
            note = floor_ ? "" : "no ground here: flying";
        }
        if (ok && (down & HidNpadButton_Minus)) {
            view = (View)((view + 1) % VIEWS);
            if (view == VIEW_BEHIND) {                  // down from where the camera was flying
                GuPlace w = follow_place(&s_world);
                float feet[3] = { cam.eye[0], cam.eye[1] - GU_TRANE_HEIGHT + GU_EYES, cam.eye[2] };
                floor_ = gu_player_start(&me, &w, feet, cam.turn);
                memcpy(cam.centre, cam.eye, 12);
                cam.away = 0;
                note = floor_ ? "" : "no ground below here";
                if (!floor_) view = VIEW_FLY;
            }
        }
        if (ok && (down & HidNpadButton_Up)) {
            solid = !solid;
            if (solid && !s_faces) solid = make_faces(s_world.level);
        }
        const char *can = ok && view != VIEW_FLY ? s_world.level->logic->prompt : NULL;       // what he can do here
        if (down & HidNpadButton_X && view == VIEW_FLY) fog = !fog;
        if (down & HidNpadButton_Y && view == VIEW_FLY) text = !text;

        HidAnalogStickState l = padGetStickPos(&g_pad, 0), r = padGetStickPos(&g_pad, 1);
        float x = stick(l.x), y = stick(l.y), ahead[3], right[3];
        cam.turn -= dt * 2.2f * stick(r.x);
        cam.tilt -= dt * 1.6f * stick(r.y);
        cam.idle = stick(r.x) || stick(r.y) ? 0 : cam.idle + dt;
        float most = view == VIEW_BEHIND ? 1.2f : 1.5f;
        if (cam.tilt > most) cam.tilt = most;
        if (cam.tilt < -most) cam.tilt = -most;
        if (ok && view != VIEW_FLY) {
            GuPlace w = follow_place(&s_world);
            GuControl in;
            GuUse use;
            follow_read(&cam, down & ~(u64)(HidNpadButton_L | HidNpadButton_R), held & ~(u64)(HidNpadButton_L | HidNpadButton_R), x, y, &in, &use);     // L and R are for the levels here
            gu_logic_step(s_world.level->logic, &me, &use, dt);
            gu_logic_control(s_world.level->logic, &me, &in);
            gu_player_step(&me, &w, &in, dt);
            GuDo d;
            bool dead = false;
            while (gu_logic_next(s_world.level->logic, &d)) {       // no cutscenes, sounds or texts here: the game has them
                float m[12];
                if (d.kind == GU_DO_FILM && d.amount > 0) gu_logic_film(s_world.level->logic, d.thing, GU_FILM_OVER);
                if (d.kind == GU_DO_MOVED) { gu_logic_place(s_world.level->logic, d.thing, m); follow_put(&s_world, m, &cam, &me); }
                if (d.kind == GU_DO_CHECKPOINT) spot = d.thing;
                if (d.kind == GU_DO_DIED) dead = true;
            }
            if (dead) {
                gu_logic_start(s_world.level->logic, -1, NULL, 0);
                follow_start(&s_world, spot, &cam, &me);
                gu_logic_start(s_world.level->logic, spot, s_world.level->films, s_world.level->filmCount);
            }
            follow_step(&s_world, &cam, &me, view == VIEW_EYES, x, dt);
        } else {
            float step = dt * SPEED * (held & HidNpadButton_A ? 5.0f : 1.0f);
            viewer_ahead(cam.turn, cam.tilt, ahead, right);
            for (int k = 0; k < 3; k++) cam.eye[k] += step * (ahead[k] * y + right[k] * x);
            if (held & HidNpadButton_ZR) cam.eye[1] += step;
            if (held & HidNpadButton_ZL) cam.eye[1] -= step;
        }

        bool keepFog = s_world.fog.on;
        s_world.fog.on = keepFog && fog;
        const float *sky = s_world.fog.color;
        if (s_world.fog.on) gu_gpu_begin(sky[0] * s_world.fog.amount, sky[1] * s_world.fog.amount, sky[2] * s_world.fog.amount);
        else gu_gpu_begin(0.02f, 0.02f, 0.03f);
        GuWorldStats n = { 0 };
        if (ok) {
            gu_world_movie(&s_world, dt);
            float toScreen[16], toView[16], matrix[12], farthest = s_world.level->farClip;
            GuPlace w = follow_place(&s_world);
            // Not when the camera is inside him, nor seen through his own eyes
            bool seen = s_world.hasTrane && floor_ && (view == VIEW_FLY || (view == VIEW_BEHIND && cam.away > 30));
            if (seen) gu_player_pose(&me, &w, dt, matrix);
            GuWorldPerson trane = { matrix, me.pose.shown };
            if (farthest < 20000.0f) farthest = 20000.0f;
            viewer_orbit(toScreen, toView, cam.eye, cam.turn, cam.tilt, 0, 4.0f, farthest);
            gu_world_draw(&s_world, toScreen, toView, cam.eye, seen ? &trane : NULL, &n);
            if (seen && view == VIEW_BEHIND) follow_spot(&s_world, &me, toScreen);
            if (solid) draw_faces(s_world.level->collide, toScreen, cam.eye);
        }
        s_world.fog.on = keepFog;

        if (text) {
            static const char *const DOING[] = { "", "   HANGING", "   CLIMBING", "", "" };
            snprintf(line, sizeof(line), "%s   (%d of %d)", s_count ? s_paks[level] : "no levels found", s_count ? level + 1 : 0, s_count);
            viewer_text(40, 14, 0xffb020, line);
            snprintf(line, sizeof(line), "%.0f fps", fps);
            viewer_text(1170, 14, 0xa0a8b0, line);
            if (ok) {
                const float *at = view == VIEW_FLY ? cam.eye : me.body.pos;
                snprintf(line, sizeof(line), "%d triangles   %d of %d objects   %d missing   %d ledges   %d to climb   at %.0f %.0f %.0f%s", n.triangles, n.objects,
                         s_world.objectCount, s_world.missing, s_world.ledges.count, s_world.level->climbCount, at[0], at[1], at[2], view == VIEW_FLY ? "" : DOING[me.doing]);
                viewer_text(40, 634, 0xa0a8b0, line);
                if (took > 0) {
                    snprintf(line, sizeof(line), "Loaded in %.1f s.   %sD-pad: down start, left / right checkpoints (%d), up show solid   L / R level   %s%s   + exit", took,
                             spot ? "Checkpoint.   " : "", s_world.level->checkpointCount, keepFog ? view == VIEW_FLY ? "X fog   " : "" : "", view == VIEW_FLY ? "Y text" : "X punch, Y kick, B use, ZR graffiti");
                    viewer_text(40, 660, 0xa0a8b0, line);
                }
            } else if (s_count) viewer_text(40, 634, 0xff6050, "could not load this level");
            if (can && follow_words(can, line, sizeof(line))) { viewer_text(560, 560, 0xffb020, line); }
            if (note[0]) viewer_text(40, 608, 0xffb020, note);
            if (solid) viewer_text(40, 40, 0xa0a8b0, "Solid: green ground, orange walls, red doors, pink invisible walls, blue things");
            viewer_text(40, 686, 0xa0a8b0, view == VIEW_FLY ? "FLYING: A faster   ZL / ZR down, up   - back to Trane" :
                        me.doing == GU_HANGING ? "A or stick up: climb up   stick left / right: move along   B let go   stick back + A: jump away" :
                        me.doing == GU_CLIMBING ? "Stick up / down: climb   A jump away   B let go" :
                        view == VIEW_EYES ? "TRANE'S EYES: A jump, climb onto   ZL crouch   - fly" : "A jump, climb onto   ZL crouch (over an edge: hang down)   - through his eyes");
        }
        gu_gpu_end();
    }
    forget_faces();
    gu_world_free(&s_world);
    viewer_stop();
    return 0;
}
