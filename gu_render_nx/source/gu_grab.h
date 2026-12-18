// Holding each other, and knocking someone out from behind. A part of gu_people.c, which is long enough without it.
//   F:\SrcRhapsody\GScript_Rhapsody\Trane.cpp: GrabF_Attempt, GB_GrabF, GR_GrabF..., PaintCanKO_Attempt
// The animations come in pairs, made for one place: gb_ for who grabs, gr_ for who is held. Both models are turned the
// same way, so the one who is held looks backwards. How much the blows hurt is a guess.
#pragma once

#define TAKEN_AT 46.0f          // how far apart they are when the hands close, and from then on
#define HELD_AT  56.0f

static const struct { const char *name; float rate, at; int damage; bool last, backwards, flung; } BLOWS[] = {       // at: the frame in which it hits
    { "punchr", 1.3f, 32, 10, false, false, false }, { "knee", 1.4f, 35, 12, false, false, false }, { "elbowr", 1.1f, 32, 25, true, true, false }, { "powerknee", 1, 26, 30, true, false, false }, { "toss", 1.6f, 92, 15, true, false, true },
};

static GuPerson *other_one(GuLogic *g) { return &g->people->all[g->people->grabbed]; }

// How far the one who is held is from the one who grabs: to the right, ahead
static void gap(GuPeople *w, const GuPlayer *p, const GuPerson *a, float *out)
{
    float x = a->body.pos[0] - p->body.pos[0], z = a->body.pos[2] - p->body.pos[2];
    if (!w->grabber) { x = -x; z = -z; }
    float s = sinf(w->grabber ? p->turn : a->turn), c = cosf(w->grabber ? p->turn : a->turn);
    out[0] = x * c + z * s;
    out[1] = -x * s + z * c;
}

static bool pair(GuLogic *g, GuPlayer *p, const char *name, float rate, bool loops, float apart)
{
    GuPeople *w = g->people;
    GuPerson *a = other_one(g);
    char by[40], of[40];
    snprintf(by, sizeof(by), "gb_grabf%s%s", *name ? "_" : "", name);
    snprintf(of, sizeof(of), "gr_grabf%s%s", *name ? "_" : "", name);
    if (!gu_skin_bind(a->skin, gu_bank_find(&w->bank, w->grabber ? of : by)) || !gu_player_act(p, &w->trane, gu_bank_find(&w->bank, w->grabber ? by : of), rate)) return false;
    p->loops = loops;
    p->steered = false;
    play_named(a, w->grabber ? of : by, rate, !loops);
    a->once = !loops;
    gap(w, p, a, w->off);
    w->apart = apart;
    w->off[1] -= apart;
    w->landed = false;
    return true;
}

// Where the one who is held belongs now
static void belongs(GuPeople *w, const GuPlayer *p, const GuPerson *a, float *at)
{
    float by[3] = { 0 }, of[3] = { 0 };
    gu_skin_way(w->grabber ? &w->trane : a->skin, w->grabber ? p->act : a->anim, 0, w->grabber ? p->frame : a->frame, by);
    gu_skin_way(w->grabber ? a->skin : &w->trane, w->grabber ? a->anim : p->act, 0, w->grabber ? a->frame : p->frame, of);
    const float *from = w->grabber ? p->body.pos : a->body.pos;
    float x = of[0] - by[0] + w->off[0], z = w->apart + of[2] - by[2] + w->off[1], s = sinf(w->grabber ? p->turn : a->turn), c = cosf(w->grabber ? p->turn : a->turn);
    at[0] = from[0] + x * c - z * s;
    at[2] = from[2] + x * s + z * c;
}

