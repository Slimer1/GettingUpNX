// Painting. See gu_graffiti.h.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_file.h"
#include "gu_gpu.h"
#include "gu_logic_load.h"
#include "gu_graffiti_in.h"
#include "gu_gear.h"
#include "gu_people.h"
#include "gu_logic_in.h"
#include "gu_particles.h"

#define CELL        (GU_QUAD / GU_QUAD_CELLS)
// From tagareas.xml
#define RADIUS      17.5f
#define ENOUGH      0.85f       // so much of it done is all of it
#define FILLS       2.0f        // a second
#define FILLS_SLOW  1.5f
#define DRIP_WARN   1.5f      // DripWarningTime: the can warns. Complex designs 1.25
#define DRIP_WARN_COMPLEX 1.25f
#define DRIP_TRIGGER 1.0f     // DripsDefinition TriggerTime: then it runs
#define DRIP_LENGTH 25.0f     // DripStreakDefinition: how long, how wide, in how many seconds
#define DRIP_WIDTH  4.0f
#define DRIP_TIME   3.0f
#define PER_QUAD    4.5f        // seconds. Quicker than that is "fast"
// Guesses
#define CAN_SPEED   130.0f
#define STANDS_OFF  34.0f       // how far from the wall he stands
#define EMPTY_AFTER 9.0f        // seconds until the can has no pressure left. It comes back three times as fast
#define FAR_AWAY    4000.0f

// ---- loading ----

static int kept(GuLogic *g, In *in, Text t)
{
    if (!t.n || t.n > 60) return 0;
    g->text = grow(in, g->text, g->textCount, t.n + 1, 1);
    if (!in->ok) return 0;
    int at = g->textCount;
    for (uint32_t i = 0; i < t.n; i++) g->text[at + i] = (char)(t.s[i] >= 'A' && t.s[i] <= 'Z' ? t.s[i] + 32 : t.s[i]);
    g->textCount += (int)t.n + 1;
    return at;
}

static void links(GuLogic *g, In *in, GuRange *r, In v)
{
    uint32_t n = 1;
    if (!number(v)) { u32(&v); n = u32(&v); }
    if (r->count && r->first + r->count != g->idCount) return;
    if (!r->count) r->first = g->idCount;
    for (; n && v.ok && v.end - v.p >= 4; n--) {
        g->ids = grow(in, g->ids, g->idCount, 1, 4);
        if (!in->ok) return;
        g->ids[g->idCount++] = u32(&v);
        r->count++;
    }
}

static int figure(In v)         // "6", or a number
{
    if (number(v)) { uint32_t n = u32(&v); return n < 100 ? (int)n : 0; }
    Text t = text(&v);
    int n = 0;
    for (uint32_t i = 0; i < t.n && t.s[i] >= '0' && t.s[i] <= '9' && n < 100; i++) n = n * 10 + t.s[i] - '0';
    return n;
}

static void read_controller(GuLogic *g, In *in, GuTag *q, In v)
{
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        Text k = text(&v);
        In w = inside(&v);
        if (!v.ok) return;
        if (!is(k, "Tag Type")) continue;
        q->kindText = kept(g, in, text(&w));    // "Aerosol", then its own settings in a bag
        u32(&w);
        for (uint32_t m = u32(&w); m && w.ok; m--) {
            Text s = text(&w);
            In x = inside(&w);
            if (!w.ok) break;
            if (is(s, "Preset Tag") && !number(x)) q->presetText = kept(g, in, text(&x));
            else if (is(s, "Completion Timer")) q->seconds = real(x);
        }
    }
}

static void read_percents(GuLogic *g, In *in, GuThing *t, In v, const char *level_)        // what is triggered when so much is done
{
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        GuTimed e = { .time = 100 };
        for (uint32_t m = u32(&v); m && v.ok; m--) {
            Text k = text(&v);
            In w = inside(&v);
            if (!v.ok) return;
            if (is(k, level_)) { In f = w; uint32_t level = u32(&w); e.time = level <= 100 ? (float)level : real(f); }     // some have it as a whole number
            else if (number(w)) { In id = w; if (u32(&id) != GU_NOTHING) links(g, in, &e.ids, w); }
        }
        if (!e.ids.count) continue;
        if (!t->timed.count) t->timed.first = g->timedCount;
        g->timed = grow(in, g->timed, g->timedCount, 1, sizeof(GuTimed));
        if (!in->ok) return;
        g->timed[g->timedCount++] = e;
        t->timed.count++;
    }
}

