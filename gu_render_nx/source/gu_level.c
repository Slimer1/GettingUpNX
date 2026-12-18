#include <math.h>
#include <stdio.h>
#include "gu_read.h"
#include "gu_level.h"
#include "gu_logic_load.h"

static void skip(In *in, uint32_t count, size_t each)
{
    if (count > (size_t)(in->end - in->p) / each) in->ok = false;
    else raw(in, count * each);
}
static void skip_sized(In *in)          // a size that counts itself, then the rest
{
    uint32_t n = u32(in);
    if (n < 4) in->ok = false; else skip(in, n - 4, 1);
}

// What is solid: a tree of cutting planes, with convex shapes at its ends. The tree only says which of the shapes
// are near, and there are few enough to do without: each shape also lists the planes around it, which is all that is
// used here. Its own corners will not do, as they leave out the sides that nobody can see.
typedef struct { const uint8_t *p; uint32_t count; } Surfaces;     // 10 bytes each: what a face can be used for, its texture

static void read_shape(In *in, GuCollide *c, const uint8_t *planes, uint32_t planeCount, Surfaces marks, const float *matrix, GuSolidKind kind, int object, const GuLevelObject *way)
{
    uint32_t size = u32(in);
    if (size < 8 || size - 4 > (size_t)(in->end - in->p)) { in->ok = false; return; }
    const uint8_t *s = raw(in, size - 4);
    uint32_t faces = s[0], corners = s[1], edges = s[2], count = s[3], at = 4 + 12 * corners + 2 * edges + 8 * faces;
    float f[GU_MAX_FACES][4];
    if (count > GU_MAX_FACES || at + 2 * count > size - 4) { in->ok = false; return; }
    for (uint32_t i = 0; i < count; i++) {
        uint32_t p = s[at + 2 * i] | s[at + 2 * i + 1] << 8;
        if (p >= planeCount) { in->ok = false; return; }
        memcpy(f[i], planes + 16 * p, 16);
    }
    if (!gu_collide_add(c, f, (int)count, matrix, kind, object)) return;
    GuSolid *n = &c->solids[c->solidCount - 1];
    for (uint32_t i = 0; i < faces; i++) {
        const uint8_t *face = s + 4 + 12 * corners + 2 * edges + 8 * i;     // plane, corners, surface, where its corners are listed
        uint32_t mark = face[4] | face[5] << 8;
        for (uint32_t k = 0; k < count && mark < marks.count; k++)
            if (face[0] == s[at + 2 * k] && face[1] == s[at + 2 * k + 1]) c->planes[n->firstPlane + k].surface = marks.p[10 * mark] | marks.p[10 * mark + 1] << 8;
    }
    if (!way) return;
    n->oneWay = true;
    memcpy(n->way, way->matrix, 12);
}

// c = NULL: only steps over it. Returns its surfaces; most trees have none, and use those of the biggest one (marks).
static Surfaces read_tree(In *in, GuCollide *c, Surfaces marks, const float *matrix, GuSolidKind kind, int object, const GuLevelObject *way)
{
    if (!raw(in, 1)[0]) return marks;
    uint32_t shapes = list(in, 4);
    In first = *in;
    for (uint32_t n = shapes; n && in->ok; n--) skip_sized(in);
    skip(in, u32(in), 8);
    uint32_t planeCount = list(in, 16);
    const uint8_t *planes = in->p;
    skip(in, planeCount, 16);
    if (flag(in)) {
        uint32_t a = u32(in), b = u32(in);
        const uint8_t *p = in->p;
        skip(in, a, 10);
        if (in->ok && a) marks = (Surfaces){ p, a };
        skip(in, b, 4);
        skip(in, u32(in), 0x20);
    }
    for (; c && shapes && in->ok; shapes--) {
        read_shape(&first, c, planes, planeCount, marks, matrix, kind, object, way);
        if (!first.ok) in->ok = false;
    }
    for (uint32_t n = list(in, 4); n && in->ok; n--) skip_sized(in);
    return marks;
}

