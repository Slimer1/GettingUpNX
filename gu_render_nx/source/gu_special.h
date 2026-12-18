// The moves in which one person has hold of Trane and both play their half: slams, throws, chokes, headlocks.
// A part of gu_people.c. The moves, their speeds and how much they hurt are the game's own (its a_*.csv and
// GScript_Rhapsody\*.cpp); those marked with a * have damage that could not be found, so it is a guess.
// The two halves were made in one place: where each of them stands is in the animation, so both follow it from there.
#pragma once

#define MOVE_SPECIALS 3000      // in place of a number of an attack
#define AT_THE_END 9

typedef struct { const char *his, *trane; float rate; } Half;
typedef struct {
    uint8_t  fight;
    GuAttack begins;            // what he reaches out with
    uint8_t  behind;            // 1 = only from behind, 2 = he goes around him first
    Half     part[4];
    int8_t   holds, times;      // this part comes so many times, and Trane can shake himself off in it. -1 = none
    const char *hisEnd, *traneEnd;
    bool     lies;              // Trane, afterwards
    struct { int8_t part; uint8_t frame, amount; } hurt[3];
} Special;

#define BEGINS(anim, rate, from, to, near, far, reach, bias) { "", anim, rate, from, to, GU_LEFT_HAND | GU_RIGHT_HAND, 4, 0, near, far, reach, bias, GU_AT_STANDING, 1, 0, { -1, -1, -1, -1 } }
static const Special SPECIALS[] = {
    { GU_FIGHT_VANR, BEGINS("thg_bullrush_attempt", 1, 30, 50, 0, 115, 50, 5), 0, { { "gb_bullrush", "gr_bullrush_react", 1 } }, -1, 0, NULL, NULL, true, { { 0, 65, 20 } } },
    { GU_FIGHT_VANR, BEGINS("sp_legthrow_attempt", 1.2f, 36, 60, 0, 110, 56, 5), 0, { { "gb_legthrow", "gr_legthrow", 1 } }, -1, 0, NULL, "r_legthrow", true, { { AT_THE_END, 0, 15 } } },            // *
    { GU_FIGHT_VANR_HEAVY, BEGINS("thg_bullrush_attempt", 1, 30, 50, 0, 115, 50, 5), 0, { { "gb_bullrush", "gr_bullrush_react", 1 } }, -1, 0, NULL, NULL, true, { { 0, 65, 20 } } },
    { GU_FIGHT_VANR_HEAVY, BEGINS("thg_bearhug_attempt", 1, 30, 55, 0, 110, 44, 4), 0, { { "gb_bearhug", "gr_bearhug", 0.9f }, { "gb_bearhug_loop", "gr_bearhug_loop", 0.9f }, { "gb_bearhug_end", "gr_bearhug_end", 0.9f } }, 1, 3, NULL, NULL, true, { { 1, 37, 8 }, { 2, 45, 10 } } },     // *
    { GU_FIGHT_VANR_HEAVY, BEGINS("wwa_kneeslam_attempt", 1, 17, 34, 0, 120, 48, 4), 0, { { "gb_kneeslam_grab", "gr_kneeslam_grab", 0.6f } }, -1, 0, "wwa_kneeslam_end", "r4_highf", true, { { AT_THE_END, 0, 25 } } },
    { GU_FIGHT_VANR_BOSS, BEGINS("sp_bodypress_attempt", 1, 32, 50, 0, 110, 44, 4), 0, { { "gb_bodypress", "gr_bodypress", 1 } }, -1, 0, "sp_bodypress_end", "r_bodypress", true, { { AT_THE_END, 0, 50 } } },
    { GU_FIGHT_VANR_BOSS, BEGINS("thg_headlock_attempt", 1, 30, 50, 0, 110, 54, 5), 0, { { "gb_headlock", "gr_headlock", 1 }, { "gb_headlock_punchhead", "gr_headlock_punchhead", 1 }, { "gb_headlock_end", "gr_headlock_end", 1 } }, 1, 3, NULL, NULL, true, { { 1, 14, 8 }, { 2, 20, 10 } } },    // *
    { GU_FIGHT_VANR_BOSS, BEGINS("thg_bullrush_attempt", 1, 30, 50, 0, 115, 50, 5), 0, { { "gb_bullrush", "gr_bullrush_react", 1 } }, -1, 0, NULL, NULL, true, { { 0, 65, 20 } } },
    { GU_FIGHT_GUARD, BEGINS("c1_tackle_attempt", 1, 19, 48, 90, 170, 58, 3), 0, { { "gb_tackle_f", "gr_tackle_f", 1 } }, -1, 0, "r_onfronttostand", NULL, true, { { 0, 20, 15 } } },
    { GU_FIGHT_GUARD, BEGINS("c1_liftthrow_attempt", 1, 24, 44, 0, 90, 47, 3), 0, { { "gb_liftthrow", "gr_liftthrow", 1 } }, -1, 0, "c1_liftthrow_end", "r_backfall", true, { { AT_THE_END, 0, 15 } } },     // *
    { GU_FIGHT_GUARD_HEAVY, BEGINS("ogh_legcrack_attempt", 1, 30, 56, 0, 100, 63, 4), 0, { { "gb_legcrack", "gr_legcrack", 1 } }, -1, 0, "ogh_legcrack_end", "r_legcrack_end", true, { { 0, 40, 30 } } },        // *
    { GU_FIGHT_SILVER, BEGINS("sgl_suplex_attempt", 1.3f, 60, 84, 0, 85, 30, 5), 2, { { "gb_suplex", "gr_suplex", 1 } }, -1, 0, "r_onfronttostand", "r_suplex", true, { { 0, 106, 20 } } },
    { GU_FIGHT_SILVER_HEAVY, BEGINS("ogh_legcrack_attempt", 1, 30, 56, 0, 100, 63, 3), 0, { { "gb_legcrack", "gr_legcrack", 1 } }, -1, 0, "ogh_legcrack_end", "r_legcrack_end", true, { { 0, 40, 30 } } },       // *
    { GU_FIGHT_MANFRED, BEGINS("pc_powerslam_attempt", 1, 26, 46, 0, 110, 46, 4), 0, { { "gb_powerslam", "gr_powerslam", 1 } }, -1, 0, "pc_powerslam_end", "r_powerslam_end", true, { { AT_THE_END, 0, 25 } } },
    { GU_FIGHT_CHIEF, BEGINS("pc_powerslam_attempt", 1, 26, 46, 0, 115, 46, 6), 0, { { "gb_powerslam", "gr_powerslam", 1 } }, -1, 0, "pc_powerslam_end", "r_powerslam_end", true, { { AT_THE_END, 0, 25 } } },
    { GU_FIGHT_CHIEF, BEGINS("pc_headbutt_attempt", 1.3f, 28, 50, 0, 115, 52, 6), 0, { { "gb_headbutt", "gr_headbutt", 1.2f } }, -1, 0, "pc_headbutt_recovery", "r_headbutt_end", true, { { 0, 30, 20 } } },
    { GU_FIGHT_CHIEF, BEGINS("pc_powerslam_attempt", 1, 26, 46, 0, 115, 40, 6), 0, { { "gb_dread", "gr_dread", 1 }, { "gb_dread_idle", "gr_dread_idle", 1.2f }, { "gb_dread_slam", "gr_dread_slam", 1 } }, 1, 2, "pc_dread_slam_end", "r_dread_slam_end", true, { { AT_THE_END, 0, 75 } } },
    { GU_FIGHT_SECURITY, BEGINS("scy_flashlightwhack_attempt", 1.2f, 38, 66, 0, 85, 60, 4), 0, { { "gb_flashlightwhack", "gr_flashlightwhack", 1 } }, -1, 0, "scy_flashlightwhack_end", "r_flashlightwhack_end", true, { { 0, 60, 20 } } },
    { GU_FIGHT_SHANNA, BEGINS("sr_kick_attempt", 1.1f, 15, 34, 0, 115, 34, 6), 0, { { "gb_kick", "gr_kick", 1 } }, -1, 0, "sr_kick_end", "r_kick_end", true, { { AT_THE_END, 0, 30 } } },
    { GU_FIGHT_SPLEEN, BEGINS("sp_powerbomb_attempt", 1, 32, 52, 0, 110, 46, 7), 0, { { "gb_powerbomb", "gr_powerbomb", 1 } }, -1, 0, "sp_powerbomb_end", "r_powerbomb", true, { { 0, 98, 25 } } },
    { GU_FIGHT_SPLEEN, BEGINS("sp_bodypress_attempt", 1, 32, 50, 0, 95, 44, 15), 0, { { "gb_bodypress", "gr_bodypress", 1 } }, -1, 0, "sp_bodypress_end", "r_bodypress", true, { { AT_THE_END, 0, 50 } } },
    { GU_FIGHT_SPLEEN, BEGINS("sp_dreadmove_attempt", 1, 36, 60, 0, 95, 42, 8), 0, { { "gb_dreadmove", "gr_dreadmove", 1.2f } }, -1, 0, NULL, NULL, true, { { 0, 90, 15 }, { 0, 140, 15 } } },               // *
    { GU_FIGHT_VANDAL_SQUAD, BEGINS("vs_stun_attempt", 1.1f, 20, 40, 0, 100, 42, 5), 0, { { "gb_stun", "gr_stun", 1 } }, -1, 0, "vs_stun_end", "r_stun_end", true, { { 0, 56, 10 }, { 0, 117, 25 } } },
    { GU_FIGHT_VS_BOSS, BEGINS("vsb_choke_attempt", 1, 25, 46, 0, 130, 55, 8), 0, { { "gb_vsb_choke", "gr_vsb_choke", 1 }, { "gb_vsb_choke_loop", "gr_vsb_choke_loop", 0.7f } }, 1, 4, "vsb_choke_end", "r_vsb_choke_end", true, { { 1, 33, 10 }, { AT_THE_END, 0, 60 } } },
    { GU_FIGHT_MIKE, BEGINS("wm_whitemikeslam_attempt", 1, 23, 46, 0, 115, 40, 8), 0, { { "gb_whitemikeslam", "gr_whitemikeslam", 1 } }, -1, 0, "wm_whitemikeslam_end", NULL, true, { { 0, 130, 30 } } },
    { GU_FIGHT_MIKE, BEGINS("thg_bearhug_attempt", 0.9f, 30, 55, 0, 120, 44, 7), 0, { { "gb_bearhug", "gr_bearhug", 0.9f }, { "gb_bearhug_loop", "gr_bearhug_loop", 0.9f }, { "gb_bearhug_end", "gr_bearhug_end", 0.9f } }, 1, 3, NULL, NULL, true, { { 1, 37, 8 }, { 2, 45, 10 } } },       // *
    { GU_FIGHT_KRY, BEGINS("kry1_cheapshot_attempt", 1, 14, 34, 0, 90, 40, 6), 1, { { "gb_cheapshot", "gr_cheapshot", 1 } }, -1, 0, "kry1_cheapshot_end", "r_cheapshot_end", true, { { 0, 26, 5 }, { 0, 93, 25 } } },
    { GU_FIGHT_MEAT, BEGINS("mw_hookpunchl_attempt", 1.4f, 60, 88, 0, 105, 76, 5), 0, { { "gb_hookpunchl", "gr_hookpunchl", 0.8f } }, -1, 0, "mw_hookpunchl_recover", "r4_highf", true, { { 0, 34, 15 } } },
    { GU_FIGHT_WELDER, BEGINS("thg_headlock_attempt", 1, 17, 46, 0, 110, 40, 5), 0, { { "gb_clothesline", "gr_clothesline", 0.8f } }, -1, 0, "we_clothesline_end", NULL, true, { { 0, 57, 15 } } },            // *
    { GU_FIGHT_JANITOR, BEGINS("jan_rollerheadhook_attempt", 1.2f, 47, 75, 0, 130, 88, 5), 0, { { "gb_rollerheadhook", "gr_rollerheadhook", 1 } }, -1, 0, "jan_rollerheadhook_end", "r_rollerheadhook_end", true, { { AT_THE_END, 0, 15 } } },
    { GU_FIGHT_DIP, BEGINS("dip_beltlow", 1.1f, 42, 70, 40, 115, 62, 6), 0, { { "gb_beltsweep", "gr_beltsweep", 1 } }, -1, 0, "dip_beltsweep_end", "r_beltsweep", true, { { AT_THE_END, 0, 15 } } },
    { GU_FIGHT_CONWORKER, BEGINS("tr_grapplehead_attempt", 1, 20, 44, 0, 90, 52, 4), 0, { { "gb_throw", "gr_throw", 1 } }, -1, 0, NULL, NULL, true, { { 0, 75, 30 } } },
};
#define SPECIAL_COUNT (int)(sizeof(SPECIALS) / sizeof(SPECIALS[0]))