bool gu_graffiti_read(GuLogic *g, In *in, GuThing *t, Text p, In v)
{
    GuGraffiti *a = g->graffiti;
    if (t->kind == GU_T_TAG_DONE && is(p, "ITaggingAreas")) { links(g, in, &t->objects, v); return true; }
    if (t->kind == GU_T_OBJECTIVE && is(p, "ID string") && !number(v)) {
        Text s = text(&v);
        g->text = grow(in, g->text, g->textCount, s.n + 1, 1);
        if (!in->ok || !s.n) return true;
        t->text = g->textCount;
        memcpy(g->text + t->text, s.s, s.n);
        g->textCount += (int)s.n + 1;
        return true;
    }
    if (t->kind == GU_T_OBJECTIVE && is(p, "Display time")) { t->seconds = real(v); if (!(t->seconds > 0.5f && t->seconds < 60)) t->seconds = 5; return true; }
    if (t->kind == GU_T_FREE || t->kind == GU_T_FREE_BOUND || t->kind == GU_T_FREE_SKETCH) {
        if (is(p, "Free Form Type") || is(p, "Free Form Types")) t->number = (int)u32(&v) & 31;
        else if (is(p, "Amount to place") || is(p, "Piece Limit")) t->count = (int)u32(&v);
        else if (is(p, "Time limit")) t->seconds = real(v);
        else if (is(p, "Trigger on start")) links(g, in, &t->objects, v);
        else if (is(p, "Trigger on success") || is(p, "Trigger when placed")) links(g, in, &t->after, v);
        else if (is(p, "Trigger on fail")) links(g, in, &t->skipped, v);
        else if (is(p, "Status Trigger")) read_percents(g, in, t, v, "Status");
        else if ((is(p, "Free form controller") || is(p, "FreeFormChallenge Link")) && number(v)) t->target = (int)u32(&v);
        else if (is(p, "Bound Height")) t->bound.height = real(v);
        else if (is(p, "Bound Width")) t->bound.width = real(v);
        else if (is(p, "Bound Depth")) t->bound.length = real(v);       // along the wall
        else return false;
        return true;
    }
    if (t->kind != GU_T_TAG) return false;
    if (!a->count || a->tags[a->count - 1].thing != g->count) {
        a->tags = grow(in, a->tags, a->count, 1, sizeof(GuTag));
        if (!in->ok) return true;
        a->tags[a->count++] = (GuTag){ .thing = g->count, .width = 4, .height = 2, .art = -1, .enemy = -1 };
    }
    GuTag *q = &a->tags[a->count - 1];
    if (is(p, "Max Width")) q->width = figure(v);
    else if (is(p, "Max Height")) q->height = figure(v);
    else if (is(p, "Base Position")) q->base = figure(v);
    else if (is(p, "Options") && number(v)) q->npc = u32(&v) & 1;
    else if (is(p, "Mission objective?")) q->objective = yes(v);
    else if (is(p, "Complete Enemy Tag")) q->noEnemy = !yes(v);
    else if (is(p, "Enemy Tag Texture") && !number(v)) q->enemyText = kept(g, in, text(&v));
    else if (is(p, "Tag Controller")) read_controller(g, in, q, v);
    else if (is(p, "Triggers")) read_percents(g, in, t, v, "Trigger percentage level");
    else if (is(p, "Send Detach Triggers")) links(g, in, &q->attach, v);        // this is what the game calls the ones for when he begins
    else if (is(p, "Detach Triggers")) links(g, in, &q->detach, v);
    else if (is(p, "Did Go Big Triggers")) links(g, in, &q->big, v);
    else if (is(p, "Not Go Big Triggers")) links(g, in, &q->little, v);
    else if (is(p, "Under Time Triggers")) links(g, in, &q->fast, v);
    else if (is(p, "Over Time Triggers")) links(g, in, &q->slow, v);
    else if (is(p, "Under Drips Triggers")) links(g, in, &q->clean, v);
    else if (is(p, "Over Drips Triggers")) links(g, in, &q->messy, v);
    else return false;
    return true;
}

void gu_graffiti_prepare(GuLogic *g)
{
    GuGraffiti *a = g->graffiti;
    a->at = a->near_ = -1;
    a->light = 1;
    gu_freeform_prepare(g);
    for (int i = 0; i < a->count; i++) {
        GuTag *t = &a->tags[i];
        if (t->width < 1 || t->width > 8) t->width = 4;
        if (t->height < 1 || t->height > 8) t->height = 2;
    }
}

void gu_graffiti_free(GuGraffiti *a)
{
    if (!a) return;
    gu_freeform_free(&a->free);
    for (int i = 0; i < a->count; i++) free(a->tags[i].paint);
    for (int i = 0; i < a->artCount; i++) free(a->art[i].weight);
    free(a->tags); free(a->art);
    memset(a, 0, sizeof(*a));
}

static void weigh(const GuTexture *t, int width, int height, uint8_t *weight)           // the mean alpha of each cell
{
    int mip = 0;
    while (mip + 1 < t->mips && t->width >> mip > 128) mip++;
    uint32_t w = t->width >> mip ? t->width >> mip : 1, h = t->height >> mip ? t->height >> mip : 1;
    uint8_t *rgba = malloc((size_t)w * h * 4);
    if (!rgba) return;
    gu_texture_decode(t, mip, rgba);
    for (int y = 0; y < height; y++) for (int x = 0; x < width; x++) {
        uint32_t x0 = (uint32_t)x * w / (uint32_t)width, x1 = (uint32_t)(x + 1) * w / (uint32_t)width, y0 = (uint32_t)y * h / (uint32_t)height, y1 = (uint32_t)(y + 1) * h / (uint32_t)height, sum = 0, n = 0;
        for (uint32_t v = y0; v <= y1 && v < h; v++) for (uint32_t u = x0; u <= x1 && u < w; u++, n++) sum += rgba[4 * (v * w + u) + 3];
        weight[y * width + x] = (uint8_t)(n ? sum / n : 0);
    }
    free(rgba);
}

// _f is the paint, _u the sketch. Those of the level are in its pak, what Trane has in his book is in the textures folder
int gu_graffiti_picture(GuGraffiti *a, const Files *f, const char *name, const char *end, int width, int height, uint8_t *weight)
{
    char path[120];
    snprintf(path, sizeof(path), "textures\\tag_art\\%s%s.stx", name, end);
    const GuPakRecord *r = gu_pak_find(f->records, f->count, path);
    GuTexture t;
    void *own = NULL;
    const void *data = r && r->size ? r->data : NULL;
    size_t size = r ? r->size : 0;
    int id = 0;
    if (!data && gu_file_exists(path) && gu_file_load(path, &own, &size, 0)) data = own;
    if (!data) { if (weight) a->missing++; return 0; }
    if (gu_texture_parse(data, size, &t)) {
        id = gu_gpu_texture(&t);
        if (weight) weigh(&t, width, height, weight);
    }
    free(own);
    return id;
}

