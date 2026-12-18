#include <string.h>
#include <math.h>
#include "follow.h"
#include "gu_people.h"
#include "gu_graffiti.h"
#include "gu_scene.h"

#define BEHIND     150.0f       // how far the camera is behind Trane. A guess, like everything about it
#define CRAMPED    60.0f        // less room than this and all it would show is his head, or a wall

GuPlace follow_place(const GuWorld *w) { return (GuPlace){ w->level, &w->ledges, &w->moves, &w->level->logic->people->trane }; }

bool follow_put(const GuWorld *w, const float *m, FollowCamera *c, GuPlayer *p)
{
    GuPlace at = follow_place(w);
    memset(c, 0, sizeof(*c));
    c->tilt = 0.2f;
    memcpy(c->eye, m + 9, 12);
    c->turn = atan2f(-m[6], m[8]);
    bool ok = gu_player_start(p, &at, c->eye, c->turn);
    c->eye[1] += GU_TRANE_HEIGHT - GU_EYES;
    memcpy(c->centre, c->eye, 12);
    c->away = BEHIND;
    return ok;
}

bool follow_start(const GuWorld *w, int spot, FollowCamera *c, GuPlayer *p)
{
    const GuLevel *l = w->level;
    const float *m = spot ? l->checkpoints[spot - 1] : l->start;
    GuPlace at = follow_place(w);
    memset(c, 0, sizeof(*c));
    c->tilt = 0.2f;
    if (spot || l->hasStart) {
        memcpy(c->eye, m + 9, 12);
        c->turn = atan2f(-m[6], m[8]);
    } else for (int i = 0; i < w->objectCount; i++)
        for (int k = 0; k < 3; k++) c->eye[k] += w->objects[i].middle[k] / w->objectCount;
    bool ok = gu_player_start(p, &at, c->eye, c->turn);
    float down[3] = { 0, -600, 0 };
    GuHit h;
    if (!spot && l->walks) {
        gu_collide_trace(l->collide, p->body.pos, down, GU_TRANE_RADIUS, GU_TRANE_HEIGHT, &h);
        if (!ok || h.solid < 0) {
            memcpy(c->eye, l->walk + 9, 12);
            c->turn = atan2f(-l->walk[6], l->walk[8]);
            ok = gu_player_start(p, &at, c->eye, c->turn);
        }
    }
    c->eye[1] += GU_TRANE_HEIGHT - GU_EYES;
    memcpy(c->centre, c->eye, 12);
    c->away = BEHIND;
    return ok;
}

// ---- the buttons ----

static bool s_places;

void follow_buttons(bool places) { s_places = places; }

void follow_read(FollowCamera *c, u64 down, u64 held, float x, float y, GuControl *in, GuUse *use)
{
    const u64 jump = s_places ? HidNpadButton_B : HidNpadButton_A, act = s_places ? HidNpadButton_A : HidNpadButton_B;
    const u64 punch = s_places ? HidNpadButton_Y : HidNpadButton_X, kick = s_places ? HidNpadButton_X : HidNpadButton_Y;
    float ahead[3], right[3], push = fmaxf(hypotf(x, y), 1);
    *in = (GuControl){ .up = y, .jump = down & jump, .drop = down & act, .crouch = held & HidNpadButton_ZL };
    *use = (GuUse){ .use = down & act, .hold = held & act, .punch = down & punch, .punches = held & punch, .kick = down & kick, .kicks = held & kick, .jumps = held & jump,
                    .guard = held & HidNpadButton_ZL, .paint = held & HidNpadButton_ZR, .bag = held & HidNpadButton_R, .sense = down & HidNpadButton_L, .senses = held & HidNpadButton_L, .skip = down & (HidNpadButton_A | HidNpadButton_B) };
    viewer_ahead(c->turn, 0, ahead, right);
    for (int k = 0; k < 3; k++) in->push[k] = (ahead[k] * y + right[k] * x) / push;
    memcpy(use->push, in->push, sizeof(use->push));
    use->stick[0] = x;
    use->stick[1] = y;
    use->side = (int8_t)(down & HidNpadButton_Right ? 1 : down & HidNpadButton_Left ? -1 : 0);
    use->high = (int8_t)(down & HidNpadButton_Up ? 1 : down & HidNpadButton_Down ? -1 : 0);
    bool flick = use->bag && fabsf(x) > 0.6f;
    if (flick && !c->flicked) use->side = x > 0 ? 1 : -1;
    c->flicked = flick;
}

