// Reading what the things of a level do. See gu_logic.h.
#include <math.h>
#include "gu_logic_load.h"
#include "gu_people.h"
#include "gu_graffiti.h"
#include "gu_gear.h"
#include "gu_scene.h"

static const struct { const char *name; uint8_t kind; } KINDS[] = {
    { "IStatic", GU_T_STATIC }, { "ITrane", GU_T_PLAYER }, { "ITriggerMulti", GU_T_MULTI }, { "ITriggerBound", GU_T_BOUND }, { "IHideBound", GU_T_OTHER },
    { "ITriggerActivate", GU_T_ACTIVATE }, { "IFilterCounter", GU_T_COUNTER }, { "IDoorOpener", GU_T_OPENER }, { "ISequencer_x", GU_T_SEQUENCER },
    { "ICutscene", GU_T_CUTSCENE }, { "IDirector", GU_T_DIRECTOR }, { "IEnabler", GU_T_ENABLER }, { "IObjectDeleter", GU_T_DELETER }, { "ITeleportTarget", GU_T_TELEPORT },
    { "IRhapsodyCheckpointSpawn", GU_T_CHECKPOINT }, { "IPointSpawnPlayer", GU_T_SPAWN }, { "ICharacterGoto", GU_T_GOTO }, { "ITriggerSequence", GU_T_ANIMATE },
    { "IMovingBrush", GU_T_MOVING_BRUSH }, { "IMovingProp", GU_T_MOVING_PROP }, { "IBrushPersistent", GU_T_BRUSH }, { "IInvisibleBrush", GU_T_BRUSH }, { "IDoor", GU_T_DOOR },
    { "ISubwayCarMaster", GU_T_CAR_MASTER }, { "ISubwayCarSlave", GU_T_CAR }, { "ISubwayProp", GU_T_CAR_PROP }, { "IPushObject", GU_T_PUSHED }, { "IPushTrigger", GU_T_PUSHER },
    { "IBreakable", GU_T_BREAKABLE }, { "IPain", GU_T_PAIN }, { "IFallingDeath", GU_T_FALL }, { "IInfoBound", GU_T_OTHER }, { "IHealthSmall", GU_T_HEALTH }, { "INRG", GU_T_HEALTH }, { "IPickupRhapsody", GU_T_GRATE }, { "IThrownObject", GU_T_GEAR }, { "IMeleeWeapon", GU_T_GEAR },
    { "IAudioSFX", GU_T_SFX }, { "IAudioAmbience", GU_T_AMBIENCE }, { "IAudioMusic", GU_T_MUSIC }, { "IEventDialogue", GU_T_LINE }, { "ITip", GU_T_TIP }, { "IScreenShake", GU_T_SHAKE }, { "IMapIndexer", GU_T_NEXT }, { "IMovieBillboard", GU_T_MOVIE },
    { "IPatrolNode", GU_T_PATROL }, { "IGuardPoint", GU_T_GUARD }, { "IGraffitiPoint", GU_T_PAINTER }, { "IBackupManager", GU_T_HELPERS }, { "IAITrigger", GU_T_SET_ON }, { "ICharacterManager", GU_T_SPAWNER },
    { "ICivilianManager", GU_T_CIVILIANS }, { "ICivilianGhost", GU_T_CIVIL_GHOST }, { "IMidgroundEventPoint", GU_T_SCENERY }, { "IMidgroundNavPoint", GU_T_SCENERY },
    { "ITaggingArea", GU_T_TAG }, { "ITaggingAreaAutoComplete", GU_T_TAG_DONE }, { "ITriggerObjective", GU_T_OBJECTIVE },
    { "ICameraControl", GU_T_CAMERA }, { "IFreeFormController", GU_T_FREE }, { "IFreeFormBound", GU_T_FREE_BOUND }, { "IFreeFormSketch", GU_T_FREE_SKETCH },
    { "IParticleSynthEffect", GU_T_EFFECT }, { "IXMLSpecialFXTrigger", GU_T_SCREENFX },
    { "ITriggerLegendUnlock", GU_T_LEGEND }, { "ISongUnlockPowerup", GU_T_SONG }, { "IBanksyRatUnlockPowerup", GU_T_RAT },
};

GuLogic *gu_logic_new(void)
{
    GuLogic *g = calloc(1, sizeof(*g));
    if (!g) return NULL;
    g->random = 12345;
    g->spawn = -1;
    g->movie = -1;
    g->text = calloc(16, 1);                    // number 0 is the empty text. As much as grow() makes first
    g->textCount = 1;
    g->people = calloc(1, sizeof(GuPeople));
    g->graffiti = calloc(1, sizeof(GuGraffiti));
    g->gear = calloc(1, sizeof(GuGear));
    g->scene = calloc(1, sizeof(GuScene));
    if (g->text && g->people && g->graffiti && g->gear && g->scene) return g;
    free(g->scene); free(g->text); free(g->people); free(g->graffiti); free(g->gear);
    free(g);
    return NULL;
}

void gu_logic_free(GuLogic *g)
{
    if (!g) return;
    free(g->things); free(g->now); free(g->ids); free(g->text); free(g->paths); free(g->keys); free(g->timed); free(g->sounds); free(g->ticks); free(g->parts);
    gu_people_free(g->people);
    gu_graffiti_free(g->graffiti);
    gu_gear_free(g->gear);
    gu_scene_free(g->scene);
    free(g->scene);
    free(g->people); free(g->graffiti); free(g->gear);
    free(g->objects); free(g->planes); free(g->solids); free(g->ledges); free(g->climbs); free(g->seenFilms);
    free(g);
}

const char *gu_logic_text(const GuLogic *g, int at) { return g->text + at; }

static int keep(GuLogic *g, In *in, Text t)
{
    while (t.n && (t.s[0] == '\\' || !t.s[t.n - 1])) { if (t.s[0] == '\\') t.s++; t.n--; }
    if (!t.n || t.n > 200) return 0;
    g->text = grow(in, g->text, g->textCount, t.n + 1, 1);
    if (!in->ok) return 0;
    int at = g->textCount;
    memcpy(g->text + at, t.s, t.n);
    g->textCount += (int)t.n + 1;
    return at;
}

static int same(GuLogic *g, In *in, Text t)     // names of groups: equal names get the same number
{
    for (int i = 0; i < g->count; i++) if (g->things[i].unit && is(t, g->text + g->things[i].unit)) return g->things[i].unit;
    return keep(g, in, t);
}

static void add_id(GuLogic *g, In *in, GuRange *r, uint32_t id)         // only to the last range there is
{
    if (!r->count) r->first = g->idCount;
    g->ids = grow(in, g->ids, g->idCount, 1, 4);
    if (!in->ok) return;
    g->ids[g->idCount++] = id;
    r->count++;
}

static void add_ids(GuLogic *g, In *in, GuRange *r, In v)               // how much room, how many, then their numbers
{
    uint32_t n = 1;
    if (!number(v)) { u32(&v); n = u32(&v); }
    if (r->count && r->first + r->count != g->idCount) {                // the thing has two such lists: keep them together
        GuRange old = *r;
        r->count = 0;
        for (int i = 0; i < old.count; i++) add_id(g, in, r, g->ids[old.first + i]);
    }
    for (; n && v.ok && v.end - v.p >= 4; n--) add_id(g, in, r, u32(&v));
}

static int by_time(const void *a, const void *b) { float x = *(const float *)a, y = *(const float *)b; return x < y ? -1 : x > y; }

static void add_timed(GuLogic *g, In *in, GuRange *r, GuTimed t)
{
    if (!r->count) r->first = g->timedCount;
    g->timed = grow(in, g->timed, g->timedCount, 1, sizeof(GuTimed));
    if (!in->ok) return;
    g->timed[g->timedCount++] = t;
    r->count++;
}