// Which way someone is turned in this frame of an animation, and where he is, to the left and ahead
static float yaw_in(GuSkin *s, int anim, float frame, float *at)
{
    const GuAnimBinding *b = gu_skin_bind(s, anim);
    GuAnimKey k;
    if (at) at[0] = at[1] = 0;
    if (!b || b->origin < 0) return 0;
    gu_anim_sample(&s->bank->all[anim].anim, b->origin, frame, &k);
    if (at && k.hasPos) { at[0] = k.pos[0]; at[1] = k.pos[2]; }
    return k.hasRot ? AROUND(2 * atan2f(k.rot[1], k.rot[3])) : 0;
}

static void turned(float *turn, float by, GuPose *pose) { if (fabsf(by) > 0.01f) { *turn = AROUND(*turn + by); pose->changed = true; } }

static void settle(GuPerson *a)         // the way the animation has turned him becomes his own
{
    if (!a->scene) return;
    a->scene = false;
    turned(&a->turn, yaw_in(a->skin, a->anim, a->frame, NULL), &a->pose);
}

static bool play_scene(GuPerson *a, const char *name, float rate)       // he goes on looking the way he does
{
    int n = name ? gu_bank_find(a->skin->bank, name) : -1;
    settle(a);
    if (!gu_skin_bind(a->skin, n)) return false;
    turned(&a->turn, -yaw_in(a->skin, n, 0, NULL), &a->pose);
    play(a, n, rate, true);
    a->scene = true;
    return true;
}