static void find_size(Xml x, const char *name, GuTagArt *r, char (*file)[40], int *files)
{
    char s[40];
    Xml t;
    while (next_tag(&x, "TagArea", &t)) {
        if (!value_of(&t, "Name", s, sizeof(s)) || strcmp(s, name)) continue;
        r->width = number_of(&t, "Width", 4);
        r->height = number_of(&t, "Height", 2);
        r->slow = value_of(&t, "Complex", s, sizeof(s)) && s[0] == 't';
        Xml rest = { t.end, x.end }, until = rest, q;
        if (next_tag(&until, "TagArea", &q)) rest.end = q.p;
        until = rest;
        if (next_tag(&until, "MultiTag", &q)) { r->across = number_of(&q, "Width", 1); r->down = number_of(&q, "Height", 1); }
        for (until = rest; *files < 8 && next_tag(&until, "Texture", &q); ) if (value_of(&q, "File", file[*files], 40)) (*files)++;
        until = rest;
        if (next_tag(&until, "Color", &q)) { r->color[0] = (uint8_t)number_of(&q, "red", 240); r->color[1] = (uint8_t)number_of(&q, "green", 240); r->color[2] = (uint8_t)number_of(&q, "blue", 240); }
        return;
    }
}

GuBook gu_book;

// "at_tranem01_01_f2" is that piece in its third set of colours. Its sketch ends in _u2 then
static int add_art(GuGraffiti *a, const Files *f, Xml x, const char *name, bool enemy)
{
    char base[40], paint[8] = "_f", lines[8] = "_u";
    size_t long_ = strlen(name);
    snprintf(base, sizeof(base), "%s", name);
    if (!enemy && long_ > 3 && long_ < sizeof(base) && !strncmp(name + long_ - 3, "_f", 2)) { base[long_ - 3] = 0; paint[2] = lines[2] = name[long_ - 1]; }
    GuTagArt r = { .width = 4, .height = 2, .across = 1, .down = 1, .color = { 240, 240, 240 } };
    char file[8][40] = { { 0 } }, s[40];
    int files = 0;
    for (int i = 0; i < a->artCount; i++) if (!strcmp(a->art[i].name, name)) return i;
    snprintf(r.name, sizeof(r.name), "%s", name);
    if (enemy) {
        Xml t;
        while (next_tag(&x, "EnemyTag", &t)) if (value_of(&t, "texture", s, sizeof(s)) && !strcmp(s, name)) { r.width = number_of(&t, "width", 4); r.height = number_of(&t, "height", 2); break; }
    } else find_size(x, base, &r, file, &files);
    if (!files || paint[2]) { snprintf(file[0], 40, "%s", base); files = 1; }
    if (r.across < 1 || r.down < 1 || r.across * r.down > 8) r.across = r.down = 1;
    if (r.width < 1 || r.width > 8 || r.height < 1 || r.height > 8) { r.width = 4; r.height = 2; }
    if (files > r.across * r.down) files = r.across * r.down;
    int w = r.width * GU_QUAD_CELLS, h = r.height * GU_QUAD_CELLS, all = w * r.across;
    uint8_t *part = malloc((size_t)(w * h));
    r.weight = calloc((size_t)(all * h * r.down), 1);
    GuTagArt *more = realloc(a->art, (size_t)(a->artCount + 1) * sizeof(GuTagArt));
    if (more) a->art = more;
    if (!part || !r.weight || !more) { free(part); free(r.weight); return -1; }
    for (int i = 0; i < files; i++) {
        memset(part, 255, (size_t)(w * h));
        r.fill[i] = gu_graffiti_picture(a, f, file[i], enemy ? "" : paint, w, h, part);
        if (!enemy) r.sketch[i] = gu_graffiti_picture(a, f, file[i], lines, 0, 0, NULL);
        for (int y = 0; y < h; y++) memcpy(r.weight + ((i / r.across) * h + y) * all + (i % r.across) * w, part + y * w, (size_t)w);
    }
    for (int i = 0; i < all * h * r.down; i++) r.whole += r.weight[i];
    free(part);
    a->art[a->artCount] = r;
    return a->artCount++;
}

static bool right_kind(const char *name, const char *any)
{
    bool can = name[0] == 'a', roller = !strncmp(name, "ru_", 3), paper = !strncmp(name, "wp_", 3);
    return !strcmp(any, "any") ? can || roller : !strcmp(any, "roller") ? roller : !strncmp(any, "wheat", 5) ? paper : can;
}

// One of those he has chosen in his black book, if there is room for it
static bool chosen(const GuTag *t, const char *any, int index, Xml x, char *out, size_t size)
{
    const char *fits[GU_BOOK_PICKS];
    int count = 0;
    for (int i = 0; i < GU_BOOK_PICKS; i++) {
        const char *name = gu_book.pick[GU_BOOK_PIECES][i], *end = strrchr(name, '_');
        char s[40];
        Xml at = x, q;
        if (!end || !right_kind(name, any)) continue;
        while (next_tag(&at, "TagArea", &q)) {
            if (!value_of(&q, "Name", s, sizeof(s)) || strlen(s) != (size_t)(end - name) || strncmp(s, name, strlen(s))) continue;
            if (number_of(&q, "Width", 4) <= t->width && number_of(&q, "Height", 2) <= t->height) fits[count++] = name;
            break;
        }
    }
    if (!count) return false;
    snprintf(out, size, "%s", fits[index % count]);
    size_t n = strlen(out);
    if (n > 2 && !strcmp(out + n - 2, "_f")) out[n - 2] = 0;
    return true;
}