static void in_order(GuLogic *g, GuRange r)     // the earliest first; those of the same time stay as they were
{
    for (int i = r.first + 1; i < r.first + r.count; i++)
        for (int k = i; k > r.first && g->timed[k].time < g->timed[k - 1].time; k--) { GuTimed t = g->timed[k]; g->timed[k] = g->timed[k - 1]; g->timed[k - 1] = t; }
}

// How things move: for each way, places and turns at certain times, and what is triggered meanwhile
static void read_paths(GuLogic *g, In *in, GuThing *t, In v)
{
    u32(&v); u32(&v); u32(&v);                  // its size, 1, how many
    uint32_t n = u32(&v);
    for (; n && v.ok; n--) {
        GuPath p = { 0 };
        In names = v;
        p.name = keep(g, in, text(&names));
        text(&v);
        raw(&v, 16);
        uint32_t keys = u32(&v);
        In first = v;
        bool any = false;
        for (int pass = 0; pass < 3 && v.ok && in->ok; pass++) {        // places, then turns, then triggers: each in one piece
            static const uint32_t TYPE[3] = { 1001, 1002, 20001 };
            GuRange *r = pass ? &p.turns : &p.places;
            v = first;
            if (pass < 2) r->first = g->keyCount;
            for (uint32_t k = keys; k && v.ok; k--) {
                uint32_t type = u32(&v);
                GuMoveKey key = { 0 };
                GuTimed e = { 0 };
                floats(&v, &key.time, 1);
                u32(&v);
                if (type == 20001) {
                    uint32_t count = u32(&v);
                    In ids = v;
                    if (count > 1000) { v.ok = false; break; }
                    raw(&v, 4 * (size_t)count);
                    if (pass == 2) for (uint32_t i = 0; i < count; i++) add_id(g, in, &e.ids, u32(&ids));
                    e.untrigger = u32(&v) == 1;
                    raw(&v, 8);
                } else {
                    floats(&v, &key.ease, 1);
                    key.step = u32(&v) != 0;
                    floats(&v, key.v, 3);
                    if (type == 1001) { floats(&v, &key.tension, 1); u32(&v); }
                    else if (type == 1002) u32(&v);
                    else if (type != 1009) v.ok = false;
                }
                if (!v.ok || !(fabsf(key.time) < 1e5f)) continue;
                if (!any || key.time < p.start) p.start = key.time;
                if (!any || key.time > p.end) p.end = key.time;
                any = true;
                if (type != TYPE[pass]) continue;
                if (pass == 2) { e.time = key.time; add_timed(g, in, &p.timed, e); continue; }
                g->keys = grow(in, g->keys, g->keyCount, 1, sizeof(GuMoveKey));
                if (!in->ok) return;
                g->keys[g->keyCount++] = key;
                r->count++;
            }
            if (pass < 2 && r->count > 1) qsort(g->keys + r->first, (size_t)r->count, sizeof(GuMoveKey), by_time);
        }
        in_order(g, p.timed);
        if (!any) continue;
        if (!t->paths.count) t->paths.first = g->pathCount;
        g->paths = grow(in, g->paths, g->pathCount, 1, sizeof(GuPath));
        if (!in->ok) return;
        g->paths[g->pathCount++] = p;
        t->paths.count++;
    }
}

// What a director does, and when. Most of its keys are cameras and fades, which are not used: this looks for the ones that
// trigger something, and for the films.
static void read_director(GuLogic *g, In *in, GuThing *t, In v)
{
    int films = 0, names[8];
    for (const uint8_t *q = v.p; v.end - q >= 16; q++) {
        uint32_t type = q[0] | q[1] << 8 | q[2] << 16 | (uint32_t)q[3] << 24;
        if (type == 20005 && v.end - q >= 40) {
            for (const uint8_t *n = q + 24; n + 11 < v.end && n < q + 64; n++) {
                if (memcmp(n, "CIN_M", 5)) continue;
                uint32_t size = n[-4] | n[-3] << 8;
                if (size >= 7 && size < 32 && n + size <= v.end && films < 8) names[films++] = keep(g, in, (Text){ (const char *)n, size });
                break;
            }
        }
        if (type != 20001 && type != 1004) continue;
        GuTimed e = { 0 };
        memcpy(&e.time, q + 4, 4);
        if (!(e.time >= -1 && e.time < 3600)) continue;
        if (e.time > t->seconds) t->seconds = e.time;
        if (type != 20001) continue;
        uint32_t count = q[12] | q[13] << 8 | q[14] << 16 | (uint32_t)q[15] << 24;
        if (!count || count > 64 || (size_t)(v.end - q) < 16 + 4 * (size_t)count + 4) continue;
        In ids = { q + 16, v.end, true };
        for (; count; count--) add_id(g, in, &e.ids, u32(&ids));
        e.untrigger = u32(&ids) == 1;
        add_timed(g, in, &t->timed, e);
    }
    in_order(g, t->timed);
    if (films && !t->text) t->text = names[0];
    for (int i = 1; i < films && i < 4; i++)                            // the others are found again by their number
        if (in->ok && strcmp(g->text + names[i], g->text + t->text)) add_timed(g, in, &t->skipped, (GuTimed){ .time = (float)names[i] });
}

static void read_items(GuLogic *g, In *in, GuThing *t, In v)            // of a sequencer
{
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        GuTimed e = { 0 };
        uint32_t props = u32(&v);
        for (; props && v.ok; props--) {
            Text p = text(&v);
            In w = inside(&v);
            if (!v.ok) break;
            if (is(p, "Time")) e.time = real(w);
            else if (is(p, "Objects")) add_ids(g, in, &e.ids, w);
            else if (is(p, "Item")) { if (u32(&w) != GU_NOTHING) { w.p -= 4; add_ids(g, in, &e.ids, w); } }
            else if (is(p, "UnTrigger object?")) e.untrigger = yes(w);
        }
        if (v.ok) add_timed(g, in, &t->timed, e);
    }
    in_order(g, t->timed);
    for (int i = t->timed.first; i < t->timed.first + t->timed.count; i++) if (g->timed[i].time > t->seconds) t->seconds = g->timed[i].time;
}

static uint8_t shape_called(Text t) { return is(t, "Box") ? GU_B_BOX : is(t, "Sphere") ? GU_B_SPHERE : GU_B_CYLINDER; }

static bool bound_part(GuBound *b, Text p, In v)
{
    if (is(p, "Radius")) b->radius = real(v);
    else if (is(p, "Height")) b->height = real(v);
    else if (is(p, "Width")) b->width = real(v);
    else if (is(p, "Length")) b->length = real(v);
    else if (is(p, "Bound Type")) b->shape = shape_called(text(&v));
    else return false;
    return true;
}

static void mover_sound(GuLogic *g, In *in, GuThing *t, int which, In v)
{
    t->moves[which].near_ = 100;
    t->moves[which].far_ = 1000;
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        Text p = text(&v);
        In w = inside(&v);
        if (!v.ok) return;
        if (is(p, "Sound file")) t->moves[which].text = keep(g, in, text(&w));
        else if (is(p, "Range")) t->moves[which].far_ = real(w);
        else if (is(p, "No-attenuation range")) t->moves[which].near_ = real(w);
    }
}