static bool knows(GuPeople *w, GuPerson *a, const Special *s)
{
    if (!gu_skin_bind(a->skin, gu_bank_find(&w->bank, s->begins.anim))) return false;
    for (int i = 0; i < 4 && s->part[i].his; i++)
        if (!gu_skin_bind(a->skin, gu_bank_find(&w->bank, s->part[i].his)) || !gu_skin_bind(&w->trane, gu_bank_find(&w->bank, s->part[i].trane))) return false;
    return true;
}

static int choose_special(GuLogic *g, const GuPlayer *p, GuPerson *a, float away)
{
    GuPeople *w = g->people;
    int all = 0, found[SPECIAL_COUNT], count = 0;
    bool seen = cosf(turn_of(a->body.pos[0] - p->body.pos[0], a->body.pos[2] - p->body.pos[2]) - p->turn) > -0.2f;      // Trane looks at him
    for (int i = 0; i < SPECIAL_COUNT; i++) {
        const Special *s = &SPECIALS[i];
        if (s->fight != kind_of(a)->fight || away < s->begins.near_ || away > s->begins.far_ || (seen && s->behind == 1) || !knows(w, a, s)) continue;
        found[count++] = i;
        all += s->begins.bias;
    }
    int n = (int)(gu_logic_chance(g) * all);
    for (int i = 0; i < count; i++) if ((n -= SPECIALS[found[i]].begins.bias) < 0) return MOVE_SPECIALS + found[i];
    return -1;
}