static void skip_grid(In *in, int depth)
{
    if (depth > 32) { in->ok = false; return; }
    raw(in, 20);
    uint32_t a = u16(in), b = u16(in), c = u16(in);
    raw(in, 6);
    skip(in, c, 4);
    for (; b && in->ok; b--) { raw(in, 32); skip(in, u16(in), 12); }
    for (; a && in->ok; a--) { raw(in, 20); skip(in, u16(in), 12); }
    for (int i = 0; i < 4 && in->ok; i++) if (flag(in)) skip_grid(in, depth + 1);
}

static void read_light(In *in, GuLevelLight *l)
{
    u32(in);
    flag(in);
    u32(in);                                    // average colour
    u32(in);
    l->count = u32(in);
    if (l->count > (size_t)(in->end - in->p) / 4) { in->ok = false; return; }
    l->colors = raw(in, (size_t)l->count * 4);
    skip(in, list(in, 2), 2);                   // corners in each surface
    for (uint32_t n = list(in, 8); n && in->ok; n--) { skip(in, u32(in), 8); skip(in, u32(in), 1); }
}

static void skip_portals(In *in)
{
    for (uint32_t n = list(in, 36); n && in->ok; n--) { skip(in, list(in, 12), 12); raw(in, 28); }
}

typedef struct { Text name; int segment, part; bool section, shape; } Section;

static void read_section(In *in, GuMesh *m, uint32_t version, Section *s)
{
    m->parts = grow(in, m->parts, m->partCount, 1, sizeof(GuMeshPart));
    s->part = m->partCount;
    if (in->ok) gu_mesh_read_part(in, m, version, 0);
    if (s->section) { skip_portals(in); skip_portals(in); u32(in); }
}

// Two lists: the level's sections, then the brushes. Reads the shapes that are in this file; some are in the segments.
static int read_sections(In *in, GuMesh *m, uint32_t version, Section **all, int *count)
{
    uint32_t n = list(in, 24);
    *all = grow(in, *all, *count, n, sizeof(Section));
    for (; n && in->ok; n--) {
        Section *s = &(*all)[(*count)++];
        u32(in);
        s->section = flag(in);
        bool copy = flag(in);
        s->segment = (int)u32(in);
        u32(in);
        s->name = text(in);
        s->part = -1;
        s->shape = s->section || !copy;         // if not, it shares the shape of the one with the same name
        if (s->shape && s->segment < 0) read_section(in, m, version, s);
    }
    return *count;
}

static bool read_segment(const GuBytes *seg, int number, GuLevel *l, const int *lightSegment, Section *sections, int count)
{
    In h = { seg->data, (const uint8_t *)seg->data + seg->size, true };
    u32(&h);                                    // records: see gu_pak_segment_next
    uint32_t light = u32(&h), shape = u32(&h), lightSize = u32(&h), shapeSize = u32(&h), version = u32(&h);
    if (!h.ok || light > seg->size || lightSize > seg->size - light || shape > seg->size || shapeSize > seg->size - shape) return false;
    In a = { (const uint8_t *)seg->data + light, (const uint8_t *)seg->data + light + lightSize, true };
    for (int i = 0; i < l->lightCount && a.ok; i++) if (lightSegment[i] == number) read_light(&a, &l->lights[i]);
    In b = { (const uint8_t *)seg->data + shape, (const uint8_t *)seg->data + shape + shapeSize, true };
    for (int i = 0; i < count && b.ok; i++) if (sections[i].shape && sections[i].segment == number) read_section(&b, l->world, version, &sections[i]);
    return a.ok && b.ok;
}

// ---- objects ----

static void mesh_path(char *out, size_t size, Text name, Text folder)
{
    size_t n = 0;
    while (folder.n && *folder.s == '\\') { folder.s++; folder.n--; }
    if (folder.n >= 7 && !memcmp(folder.s, "meshes\\", 7)) { folder.s += 7; folder.n -= 7; }
    while (folder.n && folder.s[folder.n - 1] == '\\') folder.n--;
    Text piece[] = { { "meshes\\", 7 }, folder, { "\\", folder.n ? 1 : 0 }, name, { ".msh", 4 } };
    for (int i = 0; i < 5; i++)
        for (uint32_t k = 0; k < piece[i].n && n + 1 < size; k++)
            if (piece[i].s[k] != '\\' || !n || out[n - 1] != '\\') out[n++] = piece[i].s[k];
    out[n] = 0;
}