// Settings inside a setting
static void read_bag(GuLogic *g, In *in, GuThing *t, Text name, In v, GuThingSound *s)
{
    bool lock = is(name, "Lock Outside") || is(name, "Lock Inside"), by = is(name, "Triggered By"), moves = is(name, "Mover Sounds"), health = is(name, "Health"), door = is(name, "Controls");
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        Text p = text(&v);
        In w = inside(&v);
        if (!v.ok) return;
        if (moves) { mover_sound(g, in, t, is(p, "Start Sound") ? 0 : is(p, "Ambient Sound") ? 1 : 2, w); continue; }
        if (by) { if (is(p, "Player?")) t->player = yes(w); else if (is(p, "Characters?")) t->byPeople = yes(w); continue; }
        if (lock) { if (is(p, "Is Locked")) t->locked |= yes(w); if (is(p, "Key Name")) t->key = true; continue; }
        if (health) { if (is(p, "Hit Points")) t->hits = real(w); continue; }
        if (door) {
            if (is(p, "Time Before Opening")) t->wait = real(w);
            else if (is(p, "Time Opened")) t->interval = real(w);
            else if (is(p, "NeverClose")) t->neverClose = yes(w);
            else if (is(p, "Open Speed")) t->speed = real(w);
            else if (is(p, "Close Speed")) t->speedBack = real(w);
            else if (is(p, "Sound - Opening")) mover_sound(g, in, t, 0, w);
            continue;
        }
        if (bound_part(&t->bound, p, w)) continue;
        if (is(p, "Min Volume")) s->volume[0] = real(w);
        else if (is(p, "Max Volume")) s->volume[1] = real(w);
        else if (is(p, "Min Pitch")) s->pitch[0] = real(w);
        else if (is(p, "Max Pitch")) s->pitch[1] = real(w);
        else if (is(p, "Min Atten Radius")) s->near_ = real(w);
        else if (is(p, "Max Atten Radius")) s->far_ = real(w);
        else if (is(p, "Looping?")) s->loop = yes(w);
        else if (is(p, "3D?")) s->flat = !yes(w);
        else if (is(p, "Fade In Time")) s->fadeIn = real(w);
        else if (is(p, "Fade Out Time")) s->fadeOut = real(w);
        else if (is(p, "Min Random Duration")) s->pause[0] = real(w);
        else if (is(p, "Max Random Duration")) s->pause[1] = real(w);
    }
}

// ---- people ----

// "Animation" holds the file's name somewhere inside, after a name of its own
static int animation(GuLogic *g, In *in, In v, const char *what)
{
    size_t n = strlen(what);
    for (const uint8_t *q = v.p; (size_t)(v.end - q) > n + 8; q++) {
        if (memcmp(q, what, n)) continue;
        In w = { q + n, v.end, true };
        if (*w.p == ' ') w.p++;                 // one of them is written like that
        In value = inside(&w);
        Text t = text(&value);
        return value.ok ? keep(g, in, t) : 0;
    }
    return 0;
}

static void read_places(GuLogic *g, In *in, GuThing *t, In v)           // where a character manager lets people appear
{
    t->spots.first = g->keyCount;
    for (uint32_t n = u32(&v); n && v.ok; n--)
        for (uint32_t props = u32(&v); props && v.ok; props--) {
            Text p = text(&v);
            In w = inside(&v);
            float m[12];
            if (!v.ok || !is(p, "World Matrix") || w.end - w.p != 48) continue;
            floats(&w, m, 12);
            g->keys = grow(in, g->keys, g->keyCount, 1, sizeof(GuMoveKey));
            if (!in->ok) return;
            g->keys[g->keyCount++] = (GuMoveKey){ .time = atan2f(-m[6], m[8]), .v = { m[9], m[10], m[11] } };
            t->spots.count++;
        }
}

static void read_numbers(GuLogic *g, In *in, GuThing *t, In v)          // which passers-by
{
    u32(&v);
    t->spots.first = g->keyCount;
    for (uint32_t n = u32(&v); n && v.ok && v.end - v.p >= 2; n--) {
        g->keys = grow(in, g->keys, g->keyCount, 1, sizeof(GuMoveKey));
        if (!in->ok) return;
        g->keys[g->keyCount++] = (GuMoveKey){ .v = { (float)u16(&v) } };
        t->spots.count++;
    }
}

static void read_list(GuLogic *g, In *in, GuRange *r, In v, const char *what, const char *more)         // the same property of every entry. more: kept right after it
{
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        uint32_t a = GU_NOTHING, b = GU_NOTHING;
        for (uint32_t props = u32(&v); props && v.ok; props--) {
            Text p = text(&v);
            In w = inside(&v);
            if (!v.ok || !number(w)) continue;
            if (is(p, what)) a = u32(&w);
            else if (more && is(p, more)) b = u32(&w);
        }
        if (!v.ok) return;
        add_id(g, in, r, a);
        if (more) add_id(g, in, r, b);
    }
}

static void read_controllers(GuLogic *g, In *in, GuPerson *a, In v)
{
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        Text p = text(&v);
        In w = inside(&v);
        if (!v.ok) return;
        if (is(p, "Trigger When Acquire Enemy") || is(p, "Trigger When Alarmed")) { if (number(w)) add_ids(g, in, &a->noticed, w); continue; }
        if (!is(p, "Controller")) continue;
        for (uint32_t k = u32(&w); k && w.ok; k--) {
            Text kind = text(&w);
            In x = inside(&w);
            if (!w.ok) break;
            if (is(kind, "Follow")) a->follows = true;
            for (uint32_t q = u32(&x); q && x.ok; q--) {
                Text name = text(&x);
                In y = inside(&x);
                if (x.ok && is(kind, "Patrol") && is(name, "First Patrol Node") && number(y)) a->node = (int)u32(&y);
            }
        }
    }
}

static int second_text(GuLogic *g, In *in, In v) { return number(v) ? 0 : keep(g, in, text(&v)); }

static void read_gear(GuPerson *a, In v)        // "Starting Inventory Items"
{
    for (uint32_t n = u32(&v); n && v.ok; n--) {
        int kind = -1;
        bool hold = false, drop = false;
        for (uint32_t k = u32(&v); k && v.ok; k--) {
            Text p = text(&v);
            In w = inside(&v);
            if (!v.ok) return;
            if (is(p, "Entity Name")) { Text t = text(&w); kind = gu_gear_kind(t.s, t.n); }
            else if (is(p, "Hold") && number(w)) hold = u32(&w) != 0;
            else if (is(p, "Drop") && number(w)) drop = u32(&w) != 0;
        }
        if (!gu_gear_mesh(kind) || (a->gear >= 0 && !hold)) continue;
        a->gear = kind;
        a->shows = hold;
        a->drops = drop;
    }
}

