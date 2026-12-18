// See level_voices.h.
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "gu_people.h"
#include "gu_talk.h"
#include "level_voices.h"

#define AT_ONCE 5

// pause: seconds until anyone, and until the same person, may say such a thing again. near: heard at full volume up to here.
// first: the lower, the sooner it cuts off what the same person is saying.
static const struct { char what[4]; float any, each; short near_, far_; uint8_t first, chance; } RULES[] = {
    { "DIE", 0, 0, 500, 600, 1, 100 },    { "SCM", 0, 0, 600, 700, 1, 100 },    { "DWN", 0, 1, 400, 500, 1, 95 },
    { "ETH", 0, 1, 150, 700, 2, 75 },     { "EFL", 0, 1, 200, 1000, 2, 85 },    { "GSP", 0, 1, 300, 400, 2, 75 },     { "CHK", 1, 2, 300, 400, 2, 75 },
    { "PGH", 0, 1, 300, 400, 2, 95 },     { "PGR", 0, 1, 300, 400, 2, 95 },     { "PHH", 0, 1, 300, 400, 2, 95 },     { "PHR", 0, 1, 300, 400, 2, 95 },
    { "DFT", 10, 20, 500, 600, 3, 75 },   { "REP", 10, 15, 150, 500, 4, 75 },   { "FAL", 0, 120, 150, 500, 4, 75 },   { "SUC", 0, 0, 150, 500, 4, 75 },     { "GOT", 0, 60, 150, 500, 4, 75 },
    { "FSE", 0, 30, 600, 700, 5, 95 },    { "FHE", 0, 30, 600, 700, 6, 75 },    { "KIL", 0, 20, 500, 600, 6, 75 },    { "SLY", 0, 20, 400, 500, 6, 75 },
    { "TTP", 0, 60, 70, 500, 6, 75 },     { "THT", 5, 10, 200, 1000, 6, 75 },   { "NEF", 10, 15, 300, 2000, 6, 100 },
    { "GRP", 0, 10, 200, 500, 7, 75 },    { "HIT", 10, 30, 500, 600, 7, 75 },   { "LSE", 10, 20, 500, 600, 7, 75 },   { "TNT", 10, 30, 300, 500, 7, 75 },
    { "AMB", 10, 180, 900, 1000, 8, 75 }, { "BAT", 15, 30, 300, 2000, 8, 75 },  { "VCM", 10, 20, 300, 2000, 8, 75 },
    { "EBH", 0, 1, 200, 300, 9, 85 },     { "EBL", 0, 1, 200, 300, 9, 65 },     { "EHG", 0, 1, 300, 400, 9, 85 },     { "EJP", 0, 1, 300, 400, 9, 85 },
    { "EKK", 0, 1, 300, 400, 9, 85 },     { "EPH", 0, 1, 300, 400, 9, 85 },     { "ESP", 0, 1, 300, 400, 9, 85 },
};
#define RULE_COUNT (int)(sizeof(RULES) / sizeof(RULES[0]))

static GuShout    *s_shout;
static int         s_shouts;
static GuLogic    *s_logic;
static GuDialogue *s_lines;
static float      *s_rest;              // for each rule: anyone, Trane, then each person
static int         s_each;
static struct { GuSample *sample; GuVoice voice; int who, rule, line; float age; } s_now[AT_ONCE];
static float       s_me[3], s_ear[3];
static bool        s_busy, s_paused;

void level_voices_read(const void *ddb, size_t size)
{
    free(s_shout);
    s_shouts = gu_talk_shouts(ddb, size, &s_shout);
}

static void end(int i)
{
    if (s_now[i].sample) gu_sample_free(s_now[i].sample);       // stops it, too
    memset(&s_now[i], 0, sizeof(s_now[i]));
    s_now[i].line = -1;
}

void level_voices_hush(void)
{
    for (int i = 0; i < AT_ONCE; i++) end(i);
    if (s_rest) memset(s_rest, 0, (size_t)(s_each * RULE_COUNT) * sizeof(float));
}

void level_voices_open(GuLogic *g, GuDialogue *lines)
{
    s_logic = g;
    s_lines = lines;
    s_each = g->people->count + 2;
    free(s_rest);
    s_rest = calloc((size_t)(s_each * RULE_COUNT), sizeof(float));
    s_paused = s_busy = false;
    level_voices_hush();
}

void level_voices_close(void)
{
    level_voices_hush();
    free(s_rest);
    s_rest = NULL;
    s_lines = NULL;
}

void level_voices_pause(bool paused)
{
    if (paused == s_paused) return;
    s_paused = paused;
    for (int i = 0; i < AT_ONCE; i++) if (s_now[i].voice) gu_sound_pause(s_now[i].voice, paused);
}