static int find_light(const GuLevel *l, uint32_t id)
{
    for (int i = 0; i < l->lightCount; i++) if (l->lights[i].id == id) return i;
    return -1;
}

static void triple(In v, float *f) { if (v.end - v.p == 12) memcpy(f, v.p, 12); }

static void finish(GuLevelObject *o, float scale) { for (int k = 0; k < 9; k++) o->matrix[k] *= scale; }

static const GuLevelObject NEW_OBJECT = { .matrix = { 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0 }, .part = -1, .light = -1, .order = 1, .solid = true, .thing = -1 };

// Most of a level: things that never move, kept together in a short form
static void read_statics(In *in, GuLevel *l)
{
    In names = { 0 }, all = { 0 };
    uint32_t count = u32(in);
    while (count-- && in->ok) {
        Text n = text(in);
        In v = inside(in);
        if (is(n, "MGR_ManagedMeshData")) names = v;
        if (is(n, "MGR_StrippedStaticsList")) all = v;
    }
    if (!in->ok || !names.p || !all.p) return;
    uint32_t meshes = list(&names, 8), have = 0;
    Text (*mesh)[2] = calloc((size_t)meshes + 1, sizeof(*mesh));
    if (!mesh) { in->ok = false; return; }
    for (; have < meshes && names.ok; have++) { mesh[have][0] = text(&names); mesh[have][1] = text(&names); }
    uint32_t n = u32(&all);
    if (n > (size_t)(all.end - all.p) / 8) all.ok = false;
    if (all.ok) l->objects = grow(&all, l->objects, l->objectCount, n, sizeof(GuLevelObject));
    for (; n && all.ok; n--) {
        GuLevelObject o = NEW_OBJECT;
        float scale = 1;
        uint32_t id = ~0u;
        for (uint32_t k = u32(&all); k && all.ok; k--) {
            Text p = text(&all);
            In v = inside(&all);
            if (is(p, "MGR_WorldPosition") && v.end - v.p == 48) memcpy(o.matrix, v.p, 48);
            else if (is(p, "MGR_ManagedMeshID") && number(v)) id = u32(&v);
            else if (is(p, "MGR_ScalingFactor")) scale = real(v);
            else if (is(p, "MGR___lighthandle") && number(v)) o.light = find_light(l, u32(&v));
            else if (is(p, "MGR_AlwaysTreatAsAlpha")) o.alpha = yes(v);
            else if (is(p, "MGR_AllowPhysicsCollision?")) o.solid = yes(v);
            else if (is(p, "MGR_AutoGenerateBound?")) o.boxed = yes(v);
        }
        if (id >= have) continue;
        mesh_path(o.mesh, sizeof(o.mesh), mesh[id][0], mesh[id][1]);
        finish(&o, scale);
        if (all.ok) l->objects[l->objectCount++] = o;
    }
    free(mesh);
    if (!names.ok || !all.ok) in->ok = false;
}

// ---- where the player really begins ----
// The game puts him down at his own start, which can be a closed room far from everything, and at once plays a film.
// The end of the film, or the film itself, moves him to where the level begins. Nothing is known about a film's
// timing here, so this follows the links between the objects involved and takes the last such move.

typedef enum { STEP_SPAWN, STEP_FILM, STEP_DIRECTOR, STEP_GROUP, STEP_SEQUENCE, STEP_MOVE, STEP_WALK, STEP_NONE } StepKind;
typedef struct { StepKind kind; uint32_t id; In body; float matrix[12]; uint32_t who; bool other, seen; } Step;     // who: 0 = the player
typedef struct { Step *all; int count, room; } Steps;