static void read_person(GuLogic *g, In *in, int kind, int thing, In body, const float *matrix)
{
    GuPerson *a = gu_people_add(g->people, kind, thing, matrix);
    if (!a) { in->ok = false; return; }
    for (uint32_t k = u32(&body); k && body.ok && in->ok; k--) {
        Text p = text(&body);
        In v = inside(&body);
        if (!body.ok) return;
        if (is(p, "Generic Speaker Tag")) { Text t = text(&v); if (t.n == 3) memcpy(a->voice, t.s, 3); }
        else if (is(p, "Mesh Choice")) a->choice = second_text(g, in, v);
        else if (is(p, "MeshName") || is(p, "Mesh Name")) a->meshText = second_text(g, in, v);
        else if (is(p, "Mesh part names")) a->head = second_text(g, in, v);
        else if (is(p, "Swappable parts")) { if (u32(&v)) { text(&v); In w = inside(&v); if (v.ok) a->head = second_text(g, in, w); } }
        else if (is(p, "Starting texture set")) a->set = second_text(g, in, v);
        else if (is(p, "Starting HEAD texture set")) a->headSet = second_text(g, in, v);
        else if (is(p, "Invincible?")) a->tough = yes(v);
        else if (is(p, "Disposition")) {
            Text t = text(&v);
            if (is(t, "Enemy") || is(t, "Hostile")) { a->side = GU_SIDE_THEM; a->agro = true; }
            else if (is(t, "Ally") || is(t, "Crew Member") || is(t, "Friendly")) a->side = GU_SIDE_TRANE;
            else a->side = GU_SIDE_NONE;
        }
        else if (is(p, "Character Alignment")) a->agro = is(text(&v), "AGRO_ONSIGHT");
        else if (is(p, "Trigger When Dying")) add_ids(g, in, &a->dying, v);
        else if (is(p, "Trigger When No Health")) add_ids(g, in, &a->empty, v);
        else if (is(p, "Trigger When Hit")) add_ids(g, in, &a->struck, v);
        else if (is(p, "Triggered from script 1") || is(p, "Triggered from script 2") || is(p, "Triggered from script 3") || is(p, "Triggered from script 4")) add_ids(g, in, &a->script, v);
        else if (is(p, "Backup Manager") && number(v)) a->helpers = (int)u32(&v);
        else if (is(p, "Spawn point") && number(v)) a->node = (int)u32(&v);
        else if (is(p, "Starting Inventory Items")) read_gear(a, v);
        else if (is(p, "AI Controllers")) { a->brains = true; read_controllers(g, in, a, v); }
        else if (is(p, "Health Triggers")) {
            In w = v;
            if (u32(&w)) for (uint32_t n = u32(&w); n && w.ok; n--) { Text q = text(&w); In x = inside(&w); if (w.ok && is(q, "Health Percentage")) a->lowAt = real(x); }
            read_list(g, in, &a->low, v, "Trigger", NULL);
        }
    }
}

static void read_civilians(GuLogic *g, In *in, int thing, In v)
{
    int number_ = 0;
    for (uint32_t n = u32(&v); n && v.ok && in->ok; n--, number_++) {
        GuPerson a = { .parent = -1 };
        float m[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1 };
        int kind = -1;
        for (uint32_t props = u32(&v); props && v.ok; props--) {
            Text p = text(&v);
            In w = inside(&v);
            if (!v.ok) return;
            if (is(p, "MGR_IsGhosted")) a.hidden = yes(w);
            else if (is(p, "MGR_TypeName") && !number(w)) { Text t = text(&w); kind = gu_people_civil_kind(t.s, t.n); a.choice = keep(g, in, t); }
            else if (is(p, "MGR_WorldPosition") && w.end - w.p == 48) floats(&w, m, 12);
            else if (is(p, "MGR_AnimationName_Idle")) a.idleText = second_text(g, in, w);
            else if (is(p, "MGR_HeadPartName")) a.head = second_text(g, in, w);
            else if (is(p, "MGR_Parent") && number(w)) a.parent = (int)u32(&w);
        }
        GuPerson *b = kind < 0 || !in->ok ? NULL : gu_people_add(g->people, kind, thing, m);
        if (!b) continue;
        b->civil = number_;
        b->hidden = a.hidden;
        b->choice = a.choice;
        b->idleText = a.idleText;
        b->head = a.head;
        b->parent = a.parent;
    }
}

static int link(In v) { return number(v) ? (int)u32(&v) : -1; }         // the game's number for now; gu_logic_prepare turns it into ours