// The level leaves it to the player. This takes the largest that fits, of the newest he has by then
static bool choose(const GuTag *t, const char *any, int mission, int index, Xml x, char *out, size_t size)
{
    char s[40];
    int best = -1, same = 0;
    for (int pass = 0; pass < 2; pass++) {
        Xml at = x, q;
        int n = 0;
        while (next_tag(&at, "TagArea", &q)) {
            if (!value_of(&q, "Name", s, sizeof(s))) continue;
            const char *m = strstr(s, "_tranem");
            bool roller = !strncmp(s, "ru_", 3), paper = !strncmp(s, "wp_", 3);
            if (!m || strstr(s, "multi") || !right_kind(s, any)) continue;
            int of = atoi(m + 7), w = number_of(&q, "Width", 4), h = number_of(&q, "Height", 2);
            if (of > (mission < 1 ? 1 : mission > 11 ? 11 : mission) + (roller || paper ? 5 : 0) || w > t->width || h > t->height) continue;
            int good = w * h * 100 + of;
            if (!pass) { if (good > best) { best = good; same = 1; } else if (good == best) same++; }
            else if (good == best && n++ == index % same) { snprintf(out, size, "%s", s); return true; }
        }
        if (best < 0) return false;
    }
    return false;
}

static int cells(const GuTagArt *r) { return r->width * r->across * r->height * r->down * GU_QUAD_CELLS * GU_QUAD_CELLS; }

void gu_graffiti_load(GuLogic *g, const char *pak, const GuPakRecord *records, int count)
{
    GuGraffiti *a = g->graffiti;
    Files f = { records, count };
    Xml x = { 0 };
    const char *m = strstr(pak, "res_m");
    int mission = m ? atoi(m + 5) : 1;
    for (int i = 0; i < count; i++) if (records[i].size && strstr(records[i].name, "gameinfo\\tagareas.xml")) x = (Xml){ (const char *)records[i].data, (const char *)records[i].data + records[i].size };
    if (!x.p) return;
    gu_freeform_load(g, mission, records, count, x.p, x.end);
    for (int i = 0; i < a->count; i++) {
        GuTag *t = &a->tags[i];
        const char *preset = g->text + t->presetText, *enemy = g->text + t->enemyText;
        char name[40];
        if (*enemy && strcmp(enemy, "at_blank_01")) t->enemy = add_art(a, &f, x, enemy, true);
        if (*preset && strcmp(preset, "none")) t->art = add_art(a, &f, x, preset, false);
        else if (chosen(t, t->kindText ? g->text + t->kindText : "any", i, x, name, sizeof(name)) || choose(t, t->kindText ? g->text + t->kindText : "any", mission, i, x, name, sizeof(name))) t->art = add_art(a, &f, x, name, false);
        if (t->art < 0) continue;
        t->paint = calloc((size_t)cells(&a->art[t->art]), 1);
        if (!t->paint) t->art = -1;
    }
}

// ---- playing ----

static int tag_of(const GuLogic *g, int thing)
{
    for (int i = 0; i < g->graffiti->count; i++) if (g->graffiti->tags[i].thing == thing) return i;
    return -1;
}

// Where it is on the wall: x from -half to half, y from low to high
static void extent(const GuTag *t, const GuTagArt *r, float *half, float *low, float *high)
{
    int h = r->height * r->down;
    *half = r->width * r->across * GU_QUAD / 2;
    *low = t->base ? (t->base - 1) * GU_QUAD : h < 3 ? GU_QUAD : 0;
    *high = *low + h * GU_QUAD;
}