static void let_loose(GuLogic *g, GuPlayer *p)          // and back on his own feet. Each looks at the other
{
    GuPeople *w = g->people;
    if (w->grab == GU_GRAB_SPECIAL) { scene_over(g, p, true); return; }
    GuPerson *a = other_one(g);
    if (a->doing == GU_P_HELD) {
        if (w->grabber) a->turn = AROUND(a->turn + 3.1415927f);
        a->pose.changed = true;
        a->doing = GU_P_FIGHTS;
        a->cool = 0.7f;
    }
    if (!w->grabber && w->grab >= GU_GRAB_TAKES && w->grab <= GU_GRAB_HITS) { p->turn = AROUND(p->turn + 3.1415927f); p->pose.changed = true; }
    w->grab = GU_GRAB_NONE;
    p->steered = false;
    if (p->doing == GU_ACTING) gu_player_stop(p, w->moves);
}

static bool seize(GuLogic *g, GuPlayer *p, int who, bool grabber)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[who];
    if ((p->doing != GU_ON_FOOT && p->doing != GU_ACTING) || !p->body.ground || p->body.height < GU_TRANE_HEIGHT - 5 || fabsf(a->body.pos[1] - p->body.pos[1]) > 30) return false;
    float his = a->turn, mine = p->turn;
    w->grabber = grabber;
    w->grabbed = who;
    if (grabber) a->turn = p->turn = turn_of(a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2]);
    else p->turn = a->turn = turn_of(p->body.pos[0] - a->body.pos[0], p->body.pos[2] - a->body.pos[2]);
    if (!pair(g, p, "", 1.5f, false, TAKEN_AT)) { a->turn = his; p->turn = mine; return false; }
    w->grab = GU_GRAB_TAKES;
    w->attack = -1;
    w->evading = false;
    w->want = w->blows = w->shaken = 0;
    w->pull = w->grabTime = 0;
    a->doing = GU_P_HELD;
    a->climbs = 0;
    a->wants = -1;
    if (grabber) set_foe(g, who, GU_TRANE);
    gu_gear_drop(g, p);
    gu_gear_lose(g, who, false);
    thud(g, a->body.pos, GU_LEFT_HAND, true);
    return true;
}

static int before_him(const GuLogic *g, const GuPlayer *p, float most)        // whom he could take hold of
{
    const GuPeople *w = g->people;
    int found = -1;
    for (int i = 0; i < w->count; i++) {
        const GuPerson *a = &w->all[i];
        float d;
        if (!alive(a) || a->scenery || a->civil >= 0 || a->doing == GU_P_HELD || a->doing >= GU_P_FALLS || (d = flat(a->body.pos, p->body.pos)) > most || fabsf(a->body.pos[1] - p->body.pos[1]) > 30) continue;
        if (fabsf(AROUND(turn_of(a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2]) - p->turn)) > 1.2f || !grabs(a)) continue;
        most = d;
        found = i;
    }
    return found;
}

// Somebody who does not know that Trane is right behind him
static int unaware(const GuLogic *g, const GuPlayer *p)
{
    const GuPeople *w = g->people;
    float best = 84;
    int found = -1;
    if (p->doing != GU_ON_FOOT || !p->body.ground) return -1;
    for (int i = 0; i < w->count; i++) {
        const GuPerson *a = &w->all[i];
        float d;
        if (!alive(a) || a->foe != GU_NOBODY || a->side != GU_SIDE_THEM || a->scenery || a->civil >= 0 || is_dog(a) || a->tough || a->climbs || a->doing != GU_P_STANDS) continue;
        if ((d = flat(a->body.pos, p->body.pos)) > best || fabsf(a->body.pos[1] - p->body.pos[1]) > 30) continue;
        if (fabsf(AROUND(turn_of(p->body.pos[0] - a->body.pos[0], p->body.pos[2] - a->body.pos[2]) - a->turn)) < 1.9f) continue;        // he would see him
        if (fabsf(AROUND(turn_of(a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2]) - p->turn)) > 1.3f) continue;
        best = d;
        found = i;
    }
    return found;
}

static bool room_above(const GuLogic *g, const GuPlayer *p)
{
    float up[3] = { 0, GU_TRANE_HEIGHT - p->body.height, 0 };
    GuHit h;
    if (up[1] <= 0) return true;
    gu_collide_trace(g->level->collide, p->body.pos, up, GU_TRANE_RADIUS - 1, p->body.height, &h);
    return h.part >= 1;
}