int gu_logic_read(GuLogic *g, In *in, Text kind, In body, const float *matrix, int object, int climb, int number_)
{
    GuThing t = { .object = object, .climb = climb, .number = number_, .enabler = -1, .target = -1, .broken = -1, .parent = -1, .next = -1, .foe = -1, .sound = -1, .player = true, .once = true, .enabled = true,
                  .bound = { GU_B_CYLINDER, 16, 64, 64, 64 }, .start = 7, .stop = 8, .count = 2, .speed = 1, .speedBack = 1, .hits = -1, .oneWay = true };
    In component = { 0 }, paths = { 0 }, items = { 0 }, whole = body, civilians = { 0 };
    int person = gu_people_kind(kind.s, kind.n);
    for (size_t i = 0; i < sizeof(KINDS) / sizeof(KINDS[0]); i++) if (is(kind, KINDS[i].name)) t.kind = KINDS[i].kind;
    memcpy(t.matrix, matrix, 48);
    if (person >= 0) { t.kind = GU_T_PERSON; t.ghost = true; }          // most of them come later, so that is not even written down
    if (t.kind == GU_T_SPAWNER) { t.count = 0; t.amount = 1; }
    if (t.kind == GU_T_SCREENFX) t.count = 0;         // the names it has, counted as they come
    if (t.kind == GU_T_GEAR) t.number = -1;
    GuThingSound s = { .volume = { 100, 100 }, .pitch = { 1, 1 }, .near_ = 100, .far_ = 1000, .fadeOut = 0.2f, .pause = { 1, 2 } };
    bool sound = t.kind == GU_T_SFX || t.kind == GU_T_AMBIENCE || t.kind == GU_T_MUSIC || t.kind == GU_T_LINE, mover = t.kind >= GU_T_MOVING_BRUSH && t.kind <= GU_T_PUSHED;
    if (t.kind == GU_T_MUSIC) s.loop = true;
    if (t.kind == GU_T_MUSIC || t.kind == GU_T_AMBIENCE || t.kind == GU_T_LINE) s.flat = true;
    if (t.kind == GU_T_AMBIENCE) s.loop = true;
    if (t.kind == GU_T_ENABLER) t.enabled = false;
    if (t.kind == GU_T_PAIN) { t.amount = 10; t.interval = 1; }
    if (t.kind == GU_T_TIP) t.seconds = 5;
    if (t.kind == GU_T_SHAKE) { t.amount = 1; t.seconds = 1; }
    if (t.kind == GU_T_PUSHED) t.speed = 40;
    if (t.kind == GU_T_DOOR) t.interval = 3;
    if (t.kind == GU_T_EFFECT) t.amount = 1;
    if (t.kind >= GU_T_FREE && t.kind <= GU_T_FREE_SKETCH) { t.count = t.number = 0; t.bound = (GuBound){ GU_B_BOX, 32, 64, 64, 64 }; }
    if (t.kind == GU_T_ACTIVATE || t.kind == GU_T_PUSHER || t.kind == GU_T_OPENER) t.bound = (GuBound){ GU_B_CYLINDER, 40, 80, 80, 96 };
    for (uint32_t k = u32(&body); k && body.ok; k--) {
        Text p = text(&body);
        In v = inside(&body);
        if (!body.ok) break;
        if (is(p, "ID") && number(v)) t.id = u32(&v);
        else if (is(p, "Name")) t.name = keep(g, in, text(&v));
        else if (is(p, "Unit")) t.unit = same(g, in, text(&v));
        else if (is(p, "Ghosted?")) t.ghost = yes(v);
        else if (is(p, "Trigger Flags") && number(v)) t.flags = (uint8_t)u32(&v);
        else if (is(p, "Enabler Class")) t.enabler = link(v);
        else if (is(p, "Pass-through triggers")) add_ids(g, in, &t.pass, v);
        else if (is(p, "Cinematics")) paths = v;
        else if (is(p, "Component") && t.kind == GU_T_CAMERA) component = v;
        else if (is(p, "Skip Mode") && t.kind == GU_T_CUTSCENE) t.loop = is(text(&v), "Elapse Director");
        else if (is(p, "Letterbox Closed Screen Percentage")) t.amount = real(v);
        else if (is(p, "Items")) items = v;
        else if (is(p, "Trigger Behavior")) { if (is(text(&v), "Constant")) t.behavior = 5; }
        else if (is(p, "Mode")) t.single = is(text(&v), "Single Random Event");
        else if (is(p, "Loop")) t.loop = yes(v);
        else if (is(p, "Trigger Action") && number(v)) t.start = (uint16_t)u32(&v);
        else if (is(p, "UnTrigger Action") && number(v)) t.stop = (uint16_t)u32(&v);
        else if (is(p, "Trigger Action")) { Text a = text(&v); t.action = is(a, "Ghost") ? 1 : is(a, "UnGhost") ? 2 : is(a, "Destroy") ? 3 : is(a, "Damage") ? 4 : 0; }
        else if (is(p, "Objects") || is(p, "Object") || is(p, "Attached Cars") || is(p, "Initially trigger objects") || is(p, "Spawn Triggers")) add_ids(g, in, &t.objects, v);
        else if (is(p, "Trigger When Finished") || is(p, "Trigger When Dead") || is(p, "Trigger When Unlocked") || is(p, "Trigger when initiated") || is(p, "Trigger")
                 || is(p, "Trigger\\Untrigger when moving") || is(p, "Trigger\\Untrigger when engage") || is(p, "Trigger when Complete")
                 || is(p, "Trigger Upon Arrival") || is(p, "Trigger When Reached") || is(p, "Completion Triggers") || (is(p, "Triggers") && t.kind == GU_T_HELPERS)) add_ids(g, in, &t.after, v);
        else if (is(p, "Trigger When Done Pausing") || is(p, "Trigger when all dead") || is(p, "Trigger when done")) add_ids(g, in, &t.skipped, v);
        else if (is(p, "Next Point") || is(p, "Next point")) t.next = link(v);
        else if (is(p, "Strafe Target") || is(p, "Attack this target") || is(p, "Taggging Area")) t.foe = link(v);
        else if (is(p, "Active") && (t.kind == GU_T_GUARD || t.kind == GU_T_PAINTER)) t.enabled = yes(v);
        else if (is(p, "Use Direction")) t.facing = yes(v);
        else if (is(p, "Movement Rate")) t.speed = real(v);
        else if (is(p, "Pause Time") || is(p, "Min pause time") || is(p, "Min Pause Time")) t.wait = real(v);
        else if (is(p, "Kill Character") || is(p, "Kill")) t.kills = yes(v);
        else if (is(p, "Unghost")) t.toggles = yes(v);
        else if (is(p, "Patrol Links")) add_ids(g, in, &t.objects, v);
        else if (is(p, "Backup")) read_list(g, in, &t.objects, v, "Character", "Starting point");
        else if (is(p, "Character templates")) read_list(g, in, &t.objects, v, "Character", NULL);
        else if (is(p, "Spawn Locations")) read_places(g, in, &t, v);
        else if (is(p, "Civilian Indices")) read_numbers(g, in, &t, v);
        else if (is(p, "MGR_StrippedCivilianObjects")) civilians = v;
        else if (is(p, "Throttle") && t.kind == GU_T_SPAWNER) {
            for (uint32_t n = u32(&v); n && v.ok; n--) { Text q = text(&v); In w = inside(&v); if (is(q, "Max to spawn")) t.count = (int)u32(&w); else if (is(q, "Max Alive at Once")) t.amount = (float)u32(&w); }
        }
        else if (is(p, "Animation") && !number(v)) t.anim = animation(g, in, v, "Real Animation Name");
        else if (is(p, "Travel Anim")) t.anim = second_text(g, in, v);
        else if (is(p, "Events") && t.kind == GU_T_SCENERY) t.anim = animation(g, in, v, "Anim Name");
        else if (is(p, "Animations") && t.kind == GU_T_ANIMATE) {
            for (uint32_t n = u32(&v); n && v.ok && in->ok; n--) {
                GuTimed e = { 0 };
                e.untrigger = true;             // here: again and again, until something else is asked of him
                for (uint32_t props = u32(&v); props && v.ok; props--) {
                    Text q = text(&v);
                    In w = inside(&v);
                    if (!v.ok) break;
                    if (is(q, "Animation")) e.time = (float)animation(g, in, w, "Real Animation Name");        // here: a number into text
                    else if (is(q, "Times to Play.")) e.untrigger = w.end - w.p < 1 || !*w.p;
                    else if (is(q, "Trigger") && number(w) && u32(&w) != GU_NOTHING) { w.p -= 4; add_id(g, in, &e.ids, u32(&w)); }
                }
                if (v.ok && e.time > 0) add_timed(g, in, &t.timed, e);
            }
        }
        else if (is(p, "Movie") && t.kind == GU_T_MOVIE) t.text = keep(g, in, text(&v));
        else if (is(p, "Pickup Type") && t.kind == GU_T_GEAR) { Text a = text(&v); t.number = gu_gear_kind(a.s, a.n); }
        else if (is(p, "Can Pickup?") && t.kind == GU_T_GEAR) t.enabled = yes(v);
        else if (is(p, "Trigger On Pickup") || is(p, "Object To Trigger When Picked up")) add_ids(g, in, &t.after, v);
        else if ((is(p, "Legend") && t.kind == GU_T_LEGEND) || (is(p, "Song") && t.kind == GU_T_SONG) || (is(p, "BanksyRat") && t.kind == GU_T_RAT)) t.text = keep(g, in, text(&v));
        else if (is(p, "LinkedMesh") && t.kind == GU_T_RAT) add_ids(g, in, &t.objects, v);
        else if (is(p, "Linked Mesh") || is(p, "Linked Meshs")) add_ids(g, in, &t.objects, v);
        else if (gu_graffiti_read(g, in, &t, p, v)) ;
        else if (is(p, "Trigger Upon Skip") && t.kind == GU_T_CUTSCENE) add_ids(g, in, &t.skipped, v);
        else if (is(p, "Trigger only once?")) t.once = yes(v);
        else if (is(p, "Trigger upon exit?")) t.onExit = yes(v);
        else if (is(p, "UnTrigger upon exit?")) t.unOnExit = yes(v);
        else if (is(p, "No trigger when occupied?")) t.quiet = yes(v);
        else if (is(p, "Retest for Trigger After Wait")) t.again = yes(v);
        else if (is(p, "Wait Trigger Again")) t.wait = real(v);
        else if (is(p, "Min Time Interval") || is(p, "Time Interval")) t.interval = real(v);
        else if (is(p, "Damage")) { In whole = v; t.amount = number(v) ? (float)u32(&whole) : 0; if (t.amount > 10000) t.amount = real(v); }    // some levels have it as a whole number
        else if (is(p, "Damage Amount") && number(v)) { In whole = v; uint32_t a = u32(&whole); t.amount = a < 100000 ? (float)a : real(v); }      // the same there
        else if (is(p, "Magnitude (in)")) t.amount = real(v);
        else if (is(p, "No Valid Ground?")) t.overNothing = yes(v);
        else if (is(p, "Damage mode")) { Text a = text(&v); t.kills = is(a, "Instant kill"); if (is(a, "Threat")) t.player = false; }
        else if (is(p, "Affects player?") || is(p, "Affects Player?")) t.player &= yes(v);
        else if (is(p, "Attack delay")) t.interval = real(v);
        else if (is(p, "Enabled?") || is(p, "Initially Enabled?")) t.enabled = yes(v);
        else if (is(p, "Trigger toggles?") || is(p, "Trigger Toggles State")) t.toggles = yes(v);
        else if (is(p, "Filter Counter") && number(v)) t.count = (int)u32(&v);
        else if (is(p, "Allow repeated sources?")) t.repeats = yes(v);
        else if (is(p, "Initially Looping?") || is(p, "Looping?")) t.loop = yes(v);
        else if (is(p, "Loops Back-and-Forth")) t.bounce = yes(v);
        else if (is(p, "Initially Moving?") || is(p, "Initially moving?")) t.moving = yes(v);
        else if (is(p, "Delay Time")) t.wait = real(v);
        else if (is(p, "Automatic")) t.automatic = yes(v);
        else if (is(p, "Character") || is(p, "Push Object")) t.target = link(v);
        else if (is(p, "Destroyed Static")) t.broken = link(v);
        else if (is(p, "Car Seperation")) t.interval = real(v);
        else if (is(p, "ParentRelativeMtx") && v.end - v.p == 48) memcpy(t.relative, v.p, 48);
        else if (is(p, "moving speed")) t.speed = real(v);
        else if (is(p, "Can move one way only")) t.oneWay = yes(v);
        else if (is(p, "Time to show tip") || is(p, "Duration (sec)")) t.seconds = real(v);
        else if (is(p, "Type") && is(kind, "IInfoBound")) { if (is(text(&v), "Crouching Placeholder")) t.kind = GU_T_CROUCH; }
        else if (is(p, "Trigger Type")) { Text a = text(&v); s.bound = is(a, "Bound Triggered"); s.random = is(a, "Random Triggered"); }
        else if (is(p, "Sound file") || is(p, "Music file") || is(p, "Ambience file") || is(p, "Line Tag") || is(p, "Tip text") || is(p, "Cinematic Stream Name") || (is(p, "Group Filename") && t.kind == GU_T_EFFECT)) t.text = keep(g, in, text(&v));
        else if (t.kind == GU_T_SCREENFX && p.n >= 15 && !memcmp(p.s, "SpecialFX Name ", 15)) { int at = keep(g, in, text(&v)); if (at) { if (!t.count) t.text = at; t.count++; } }     // 1 to 4, kept one after the other
        else if (is(p, "Editor scale") && t.kind == GU_T_EFFECT) { float k = real(v); if (k > 0.01f && k < 100) t.amount = k; }
        else if (bound_part(&t.bound, p, v)) ;
        else if (is(p, "Triggered By") || is(p, "Lock Outside") || is(p, "Lock Inside") || is(p, "Health") || (is(p, "Controls") && t.kind == GU_T_DOOR) || is(p, "Bound volume") || is(p, "Mover Sounds")
                 || is(p, "Play params") || is(p, "Fading settings") || is(p, "Bound Triggered Type Settings") || is(p, "Random Triggered Type Settings")) read_bag(g, in, &t, p, v, &s);
    }
    if (t.kind == GU_T_STATIC && t.hits > 0) t.kind = GU_T_BREAKABLE;
    if (t.kind == GU_T_GEAR && t.number < 0) t.kind = GU_T_OTHER;
    if (t.kind == GU_T_CAMERA) {                // number: which of GuScene.shots
        GuShot shot;
        GuScene *a = g->scene;
        t.number = -1;
        if (component.p && gu_scene_read(g, &shot, component.p, component.end)) {
            a->shots = grow(in, a->shots, a->count, 1, sizeof(GuShot));
            if (!in->ok) return -1;
            shot.thing = g->count;
            t.number = a->count;
            a->shots[a->count++] = shot;
        }
    }
    if (paths.p && (mover || t.kind == GU_T_CAMERA || is(kind, "ICameraControlHelper"))) read_paths(g, in, &t, paths);
    if (paths.p && t.kind == GU_T_DIRECTOR) read_director(g, in, &t, paths);
    if (items.p && t.kind == GU_T_SEQUENCER) read_items(g, in, &t, items);
    if (sound) {
        if (s.volume[1] < s.volume[0]) { float a = s.volume[0]; s.volume[0] = s.volume[1]; s.volume[1] = a; }
        g->sounds = grow(in, g->sounds, g->soundCount, 1, sizeof(GuThingSound));
        if (in->ok) { t.sound = g->soundCount; g->sounds[g->soundCount++] = s; }
    }
    g->things = grow(in, g->things, g->count, 1, sizeof(GuThing));
    if (!in->ok) return -1;
    if (t.kind == GU_T_SPAWN && g->spawn < 0) g->spawn = g->count;
    g->things[g->count] = t;
    if (person >= 0) read_person(g, in, person, g->count, whole, matrix);
    if (civilians.p) read_civilians(g, in, g->count, civilians);
    return g->count++;
}