static void scene_place(const GuPeople *w, const float *in, float *out)         // from the animations to the world
{
    float s = sinf(w->sceneTurn), c = cosf(w->sceneTurn);
    out[0] = w->sceneAt[0] + in[0] * c - in[1] * s;
    out[1] = w->sceneAt[1] + in[0] * s + in[1] * c;
}

static bool scene_part(GuLogic *g, GuPlayer *p)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[w->grabbed];
    const Half *h = &SPECIALS[w->special].part[w->part];
    if (!gu_player_act(p, &w->trane, gu_bank_find(&w->bank, h->trane), h->rate) || !play_named(a, h->his, h->rate, true)) return false;
    a->turn = p->turn = w->sceneTurn;
    p->steered = true;
    memset(p->drive, 0, sizeof(p->drive));
    a->pose.changed = true;
    w->struck = 0;
    return true;
}

static bool room_for_two(const GuLogic *g, const GuPlayer *p, const GuPerson *a)
{
    return (p->doing == GU_ON_FOOT || p->doing == GU_ACTING) && p->body.ground && p->body.height >= GU_TRANE_HEIGHT - 5 && fabsf(a->body.pos[1] - p->body.pos[1]) < 25 && g->health > 0;
}

static bool scene_begin(GuLogic *g, GuPlayer *p, int me, int which)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[me];
    const Special *s = &SPECIALS[which];
    if (!room_for_two(g, p, a)) return false;
    int his = gu_bank_find(&w->bank, s->part[0].his), trane = gu_bank_find(&w->bank, s->part[0].trane);
    float at[2], mine[2], place[2], yaw = yaw_in(a->skin, his, 0, at);
    yaw_in(&w->trane, trane, 0, mine);
    settle(a);
    w->sceneTurn = AROUND(turn_of(p->body.pos[0] - a->body.pos[0], p->body.pos[2] - a->body.pos[2]) - (hypotf(mine[0] - at[0], mine[1] - at[1]) > 15 ? turn_of(mine[0] - at[0], mine[1] - at[1]) : yaw));
    float c = cosf(w->sceneTurn), t = sinf(w->sceneTurn);
    w->sceneAt[0] = p->body.pos[0] - (mine[0] * c - mine[1] * t);
    w->sceneAt[1] = p->body.pos[2] - (mine[0] * t + mine[1] * c);
    scene_place(w, at, place);
    w->off[0] = a->body.pos[0] - place[0];
    w->off[1] = a->body.pos[2] - place[1];
    w->goal[0] = p->body.pos[0];
    w->goal[1] = p->body.pos[2];
    w->grabber = false;
    w->grabbed = me;
    w->special = which;
    w->part = w->rounds = 0;
    w->pull = w->grabTime = w->owed = 0;
    w->shaken = w->want = 0;
    w->attack = -1;
    w->evading = false;
    gu_gear_drop(g, p);
    gu_gear_lose(g, me, false);
    if (!scene_part(g, p)) return false;
    w->grab = GU_GRAB_SPECIAL;
    a->doing = GU_P_HELD;
    a->climbs = 0;
    a->wants = -1;
    thud(g, p->body.pos, GU_LEFT_HAND, true);
    gu_logic_say(g, me, "ESP");
    return true;
}