// In his half of the scene. Where he is comes from the other half, if he is the one who is held
static void step_held(GuLogic *g, GuPlayer *p, int me, const float *way, float dt)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[me];
    float wish[3] = { 0 }, at[3];
    if (!w->grab || w->grabbed != me) { a->doing = GU_P_FIGHTS; return; }
    if (dt <= 0) return;
    if (w->grab == GU_GRAB_SPECIAL) { step_his_half(g, a, dt); return; }
    if (w->grabber) {
        a->turn = p->turn;
        belongs(w, p, a, at);
        for (int k = 0; k < 3; k += 2) wish[k] = clamp((at[k] - a->body.pos[k]) / dt, -500, 500);
    } else for (int k = 0; k < 3; k += 2) wish[k] = clamp(way[k] / dt, -300, 300);
    a->waitGround = 0;
    go(g, a, wish, dt);
}

static void follow_him(GuLogic *g, GuPlayer *p, float dt)       // Trane is held: he goes where the other one takes him
{
    GuPeople *w = g->people;
    GuPerson *a = other_one(g);
    float at[3];
    p->turn = a->turn;
    belongs(w, p, a, at);
    p->steered = true;
    for (int k = 0; k < 3; k += 2) p->drive[k] = clamp((at[k] - p->body.pos[k]) / dt, -500, 500);
}

static void blow(GuLogic *g, GuPlayer *p, int n)
{
    GuPeople *w = g->people;
    if (!pair(g, p, BLOWS[n].name, BLOWS[n].rate, false, HELD_AT)) { let_loose(g, p); return; }
    w->grab = GU_GRAB_HITS;
    w->blow = n;
    gu_logic_noise(g, n == 1 || n == 3 ? "kick_swish" : "punch_swish", p->body.pos, 0.7f);
    gu_logic_say(g, w->grabber ? GU_TRANE : w->grabbed, n == 1 || n == 3 ? "EKK" : "EPH");
}

static void finish(GuLogic *g, GuPlayer *p)             // the two are apart again, and the other one goes down
{
    GuPeople *w = g->people;
    GuPerson *a = other_one(g);
    char name[40];
    int n = w->blow;
    snprintf(name, sizeof(name), "r_grabf_%s", BLOWS[n].name);
    a->turn = p->turn;
    a->backwards = BLOWS[n].backwards;
    a->flung = BLOWS[n].flung;
    a->hit = false;                             // he lies on his face
    a->time = 0;
    a->doing = GU_P_FALLS;
    if (!play_named(a, name, 1, true)) { a->backwards = false; play_named(a, "r4_highb", 1, true); }
    if (a->health <= 0 && !a->tough) dies(g, a, false);
    snprintf(name, sizeof(name), "tr_grabf_%s", BLOWS[n].name);
    w->grab = GU_GRAB_ENDS;
    if (!gu_player_act(p, &w->trane, gu_bank_find(&w->bank, name), 1.2f)) let_loose(g, p);
}

static void lost_him(GuLogic *g, GuPlayer *p)           // he has torn himself away
{
    GuPeople *w = g->people;
    GuPerson *a = other_one(g);
    let_loose(g, p);
    thud(g, p->body.pos, GU_LEFT_HAND, true);
    if (w->grabber) player_does(g, p, "r2_highf", 1.3f, 1);
    else if (play_named(a, "r3_highf", 1, true)) { a->doing = GU_P_REELS; a->time = 0; a->cool = 1.2f; w->safe = 0.6f; }
}

static void struggle(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    GuPeople *w = g->people;
    GuPerson *a = other_one(g);
    float full = kind_of(a)->health, strong = (full >= 800 ? 1.5f : full >= 350 ? 1.2f : 1) * (0.5f + 0.5f * a->health / full);
    int side = u->stick[0] > 0.5f ? 1 : u->stick[0] < -0.5f ? -1 : 0;
    float taps = (float)u->punch + (float)u->kick;
    if (side && side != w->shaken) { w->shaken = side; taps++; }
    w->pull += 0.14f * taps - 0.55f * strong * dt;
    if (w->grabber ? w->pull <= -1 : w->pull >= 1) { lost_him(g, p); return; }
    if (w->grabber ? w->pull < 1 : w->pull > -1) return;
    w->grab = GU_GRAB_HOLDS;
    w->grabTime = 0;
    if (!pair(g, p, "idle", 1, true, HELD_AT)) let_loose(g, p);
}