const char *gu_logic_brings(const GuLogic *g, int thing)
{
    const GuPeople *w = g->people;
    const GuPerson *a = w->count && w->all[w->count - 1].civil < 0 && w->all[w->count - 1].thing == thing ? &w->all[w->count - 1] : NULL;       // he has just been read
    return a ? gu_gear_mesh(a->gear) : NULL;
}

int gu_logic_bring(GuLogic *g, In *in, int thing, int object)
{
    GuPerson *a = &g->people->all[g->people->count - 1];
    GuThing t = { .kind = GU_T_GEAR, .object = object, .climb = -1, .number = a->gear, .enabler = -1, .target = -1, .broken = -1, .parent = -1, .next = -1, .foe = -1, .sound = -1, .player = true, .once = true, .enabled = true,
                  .bound = { GU_B_CYLINDER, 16, 64, 64, 64 }, .speed = 1, .speedBack = 1, .hits = -1, .oneWay = true };
    memcpy(t.matrix, g->things[thing].matrix, 48);
    g->things = grow(in, g->things, g->count, 1, sizeof(GuThing));
    if (!in->ok) return -1;
    g->things[g->count] = t;
    a->gearThing = g->count;
    return g->count++;
}

// ---- once everything is there ----

typedef struct { uint32_t id; int thing; } Known;
static int by_id(const void *a, const void *b) { uint32_t x = ((const Known *)a)->id, y = ((const Known *)b)->id; return x < y ? -1 : x > y; }

static int find(const Known *all, int count, uint32_t id)
{
    int low = 0, high = count - 1;
    while (low <= high) {
        int m = (low + high) / 2;
        if (all[m].id == id) return all[m].thing;
        if (all[m].id < id) low = m + 1; else high = m - 1;
    }
    return -1;
}

static void times(const float *a, const float *b, float *out)           // 4 rows of 3
{
    for (int i = 0; i < 4; i++) for (int k = 0; k < 3; k++)
        out[3 * i + k] = a[3 * i] * b[k] + a[3 * i + 1] * b[3 + k] + a[3 * i + 2] * b[6 + k] + (i == 3 ? b[9 + k] : 0);
}

static float apart(const float *a, const float *b) { return hypotf(hypotf(a[0] - b[0], a[1] - b[1]), a[2] - b[2]); }

static int car_of(const GuLogic *g, const GuThing *t)                   // the level does not say which car a part belongs to
{
    float best = 1e9f;
    int found = -1;
    for (int i = 0; i < g->count; i++) {
        const GuThing *c = &g->things[i];
        float m[12];
        if (c->kind != GU_T_CAR && c->kind != GU_T_CAR_MASTER) continue;
        times(t->relative, c->matrix, m);
        float d = apart(m + 9, t->matrix + 9), n = fabsf((float)c->id - (float)t->id);
        if (d > 200) d = 200 + apart(c->matrix + 9, t->matrix + 9);     // a car that was turned round: the nearest
        d += n * 0.01f;                                                 // they were made one after the other
        if (d < best) { best = d; found = i; }
    }
    return found;
}