static void on_wall(const float *m, const float *pos, float *out)       // x, y, and how far in front of it
{
    float d[3] = { pos[0] - m[9], pos[1] - m[10], pos[2] - m[11] };
    for (int i = 0; i < 3; i++) {
        const float *r = m + 3 * i;
        float l = r[0] * r[0] + r[1] * r[1] + r[2] * r[2];
        out[i] = l > 1e-9f ? (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / l : 0;
    }
}

static void percent(GuLogic *g, GuTag *t, float was)                    // what is triggered on the way
{
    GuRange r = g->things[t->thing].timed;
    float a = was > 0 ? was / ENOUGH * 100 : -1, b = t->finished ? 101 : t->done / ENOUGH * 100;
    for (int k = r.first; k < r.first + r.count; k++) if (g->timed[k].time > a && g->timed[k].time <= b) gu_logic_send_all(g, g->timed[k].ids, t->thing, false);
}

static void finish(GuLogic *g, GuTag *t, bool his, float was)
{
    GuGraffiti *a = g->graffiti;
    if (t->finished) return;
    t->finished = true;
    if (his) {
        const GuTagArt *r = &a->art[t->art];
        bool fast = t->time < PER_QUAD * r->width * r->across * r->height * r->down, clean = t->drips < 3;
        a->finished++;
        gu_logic_say(g, GU_TRANE, "SUC");
        a->news = 0;
        a->newsFast = fast;
        a->newsClean = clean;
        gu_logic_send_all(g, t->big, t->thing, false);          // he always takes the largest
        gu_logic_send_all(g, fast ? t->fast : t->slow, t->thing, false);
        gu_logic_send_all(g, clean ? t->clean : t->messy, t->thing, false);
    }
    percent(g, t, was);
    t->done = 1;
    gu_logic_send_all(g, g->things[t->thing].after, t->thing, false);
}

void gu_graffiti_finish(GuLogic *g, int thing)
{
    int i = tag_of(g, thing);
    if (i >= 0) finish(g, &g->graffiti->tags[i], false, g->graffiti->tags[i].done);
}

bool gu_graffiti_paint(GuLogic *g, int thing, float dt)
{
    int i = tag_of(g, thing);
    if (i < 0) return true;
    GuTag *t = &g->graffiti->tags[i];
    if (t->finished) return true;
    float was = t->done, all = t->seconds > 0.5f ? t->seconds : 1.5f * t->width * t->height;
    t->begun = true;
    t->done += dt / all;
    if (t->done >= ENOUGH) { finish(g, t, false, was); return true; }
    percent(g, t, was);
    return false;
}

// The paint in the air between the can and the wall: the game's "paintwide01-program", its rate set while he sprays
static void mist(GuLogic *g, bool on, const float *m, const uint8_t *color)
{
    GuGraffiti *a = g->graffiti;
    if (!on) { if (a->mist >= 0) gu_particles_stop(a->mist); a->mist = -1; return; }
    float n[3] = { m[6], m[7], m[8] }, l = sqrtf(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]), e[12];
    if (l < 1e-4f) return;
    for (int k = 0; k < 3; k++) n[k] /= l;
    float in[3] = { -n[0], -n[1], -n[2] }, up[3] = { 0, 1, 0 }, side[3];
    side[0] = up[1] * in[2] - up[2] * in[1]; side[1] = up[2] * in[0] - up[0] * in[2]; side[2] = up[0] * in[1] - up[1] * in[0];
    float s = sqrtf(side[0] * side[0] + side[1] * side[1] + side[2] * side[2]);
    if (s < 1e-3f) { side[0] = 1; side[1] = side[2] = 0; s = 1; }
    for (int k = 0; k < 3; k++) side[k] /= s;
    up[0] = in[1] * side[2] - in[2] * side[1]; up[1] = in[2] * side[0] - in[0] * side[2]; up[2] = in[0] * side[1] - in[1] * side[0];
    float x = a->can[0], y = a->can[1];
    memcpy(e, side, 12); memcpy(e + 3, up, 12); memcpy(e + 6, in, 12);
    float r0 = sqrtf(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]), r1 = sqrtf(m[3] * m[3] + m[4] * m[4] + m[5] * m[5]);
    for (int k = 0; k < 3; k++) e[9 + k] = m[9 + k] + m[k] / (r0 > 1e-4f ? r0 : 1) * x + m[3 + k] / (r1 > 1e-4f ? r1 : 1) * y + n[k] * 22;
    if (a->mist < 0 || !gu_particles_alive(a->mist)) {
        a->mist = gu_particles_start(gu_particles_find("paintwide01-program"), e, 1, -1);
        gu_particles_tint(a->mist, color);
    } else gu_particles_move(a->mist, e);
    gu_particles_rate(a->mist, 60);
}

static void let_go(GuLogic *g, GuPlayer *p)
{
    GuGraffiti *a = g->graffiti;
    mist(g, false, NULL, NULL);
    if (a->at < 0) return;
    GuTag *t = &a->tags[a->at];
    a->at = -1;
    a->spraying = false;
    p->steered = p->loops = false;
    if (!g->people->down) gu_player_stop(p, g->people->moves);
    gu_logic_send_all(g, t->detach, t->thing, false);
}

static void spray(GuLogic *g, GuPlayer *p, GuTag *t, const GuTagArt *r, float half, float high, float dt, bool moves)
{
    GuGraffiti *a = g->graffiti;
    int across = r->width * r->across * GU_QUAD_CELLS, down = r->height * r->down * GU_QUAD_CELLS;
    float was = t->done, sum = 0, under = 0;
    for (int y = 0; y < down; y++) for (int x = 0; x < across; x++) {
        uint8_t *c = &t->paint[y * across + x];
        float dx = half - (x + 0.5f) * CELL - a->can[0], dy = high - (y + 0.5f) * CELL - a->can[1], d = sqrtf(dx * dx + dy * dy);
        if (d < RADIUS + CELL / 2) {
            float k = d < RADIUS * 0.6f ? 1 : 1 - (d - RADIUS * 0.6f) / (RADIUS * 0.4f + CELL / 2);
            if (d < CELL) under = *c / 255.0f;
            float v = *c + 255 * k * dt * 2 * (r->slow ? FILLS_SLOW : FILLS) + gu_logic_chance(g);
            *c = (uint8_t)(v > 255 ? 255 : v);
        }
        sum += *c * r->weight[y * across + x] / 255.0f;
    }
    t->done = r->whole > 0 ? sum / r->whole : 1;
    // Paint runs where the can lingers over paint that is already done: holding still, or moving it too slowly
    float speed = dt > 0 ? hypotf(a->can[0] - a->lastCan[0], a->can[1] - a->lastCan[1]) / dt : 0, warn = r->slow ? DRIP_WARN_COMPLEX : DRIP_WARN;
    (void)moves;
    a->still = under > 0.95f && speed < RADIUS * 1.2f ? a->still + dt : fmaxf(a->still - 2 * dt, 0);
    if (a->still > warn + DRIP_TRIGGER) {
        a->still = warn;                                        // lingering on: another one each second
        t->drips++;
        gu_logic_noise(g, "spray_drip", p->body.pos, 0.6f);
        gu_logic_say(g, GU_TRANE, "FAL");
        if (a->dripCount < GU_MAX_DRIPS)
            a->drip[a->dripCount++] = (GuDrip){ a->can[0] + 10 * gu_logic_chance(g) - 5, a->can[1], 0, DRIP_LENGTH * (0.7f + 0.6f * gu_logic_chance(g)), a->at, { r->color[0], r->color[1], r->color[2] } };
    }
    a->dripWarn = a->still > warn;
    a->lastCan[0] = a->can[0];
    a->lastCan[1] = a->can[1];
    if (t->done >= ENOUGH) finish(g, t, true, was); else percent(g, t, was);
}