// True: he is busy with it
static bool step_grab(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    GuPeople *w = g->people;
    bool jump = u->jumps && !w->jumped;
    w->jumped = u->jumps;
    w->jumpLate = false;
    if (w->grab == GU_GRAB_SPECIAL) { step_scene(g, p, u, dt); return w->grab != GU_GRAB_NONE; }
    if (w->grab) {
        GuPerson *a = other_one(g);
        bool together = w->grab >= GU_GRAB_TAKES && w->grab <= GU_GRAB_HITS;
        if (p->doing != GU_ACTING || g->health <= 0 || (together && (a->doing != GU_P_HELD || !a->here))) { let_loose(g, p); return false; }
        for (int k = 0; k < 2; k++) w->off[k] *= expf(-9 * dt);
        w->grabTime += dt;
        if (together && !w->grabber && dt > 0) follow_him(g, p, dt);
        switch (w->grab) {
        case GU_GRAB_REACHES: {
            float away = flat(a->body.pos, p->body.pos), to = turn_of(a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2]);
            p->steered = p->frame < 18;
            if (p->frame < 18) {
                turn_to(&p->turn, to, dt * 12);
                float fast = clamp((away - TAKEN_AT) / fmaxf((18 - p->frame) / (GU_ANIM_FPS * p->actRate), 0.05f), -60, 360);
                p->drive[0] = -sinf(to) * fast;
                p->drive[2] = cosf(to) * fast;
            } else if (!w->landed) {
                w->landed = true;
                bool ready = a->doing == GU_P_STANDS || a->doing == GU_P_FIGHTS || a->doing == GU_P_REELS || (a->doing == GU_P_ATTACKS && a->hit);
                if (alive(a) && ready && away < 72 && seize(g, p, w->grabbed, true)) return true;
            }
            if (p->ended) let_loose(g, p);
            return w->grab != GU_GRAB_NONE;
        }
        case GU_GRAB_TAKES:
            if (!p->ended) return true;
            w->pull = w->grabber && a->health < kind_of(a)->health * 0.35f ? 1 : 0;           // who can hardly stand does not pull any more
            w->grab = GU_GRAB_PULLS;
            if (!pair(g, p, "struggle", 1.2f, true, HELD_AT)) let_loose(g, p);
            return true;
        case GU_GRAB_PULLS:
            g->prompt = "Tap \\{COMMAND_PUNCH} and \\{COMMAND_KICK}, shake the left stick";
            struggle(g, p, u, dt);
            return true;
        case GU_GRAB_HOLDS:
            if (!w->grabber) { if (w->grabTime > 0.25f) blow(g, p, w->blows >= 2 ? 1 : 0); return true; }
            g->prompt = w->blows >= 2 ? "\\{COMMAND_PUNCH}   Elbow      \\{COMMAND_KICK}   Knee      \\{COMMAND_USE}   Throw" : "\\{COMMAND_PUNCH}   Punch      \\{COMMAND_KICK}   Knee      \\{COMMAND_USE}   Throw";
            if (hypotf(u->push[0], u->push[2]) > 0.4f) turn_to(&p->turn, turn_of(u->push[0], u->push[2]), dt * 3);
            if (u->punch) blow(g, p, w->blows >= 2 ? 2 : 0);
            else if (u->kick) blow(g, p, w->blows >= 2 ? 3 : 1);
            else if (u->use) blow(g, p, 4);
            else if (w->grabTime > 4) lost_him(g, p);
            return true;
        case GU_GRAB_HITS: {
            int n = w->blow;
            if (!w->landed && p->frame >= BLOWS[n].at) {
                w->landed = true;
                thud(g, a->body.pos, n == 1 || n == 3 ? GU_RIGHT_FOOT : GU_RIGHT_HAND, false);
                gu_logic_say(g, w->grabber ? w->grabbed : GU_TRANE, "PGR");
                if (w->grabber) lose_health(g, a, (float)BLOWS[n].damage);
                else {
                    gu_logic_hurt_player(g, (float)BLOWS[n].damage, a->thing);
                    if (g->health <= 0) { let_loose(g, p); player_does(g, p, "r_deathf", 1, 5); return true; }
                }
            }
            if (!p->ended) return true;
            w->blows++;
            if (w->grabber && (BLOWS[n].last || (a->health <= 0 && !a->tough))) {
                if (!BLOWS[n].last) { w->blow = 3; }
                finish(g, p);
                return true;
            }
            if (!w->grabber && n == 1) {                        // enough: he lets him drop
                let_loose(g, p);
                player_does(g, p, "r4_highf", 1.1f, 2);
                w->front = true;
                return true;
            }
            w->grab = GU_GRAB_HOLDS;
            w->grabTime = 0;
            if (!pair(g, p, "idle", 1, true, HELD_AT)) let_loose(g, p);
            return true;
        }
        case GU_GRAB_KNOCKS: {
            float from = w->blow ? 42.0f : 21.0f, away = flat(a->body.pos, p->body.pos), to = turn_of(a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2]);
            p->steered = p->frame < from;
            if (p->frame < from) {
                turn_to(&p->turn, to, dt * 10);
                float fast = clamp((away - 40) / fmaxf((from - p->frame) / (GU_ANIM_FPS * p->actRate), 0.05f), -40, 260);
                p->drive[0] = -sinf(to) * fast;
                p->drive[2] = cosf(to) * fast;
            } else if (!w->landed) {
                w->landed = true;
                if (alive(a) && away < 70) {
                    gu_logic_noise(g, "paint_can_impact", a->body.pos, 1);
                    lose_health(g, a, a->health);
                    if (a->health <= 0) dies(g, a, false);
                }
            }
            if (p->ended) let_loose(g, p);
            return w->grab != GU_GRAB_NONE;
        }
        default:
            if (!p->ended) return true;
            let_loose(g, p);
            w->safe = 0.25f;
            return false;
        }
    }
    // Both buttons, in whichever order
    bool free_ = (p->doing == GU_ON_FOOT || (p->doing == GU_ACTING && w->attack >= 0 && w->attack < GU_GEAR_MOVES && w->button == 1 && p->frame < 10)) && p->body.ground && !gu_gear_heavy(g) && !g->bag && !g->graffiti->free.on && g->graffiti->at < 0;
    bool both = free_ && ((jump && (u->punches || u->punch)) || (u->punch && w->chord > 0));
    if (w->chord > 0 && (w->chord -= dt) <= 0) { w->chord = 0; w->jumpLate = !both; }
    if (!free_ || (!both && !jump)) return false;
    int behind = unaware(g, p), him = before_him(g, p, 118);
    if (behind < 0 && him < 0) return false;
    if (!both) { w->chord = 0.1f; return false; }       // the jump waits a moment
    w->chord = 0;
    if (!room_above(g, p)) return false;
    w->blow = behind >= 0 && flat(p->body.pos, w->all[behind].body.pos) > 58;
    w->grabber = true;
    w->grabbed = behind >= 0 ? behind : him;
    w->attack = -1;
    w->want = 0;
    w->grabTime = 0;
    if (behind >= 0 && w->blow && gu_bank_find(&w->bank, "tr_pistolwhip_step") < 0) w->blow = 0;
    if (gu_player_act(p, &w->trane, gu_bank_find(&w->bank, behind < 0 ? "tr_grabf_attempt" : w->blow ? "tr_pistolwhip_step" : "tr_pistolwhip"), behind < 0 ? 1.5f : 1.15f)) w->grab = behind < 0 ? GU_GRAB_REACHES : GU_GRAB_KNOCKS;
    w->landed = false;
    return w->grab != GU_GRAB_NONE;
}