static void scene_hurt(GuLogic *g, GuPlayer *p, int n)
{
    GuPeople *w = g->people;
    int amount = SPECIALS[w->special].hurt[n].amount;
    if (!amount) return;
    thud(g, p->body.pos, amount > 12 ? GU_RIGHT_FOOT : GU_RIGHT_HAND, false);
    gu_logic_say(g, GU_TRANE, amount > 20 ? "PGH" : "PGR");
    w->owed += (float)amount;
    if (w->owed < g->health) { gu_logic_hurt_player(g, w->owed, w->all[w->grabbed].thing); w->owed = 0; }       // what would kill him waits until he lies there
}

static void settle_trane(GuPeople *w, GuPlayer *p)
{
    if (w->turned == p->act + 1 && p->doing == GU_ACTING) turned(&p->turn, yaw_in(&w->trane, p->act, p->frame, NULL), &p->pose);
    w->turned = 0;
}

static void trane_goes_on(GuPeople *w, GuPlayer *p, int anim)       // before another one begins: he goes on looking the way he does
{
    w->turned = p->act + 1;
    settle_trane(w, p);
    turned(&p->turn, -yaw_in(&w->trane, anim, 0, NULL), &p->pose);
    w->turned = anim + 1;
}

static bool on_his_back(const GuPeople *w, const GuPlayer *p)
{
    float way[3];
    return !gu_pose_chest(&p->pose, w->trane.mesh, way) || way[1] > 0;
}