typedef struct { const Step *end, *skip, *during, *walk; } Moves;

static void add_film(GuLevel *l, In body)
{
    for (uint32_t k = u32(&body); k && body.ok; k--) {
        Text p = text(&body);
        In v = inside(&body);
        if (!body.ok || !is(p, "Cinematic Stream Name")) continue;
        Text t = text(&v);
        if (!v.ok || t.n < 5 || t.n > 31) return;
        void *more = realloc(l->films, (size_t)(l->filmCount + 1) * 32);
        if (!more) return;
        l->films = more;
        memset(l->films[l->filmCount], 0, 32);
        memcpy(l->films[l->filmCount++], t.s, t.n);
        return;
    }
}

static void follow(GuLevel *l, Steps *s, Step *a, int depth, int way, Moves *out)       // way: 0 = in the film, 1 = it was skipped, 2 = after it
{
    static const struct { StepKind kind; const char *name; int way; } LINKS[] = {       // -1 = as before
        { STEP_SPAWN, "Initially trigger objects", -1 }, { STEP_FILM, "Pass-through triggers", -1 }, { STEP_FILM, "Trigger Upon Skip", 1 },
        { STEP_DIRECTOR, "Trigger When Finished", 2 }, { STEP_DIRECTOR, "Cinematics", -1 }, { STEP_GROUP, "Objects", -1 }, { STEP_SEQUENCE, "Items", -1 },
    };
    if (a->seen || depth > 12) return;
    a->seen = true;
    for (int i = 0; a->other && i < s->count; i++) if (s->all[i].kind == STEP_SPAWN && s->all[i].id == a->who) a->other = false;     // him by name
    if (a->kind == STEP_WALK) { if (!a->other && !out->walk) out->walk = a; return; }
    if (a->kind == STEP_MOVE) {
        if (!a->other) *(way == 2 ? &out->end : way == 1 ? &out->skip : &out->during) = a;
        return;
    }
    if (a->kind == STEP_DIRECTOR && way != 1) add_film(l, a->body);
    In b = a->body;
    for (uint32_t k = u32(&b); k && b.ok; k--) {
        Text p = text(&b);
        In v = inside(&b);
        for (size_t i = 0; b.ok && i < sizeof(LINKS) / sizeof(LINKS[0]); i++) {
            if (a->kind != LINKS[i].kind || !is(p, LINKS[i].name)) continue;
            for (const uint8_t *q = v.p; v.end - q >= 4; q++) {                 // lists and single objects: any number that is one
                uint32_t id = q[0] | q[1] << 8 | q[2] << 16 | (uint32_t)q[3] << 24;
                for (int n = 0; id > 200 && n < s->count; n++)
                    if (s->all[n].id == id) { follow(l, s, &s->all[n], depth + 1, LINKS[i].way < 0 ? way : LINKS[i].way, out); break; }
            }
        }
    }
}

static void find_start(GuLevel *l, Steps *s)
{
    for (int i = 0; i < s->count; i++) {
        if (s->all[i].kind != STEP_SPAWN) continue;
        Moves m = { 0 };
        follow(l, s, &s->all[i], 0, 0, &m);
        const Step *to = m.end ? m.end : m.skip ? m.skip : m.during;
        if (to) memcpy(l->start, to->matrix, 48);
        else if (m.walk) { l->walks = true; memcpy(l->walk, m.walk->matrix, 48); }
        return;
    }
}

static void add_climb(In *in, GuLevel *l, GuClimbKind kind, const float *matrix, float height)
{
    float x = matrix[6], z = matrix[8], n = sqrtf(x * x + z * z);
    if (!(height > 0) || !(n > 0.1f)) return;
    l->climbs = grow(in, l->climbs, l->climbCount, 1, sizeof(GuClimb));
    if (in->ok) l->climbs[l->climbCount++] = (GuClimb){ kind, { matrix[9], matrix[10], matrix[11] }, { x / n, 0, z / n }, height, false };
}