static int nearest_tag(const GuLogic *g, const float *pos)
{
    const GuGraffiti *a = g->graffiti;
    float best = 1e9f, m[12], at[3], half, low, high;
    int found = -1;
    for (int i = 0; i < a->count; i++) {
        const GuTag *t = &a->tags[i];
        int by = g->things[t->thing].enabler;
        if (t->npc || t->finished || t->art < 0 || !gu_logic_there(g, t->thing) || (by >= 0 && !g->now[by].enabled)) continue;
        gu_logic_place(g, t->thing, m);
        on_wall(m, pos, at);
        extent(t, &a->art[t->art], &half, &low, &high);
        if (at[2] < 0 || at[2] > 85 || fabsf(at[0]) > half + 20 || at[1] < low - 130 || at[1] > high - 30) continue;
        float d = at[2] + fabsf(at[0]) * 0.1f;
        if (d < best) { best = d; found = i; }
    }
    return found;
}

static int paint_anim(const GuPeople *w, const char *high, int column)  // a few levels only have the ones with his left hand, two have none
{
    char name[32];
    snprintf(name, sizeof(name), "tr_graff_%s_%02d", high, column);
    int n = gu_bank_find(&w->bank, name);
    if (n >= 0) return n;
    snprintf(name, sizeof(name), "tr_grafflh_%s_%02d", high, column);
    if ((n = gu_bank_find(&w->bank, name)) < 0) n = gu_bank_find(&w->bank, "tr_graff_stand_fill");
    return n;
}

static void take_pose(GuLogic *g, GuPlayer *p, float up, float off)     // he reaches for where the can points
{
    GuGraffiti *a = g->graffiti;
    GuPeople *w = g->people;
    int high = (int)(up / 14), column = off > 10 ? 0 : off < -10 ? 2 : 1;      // three heights of three rows, from the top, of three: left to right
    if (high < 0) high = 0;
    if (high > 8) high = 8;
    int want = high / 3 * 10 + (2 - high % 3) * 3 + column;
    if (want == a->pose) return;
    int n = paint_anim(w, want < 10 ? "crouch" : want < 20 ? "stand" : "reach", want % 10);
    if (gu_skin_bind(&w->trane, n) && n != p->act) { p->act = n; p->frame = 0; p->pose.changed = true; }
    a->pose = want;
}

void gu_graffiti_step(GuLogic *g, GuPlayer *p, const GuUse *u, float dt)
{
    GuGraffiti *a = g->graffiti;
    GuPeople *w = g->people;
    float m[12], at[3], half, low, high;
    a->news += dt;
    a->near_ = -1;
    a->spraying = false;
    gu_freeform_clock(g, dt);
    for (int i = 0; i < a->dripCount; i++) if (a->drip[i].length < a->drip[i].full) a->drip[i].length += dt * a->drip[i].full / DRIP_TIME;
    for (int i = 0; i < a->count; i++) if (i != a->at && a->tags[i].shown > 0) a->tags[i].shown = fmaxf(a->tags[i].shown - dt, 0);
    if (a->at < 0) {
        bool ledge = p->doing == GU_HUGGING && p->move == GU_MOVE_HUG;          // still on a narrow ledge, face to the wall
        bool can = ((p->doing == GU_ON_FOOT && p->body.ground) || ledge) && !w->down && w->attack < 0 && !w->guarding;
        if (a->free.on || !can || (a->near_ = nearest_tag(g, p->body.pos)) < 0) { gu_freeform_step(g, p, u, can, dt); return; }
        if (!g->prompt) g->prompt = "Hold \\{COMMAND_RELOAD}   Paint";
        a->tags[a->near_].shown = fminf(a->tags[a->near_].shown + 4 * dt, 0.5f);
        if (!u->paint) return;
        if (ledge) { p->doing = GU_ON_FOOT; p->ledgeAct = true; }
        if (!gu_player_act(p, &w->trane, paint_anim(w, "stand", 4), 1)) { if (ledge) { p->doing = GU_HUGGING; p->ledgeAct = false; } return; }
        GuTag *t = &a->tags[a->at = a->near_];
        gu_logic_place(g, t->thing, m);
        on_wall(m, p->body.pos, at);
        extent(t, &a->art[t->art], &half, &low, &high);
        a->can[0] = fmaxf(-half, fminf(half, at[0]));
        a->can[1] = fmaxf(low, fminf(high, at[1] + 62));
        a->pressure = 1;
        a->still = 0;
        a->pose = -1;
        t->begun = true;
        gu_logic_noise(g, "spray_can_shake_1", p->body.pos, 0.8f);
        gu_logic_send_all(g, t->attach, t->thing, false);
    }
    GuTag *t = &a->tags[a->at];
    const GuTagArt *r = &a->art[t->art];
    if (!u->paint || p->doing != GU_ACTING || w->down || t->finished || !gu_logic_there(g, t->thing)) { let_go(g, p); return; }
    g->prompt = NULL;
    gu_logic_place(g, t->thing, m);
    on_wall(m, p->body.pos, at);
    extent(t, r, &half, &low, &high);
    t->shown = fminf(t->shown + 3 * dt, 1);
    t->time += dt;
    // Seen from in front of the wall, its x goes to the left
    a->can[0] = fmaxf(-half, fminf(half, a->can[0] - u->stick[0] * CAN_SPEED * dt));
    a->can[1] = fmaxf(low, fminf(high, a->can[1] + u->stick[1] * CAN_SPEED * dt));
    // He goes along, and reaches for it
    float off = a->can[0] - at[0], aim = fabsf(off) > 26 ? off - (off > 0 ? 26 : -26) : 0, in = STANDS_OFF - at[2], l = hypotf(m[0], m[2]), f = hypotf(m[6], m[8]);
    p->steered = p->loops = true;
    p->ended = false;
    for (int k = 0; k < 3; k += 2)
        p->drive[k] = fmaxf(-150, fminf(150, aim * 8)) * m[k] / (l > 0.1f ? l : 1) + fmaxf(-90, fminf(90, in * 5)) * m[6 + k] / (f > 0.1f ? f : 1);
    p->turn = atan2f(m[6], -m[8]);              // his back to the camera
    take_pose(g, p, a->can[1] - at[1], off);
    bool painting = u->punches && a->pressure > 0;
    float wall[12];
    memcpy(wall, m, 48);
    if (painting) {
        a->spraying = true;
        a->pressure -= dt / (EMPTY_AFTER * (1 + 0.25f * g->gear->boosts));
        spray(g, p, t, r, half, high, dt, hypotf(u->stick[0], u->stick[1]) > 0.25f);
        if (t->finished) { let_go(g, p); gu_logic_noise(g, "graff_finish", p->body.pos, 1); }
    } else if (!u->punches) a->pressure = fminf(a->pressure + 3 * dt / EMPTY_AFTER, 1);
    if (!painting) {                            // not spraying: the paint settles
        a->dripWarn = false;
        a->still = fmaxf(a->still - 2 * dt, 0);
        memcpy(a->lastCan, a->can, sizeof(a->can));
    }
    if (a->at >= 0) mist(g, painting, wall, r->color);
}