static bool same_keys(const GuLogic *g, GuRange r)
{
    for (int k = r.first + 1; k < r.first + r.count; k++)
        for (int c = 0; c < 3; c++) if (fabsf(g->keys[k].v[c] - g->keys[r.first].v[c]) > 0.5f) return false;
    return true;
}
static bool goes_somewhere(const GuLogic *g, const GuThing *t)
{
    for (int k = t->paths.first; k < t->paths.first + t->paths.count; k++)
        if (!same_keys(g, g->paths[k].places) || !same_keys(g, g->paths[k].turns)) return true;
    return false;
}
static bool box_of(const GuLogic *g, const GuThing *t, float *low, float *high)
{
    for (int c = 0; c < 3; c++) low[c] = high[c] = t->matrix[9 + c];
    for (int k = t->solids.first; k < t->solids.first + t->solids.count; k++)
        for (int c = 0; c < 3; c++) {
            const GuSolid *s = &g->solids[k];
            if (k == t->solids.first || s->min[c] < low[c]) low[c] = s->min[c];
            if (k == t->solids.first || s->max[c] > high[c]) high[c] = s->max[c];
        }
    return t->solids.count > 0;
}
static void room_of(const GuLogic *g, const GuThing *t, float *low, float *high)
{
    for (int k = 0; k < 3; k++) { low[k] = 1e9f; high[k] = -1e9f; }
    for (int i = t->solids.first; i < t->solids.first + t->solids.count; i++)
        for (int k = 0; k < 3; k++) { low[k] = fminf(low[k], g->solids[i].min[k]); high[k] = fmaxf(high[k], g->solids[i].max[k]); }
}

static int stands_on_pushed(const GuLogic *g, const GuThing *t)         // the invisible wall around a gate or a container. Only where it is says what it belongs to
{
    float low[3], high[3], a[3], b[3];
    if (!t->solids.count) return -1;
    room_of(g, t, low, high);
    for (int i = 0; i < g->count; i++) {
        if (g->things[i].kind != GU_T_PUSHED || !g->things[i].solids.count) continue;
        float both = 1, his = 1;
        room_of(g, &g->things[i], a, b);
        for (int k = 0; k < 3; k++) { both *= fmaxf(fminf(high[k], b[k] + 4) - fmaxf(low[k], a[k] - 4), 0); his *= high[k] - low[k]; }
        if (both > his * 0.4f) return i;
    }
    return -1;
}

// Often the thing that moves is an unseen block, and what is seen is a model that stands in the same place and has no path
// of its own. Which belong together is not in the level, so: the moving one its middle is in, or very near to.
static int carrier_of(const GuLogic *g, const GuThing *t)
{
    float low[3], high[3], best = 24;
    int found = -1;
    box_of(g, t, low, high);
    for (int i = 0; i < g->count; i++) {
        const GuThing *c = &g->things[i];
        float l[3], h[3], away = 0, middle = 0;
        if (c == t || (c->kind != GU_T_MOVING_BRUSH && c->kind != GU_T_DOOR && c->kind != GU_T_BRUSH) || !goes_somewhere(g, c) || !box_of(g, c, l, h)) continue;
        for (int k = 0; k < 3; k++) {
            float m = (low[k] + high[k]) / 2, d = m < l[k] ? l[k] - m : m > h[k] ? m - h[k] : 0;
            if (d > away) away = d;
            middle += fabsf(m - (l[k] + h[k]) / 2);
        }
        if (away >= 24) continue;
        away += middle * 0.01f;
        if (away < best) { best = away; found = i; }
    }
    return found;
}

// Doors that swing are placed by their middle, and the level does not say where the hinge is. In all of the game's pairs the half
// that turns to the positive side has it at its lower end, along x or z, and the other one at its upper end
static void hinge(const GuLogic *g, GuThing *t)
{
    float low[3], high[3], most = 0;
    memcpy(t->pivot, t->matrix + 9, 12);
    if (t->kind != GU_T_DOOR || !t->paths.count || !box_of(g, t, low, high)) return;
    GuRange r = g->paths[t->paths.first].turns;
    for (int k = r.first; k < r.first + r.count; k++) if (fabsf(g->keys[k].v[1]) > fabsf(most)) most = g->keys[k].v[1];
    int along = high[0] - low[0] > high[2] - low[2] ? 0 : 2;
    float at = (t->pivot[along] - low[along]) / (high[along] - low[along] + 0.01f);
    if (fabsf(most) < 20 || at < 0.3f || at > 0.7f) return;
    t->pivot[along] = most > 0 ? low[along] : high[along];
}

// Some gates and grates are only there once graffiti objectives are done or people are beaten. Those do not exist yet, and
// nobody could go on. So: whatever he can use that nothing in the level could ever bring is there from the start.
static bool reach(const GuLogic *g, uint8_t *can, GuRange r, bool appears)      // can: 1 = it can be set off, 2 = it can appear
{
    bool news = false;
    for (int k = r.first; k < r.first + r.count; k++) {
        uint32_t i = g->ids[k];
        if (i == GU_NOTHING || can[i] & (appears ? 2 : 1)) continue;
        can[i] |= appears ? 2 : 1;
        news = true;
    }
    return news;
}
static bool reach_timed(const GuLogic *g, uint8_t *can, GuRange r)
{
    bool news = false;
    for (int k = r.first; k < r.first + r.count; k++) news |= reach(g, can, g->timed[k].ids, false);
    return news;
}
static void spread(const GuLogic *g, uint8_t *can)
{
    for (bool news = true; news; ) {
        news = false;
        for (int i = 0; i < g->count; i++) {
            const GuThing *t = &g->things[i];
            bool self = t->kind == GU_T_BOUND || t->kind == GU_T_ACTIVATE || t->kind == GU_T_OPENER || t->kind == GU_T_PUSHED || t->kind == GU_T_BREAKABLE || t->kind == GU_T_PAIN
                        || t->kind == GU_T_PERSON || t->kind == GU_T_GEAR || t->kind == GU_T_HEALTH || t->kind == GU_T_SONG || t->kind == GU_T_RAT || t->kind == GU_T_TAG || t->kind == GU_T_CHECKPOINT || t->kind == GU_T_SPAWN || t->moving || t->flags & 0x20
                        || (t->kind == GU_T_FREE && gu_freeform_offers(g, t->number)) || (t->kind == GU_T_FREE_BOUND && t->target >= 0 && can[t->target] & 1);
            if (self && (!t->ghost || can[i] & 2)) can[i] |= 1;
            if (!(can[i] & 1)) continue;
            if (t->kind == GU_T_MULTI && t->action) { if (t->action == 2) news |= reach(g, can, t->objects, true); }
            else if (t->kind == GU_T_HELPERS || t->kind == GU_T_SPAWNER) news |= reach(g, can, t->objects, true);
            else if (t->kind != GU_T_CAR_MASTER && t->kind != GU_T_DELETER) news |= reach(g, can, t->objects, false);
            news |= reach(g, can, t->pass, false) | reach(g, can, t->after, false);
            if (t->kind == GU_T_CUTSCENE || t->kind == GU_T_GOTO || t->kind == GU_T_GUARD || t->kind == GU_T_HELPERS || t->kind == GU_T_FREE) news |= reach(g, can, t->skipped, false);
            if (t->kind == GU_T_PERSON) {
                const GuPerson *a = &g->people->all[gu_people_of(g, i)];
                news |= reach(g, can, a->dying, false) | reach(g, can, a->empty, false) | reach(g, can, a->struck, false) | reach(g, can, a->low, false) | reach(g, can, a->noticed, false) | reach(g, can, a->script, false);
                if (a->helpers >= 0) can[a->helpers] |= 1;
            }
            if (t->kind == GU_T_SEQUENCER || t->kind == GU_T_DIRECTOR || t->kind == GU_T_TAG || t->kind == GU_T_FREE || t->kind == GU_T_FREE_BOUND) news |= reach_timed(g, can, t->timed);
            for (int k = t->paths.first; k < t->paths.first + t->paths.count; k++) news |= reach_timed(g, can, g->paths[k].timed);
        }
    }
}
static void free_the_way(GuLogic *g)
{
    uint8_t *can = calloc((size_t)g->count + 1, 1);
    if (!can) return;
    spread(g, can);
    for (int i = 0; i < g->count; i++) {
        GuThing *t = &g->things[i];
        if (t->ghost && !(can[i] & 2) && (t->kind == GU_T_ACTIVATE || t->kind == GU_T_OPENER || t->kind == GU_T_PUSHER)) t->ghost = false;
    }
    free(can);
}