bool follow_words(const char *from, char *to, size_t size)
{
    static const struct { const char *command, *letter, *place; } BUTTONS[] = {
        { "COMMAND_USE", "B", "A" }, { "COMMAND_JUMP", "A", "B" }, { "COMMAND_PUNCH", "X", "Y" }, { "COMMAND_KICK", "Y", "X" }, { "COMMAND_BLOCK", "L", 0 }, { "COMMAND_INVENTORY", "R", 0 },
        { "COMMAND_STALK", "ZL", 0 }, { "COMMAND_CROUCH", "ZL", 0 }, { "COMMAND_RELOAD", "ZR", 0 }, { "COMMAND_PAUSE", "+", 0 }, { "COMMAND_GAME_START", "+", 0 },
        { "COMMAND_FORWARD", "Left stick", 0 }, { "COMMAND_BACK", "Left stick", 0 }, { "COMMAND_BACKWARD", "Left stick", 0 }, { "COMMAND_LEFT", "Left stick", 0 }, { "COMMAND_RIGHT", "Left stick", 0 } };
    size_t n = 0;
    while (*from && n + 12 < size) {
        if (from[0] != '\\' || from[1] != '{') { to[n++] = *from++; continue; }
        const char *end = strchr(from, '}'), *button = NULL;
        if (!end) return false;
        for (size_t i = 0; i < sizeof(BUTTONS) / sizeof(BUTTONS[0]); i++)
            if (strlen(BUTTONS[i].command) == (size_t)(end - from - 2) && !strncmp(from + 2, BUTTONS[i].command, (size_t)(end - from - 2))) button = s_places && BUTTONS[i].place ? BUTTONS[i].place : BUTTONS[i].letter;
        if (!button) return false;
        while (*button) to[n++] = *button++;
        from = end + 1;
    }
    to[n] = 0;
    return n > 0;
}

// ---- the camera ----

static float around(float a) { return a - 6.2831853f * floorf(a / 6.2831853f + 0.5f); }

// How far the camera can go back from him when it looks this way.
static float room_behind(const GuWorld *w, const FollowCamera *c, float turn)
{
    float ahead[3], right[3];
    viewer_ahead(turn, c->tilt, ahead, right);
    float from[3] = { c->centre[0], c->centre[1] - 6, c->centre[2] }, back[3] = { -ahead[0] * BEHIND, -ahead[1] * BEHIND, -ahead[2] * BEHIND };
    GuHit h;
    gu_collide_look(w->level->collide, from, back, 7, 12, &h);
    return h.part * BEHIND;
}

void follow_step(const GuWorld *w, FollowCamera *c, const GuPlayer *p, bool eyes, float side, float dt)
{
    float want[3] = { p->body.pos[0], p->body.pos[1] + p->body.height - (eyes ? GU_EYES : 14), p->body.pos[2] }, ahead[3], right[3];
    if (p->doing == GU_HANGING) want[1] += 4;           // a little above his hips
    for (int k = 0; k < 3; k++) {
        float d = want[k] - c->centre[k];
        c->centre[k] = fabsf(d) > 300 ? want[k] : c->centre[k] + d * (1 - expf(-dt * (k == 1 ? 11 : eyes ? 60 : 20)));
    }
    // With the right stick left alone, it turns a little after him
    if (c->idle > 1 && p->doing == GU_ON_FOOT) c->turn -= dt * 0.7f * side;
    if (c->idle > 1 && (p->doing == GU_HANGING || p->doing == GU_CLIMBING || p->doing == GU_HUGGING)) c->turn += around(p->turn - c->turn) * (1 - expf(-dt * 2.5f));
    if (c->idle <= 0) c->back = 0;
    if ((c->back -= dt) > 0) { c->turn += around(p->turn - c->turn) * (1 - expf(-dt * 9)); c->tilt += (0.2f - c->tilt) * (1 - expf(-dt * 9)); }
    // With his back to a wall there is no room behind him: it swings to the nearest side that has some
    if (!eyes && c->idle > 0.3f && room_behind(w, c, c->turn) < CRAMPED)
        for (int i = 2; i < 24; i++) {
            float by = (i / 2) * (i % 2 ? -0.26f : 0.26f);
            if (room_behind(w, c, c->turn + by) < CRAMPED * 1.2f) continue;
            c->turn += by * (1 - expf(-dt * 6));
            break;
        }
    viewer_ahead(c->turn, c->tilt, ahead, right);
    if (eyes) { c->away = 0; memcpy(c->eye, c->centre, 12); return; }
    float room = room_behind(w, c, c->turn);
    c->away = room < c->away ? room : c->away + (room - c->away) * (1 - expf(-dt * 5));
    for (int k = 0; k < 3; k++) c->eye[k] = c->centre[k] - ahead[k] * c->away;
}

bool follow_scene(const GuWorld *w, float *toScreen, float *toView, float *eye, float farthest)
{
    float axis[9], wide;
    if (!gu_scene_view(w->level->logic, eye, axis, &wide)) return false;
    viewer_look(toScreen, toView, eye, axis, axis + 3, axis + 6, 0, wide > 0 ? wide : 79.31f, 4.0f, farthest);
    return true;
}