bool gu_graffiti_view(const GuLogic *g, float *middle, float *away, float *turn)
{
    const GuGraffiti *a = g->graffiti;
    float m[12], half, low, high;
    if (a->at < 0 && a->free.on) { gu_freeform_view(g, middle, away, turn); return true; }
    if (a->at < 0) return false;
    const GuTag *t = &a->tags[a->at];
    extent(t, &a->art[t->art], &half, &low, &high);
    gu_logic_place(g, t->thing, m);
    float x = half > 140 ? fmaxf(-half + 110, fminf(half - 110, a->can[0])) : a->can[0] * 0.3f, y = high - low > 130 ? a->can[1] * 0.7f + (low + high) * 0.15f : (low + high) / 2;
    for (int k = 0; k < 3; k++) middle[k] = m[9 + k] + m[k] * x + m[3 + k] * y;
    *away = fmaxf(130, fminf(210, 60 + half));
    *turn = atan2f(m[6], -m[8]);
    return true;
}

void gu_graffiti_start(GuLogic *g)
{
    GuGraffiti *a = g->graffiti;
    a->at = a->near_ = -1;
    a->mist = -1;
    a->spraying = false;
    a->dripCount = a->finished = 0;
    a->news = 1e6f;
    gu_freeform_start(g);
    for (int i = 0; i < a->count; i++) {
        GuTag *t = &a->tags[i];
        t->done = t->time = t->shown = 0;
        t->drips = 0;
        t->begun = t->finished = false;
        if (t->paint) memset(t->paint, 0, (size_t)cells(&a->art[t->art]));
    }
}

// ---- drawing ----

#define CORNERS 1536
static struct { GuVertex v[CORNERS]; int n, texture; } s_batch;

void gu_graffiti_flush(void)
{
    if (s_batch.n) gu_gpu_triangles(s_batch.texture, s_batch.v, s_batch.n);
    s_batch.n = 0;
}

static const float WHOLE[4] = { 0, 0, 1, 1 };

void gu_graffiti_quad(const float *m, int texture, float left, float right, float top, float bottom, float out, const float *uv, const uint8_t *rgb, const float *alpha)
{
    static const int ORDER[6] = { 0, 1, 2, 2, 1, 3 };
    if (texture != s_batch.texture || s_batch.n + 6 > CORNERS) { gu_graffiti_flush(); s_batch.texture = texture; }
    for (int i = 0; i < 6; i++) {
        int c = ORDER[i];
        GuVertex *v = &s_batch.v[s_batch.n++];
        float x = c & 1 ? right : left, y = c & 2 ? bottom : top;
        for (int k = 0; k < 3; k++) { v->pos[k] = m[9 + k] + m[k] * x + m[3 + k] * y + m[6 + k] * out; v->color[k] = rgb[k]; }
        v->uv[0] = uv[c & 1 ? 2 : 0];
        v->uv[1] = uv[c & 2 ? 3 : 1];
        v->color[3] = (uint8_t)(alpha[c] * 255);
    }
}