bool gu_logic_prepare(GuLogic *g, GuLevel *l, GuLedges *ledges)
{
    const GuCollide *c = l->collide;
    g->level = l;
    g->held = ledges;
    Known *known = malloc((size_t)(g->count + 1) * sizeof(Known));
    g->now = calloc((size_t)g->count + 1, sizeof(GuThingNow));
    g->ticks = malloc((size_t)(g->count + 1) * sizeof(int));
    g->parts = malloc((size_t)(g->count + 1) * sizeof(int));
    g->objects = calloc((size_t)l->objectCount + 1, sizeof(GuObjectNow));
    g->planes = malloc((size_t)(c->planeCount + 1) * sizeof(GuPlane));
    g->solids = malloc((size_t)(c->solidCount + 1) * sizeof(GuSolid));
    g->ledges = malloc((size_t)(ledges->count + 1) * sizeof(GuLedge));
    g->climbs = malloc((size_t)(l->climbCount + 1) * sizeof(GuClimb));
    if (!known || !g->now || !g->ticks || !g->parts || !g->objects || !g->planes || !g->solids || !g->ledges || !g->climbs) { free(known); return false; }
    if (c->planeCount) memcpy(g->planes, c->planes, (size_t)c->planeCount * sizeof(GuPlane));
    if (c->solidCount) memcpy(g->solids, c->solids, (size_t)c->solidCount * sizeof(GuSolid));
    if (ledges->count) memcpy(g->ledges, ledges->all, (size_t)ledges->count * sizeof(GuLedge));
    if (l->climbCount) memcpy(g->climbs, l->climbs, (size_t)l->climbCount * sizeof(GuClimb));
    int n = 0;
    for (int i = 0; i < g->count; i++) if (g->things[i].id) known[n++] = (Known){ g->things[i].id, i };
    qsort(known, (size_t)n, sizeof(Known), by_id);
    for (int i = 0; i < g->idCount; i++) { int t = find(known, n, g->ids[i]); g->ids[i] = t < 0 ? GU_NOTHING : (uint32_t)t; }
    for (int i = 0; i < g->count; i++) {
        GuThing *t = &g->things[i];
        bool none = t->target < 0;              // nobody named: the player
        t->enabler = t->enabler < 0 ? -1 : find(known, n, (uint32_t)t->enabler);
        t->target = none ? -1 : find(known, n, (uint32_t)t->target);
        if (!none && t->target < 0) t->target = -2;                     // someone who is not there
        t->broken = t->broken < 0 ? -1 : find(known, n, (uint32_t)t->broken);
        t->next = t->next < 0 ? -1 : find(known, n, (uint32_t)t->next);
        t->foe = t->foe < 0 ? -1 : find(known, n, (uint32_t)t->foe);
        if (t->kind == GU_T_CAR_PROP) { t->parent = car_of(g, t); g->parts[g->partCount++] = i; }
        if (t->kind == GU_T_CAR_MASTER)
            for (int k = 0; k < t->objects.count; k++) {
                uint32_t car = g->ids[t->objects.first + k];
                if (car != GU_NOTHING && g->things[car].kind == GU_T_CAR) { g->things[car].parent = i; g->things[car].number = k + 1; }
            }
        switch (t->kind) {
        case GU_T_MULTI: case GU_T_BOUND: case GU_T_ACTIVATE: case GU_T_OPENER: case GU_T_COUNTER: case GU_T_SEQUENCER: case GU_T_DIRECTOR: case GU_T_GOTO: case GU_T_ANIMATE: case GU_T_TIP:
        case GU_T_MOVING_BRUSH: case GU_T_MOVING_PROP: case GU_T_BRUSH: case GU_T_DOOR: case GU_T_CAR_MASTER: case GU_T_PUSHED: case GU_T_PUSHER:
        case GU_T_PAIN: case GU_T_FALL: case GU_T_HEALTH: case GU_T_SONG: case GU_T_RAT: case GU_T_SPAWNER: g->ticks[g->tickCount++] = i;
        default: break;
        }
    }
    for (int i = 0; i < g->count; i++) if (g->things[i].kind == GU_T_BOUND && g->things[i].byPeople && !g->things[i].action)
        for (int k = 0; k < g->things[i].objects.count; k++) {
            uint32_t o = g->ids[g->things[i].objects.first + k];
            if (o != GU_NOTHING && (g->things[o].kind == GU_T_MOVING_BRUSH || g->things[o].kind == GU_T_MOVING_PROP || g->things[o].kind == GU_T_DOOR)) g->things[o].openedBy = i + 1;
        }
    for (int i = 0; i < c->solidCount; i++) {
        int t = c->solids[i].thing;
        if (t < 0 || t >= g->count) continue;
        GuRange *r = &g->things[t].solids;
        if (!r->count) r->first = i;
        r->count = i - r->first + 1;            // each thing's are next to each other
    }
    for (int i = 0; i < ledges->count; i++) {
        int t = ledges->all[i].solid < 0 ? -1 : c->solids[ledges->all[i].solid].thing;
        if (t < 0 || t >= g->count) continue;
        GuRange *r = &g->things[t].ledges;
        if (!r->count) r->first = i;
        r->count = i - r->first + 1;
    }
    for (int i = 0; i < g->count; i++) {
        GuThing *t = &g->things[i];
        hinge(g, t);
        if (t->kind == GU_T_PUSHER && t->target >= 0) { t->parent = t->target; g->parts[g->partCount++] = i; }      // goes with what is pushed
        if (t->kind == GU_T_MOVING_BRUSH && !goes_somewhere(g, t) && (t->parent = stands_on_pushed(g, t)) >= 0) { g->parts[g->partCount++] = i; continue; }
        if ((t->kind != GU_T_MOVING_PROP && t->kind != GU_T_PAIN) || goes_somewhere(g, t)) continue;
        t->parent = carrier_of(g, t);
        if (t->parent >= 0) g->parts[g->partCount++] = i;
    }
    for (int i = 0; i < g->people->count; i++) {
        GuPerson *a = &g->people->all[i];
        a->node = a->node < 0 ? -1 : find(known, n, (uint32_t)a->node);
        a->helpers = a->helpers < 0 ? -1 : find(known, n, (uint32_t)a->helpers);
        a->firstNode = a->node;
        a->parent = a->parent < 0 ? -1 : find(known, n, (uint32_t)a->parent);
        if (!a->scenery) continue;              // those in the background are there, unless something brings them
        g->things[a->thing].ghost = false;
        for (int k = 0; k < g->idCount; k++) if (g->ids[k] == (uint32_t)a->thing) g->things[a->thing].ghost = true;
    }
    free(known);
    gu_graffiti_prepare(g);
    gu_gear_prepare(g);
    gu_scene_prepare(g);
    if (!g->gear->all) return false;
    free_the_way(g);
    g->ready = true;
    gu_logic_start(g, -1, NULL, 0);
    return true;
}