static void spot(const GuWorld *w, const float *pos, const float *toScreen)
{
    float down[3] = { 0, -500, 0 };
    GuVertex v[48];
    GuHit h;
    gu_collide_trace(w->level->collide, pos, down, 4, 20, &h);
    if (h.solid < 0 || h.normal[1] < 0.3f) return;
    float y = pos[1] - 500 * h.part, size = 15 - 8 * h.part;
    memset(v, 0, sizeof(v));
    for (int i = 0; i < 48; i++) {
        float a = (i / 3 + i % 3 - 1) * 0.3926991f, r = i % 3 ? size : 0, x = cosf(a) * r, z = sinf(a) * r;
        v[i].pos[0] = pos[0] + x;
        v[i].pos[1] = y + 1.5f - (h.normal[0] * x + h.normal[2] * z) / h.normal[1];
        v[i].pos[2] = pos[2] + z;
        v[i].color[3] = i % 3 ? 0 : 170;
    }
    gu_gpu_matrix(toScreen);
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
    gu_gpu_triangles(0, v, 48);
    gu_gpu_matrix(NULL);
}

void follow_spot(const GuWorld *w, const GuPlayer *p, const float *toScreen)
{
    const GuPeople *a = w->level->logic->people;
    spot(w, p->body.pos, toScreen);
    for (int i = 0; i < a->count; i++) {
        const float *q = a->all[i].body.pos;
        if (a->all[i].here && a->all[i].pose.posed && hypotf(q[0] - p->body.pos[0], q[2] - p->body.pos[2]) < 900) spot(w, q, toScreen);
    }
}

static void glow(const float *at, const FollowCamera *c, float size, const uint8_t *rgb, float alpha)     // faces the camera, seen through walls
{
    GuVertex v[48];
    float ahead[3], right[3], up[3];
    viewer_ahead(c->turn, c->tilt, ahead, right);
    up[0] = -sinf(c->tilt) * sinf(c->turn); up[1] = cosf(c->tilt); up[2] = sinf(c->tilt) * cosf(c->turn);
    memset(v, 0, sizeof(v));
    for (int i = 0; i < 48; i++) {
        float a = (i / 3 + i % 3 - 1) * 0.3926991f, x = i % 3 ? cosf(a) * size : 0, y = i % 3 ? sinf(a) * size : 0;
        for (int k = 0; k < 3; k++) { v[i].pos[k] = at[k] + right[k] * x + up[k] * y; v[i].color[k] = rgb[k]; }
        v[i].color[3] = i % 3 ? 0 : (uint8_t)(255 * alpha);
    }
    gu_gpu_triangles(0, v, 48);
}

void follow_sense(const GuWorld *w, const FollowCamera *c, const float *toScreen)
{
    static const uint8_t PAINT[3] = { 255, 150, 40 }, THINGS[3] = { 90, 220, 255 };
    const GuLogic *g = w->level->logic;
    if (g->sense <= 0) return;
    gu_gpu_matrix(toScreen);
    gu_gpu_state(GU_BLEND_ADD, GU_SAMPLE_CLAMP, false);
    float at[3], size;
    for (int i = 0, kind; (kind = gu_logic_sensed(g, i, at, &size)) >= 0; i++) {
        float d[3] = { at[0] - c->eye[0], at[1] - c->eye[1], at[2] - c->eye[2] }, away = sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        if (!kind || away > 3500) continue;
        glow(at, c, fmaxf(size, away * 0.035f), kind == 1 ? PAINT : THINGS, fminf(g->sense, 1) * (0.5f + 0.3f * sinf(g->sense * 7 + i)) * (1 - away / 3500));
    }
    gu_gpu_matrix(NULL);
}

bool follow_paint(const GuWorld *w, FollowCamera *c, float dt)
{
    float middle[3], away, turn, ahead[3], right[3], soon = 1 - expf(-dt * 7);
    if (!gu_graffiti_view(w->level->logic, middle, &away, &turn)) return false;
    c->turn += around(turn - c->turn) * soon;
    c->tilt += (0.05f - c->tilt) * soon;
    c->idle = 0;
    viewer_ahead(c->turn, c->tilt, ahead, right);
    for (int k = 0; k < 3; k++) { c->centre[k] += (middle[k] - c->centre[k]) * soon; }
    c->away += (away - c->away) * soon;
    float out[3] = { -ahead[0] * 6, -ahead[1] * 6, -ahead[2] * 6 }, from[3], back[3];
    GuHit h;
    for (int k = 0; k < 3; k++) { from[k] = c->centre[k] + out[k] * 2; back[k] = -ahead[k] * (c->away - 12); }
    from[1] -= 6;
    gu_collide_look(w->level->collide, from, back, 5, 12, &h);
    for (int k = 0; k < 3; k++) c->eye[k] = c->centre[k] + out[k] * 2 + back[k] * h.part;
    return true;
}