static void draw_whole(const float *m, const GuTagArt *r, const int *textures, float half, float high, float out, const uint8_t *rgb, float alpha)
{
    float a[4] = { alpha, alpha, alpha, alpha }, w = r->width * GU_QUAD, h = r->height * GU_QUAD;
    for (int i = 0; i < r->across * r->down; i++) {
        float left = half - (i % r->across) * w, top = high - (i / r->across) * h;
        if (textures[i]) gu_graffiti_quad(m, textures[i], left, left - w, top, top - h, out, WHOLE, rgb, a);
    }
}

static void draw_paint(const float *m, const GuTag *t, const GuTagArt *r, float half, float high, float out, const uint8_t *rgb)
{
    int pw = r->width * GU_QUAD_CELLS, ph = r->height * GU_QUAD_CELLS, across = pw * r->across, down = ph * r->down;
    for (int y = 0; y < down; y++) for (int x = 0; x < across; x++) {
        float k[4];                             // at the corners: the mean of the cells around them
        bool any = false;
        for (int c = 0; c < 4; c++) {
            int sum = 0, n = 0;
            for (int q = 0; q < 4; q++) {
                int cx = x + (c & 1) - (q & 1), cy = y + (c >> 1) - (q >> 1);
                if (cx < 0 || cy < 0 || cx >= across || cy >= down) continue;
                sum += t->paint[cy * across + cx];
                n++;
            }
            k[c] = n ? sum / (255.0f * n) : 0;
            any |= sum > 0;
        }
        if (!any) continue;
        int texture = r->fill[y / ph * r->across + x / pw];
        float left = half - x * CELL, top = high - y * CELL, uv[4] = { (x % pw) / (float)pw, (y % ph) / (float)ph, (x % pw + 1) / (float)pw, (y % ph + 1) / (float)ph };
        gu_graffiti_quad(m, texture, left, left - CELL, top, top - CELL, out, uv, texture ? rgb : r->color, k);
    }
}

static void draw_can(const GuGraffiti *a, const float *m, const GuTagArt *r, float out)     // where it points, and the mist
{
    gu_graffiti_flush();
    s_batch.texture = 0;
    for (int ring = a->spraying ? 1 : 0; ring >= 0; ring--) {
        float size = ring ? RADIUS * 0.9f : 1.6f;
        for (int s = 0; s < 16; s++) for (int c = 0; c < 3; c++) {
            GuVertex *v = &s_batch.v[s_batch.n++];
            float b = (s + c - 1) * 0.3926991f, x = a->can[0] + (c ? cosf(b) * size : 0), y = a->can[1] + (c ? sinf(b) * size : 0);
            for (int e = 0; e < 3; e++) { v->pos[e] = m[9 + e] + m[e] * x + m[3 + e] * y + m[6 + e] * out; v->color[e] = ring ? r->color[e] : 255; }
            v->uv[0] = v->uv[1] = 0;
            v->color[3] = ring ? (c ? 0 : 110) : 230;
            if (ring && a->dripWarn && !c) { v->color[0] = 255; v->color[1] = v->color[2] = 40; v->color[3] = 170; }     // about to run: the mist goes red
        }
    }
    gu_graffiti_flush();
}

void gu_graffiti_draw(const GuLogic *g, const float *toScreen, const float *eye)
{
    const GuGraffiti *a = g->graffiti;
    float half, low, high, m[12];
    uint8_t lit[3], glow[3] = { 255, 168, 75 };                 // what is worth painting glows like this
    if (!g->started || (!a->count && !a->free.artCount)) return;
    lit[0] = lit[1] = lit[2] = (uint8_t)(255 * a->light);
    gu_gpu_matrix(toScreen);
    gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
    for (int i = 0; i < a->count; i++) {
        const GuTag *t = &a->tags[i];
        if (!gu_logic_there(g, t->thing)) continue;
        gu_logic_place(g, t->thing, m);
        float d[3] = { eye[0] - m[9], eye[1] - m[10], eye[2] - m[11] }, away = sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        if (d[0] * m[6] + d[1] * m[7] + d[2] * m[8] < 0 || away > FAR_AWAY) continue;
        float out = 0.6f + away / 900;          // before the wall, and what lies on it
        if (t->enemy >= 0 && !t->finished && !t->noEnemy) {
            const GuTagArt *r = &a->art[t->enemy];
            extent(t, r, &half, &low, &high);
            draw_whole(m, r, r->fill, half, high, out, lit, 1);
        }
        if (t->art < 0) continue;
        const GuTagArt *r = &a->art[t->art];
        extent(t, r, &half, &low, &high);
        if (t->finished || (t->npc && t->begun)) draw_whole(m, r, r->fill, half, high, out + 0.3f, lit, t->finished ? 1 : t->done / ENOUGH);
        else if (!t->npc) {
            bool sketch = r->sketch[0] != 0;
            if (t->shown > 0) draw_whole(m, r, sketch ? r->sketch : r->fill, half, high, out + 0.2f, sketch && t->shown > 0.6f ? lit : glow, t->shown * 0.7f);
            if (t->done > 0) draw_paint(m, t, r, half, high, out + 0.3f, lit);
        }
        for (int q = 0; q < a->dripCount; q++) {
            const GuDrip *p = &a->drip[q];
            const float k[4] = { 0.95f, 0.95f, 0.9f, 0.9f };
            if (p->tag == i) gu_graffiti_quad(m, 0, p->x + DRIP_WIDTH / 2, p->x - DRIP_WIDTH / 2, p->y, p->y - p->length, out + 0.5f, WHOLE, p->color, k);
        }
        if (i == a->at) draw_can(a, m, r, out + 4);
    }
    gu_graffiti_flush();
    gu_freeform_draw(g, eye);
    gu_gpu_matrix(NULL);
}