static void scene_over(GuLogic *g, GuPlayer *p, bool loose)     // loose: he has torn himself away
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[w->grabbed];
    const Special *s = &SPECIALS[w->special];
    float owed = w->owed;
    w->grab = GU_GRAB_NONE;
    w->owed = 0;
    w->safe = 0.4f;
    p->steered = false;
    w->turned = p->act + 1;
    if (a->doing == GU_P_HELD) {
        a->scene = true;                        // both halves are turned as the scene has them
        settle(a);
        a->doing = GU_P_FIGHTS;
        a->cool = 1.2f + gu_logic_chance(g);
        if (loose ? play_named(a, "r3_highf", 1, true) : play_scene(a, s->hisEnd, 1)) { a->doing = GU_P_REELS; a->time = 0; }
    }
    if (loose || !s->lies || p->doing != GU_ACTING) {
        settle_trane(w, p);
        gu_player_stop(p, w->moves);
        if (loose) { thud(g, p->body.pos, GU_LEFT_HAND, true); gu_logic_say(g, GU_TRANE, "ESP"); }
        return;
    }
    int end = s->traneEnd ? gu_bank_find(&w->bank, s->traneEnd) : -1;
    if (gu_skin_bind(&w->trane, end)) {
        trane_goes_on(w, p, end);
        gu_player_act(p, &w->trane, end, 1);
    }
    w->down = 2;
    w->time = 0;
    w->flat = true;
    if (owed > 0) {
        gu_logic_hurt_player(g, owed, a->thing);
        if (g->health <= 0) { w->down = 5; gu_logic_say(g, GU_TRANE, "DIE"); gu_logic_say(g, w->grabbed, "KIL"); }
    }
}

static void step_scene(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    GuPeople *w = g->people;
    GuPerson *a = &w->all[w->grabbed];
    const Special *s = &SPECIALS[w->special];
    float at[2], to[2];
    if (p->doing != GU_ACTING || g->health <= 0 || a->doing != GU_P_HELD || !a->here) { scene_over(g, p, true); return; }
    if (dt <= 0) return;
    w->safe = 0.3f;
    w->grabTime += dt;
    for (int k = 0; k < 2; k++) {               // something is in his way: then it happens here
        w->sceneAt[k] += p->body.pos[2 * k] - w->goal[k];
        w->off[k] *= expf(-9 * dt);
    }
    for (int i = 0; i < 3; i++) if (s->hurt[i].amount && s->hurt[i].part == w->part && !(w->struck & 1 << i) && p->frame >= s->hurt[i].frame) { w->struck |= (uint8_t)(1 << i); scene_hurt(g, p, i); }
    if (w->part == s->holds) {
        int side = u->stick[0] > 0.5f ? 1 : u->stick[0] < -0.5f ? -1 : 0;
        float taps = (float)u->punch + (float)u->kick;
        if (side && side != w->shaken) { w->shaken = side; taps++; }
        w->pull = fmaxf(w->pull + 0.1f * taps - 0.25f * dt, 0);
        g->prompt = "Tap \\{COMMAND_PUNCH} and \\{COMMAND_KICK}, shake the left stick";
        if (w->pull >= 1) { scene_over(g, p, true); return; }
    }
    if (p->ended) {
        if (w->part == s->holds && ++w->rounds < s->times) gu_logic_say(g, GU_TRANE, "CHK");
        else w->part++;
        if (w->part == 4 || !s->part[w->part].his || !scene_part(g, p)) {
            for (int i = 0; i < 3; i++) if (s->hurt[i].part == AT_THE_END) scene_hurt(g, p, i);
            scene_over(g, p, false);
            return;
        }
    }
    yaw_in(&w->trane, p->act, p->frame, at);
    scene_place(w, at, to);
    p->steered = true;
    for (int k = 0; k < 2; k++) {
        p->drive[2 * k] = clamp((to[k] - p->body.pos[2 * k]) / dt, -700, 700);
        w->goal[k] = p->body.pos[2 * k] + p->drive[2 * k] * dt;
    }
}

static void step_his_half(GuLogic *g, GuPerson *a, float dt)
{
    GuPeople *w = g->people;
    float at[2], to[2], wish[3] = { 0 };
    a->turn = w->sceneTurn;
    yaw_in(a->skin, a->anim, a->frame, at);
    scene_place(w, at, to);
    for (int k = 0; k < 2; k++) wish[2 * k] = clamp((to[k] + w->off[k] - a->body.pos[2 * k]) / dt, -700, 700);
    a->waitGround = 0;
    go(g, a, wish, dt);
}