static bool place(int who, float *at)
{
    if (who == GU_TRANE) memcpy(at, s_me, 12);
    else if (who < 0 || who >= s_logic->people->count || !s_logic->people->all[who].here) return false;
    else memcpy(at, s_logic->people->all[who].body.pos, 12);
    at[1] += 60;
    return true;
}

static float away(const float *a) { return sqrtf((a[0] - s_ear[0]) * (a[0] - s_ear[0]) + (a[1] - s_ear[1]) * (a[1] - s_ear[1]) + (a[2] - s_ear[2]) * (a[2] - s_ear[2])); }

static bool fits(const GuShout *t, const char *what, const char *voice, int foe)
{
    return !strcmp(t->what, what) && !strncmp(t->who, voice, 3) && (!t->only[0] || (foe != GU_NOBODY && gu_people_called(s_logic, foe, t->only)));
}

static int foe_of_trane(void)           // the nearest one who is after him
{
    const GuPeople *w = s_logic->people;
    float best = 600;
    int n = GU_NOBODY;
    for (int i = 0; i < w->count; i++) {
        const GuPerson *a = &w->all[i];
        float d = hypotf(a->body.pos[0] - s_me[0], a->body.pos[2] - s_me[2]);
        if (a->here && a->foe == GU_TRANE && d < best) { best = d; n = i; }
    }
    return n;
}

static int choose(const char *what, int who, int rule)          // any of them, but not the one that was said last
{
    static int last[RULE_COUNT + 1];
    const char *voice = who == GU_TRANE ? "TRN" : s_logic->people->all[who].voice;
    int count = 0, foe = who == GU_TRANE ? foe_of_trane() : GU_NOBODY, only = -1;
    if (!voice[0]) return -1;
    for (int i = 0; i < s_shouts; i++) if (fits(&s_shout[i], what, voice, foe)) { if (i + 1 == last[rule]) only = i; else count++; }
    if (!count) return only;
    int n = rand() % count;
    for (int i = 0; i < s_shouts; i++) if (i + 1 != last[rule] && fits(&s_shout[i], what, voice, foe) && n-- == 0) { last[rule] = i + 1; return i; }
    return -1;
}

void level_voices_say(const GuDo *d)
{
    float at[3];
    int rule = 0, slot = -1, who = d->thing;
    if (!s_rest || !s_lines || !d->text || !place(who, at)) return;
    while (rule < RULE_COUNT && strcmp(RULES[rule].what, d->text)) rule++;
    if (rule == RULE_COUNT || away(at) > RULES[rule].far_ || rand() % 100 >= RULES[rule].chance) return;
    if (s_busy && RULES[rule].first > 2 && RULES[rule].first < 9) return;
    float *rest = s_rest + rule * s_each, *mine = &rest[who == GU_TRANE ? 1 : who + 2];
    if (rest[0] > 0 || *mine > 0) return;
    for (int i = 0; i < AT_ONCE; i++) if (s_now[i].sample && s_now[i].who == who) {
        if (RULES[s_now[i].rule].first <= RULES[rule].first) return;
        slot = i;
    }
    for (int i = 0; i < AT_ONCE && slot < 0; i++) if (!s_now[i].sample) slot = i;
    for (int i = 0; i < AT_ONCE && slot < 0; i++) if (RULES[s_now[i].rule].first > RULES[rule].first) slot = i;
    if (slot < 0) return;
    int line = choose(d->text, who, rule);
    if (line < 0) return;
    end(slot);
    GuSample *a = gu_dialogue_load(s_lines, s_shout[line].line);
    if (!a) return;
    GuSoundParams p;
    gu_sound_default_params(&p);
    p.volume = 100;
    p.is3D = true;
    memcpy(p.pos, at, 12);
    p.minDist = RULES[rule].near_;
    p.maxDist = RULES[rule].far_;
    s_now[slot].sample = a;
    s_now[slot].who = who;
    s_now[slot].rule = rule;
    s_now[slot].line = line;
    s_now[slot].voice = gu_sound_play(a, &p, GU_SOUND_VOICE);
    if (!s_now[slot].voice) { end(slot); return; }
    rest[0] = RULES[rule].any;
    *mine = RULES[rule].each;
}

void level_voices_step(const GuPlayer *p, const float *ear, bool busy, float dt)
{
    memcpy(s_me, p->body.pos, 12);
    memcpy(s_ear, ear, 12);
    s_busy = busy;
    if (!s_rest || s_paused) return;
    for (int i = 0; i < s_each * RULE_COUNT; i++) if (s_rest[i] > 0) s_rest[i] -= dt;
    for (int i = 0; i < AT_ONCE; i++) {
        float at[3];
        if (!s_now[i].sample) continue;
        if (!gu_sound_playing(s_now[i].voice)) { end(i); continue; }
        if (place(s_now[i].who, at)) gu_sound_set_pos(s_now[i].voice, at);
    }
}