static void read_object(In *in, GuLevel *l, const Section *sections, int sectionCount, int all, const In *shapes, uint32_t shapeCount, Surfaces marks, Steps *steps)
{
    Text kind = text(in);
    In body = inside(in), props = body;
    if (!in->ok) return;
    static const char *const STEPS[STEP_NONE] = { "IPointSpawnPlayer", "ICutscene", "IDirector", "ITriggerMulti", "ISequencer_x", "ITeleportTarget", "ICharacterGoto" };
    Step step = { .kind = STEP_SPAWN, .body = body };
    while (step.kind < STEP_NONE && !is(kind, STEPS[step.kind])) step.kind++;
    bool ladder = is(kind, "ILadderRhapsody"), pipe = is(kind, "IPipe");
    float high = ladder ? 128 : 0;
    GuClimbKind climb = pipe ? GU_CLIMB_PIPE : GU_CLIMB_LADDER;
    if (is(kind, "IStaticManager")) { read_statics(&body, l); in->ok = body.ok; return; }
    bool level = is(kind, "ILevelProperties"), start = is(kind, "IPointSpawnPlayer"), checkpoint = is(kind, "IRhapsodyCheckpointSpawn") || is(kind, "IRhapsodyMultiplayerSpawnPoint");
    bool sky = is(kind, "ISectorSkybox");
    GuLevelObject o = NEW_OBJECT;
    float scale = 1, angle = 0;
    uint32_t sector = 0, shape = ~0u;
    bool gone = false, oneWay = false;
    uint8_t lets = 0;
    int climbed = -1;
    // Things that move when touched, and people, are for later
    o.solid = is(kind, "IMovingProp") || is(kind, "ISubwayProp") || is(kind, "IStatic") || is(kind, "IBreakable") || is(kind, "IPushObject") || is(kind, "ITrafficCar");
    for (uint32_t k = u32(&body); k && body.ok; k--) {
        Text p = text(&body);
        In v = inside(&body);
        if (level) {
            if (is(p, "Scene ambient color")) triple(v, l->ambient);
            else if (is(p, "Static-mesh ambient color")) triple(v, l->staticAmbient);
            else if (is(p, "Dynamic-mesh ambient color")) triple(v, l->dynamicAmbient);
            else if (is(p, "Far Clip")) l->farClip = real(v);
        }
        else if (is(p, "Transform") && v.end - v.p == 48) memcpy(o.matrix, v.p, 48);
        else if (is(p, "ID") && number(v)) step.id = u32(&v);
        else if (is(p, "Name")) { Text t = text(&v); if (v.ok && t.n < sizeof(o.name)) { memset(o.name, 0, sizeof(o.name)); memcpy(o.name, t.s, t.n); } }
        else if (is(p, "Character") && number(v)) { step.other = true; step.who = u32(&v); }         // moves someone else
        else if (ladder && is(p, "Ladder Height")) high = real(v);
        else if (pipe && is(p, "Pipe Height")) high = real(v);
        else if (ladder && is(p, "Ladder Type")) { Text t = text(&v); climb = is(t, "Urban Pole") ? GU_CLIMB_POLE : is(t, "Girder") ? GU_CLIMB_GIRDER : GU_CLIMB_LADDER; }
        else if (is(p, "MeshName")) { Text a = text(&v), b = text(&v); if (v.ok && a.n) mesh_path(o.mesh, sizeof(o.mesh), a, b); }
        else if (is(p, "Uniform scale")) scale = real(v);
        else if (is(p, "__lighthandle") && number(v)) o.light = find_light(l, u32(&v));
        else if (is(p, "Invisible") || is(p, "__disableSceneRender")) o.hidden |= yes(v);      // can still be solid
        else if (is(p, "Allow physics/collision?")) o.solid &= yes(v);
        else if (is(p, "Auto generate bound?")) o.boxed = yes(v);
        else if (is(p, "Block player?")) lets |= yes(v) ? 0 : GU_LETS_PLAYER;
        else if (is(p, "Block NPC?")) lets |= yes(v) ? 0 : GU_LETS_PEOPLE;
        else if (is(p, "Collideable?")) gone |= is(text(&v), "No Collision");
        else if (is(p, "One-way Collision Mode?")) oneWay = yes(v);
        else if (is(p, "One-way Collision Angle")) angle = real(v);
        else if (is(p, "__handle") && number(v)) {
            uint32_t h = u32(&v);               // counts the brushes
            if (h < (uint32_t)(all - sectionCount)) o.part = sections[sectionCount + h].part;
            shape = h;
        }
        else if (is(p, "__indexSector") && number(v)) sector = u32(&v);
        else if (is(p, "Always treat as alpha?")) o.alpha = yes(v);
        else if (is(p, "Use add blend mode?")) o.add = yes(v);
        else if (is(p, "Skybox Render Priority") && v.end - v.p == 2) o.order = (int16_t)(v.p[0] | v.p[1] << 8);
        else if (is(p, "Mesh Default Alpha") && number(v)) o.faded = 1.0f - real(v);
    }
    if (is(kind, "IMidgroundCharacter")) o.hidden = true;       // gu_people.h has him
    if (!body.ok) { in->ok = false; return; }
    if (step.kind < STEP_NONE) {
        memcpy(step.matrix, o.matrix, 48);
        steps->all = grow(in, steps->all, steps->count, 1, sizeof(Step));
        if (!in->ok) return;
        steps->all[steps->count++] = step;
    }
    gone |= lets == (GU_LETS_PLAYER | GU_LETS_PEOPLE);
    if ((ladder || pipe) && !gone && !(lets & GU_LETS_PLAYER)) { climbed = l->climbCount; add_climb(in, l, climb, o.matrix, high); if (l->climbCount == climbed) climbed = -1; }
    if (checkpoint && is(kind, "IRhapsodyCheckpointSpawn")) {
        l->checkpoints = grow(in, l->checkpoints, l->checkpointCount, 1, 48);
        if (in->ok) memcpy(l->checkpoints[l->checkpointCount++], o.matrix, 48);
    }
    if (!o.mesh[0] && is(kind, "INRG")) strcpy(o.mesh, "meshes\\props\\weapons\\healthbox\\healthbox01_s.msh");       // what their classes have without being told
    if (!o.mesh[0] && is(kind, "IHealthSmall")) strcpy(o.mesh, "meshes\\props\\weapons\\healthbox\\healthunit.msh");
    if (!o.mesh[0] && is(kind, "ISongUnlockPowerup")) strcpy(o.mesh, "meshes\\props\\weapons\\ipod\\ipod.msh");
    bool drawn = o.mesh[0] || o.part >= 0;
    o.thing = gu_logic_read(l->logic, in, kind, props, o.matrix, drawn ? l->objectCount : -1, climbed, checkpoint ? l->checkpointCount : 0);
    if (!in->ok) return;
    if ((start && l->hasStart != 2) || (checkpoint && !l->hasStart)) { memcpy(l->start, o.matrix, 48); l->hasStart = start ? 2 : 1; }
    if (sky && sector < (uint32_t)sectionCount) {
        const GuMeshPart *p = sections[sector].part >= 0 ? &l->world->parts[sections[sector].part] : NULL;
        l->hasSky = true;
        if (p) l->partUse[sections[sector].part] = GU_PART_SKY;
        memcpy(l->skyMiddle, o.matrix + 9, 12);
        for (int i = 0; i < 3; i++) {           // in a few levels the sky is made of objects only, and the box is empty
            bool box = p && p->max[0] > p->min[0];
            l->skyMin[i] = box ? p->min[i] - 100 : l->skyMiddle[i] - 1200;
            l->skyMax[i] = box ? p->max[i] + 100 : l->skyMiddle[i] + 1200;
        }
    }
    if (shape < shapeCount && !gone) {          // a door, or a wall that cannot be seen
        In s = shapes[shape];
        int first = l->collide->solidCount;
        GuLevelObject way = { .matrix = { -sinf(angle * 0.017453292f), 0, cosf(angle * 0.017453292f) } };
        read_tree(&s, l->collide, marks, o.matrix, GU_SOLID_BRUSH, o.mesh[0] || o.part >= 0 ? l->objectCount : -1, oneWay ? &way : NULL);
        if (!s.ok) { in->ok = false; return; }
        for (int i = first; i < l->collide->solidCount; i++) { l->collide->solids[i].unseen = o.hidden || !drawn; l->collide->solids[i].thing = o.thing; l->collide->solids[i].lets = lets; }
    }
    if (drawn) {
        if (o.mesh[0]) o.part = -1;
        finish(&o, scale);
        l->objects = grow(in, l->objects, l->objectCount, 1, sizeof(GuLevelObject));
        if (!in->ok) return;
        l->objects[l->objectCount++] = o;
    }
    const char *brings = o.thing >= 0 ? gu_logic_brings(l->logic, o.thing) : NULL;
    if (!brings) return;                        // what he has in his hand, or will leave behind
    GuLevelObject w = NEW_OBJECT;
    memcpy(w.matrix, o.matrix, 48);
    snprintf(w.mesh, sizeof(w.mesh), "meshes\\props\\weapons\\%s.msh", brings);
    w.solid = false;
    w.thing = gu_logic_bring(l->logic, in, o.thing, l->objectCount);
    finish(&w, 1);
    l->objects = grow(in, l->objects, l->objectCount, 1, sizeof(GuLevelObject));
    if (in->ok) l->objects[l->objectCount++] = w;
}

// ---- the whole record ----

GuLevel *gu_level_load(const void *slp, size_t size, const GuBytes *segments, int segmentCount)
{
    In r = { slp, (const uint8_t *)slp + size, true }, *in = &r;
    Text magic = text(in);
    uint32_t version = u32(in);
    if (!is(magic, "3DF!") || version != 0xa0048) return NULL;      // all the playable levels. The menu's is older
    GuLevel *l = calloc(1, sizeof(*l));
    if (!l) return NULL;
    l->collide = gu_collide_new();
    l->logic = gu_logic_new();
    if (!l->collide || !l->logic) in->ok = false;
    Section *sections = NULL;
    In *shapes = NULL, small = { 0 };           // of the brushes, for the objects that place them
    Surfaces none = { 0 }, marks = { 0 };
    Steps steps = { 0 };
    int sectionCount = 0, all = 0, *lightSegment = NULL;
    l->farClip = 65536;
    l->world = calloc(1, sizeof(GuMesh));
    if (!l->world) in->ok = false;
    else l->world->version = version;

    skip_string(in);                            // the artists' file name
    u32(in); u32(in);
    if (flag(in)) in->ok = false;               // never set
    flag(in);
    uint32_t shapeCount = list(in, 1);
    shapes = grow(in, NULL, 0, shapeCount, sizeof(In));
    for (uint32_t i = 0; i < shapeCount && in->ok; i++) { shapes[i] = *in; read_tree(in, NULL, none, NULL, 0, 0, NULL); }
    skip(in, list(in, 4), 4);
    uint32_t pieces = list(in, 1);
    small = *in;
    for (uint32_t n = pieces; n && in->ok; n--) read_tree(in, NULL, none, NULL, 0, 0, NULL);

    uint32_t lights = list(in, 10);
    l->lights = grow(in, NULL, 0, lights, sizeof(GuLevelLight));
    lightSegment = grow(in, NULL, 0, lights, sizeof(int));
    for (; lights && in->ok; lights--) {
        GuLevelLight *a = &l->lights[l->lightCount];
        a->id = u32(in);
        skip_string(in);
        int segment = (int16_t)u16(in);
        lightSegment[l->lightCount++] = segment;
        if (segment < 0) read_light(in, a);
    }
    if (in->ok) marks = read_tree(in, l->collide, none, NULL, GU_SOLID_WORLD, -1, NULL);       // the streets and buildings
    for (; pieces && in->ok && small.ok; pieces--) read_tree(&small, l->collide, marks, NULL, GU_SOLID_WORLD, -1, NULL);
    if (in->ok) sectionCount = read_sections(in, l->world, version, &sections, &all);
    if (in->ok) read_sections(in, l->world, version, &sections, &all);
    for (int i = 0; i < segmentCount && in->ok; i++)
        if (!read_segment(&segments[i], i, l, lightSegment, sections, all)) in->ok = false;
    if (in->ok) l->partUse = calloc((size_t)l->world->partCount + 1, 1);
    if (!l->partUse) in->ok = false;
    for (int i = 0; i < all && in->ok; i++) {
        for (int k = 0; !sections[i].shape && sections[i].part < 0 && k < i; k++)
            if (sections[k].shape && sections[k].name.n == sections[i].name.n && !memcmp(sections[k].name.s, sections[i].name.s, sections[i].name.n)) sections[i].part = sections[k].part;
        if (i >= sectionCount && sections[i].shape && sections[i].part >= 0) l->partUse[sections[i].part] = GU_PART_BRUSH;
    }

    raw(in, 4 + 12 + 12 + 12);                  // the level's size
    for (uint32_t n = u32(in); n && in->ok; n--) {      // which sections hold which objects
        const uint8_t *h = raw(in, 0x1c);
        if (memcmp(h, "OCT", 4)) { in->ok = false; break; }
        skip(in, h[8] | h[9] << 8 | h[10] << 16 | (uint32_t)h[11] << 24, 1);
    }
    for (uint32_t n = u32(in); n && in->ok; n--) if (u16(in) != 0xffff) skip(in, u32(in), 2);
    if (u32(in)) { raw(in, 6); skip_grid(in, 0); }      // where rain and snow can fall: six levels
    u32(in); u32(in);
    if (u32(in) != version) in->ok = false;
    u32(in);
    for (uint32_t n = u32(in); n && in->ok; n--) read_object(in, l, sections, sectionCount, all, shapes, shapeCount, marks, &steps);
    if (in->ok) find_start(l, &steps);
    free(steps.all);

    free(shapes);
    free(sections);
    free(lightSegment);
    if (!in->ok) { gu_level_free(l); return NULL; }
    l->world->objectCount = 1;
    return l;
}

void gu_level_free(GuLevel *l)
{
    if (!l) return;
    gu_mesh_free(l->world);
    gu_collide_free(l->collide);
    gu_seen_free(&l->seen);
    gu_logic_free(l->logic);
    free(l->objects); free(l->lights); free(l->partUse); free(l->checkpoints); free(l->climbs); free(l->films);
    free(l);
}

void gu_level_add_model(GuLevel *l, int i, const float *min, const float *max, const void *file, size_t fileSize)
{
    const GuLevelObject *o = &l->objects[i];
    if (!o->solid || o->hidden) return;
    int first = l->collide->solidCount;
    if (o->boxed) gu_collide_add_box(l->collide, min, max, o->matrix, i);
    else if (file) gu_collide_add_file(l->collide, file, fileSize, o->matrix, i);
    for (; first < l->collide->solidCount; first++) l->collide->solids[first].thing = o->thing;
}

void gu_level_fog(const void *sfx, size_t size, GuLevelFog *fog)
{
    static const uint8_t mark[7] = { 3, 0, 0, 0, 'F', 'o', 'g' };
    const uint8_t *p = sfx;
    memset(fog, 0, sizeof(*fog));
    for (size_t i = 0; i + sizeof(mark) < size; i++) {
        if (memcmp(p + i, mark, sizeof(mark))) continue;
        In in = { p + i + sizeof(mark), p + size, true };
        Text name = text(&in);
        raw(&in, 4);                            // how long it takes to appear
        bool on = flag(&in);
        float f[6];
        floats(&in, f, 6);
        if (!in.ok || name.n < 9 || (name.s[0] != 'G' && name.s[0] != 'g') || memcmp(name.s + 1, "lobalFog", 8)) continue;
        fog->on = on && f[1] > f[0];
        fog->from = f[0]; fog->to = f[1]; fog->amount = f[2];
        memcpy(fog->color, f + 3, 12);
        return;
    }
}
