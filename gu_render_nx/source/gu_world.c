#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <string.h>
#ifdef _MSC_VER
#define strcasecmp _stricmp
#define strncasecmp _strnicmp
#else
#include <strings.h>
#endif
#include "gu_bink.h"
#include "gu_file.h"
#include "gu_world.h"
#include "gu_haze.h"
#include "gu_screenfx.h"
#include "gu_weather.h"
#include "gu_people.h"
#include "gu_gear.h"
#include "gu_graffiti.h"
#include "gu_particles.h"
#include "gu_fight.h"
#include "gu_logic_in.h"

#define MAX_SEGMENTS 32
#define MAX_RECORDS  8192

static bool ends(const char *s, const char *end)
{
    size_t a = strlen(s), b = strlen(end);
    return a >= b && !strcasecmp(s + a - b, end);
}

static void ball(const float *low, const float *high, float *middle, float *radius)
{
    float r = 0;
    for (int k = 0; k < 3; k++) {
        middle[k] = (low[k] + high[k]) / 2;
        r += (high[k] - low[k]) * (high[k] - low[k]) / 4;
    }
    *radius = sqrtf(r);
}

static void place(const GuWorld *w, GuWorldObject *n, const float *low, const float *high)
{
    float middle[3], radius, grow = 0;
    const float *m = n->matrix;
    memcpy(n->low, low, 12);
    memcpy(n->high, high, 12);
    ball(low, high, middle, &radius);
    bool sky = w->level->hasSky;
    for (int i = 0; i < 3; i++) {
        const float *row = m + 3 * i;
        float s = row[0] * row[0] + row[1] * row[1] + row[2] * row[2];
        if (s > grow) grow = s;
        n->middle[i] = middle[0] * m[i] + middle[1] * m[3 + i] + middle[2] * m[6 + i] + m[9 + i];
        if (n->middle[i] < w->level->skyMin[i] || n->middle[i] > w->level->skyMax[i]) sky = false;
    }
    n->sky = sky;
    n->radius = radius * sqrtf(grow);
    // A mirrored copy has its triangles the wrong way round
    n->twoSided = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]) < 0;
}

static bool add_brush(GuWorld *w, const GuLevelObject *o)
{
    const GuMesh *g = w->ground.mesh;
    GuWorldObject *n = &w->objects[w->objectCount++];
    memset(n, 0, sizeof(*n));
    n->model = -1;
    n->color = w->ground.geometry.color;
    n->alpha = o->alpha;
    n->add = o->add;
    n->order = o->order;
    n->faded = o->faded;
    memcpy(n->matrix, o->matrix, sizeof(n->matrix));
    while (n->firstBatch < g->batchCount && g->batches[n->firstBatch].part != o->part) n->firstBatch++;
    while (n->firstBatch + n->batchCount < g->batchCount && g->batches[n->firstBatch + n->batchCount].part == o->part) n->batchCount++;
    place(w, n, g->parts[o->part].min, g->parts[o->part].max);
    return true;
}

static int find_model(GuWorld *w, const char *mesh, const GuPakRecord *records, int count, GuTextureCache *cache, int *modelOf);

// One file of another level's pak, read without loading all of it: the pak is searched for its name a piece at a time.
// out gets a record of it in a small pak of its own (keep): free that afterwards. False if it is not there.
static bool borrow(const char *pak, const char *name, GuPakRecord *out, uint8_t **keep)
{
    enum { PIECE = 1 << 20 };
    GuStream s;
    size_t n = strlen(name);
    bool found = false;
    *keep = NULL;
    if (!gu_stream_open(&s, pak, 0)) return false;
    uint8_t *buf = malloc(PIECE + 256);
    uint32_t size = gu_stream_size(&s);
    for (uint32_t base = 0; buf && !found && base < size; base += PIECE) {
        uint32_t want = size - base < PIECE + 256 ? size - base : PIECE + 256;
        gu_stream_seek(&s, base);
        if (!gu_stream_read(&s, buf, want)) break;
        for (uint32_t i = 24; !found && i + n <= want; i++) {
            if (buf[i] != (uint8_t)name[0] || strncasecmp((const char *)buf + i, name, n)) continue;
            uint32_t at = base + i - 24, head[6];
            gu_stream_seek(&s, at);
            if (!gu_stream_read(&s, head, 24) || head[0] != 1 || head[1] != at || head[5] != n || head[3] == 0 || head[3] > (16u << 20)) continue;
            uint32_t total = 48 + (uint32_t)n + head[3];
            uint8_t *p = calloc(1, total);
            if (!p) break;
            uint32_t own[6] = { 1, 0, total, head[3], 0, (uint32_t)n };
            memcpy(p, own, 24);
            memcpy(p + 24, name, n);
            gu_stream_seek(&s, at + 48 + (uint32_t)n);
            size_t z = 0;
            if (gu_stream_read(&s, p + 48 + n, head[3]) && gu_pak_next(p, total, &z, out)) { found = true; *keep = p; }
            else free(p);
            gu_stream_seek(&s, base);
        }
    }
    free(buf);
    gu_stream_close(&s);
    return found;
}

// The marker he writes with: only Trane's Hood 3 has it (a film prop), so other levels take it from there
static int find_marker(GuWorld *w, const GuPakRecord *records, int count, GuTextureCache *cache, int *modelOf)
{
    static const char MESH[] = "meshes\\props\\cinematicprops\\marker\\marker.msh";
    int m = find_model(w, MESH, records, count, cache, modelOf);
    if (m >= 0) return m;
    GuPakRecord r[2];
    uint8_t *keep[2] = { NULL, NULL };
    if (!borrow("pak\\res_m01_hoo_tranes_hood_3.pak", MESH, &r[0], &keep[0])) return -1;
    GuMesh *mesh = gu_mesh_load(r[0].data, r[0].size);
    int have = 1;
    if (mesh && mesh->textureCount > 0) {
        char tex[200];
        gu_pak_texture_path(MESH, mesh->textures[0], tex, sizeof(tex));
        if (borrow("pak\\res_m01_hoo_tranes_hood_3.pak", tex, &r[1], &keep[1])) have = 2;
    }
    GuTextureCache own;
    m = -1;
    if (mesh && gu_texture_cache_start(&own, r, have)) {
        if (gu_model_load_mesh(mesh, MESH, &own, &w->models[w->modelCount])) m = w->modelCount++;
        mesh = NULL;
        gu_texture_cache_free(&own);
    }
    gu_mesh_free(mesh);
    free(keep[0]); free(keep[1]);
    (void)cache;
    return m;
}

static int find_model(GuWorld *w, const char *mesh, const GuPakRecord *records, int count, GuTextureCache *cache, int *modelOf)
{
    const GuPakRecord *r = gu_pak_find(records, count, mesh);
    if (!r) return -1;
    int *model = &modelOf[r - records];     // number + 1, -1 = failed before
    if (!*model) {
        GuModel *m = &w->models[w->modelCount];
        *model = gu_model_load_mesh(gu_mesh_load(r->data, r->size), mesh, cache, m) ? ++w->modelCount : -1;
    }
    return *model < 0 ? -1 : *model - 1;
}

static bool add_object(GuWorld *w, int i, const GuPakRecord *records, int count, GuTextureCache *cache, int *modelOf)
{
    const GuLevelObject *o = &w->level->objects[i];
    if (o->part >= 0) return add_brush(w, o);
    int model = find_model(w, o->mesh, records, count, cache, modelOf);
    if (model < 0) return false;
    GuWorldObject *n = &w->objects[w->objectCount];
    const GuModel *m = &w->models[model];
    memset(n, 0, sizeof(*n));
    n->model = model;
    n->color = m->geometry.color;
    n->alpha = o->alpha;
    n->add = o->add;
    n->order = o->order;
    n->faded = o->faded;
    memcpy(n->matrix, o->matrix, sizeof(n->matrix));
    if (o->light >= 0) {
        const GuLevelLight *l = &w->level->lights[o->light];
        if (l->colors && l->count == m->mesh->vertexCount) n->baked = gu_gpu_colors(l->colors, l->count, &n->color);
    }
    n->batchCount = m->mesh->batchCount;
    place(w, n, m->mesh->min, m->mesh->max);
    w->objectCount++;
    if (o->solid) {
        char name[sizeof(o->mesh) + 4];
        snprintf(name, sizeof(name), "%.*s.xbl_gin", (int)strlen(o->mesh) - 4, o->mesh);
        const GuPakRecord *f = o->boxed ? NULL : gu_pak_find(records, count, name);
        gu_level_add_model(w->level, i, m->mesh->min, m->mesh->max, f ? f->data : NULL, f ? f->size : 0);
    }
    return true;
}

// ---- cutscenes ----

static void load_cutscenes(GuWorld *w, const GuPakRecord *records, int count)
{
    for (int i = 0; i < count; i++) {
        const GuPakRecord *r = &records[i];
        char path[sizeof(r->name) + 8];
        if (strncasecmp(r->name, "cinematics\\", 11) || !ends(r->name, ".cin") || strstr(r->name, "_vs_")) continue;
        GuWorldCutscene *more = realloc(w->cutscenes, (size_t)(w->cutsceneCount + 1) * sizeof(GuWorldCutscene));
        if (!more) return;
        w->cutscenes = more;
        GuWorldCutscene *c = &more[w->cutsceneCount];
        memset(c, 0, sizeof(*c));
        int stem = (int)strlen(r->name) - 4;
        snprintf(path, sizeof(path), "%.*s.xbl_xml", stem, r->name);
        const GuPakRecord *events = NULL;
        for (int k = 0; k < count && !events; k++) if (records[k].hash == r->hash && records[k].size && !strcasecmp(records[k].name, path)) events = &records[k];
        void *loose = NULL;
        size_t size = r->size;
        if (!r->animation) {                    // only its first lines are in the pak
            snprintf(path, sizeof(path), "%.*s.dlc", stem, r->name);
            if (!gu_file_load(path, &loose, &size, 0)) { w->filmsNotFound++; continue; }
        }
        char name[32];
        const char *file = strrchr(r->name, '\\') + 1;
        snprintf(name, sizeof(name), "%.*s", (int)strlen(file) - 4, file);
        if (gu_cutscene_load(name, loose ? loose : r->data, size, events ? events->data : NULL, events ? events->size : 0, &c->film)) w->cutsceneCount++;
        free(loose);
    }
}

static const char *file_of(const char *path) { const char *p = strrchr(path, '\\'); return p ? p + 1 : path; }

// ---- films on screens ----

#define MOVIE_SIZE 64           // all of them are 64 x 64

static bool read_movie(void *user, uint32_t from, uint32_t size, void *to)
{
    const GuWorldMovie *m = user;
    if (from > m->size || size > m->size - from) return false;
    memcpy(to, (const uint8_t *)m->file + from, size);
    return true;
}

static void close_movie(GuWorldMovie *m)
{
    if (m->film) gu_bink_close(m->film);
    free(m->file);
    free(m->picture);
    *m = (GuWorldMovie){ .thing = -1, .texture = m->texture };
}

static void open_movie(GuWorldMovie *m, int thing, const char *name)
{
    char path[160];
    size_t size;
    close_movie(m);
    m->thing = thing;                           // also if it fails: not again and again
    snprintf(path, sizeof(path), "movies\\English\\%s.bik", file_of(name));
    if (!gu_file_load(path, &m->file, &size, 0)) { m->file = NULL; return; }
    m->size = (uint32_t)size;
    m->film = gu_bink_open(read_movie, m, m->size, 0);
    const GuBinkInfo *i = m->film ? gu_bink_info(m->film) : NULL;
    if (i && i->width == MOVIE_SIZE && i->height == MOVIE_SIZE && i->rate > 0) m->picture = malloc(MOVIE_SIZE * MOVIE_SIZE * 4);
}

void gu_world_movie(GuWorld *w, float seconds)
{
    GuWorldMovie *m = &w->movie;
    if (!w->level || !m->texture) return;
    const GuLogic *g = w->level->logic;
    if (m->thing != g->movie) {
        if (g->movie >= 0) open_movie(m, g->movie, g->text + g->things[g->movie].text);
        else close_movie(m);
    }
    if (!m->picture) return;
    m->time -= seconds;
    bool news = false;
    for (int most = 4; m->time <= 0 && most > 0; most--) {
        if (!gu_bink_next(m->film)) {           // the end: from the start again
            bool empty = gu_bink_frame(m->film) < 1;
            gu_bink_close(m->film);
            m->film = empty ? NULL : gu_bink_open(read_movie, m, m->size, 0);
            if (!m->film || !gu_bink_next(m->film)) { free(m->picture); m->picture = NULL; m->on = false; return; }
        }
        m->time += 1 / gu_bink_info(m->film)->rate;
        news = true;
    }
    if (m->time < 0) m->time = 0;
    if (!news) return;
    gu_bink_picture(m->film, m->picture, MOVIE_SIZE * 4);
    gu_gpu_video_picture(m->texture, m->picture, MOVIE_SIZE, MOVIE_SIZE);
    m->on = true;
}

// Its first surface shows the film
static bool is_screen(const GuWorld *w, int object, int batch)
{
    const GuLogic *g = w->level->logic;
    if (!w->movie.on || object < 0 || batch != w->objects[object].firstBatch || w->movie.thing < 0) return false;
    GuRange r = g->things[w->movie.thing].objects;
    for (int i = 0; i < r.count; i++) {
        uint32_t t = g->ids[r.first + i];
        if (t != GU_NOTHING && g->things[t].object == w->objects[object].source) return true;
    }
    return false;
}

// Cutscenes call some people by a name that is not a file's: the game gives them the model of the object they stand for.
// This takes the model whose name begins most like it.
static const char *closest(const GuPakRecord *records, int count, const char *node, bool person)
{
    static const char *const OTHERS[][2] = { { "wbl_0", "workbum" }, { "polysurface34", "ccklt_slvg01" } };
    char name[64];
    const char *p = node, *best = NULL;
    size_t most = 2;
    if ((*p == 'R' || *p == 'r') && p[1] >= '0' && p[1] <= '9') {       // "R12_Gabe_01Shape"
        const char *q = p + 1;
        while (*q >= '0' && *q <= '9') q++;
        if (*q == '_') p = q + 1;
    }
    snprintf(name, sizeof(name), "%s", p);
    for (unsigned i = 0; i < sizeof(OTHERS) / sizeof(OTHERS[0]); i++) if (!strncasecmp(name, OTHERS[i][0], strlen(OTHERS[i][0]))) snprintf(name, sizeof(name), "%s", OTHERS[i][1]);
    if (strstr(name, "_Head_")) return NULL;                            // the body's model has one
    for (int i = 0; i < count; i++) {
        const char *r = records[i].name, *f = file_of(r);
        if (records[i].segment || strncasecmp(r, "meshes\\", 7) || !ends(r, ".msh") || (!strncasecmp(r, "meshes\\chars", 12)) != person) continue;
        size_t n = 0;
        while (name[n] && f[n] && !strncasecmp(name, f, n + 1)) n++;
        if (n > most) { most = n; best = r; }
    }
    return best;
}

static int object_called(const GuWorld *w, const char *name)
{
    for (int i = 0; *name && i < w->objectCount; i++) if (!strcasecmp(w->level->objects[w->objects[i].source].name, name)) return i;
    return -1;
}

// "[IDS_FX_BREATH02]breath02": the particle group an effect of a cutscene is. False if it is not listed
static bool fx_group(const char *id, const GuPakRecord *records, int count, char *out, size_t room)
{
    const GuPakRecord *r = gu_pak_find(records, count, "gameinfo\\strings\\fx_strings.str");
    size_t n = strlen(id);
    if (!r || !r->size || !n) return false;
    const char *s = (const char *)r->data;
    for (size_t i = 0; i + n + 2 < r->size; i++) {
        if (s[i] != '[' || s[i + n + 1] != ']' || strncasecmp(s + i + 1, id, n)) continue;
        size_t k = 0;
        for (const char *p = s + i + n + 2; p < s + r->size && (unsigned char)*p >= 32 && *p != '[' && k + 1 < room; p++) out[k++] = *p;
        while (k && out[k - 1] == ' ') k--;
        out[k] = 0;
        return k > 0;
    }
    return false;
}

static bool cast(GuWorld *w, GuWorldCutscene *c, const GuPakRecord *records, int count, const GuBoneNames *names, GuTextureCache *cache, int *modelOf)
{
    const GuCutscene *f = &c->film;
    c->model = calloc((size_t)f->actorCount + 1, sizeof(int));
    c->object = calloc((size_t)(f->actorCount + f->eventCount) + 1, sizeof(int));
    c->bind = calloc((size_t)f->clipCount + 1, sizeof(GuAnimBinding));
    c->fxActor = calloc((size_t)f->fxCount + 1, sizeof(int));
    c->fxGroup = calloc((size_t)f->fxCount + 1, sizeof(int));
    c->fxRun = calloc((size_t)f->fxCount + 1, sizeof(int));
    if (!c->model || !c->object || !c->bind || !c->fxActor || !c->fxGroup || !c->fxRun) return false;
    for (int i = 0; i < f->fxCount; i++) {
        c->fxActor[i] = -1;
        c->fxRun[i] = -1;
        for (int k = 0; k < f->actorCount && c->fxActor[i] < 0; k++) if (!strcasecmp(f->actors[k].node, f->fx[i].actor)) c->fxActor[i] = k;
        char group[64];                         // the particles are read after the cutscenes: found when first shown
        if (fx_group(f->fx[i].effect, records, count, group, sizeof(group))) snprintf(c->film.fx[i].effect, sizeof(c->film.fx[i].effect), "%s", group);
        c->fxGroup[i] = -2;
    }
    for (int i = 0; i < f->actorCount; i++) {
        const GuCutsceneActor *a = &f->actors[i];
        const GuLevelObject *o = NULL;
        int clip = i;                           // any clip of this actor's
        for (int k = 0; k < f->clipCount && f->shots; k++) if (!strcasecmp(f->clips[k].name, a->node)) { clip = k; break; }
        bool person = clip < f->clipCount && f->clips[clip].tracks > 8;
        for (int k = 0; a->object[0] && k < w->level->objectCount && !o; k++)
            if (w->level->objects[k].mesh[0] && !strcasecmp(w->level->objects[k].name, a->object)) o = &w->level->objects[k];
        c->object[i] = object_called(w, a->object);
        c->model[i] = a->mesh[0] ? find_model(w, a->mesh, records, count, cache, modelOf) : -1;
        if (c->model[i] < 0 && o) c->model[i] = find_model(w, o->mesh, records, count, cache, modelOf);
        for (int way = 0; way < 2 && c->model[i] < 0; way++) {
            char name[64];
            const char *from = way ? a->node : file_of(a->mesh);
            snprintf(name, sizeof(name), "%.63s", from);
            if (!way && strlen(name) > 4) name[strlen(name) - 4] = 0;
            const char *near = name[0] ? closest(records, count, name, person) : NULL;
            if (near) c->model[i] = find_model(w, near, records, count, cache, modelOf);
        }
        if (c->model[i] < 0) c->missing++;
        for (int k = 0; c->model[i] >= 0 && k < f->clipCount; k++)
            if (f->shots ? !strcasecmp(f->clips[k].name, a->node) : k == i) gu_anim_bind(&f->clips[k], names, w->models[c->model[i]].mesh, &c->bind[k]);
    }
    for (int i = 0; i < f->eventCount; i++) c->object[f->actorCount + i] = f->events[i].kind == GU_CUT_HIDE_OBJECT ? object_called(w, f->events[i].name) : -1;
    return true;
}

int gu_world_find_cutscene(const GuWorld *w, const char *name)
{
    for (int i = 0; i < w->cutsceneCount; i++) if (!strcasecmp(w->cutscenes[i].film.name, name)) return i;
    return -1;
}

// ---- people ----

static bool head(const char *name)
{
    for (; *name; name++) if (!strncasecmp(name, "head", 4)) return true;
    return false;
}

// "vanr_bodys_01" becomes "vanr_bodys_02" for the set "_02", if there is such a picture
static void other_set(char *texture, const char *set, const char *model, const GuPakRecord *records, int count)
{
    char name[128], path[340];
    size_t n = strlen(texture), k = strlen(set);
    if (!k || k > 8) return;
    const char *dot = strrchr(texture, '.');
    if (dot && n - (size_t)(dot - texture) == 4) n -= 4;
    while (n && texture[n - 1] >= '0' && texture[n - 1] <= '9') n--;
    if (!n || texture[n - 1] != '_' || n + k >= sizeof(name)) return;
    snprintf(name, sizeof(name), "%.*s%s", (int)n - (set[0] == '_' ? 1 : 0), texture, set);
    gu_pak_texture_path(model, name, path, sizeof(path));
    if (gu_pak_find(records, count, path)) strcpy(texture, name);
}

static const GuPakRecord *person_file(const GuPakRecord *records, int count, const char *mesh)
{
    char file[80];
    const GuPakRecord *near = NULL;
    size_t n = strlen(mesh);
    if (!n) return NULL;
    snprintf(file, sizeof(file), "\\%s.msh", mesh);
    for (int i = 0; i < count; i++) if (records[i].size && !records[i].segment && ends(records[i].name, file) && gu_mesh_is_model(records[i].data, records[i].size)) return &records[i];
    for (int i = 0; i < count; i++)             // a few levels only have one with a longer name
        if (!near && records[i].size && !records[i].segment && !strncasecmp(records[i].name, "meshes\\chars", 12) && !strncasecmp(file_of(records[i].name), mesh, n) && gu_mesh_is_model(records[i].data, records[i].size)) near = &records[i];
    return near;
}

typedef struct { const GuPakRecord *file; int head, set, headSet; int model; GuSkin *skin; } Look;

static void load_people(GuWorld *w, const GuPakRecord *records, int count, GuTextureCache *cache)
{
    GuLogic *g = w->level->logic;
    GuPeople *a = g->people;
    int looks = 0;
    a->moves = &w->moves;
    if (!gu_bank_load(&a->bank, records, count)) return;
    if (w->hasTrane) gu_skin_make(&a->trane, &a->bank, w->trane.mesh);
    Look *look = calloc((size_t)a->count + 1, sizeof(Look));
    a->skins = calloc((size_t)a->count + 1, sizeof(GuSkin));
    for (int i = 0; look && a->skins && i < a->count; i++) {
        GuPerson *p = &a->all[i];
        const char *mesh = p->meshText ? gu_logic_text(g, p->meshText) : gu_people_mesh(p->kind, gu_logic_text(g, p->choice)), *wanted = gu_logic_text(g, p->head), *set = gu_logic_text(g, p->set), *headSet = gu_logic_text(g, p->headSet);
        const GuPakRecord *r = person_file(records, count, mesh);
        int k = 0;
        if (!r && p->civil < 0 && !p->scenery) r = person_file(records, count, "vanrs_01");     // better someone else than nobody
        if (!r) { a->missing++; continue; }
        while (k < looks && (look[k].file != r || strcmp(gu_logic_text(g, look[k].head), wanted) || strcmp(gu_logic_text(g, look[k].set), set) || strcmp(gu_logic_text(g, look[k].headSet), headSet))) k++;
        if (k == looks) {
            look[looks++] = (Look){ r, p->head, p->set, p->headSet, -1, NULL };
            GuMesh *m = gu_mesh_load(r->data, r->size);
            if (!m) continue;
            int chosen = -1;
            for (int q = 0; q < m->partCount; q++) if (!m->parts[q].shadowOnly && head(m->parts[q].name) && (chosen < 0 || !strcasecmp(m->parts[q].name, wanted))) chosen = q;
            for (int q = 0; q < m->batchCount; q++) if (head(m->parts[m->batches[q].part].name) && m->batches[q].part != chosen) m->batches[q].indexCount = 0;
            for (int q = 0; q < m->textureCount; q++) if (!m->pictures[q]) other_set(m->textures[q], head(file_of(m->textures[q])) ? headSet : set, r->name, records, count);
            GuModel *model = &w->models[w->modelCount];
            if (!gu_model_load_mesh(m, r->name, cache, model)) continue;
            if (!gu_skin_make(&a->skins[a->skinCount], &a->bank, model->mesh)) { gu_model_free(model); continue; }
            look[k].model = w->modelCount++;
            look[k].skin = &a->skins[a->skinCount++];
        }
        if (look[k].model >= 0) gu_people_dress(a, i, look[k].model, look[k].skin); else a->missing++;
    }
    free(look);
}

static void find_seen(GuWorld *w)               // before the corners are given away. Without memory for it there is no tagging
{
    GuLevel *l = w->level;
    GuSurface s;
    bool ok = true;
    for (int i = 0; ok && i < w->ground.mesh->batchCount; i++)
        if (l->partUse[w->ground.mesh->batches[i].part] == GU_PART_GROUND && gu_model_surface(&w->ground, i, &s) && s.blend != GU_BLEND_ADD) ok = gu_seen_add(&l->seen, w->ground.mesh, i, NULL);
    for (int i = 0; ok && i < w->objectCount; i++) {
        const GuWorldObject *o = &w->objects[i];
        const GuModel *m = o->model < 0 ? &w->ground : &w->models[o->model];
        if (o->sky || o->add || o->faded > 0.5f) continue;
        for (int b = o->firstBatch; ok && b < o->firstBatch + o->batchCount; b++)
            if (gu_model_surface(m, b, &s) && s.blend != GU_BLEND_ADD) ok = gu_seen_add(&l->seen, m->mesh, b, o->matrix);
    }
    if (!ok || !gu_seen_sort(&l->seen)) gu_seen_free(&l->seen);
}

static bool load(const char *pak, GuWorld *w, GuPakRecord *records, int *modelOf, GuBytes *seg, const void *data, size_t size, void (*extra)(const GuPakRecord *, int))
{
    char path[160];
    int count = 0, segments = 0;
    const GuPakRecord *slp = NULL, *sfx = NULL;
    for (size_t at = 0; count < MAX_RECORDS && gu_pak_next(data, size, &at, &records[count]); count++) {
        const GuPakRecord *r = &records[count];
        if (r->size && ends(r->name, ".slp")) slp = r;
        if (r->size && ends(r->name, "_sfx.xbl_xml") && !ends(r->name, "global_sfx.xbl_xml")) sfx = r;
    }
    if (!slp) return false;
    for (; segments < MAX_SEGMENTS; segments++) {
        snprintf(path, sizeof(path), "pak\\%.*s_seg%02d.pak", (int)strlen(pak) - 4, pak, segments);
        void *d;
        if (!gu_file_exists(path) || !gu_file_load(path, &d, &seg[segments].size, 0)) break;
        seg[segments].data = d;
        for (size_t at = 0; count < MAX_RECORDS && gu_pak_segment_next(d, seg[segments].size, &at, &records[count]); ) count++;
    }
    GuLevel *l = w->level = gu_level_load(slp->data, slp->size, seg, segments);
    if (!l) return false;
    if (sfx) gu_level_fog(sfx->data, sfx->size, &w->fog);

    load_cutscenes(w, records, count);
    if (extra) extra(records, count);
    int actors = 0;
    for (int i = 0; i < w->cutsceneCount; i++) actors += w->cutscenes[i].film.actorCount;

    GuTextureCache cache;
    if (!gu_texture_cache_start(&cache, records, count)) return false;
    bool ok = gu_model_load_mesh(l->world, "", &cache, &w->ground);
    l->world = NULL;                            // w->ground has it now, or it is gone
    const GuMesh *g = w->ground.mesh;
    w->groundBall = ok ? calloc((size_t)g->batchCount + 1, sizeof(GuBall)) : NULL;
    w->models = calloc((size_t)(l->objectCount + actors + l->logic->people->count) + 4, sizeof(GuModel));
    w->objects = calloc((size_t)l->objectCount + 1, sizeof(GuWorldObject));
    ok = w->groundBall && w->models && w->objects;
    for (int i = 0; ok && i < g->batchCount; i++) {
        const GuMeshBatch *b = &g->batches[i];
        float low[3] = { 0 }, high[3] = { 0 };
        for (uint32_t k = 0; k < b->indexCount; k++) {
            const float *p = g->vertices[g->indices[b->firstIndex + k]].pos;
            for (int c = 0; c < 3; c++) {
                if (!k || p[c] < low[c]) low[c] = p[c];
                if (!k || p[c] > high[c]) high[c] = p[c];
            }
        }
        ball(low, high, w->groundBall[i].middle, &w->groundBall[i].radius);
    }
    for (int i = 0; ok && i < l->objectCount; i++)
        if (!l->objects[i].hidden) {
            if (add_object(w, i, records, count, &cache, modelOf)) w->objects[w->objectCount - 1].source = i;
            else w->missing++;
        }
    for (int i = 0; ok && i < count && !w->hasTrane; i++)       // he has different clothes in the first levels
        if (records[i].size && strstr(records[i].name, "\\trane\\trane_act") && ends(records[i].name, ".msh"))
            w->hasTrane = gu_model_load_mesh(gu_mesh_load(records[i].data, records[i].size), records[i].name, &cache, &w->trane)
                          && gu_moves_load(&w->moves, records, count, w->trane.mesh);
    GuBoneNames names = { 0 };
    for (int i = 0; i < count && w->cutsceneCount && !names.count; i++)
        if (records[i].size && ends(records[i].name, "\\bonename.txt")) gu_bone_names_load(records[i].data, records[i].size, &names);
    for (int i = 0; ok && i < w->cutsceneCount; i++) ok = cast(w, &w->cutscenes[i], records, count, &names, &cache, modelOf);
    gu_bone_names_free(&names);
    if (ok) load_people(w, records, count, &cache);
    static const char *const TOOLS[2] = { "meshes\\props\\weapons\\paintcan\\paintcan.msh", "meshes\\props\\weapons\\shoepolishmop\\shoepolishmop01.msh" };
    for (int i = 0; i < 2; i++) w->tools[i] = ok ? find_model(w, TOOLS[i], records, count, &cache, modelOf) : -1;
    w->movie.thing = -1;
    for (int i = 0; ok && i < l->logic->count && !w->movie.texture; i++) if (l->logic->things[i].kind == GU_T_MOVIE) w->movie.texture = gu_gpu_video(MOVIE_SIZE, MOVIE_SIZE);
    if (ok) gu_graffiti_load(l->logic, pak, records, count);
    w->tools[2] = ok && l->logic->graffiti->free.artCount ? find_marker(w, records, count, &cache, modelOf) : -1;
    if (ok) gu_particles_load(records, count);
    if (ok) gu_fight_load(records, count);         // the moves' values, from the player's game
    if (ok) gu_screenfx_load(records, count, sfx ? sfx->data : NULL, sfx ? sfx->size : 0);
    gu_weather_clear();
    w->effects = malloc(sizeof(int) * (size_t)(l->logic->count + 1));
    w->effectOn = calloc((size_t)l->logic->count + 1, 1);
    for (int i = 0; w->effects && i < l->logic->count; i++) w->effects[i] = -1;
    if (ok) ok = gu_ledges_find(l->collide, &w->ledges) && gu_logic_prepare(l->logic, l, &w->ledges);
    gu_texture_cache_free(&cache);
    if (ok) find_seen(w);

    for (int i = 0; i < l->lightCount; i++) l->lights[i].colors = NULL;
    for (int i = 0; ok && i < g->textureCount; i++) g->pictures[i] = NULL;
    // The GPU has the shapes: only the surface lists are needed from here on
    for (int i = -1; ok && i < w->modelCount; i++) {
        GuMesh *m = i < 0 ? w->ground.mesh : w->models[i].mesh;
        free(m->vertices); free(m->indices);
        m->vertices = NULL; m->indices = NULL;
    }
    return ok;
}

bool gu_world_load(const char *pak, int mark, GuWorld *w, void (*extra)(const GuPakRecord *records, int count))
{
    char path[160];
    void *data = NULL;
    size_t size;
    GuBytes seg[MAX_SEGMENTS] = { 0 };
    gu_world_free(w);
    gu_gpu_texture_free_to(mark);
    gu_gpu_geometry_free_all();
    GuPakRecord *records = malloc(sizeof(GuPakRecord) * MAX_RECORDS);
    int *modelOf = calloc(MAX_RECORDS, sizeof(int));
    snprintf(path, sizeof(path), "pak\\%s", pak);
    bool ok = records && modelOf && gu_file_load(path, &data, &size, 0) && load(pak, w, records, modelOf, seg, data, size, extra);
    for (int i = 0; i < MAX_SEGMENTS; i++) free((void *)seg[i].data);
    free(data);
    free(modelOf);
    free(records);
    if (!ok) gu_world_free(w);
    return ok;
}

void gu_world_free(GuWorld *w)
{
    gu_model_free(&w->ground);
    gu_model_free(&w->trane);
    gu_moves_free(&w->moves);
    gu_ledges_free(&w->ledges);
    for (int i = 0; i < w->modelCount; i++) gu_model_free(&w->models[i]);
    free(w->models); free(w->objects); free(w->groundBall); free(w->sorted);
    for (int i = 0; i < w->cutsceneCount; i++) {
        GuWorldCutscene *c = &w->cutscenes[i];
        gu_cutscene_free(&c->film);
        free(c->model); free(c->bind); free(c->object); free(c->fxActor); free(c->fxGroup); free(c->fxRun);
    }
    free(w->cutscenes);
    close_movie(&w->movie);
    gu_particles_free();
    gu_screenfx_free();
    free(w->effects); free(w->effectOn);
    gu_level_free(w->level);
    memset(w, 0, sizeof(*w));
    w->showing = -1;
    w->fxOf = -1;
}

// ---- drawing ----

typedef struct { float plane[5][4]; } View;        // left, right, bottom, top, behind

static void find_view(const float *m, View *v)
{
    for (int i = 0; i < 5; i++) {
        float l = 0;
        for (int k = 0; k < 4; k++) v->plane[i][k] = i == 4 ? m[4 * k + 2] : m[4 * k + 3] + (i & 1 ? -1.0f : 1.0f) * m[4 * k + (i >> 1)];
        for (int k = 0; k < 3; k++) l += v->plane[i][k] * v->plane[i][k];
        l = sqrtf(l);
        for (int k = 0; k < 4; k++) v->plane[i][k] /= l;
    }
}

static bool in_view(const View *v, const float *p, float radius)
{
    for (int i = 0; i < 5; i++)
        if (v->plane[i][0] * p[0] + v->plane[i][1] * p[1] + v->plane[i][2] * p[2] + v->plane[i][3] < -radius) return false;
    return true;
}

static void times(const float *m, const float *o, float *out)     // column matrix x an object's rows
{
    for (int c = 0; c < 4; c++)
        for (int r = 0; r < 4; r++)
            out[4 * c + r] = m[r] * o[3 * c] + m[4 + r] * o[3 * c + 1] + m[8 + r] * o[3 * c + 2] + (c == 3 ? m[12 + r] : 0);
}

typedef struct { float away; int object, batch; } Later;

static int farthest_first(const void *a, const void *b)
{
    const Later *x = a, *y = b;
    if (x->away != y->away) return x->away < y->away ? 1 : -1;
    if (x->object != y->object) return x->object < y->object ? -1 : 1;
    return x->batch - y->batch;
}

typedef struct { GuWorld *w; bool sky; const float *toScreen, *toView; int object, light; GuWorldStats *stats; } Draw;

static void use_light(Draw *d, int light)       // 0 = the ground, 1 = objects with their own baked light, 2 = others
{
    const GuWorld *w = d->w;
    const GuLevel *l = w->level;
    if (light == d->light) return;
    d->light = light;
    const float *ambient = light == 0 ? l->ambient : light == 1 ? l->staticAmbient : l->dynamicAmbient;
    GuLighting s = { .baked = light < 2, .ambient = { ambient[0], ambient[1], ambient[2] }, .lamp = light == 2 ? 0.45f : 0 };
    GuLevelFog fog;
    gu_screenfx_fog(&w->fog, &fog);                // the level's, or one a trigger set
    if (fog.on) {
        memcpy(s.fogColor, fog.color, 12);
        s.fogFrom = fog.from; s.fogTo = fog.to; s.fogAmount = fog.amount;
    }
    gu_gpu_mesh_lighting(&s);
}

static void use_object(Draw *d, int i)          // -1 = the ground
{
    const GuWorld *w = d->w;
    if (d->object == i) return;
    d->object = i;
    if (i < 0) gu_gpu_mesh_matrices(d->toScreen, d->toView);
    else {
        float a[16], b[16];
        times(d->toScreen, w->objects[i].matrix, a);
        times(d->toView, w->objects[i].matrix, b);
        gu_gpu_mesh_matrices(a, b);
    }
    use_light(d, i < 0 || w->objects[i].model < 0 ? 0 : w->objects[i].baked ? 1 : 2);
}

static void draw_person(Draw *d, const GuModel *model, const GuWorldPerson *p)
{
    float a[16], b[16];
    times(d->toScreen, p->matrix, a);
    times(d->toView, p->matrix, b);
    gu_gpu_mesh_matrices(a, b);
    use_light(d, 2);
    gu_gpu_mesh_bones(p->bones, p->bones ? model->mesh->boneCount : 0);
    gu_model_draw(model);
    gu_gpu_mesh_bones(NULL, 0);
    d->object = -2;
}

// a then b, both 12 numbers: rows right, up, forward, position. out: b's frame moved by a
static void frame_then(const float *a, const float *b, float *out)
{
    float o[12];
    for (int r = 0; r < 4; r++)
        for (int k = 0; k < 3; k++)
            o[3 * r + k] = b[3 * r] * a[k] + b[3 * r + 1] * a[3 + k] + b[3 * r + 2] * a[6 + k] + (r == 3 ? a[9 + k] : 0);
    memcpy(out, o, 48);
}

// Where an effect of the cutscene is now: the bone it is fixed to, or the middle of its actor's model
static void fx_place(const GuMesh *mesh, const float *place, const float (*bones)[12], const char *attach, float *out)
{
    int b = -1;
    for (int i = 0; attach[0] && i < mesh->boneCount && b < 0; i++) if (!strcasecmp(mesh->bones[i].name, attach)) b = i;
    if (b < 0 && mesh->boneCount > 8)          // a person: ATT_Trane is not one of his bones. Breath and shocks come from the head
        for (int i = 0; i < mesh->boneCount && b < 0; i++) { char low[33]; size_t k = 0; for (; mesh->bones[i].name[k] && k < 32; k++) low[k] = (char)tolower((unsigned char)mesh->bones[i].name[k]); low[k] = 0; if (strstr(low, "head")) b = i; }
    if (b < 0) {
        float middle[3], radius, at[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1 };
        ball(mesh->min, mesh->max, middle, &radius);
        memcpy(at + 9, middle, 12);
        frame_then(place, at, out);
        return;
    }
    const float *m = mesh->bones[b].matrix;    // from the model to the bone: turned round, the bone in the model
    float bone[12];
    for (int r = 0; r < 3; r++) for (int k = 0; k < 3; k++) bone[3 * r + k] = m[3 * k + r];
    for (int k = 0; k < 3; k++) bone[9 + k] = -(m[9] * m[3 * k] + m[10] * m[3 * k + 1] + m[11] * m[3 * k + 2]);
    if (bones) frame_then(bones[b], bone, bone);
    frame_then(place, bone, out);
}

// Starts, moves and stops the particles of the cutscene's actors
static void cast_fx(GuWorldCutscene *c, int actor, float frame, const GuMesh *mesh, const float *place, const float (*bones)[12])
{
    const GuCutscene *f = &c->film;
    for (int i = 0; i < f->fxCount; i++) {
        if (c->fxGroup[i] == -2) {
            c->fxGroup[i] = gu_particles_find(f->fx[i].effect);
            if (c->fxGroup[i] < 0) c->fxGroup[i] = gu_particles_find(f->fx[i].handle);  // "breath02" is its own name
        }
        if (c->fxActor[i] != actor || c->fxGroup[i] < 0) continue;
        bool on = false;
        for (int e = 0; e < f->eventCount; e++) if (f->events[e].kind == GU_CUT_FX && f->events[e].font == i && f->events[e].frame <= frame) on = f->events[e].on;
        if (on && mesh) {
            float m[12];
            fx_place(mesh, place, bones, f->fx[i].attach, m);
            if (c->fxRun[i] < 0 || !gu_particles_alive(c->fxRun[i])) c->fxRun[i] = gu_particles_start(c->fxGroup[i], m, 1, -1);     // a puff that has ended starts again
            else gu_particles_move(c->fxRun[i], m);
        } else if (c->fxRun[i] >= 0) { gu_particles_stop(c->fxRun[i]); c->fxRun[i] = -1; }
    }
}

// The cutscene shown has changed: what the last one started stops
static void end_fx(GuWorld *w)
{
    if (w->fxOf == w->showing) return;
    if (w->fxOf >= 0 && w->fxOf < w->cutsceneCount) {
        GuWorldCutscene *c = &w->cutscenes[w->fxOf];
        for (int i = 0; i < c->film.fxCount; i++) if (c->fxRun[i] >= 0) { gu_particles_stop(c->fxRun[i]); c->fxRun[i] = -1; }
    }
    w->fxOf = w->showing;
}

static void draw_cast(Draw *d, const View *view)
{
    GuWorld *w = d->w;
    GuWorldCutscene *c = &w->cutscenes[w->showing];
    for (int i = 0; i < c->film.actorCount; i++) {
        float frame, bones[GU_MAX_BONES][12], place[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1 };
        int clip = gu_cutscene_clip(&c->film, i, w->showTime, &frame);
        if (c->model[i] < 0 || clip < 0 || gu_cutscene_hidden(&c->film, GU_CUT_HIDE, c->film.actors[i].node, w->showTime)) { cast_fx(c, i, w->showTime, NULL, NULL, NULL); continue; }
        const GuModel *m = &w->models[c->model[i]];
        const GuAnim *a = &c->film.clips[clip];
        bool bends = c->bind[clip].matched > 0;
        if (bends) gu_anim_pose(a, &c->bind[clip], m->mesh, frame, bones, place + 9);
        else gu_anim_place(a, m->mesh, frame, place);
        cast_fx(c, i, w->showTime, m->mesh, place, bends ? (const float (*)[12])bones : NULL);
        float middle[3], radius, at[3];
        ball(m->mesh->min, m->mesh->max, middle, &radius);
        for (int k = 0; k < 3; k++) at[k] = place[9 + k] + (bends ? 0 : middle[0] * place[k] + middle[1] * place[3 + k] + middle[2] * place[6 + k]);
        if (!in_view(view, at, bends ? radius * 2 + 60 : radius)) continue;
        GuWorldPerson p = { place, bends ? (const float (*)[12])bones : NULL };
        draw_person(d, m, &p);
        d->stats->objects++;
    }
}

static void draw_people(Draw *d, const View *view, const float *eye)
{
    GuPeople *a = d->w->level->logic->people;
    for (int i = 0; i < a->count; i++) {
        GuPerson *p = &a->all[i];
        float at[3] = { p->matrix[9], p->matrix[10] + 36, p->matrix[11] };
        if (!p->here || p->model < 0) continue;
        bool ready = p->ready;
        p->ready = false;
        if (!in_view(view, at, 70) || hypotf(at[0] - eye[0], at[2] - eye[2]) > (p->civil >= 0 ? 4000 : 8000)) { p->pose.posed = false; continue; }
        const GuModel *m = &d->w->models[p->model];
        bool bends = ready || gu_people_pose(a, i, m->mesh);
        GuWorldPerson q = { p->matrix, bends ? (const float (*)[12])p->pose.shown : NULL };
        draw_person(d, m, &q);
        d->stats->objects++;
    }
    a->seconds = 0;
}

// Things that a cutscene moves itself, or takes away
static bool taken(const GuWorld *w, int object)
{
    const GuWorldCutscene *c = &w->cutscenes[w->showing];
    for (int i = 0; i < c->film.actorCount; i++) if (c->object[i] == object && c->model[i] >= 0) return true;
    for (int i = 0; i < c->film.eventCount; i++)
        if (c->object[c->film.actorCount + i] == object) return gu_cutscene_hidden(&c->film, GU_CUT_HIDE_OBJECT, c->film.events[i].name, w->showTime);
    return false;
}

// Graffiti, posters and dirt lie exactly on the walls behind them, so which of the two is nearer is up to rounding.
// This is toScreen with everything a little nearer: a part of 1500 of how far away it is.
static void nearer(const float *m, float *out)
{
    float q = (m[2] * m[3] + m[6] * m[7] + m[10] * m[11]) / (m[3] * m[3] + m[7] * m[7] + m[11] * m[11]);
    memcpy(out, m, 64);
    out[14] -= (q * m[15] - m[14]) / 1500;
}

static const GuModel *model_of(const GuWorld *w, int object)
{
    int m = object < 0 ? -1 : w->objects[object].model;
    return m < 0 ? &w->ground : &w->models[m];
}

static void draw_batch(Draw *d, int object, int batch, GuSurface *s)
{
    const GuWorldObject *o = object < 0 ? NULL : &d->w->objects[object];
    const GuModel *m = model_of(d->w, object);
    GuGeometry g = m->geometry;
    if (o) {
        g.color = o->color;
    }
    use_object(d, object);
    gu_gpu_mesh(&g, m->mesh->batches[batch].firstIndex, m->mesh->batches[batch].indexCount, s);
    d->stats->surfaces++;
    d->stats->triangles += (int)m->mesh->batches[batch].indexCount / 3;
}

static bool look(const GuWorld *w, int object, int batch, GuSurface *s)
{
    const GuWorldObject *o = object < 0 ? NULL : &w->objects[object];
    if (!gu_model_surface(model_of(w, object), batch, s)) return false;
    if (o && o->alpha && s->blend == GU_BLEND_NONE) s->blend = GU_BLEND_ALPHA;
    if (o && o->faded > 0) { s->faded = o->faded; if (s->blend == GU_BLEND_NONE) s->blend = GU_BLEND_ALPHA; }
    if (o && o->add) s->blend = GU_BLEND_ADD;
    if (w->movie.on && is_screen(w, object, batch)) { s->texture = w->movie.texture; s->second = 0; s->shine = s->overlay = s->mirror = s->lit = 0; }
    if (o && o->twoSided) s->twoSided = true;
    return true;
}

static void after(const float *a, const float *b, float *out)           // both rows: a, then b
{
    for (int i = 0; i < 4; i++) for (int k = 0; k < 3; k++) out[3 * i + k] = a[3 * i] * b[k] + a[3 * i + 1] * b[3 + k] + a[3 * i + 2] * b[6 + k] + (i == 3 ? b[9 + k] : 0);
}

// What somebody has in his hand. Its own axes are those of that bone
static bool find_hand(const GuMesh *m, const GuWorldPerson *who, float *hand)
{
    float bone[12], at[12];
    int i = 0;
    while (m && i < m->boneCount && strcmp(m->bones[i].name, "R Hand")) i++;
    if (!m || i == m->boneCount) return false;
    const float *b = m->bones[i].matrix;        // from the model to the bone
    for (int r = 0; r < 3; r++) for (int k = 0; k < 3; k++) bone[3 * r + k] = b[3 * k + r];
    for (int k = 0; k < 3; k++) bone[9 + k] = -(b[9] * bone[k] + b[10] * bone[3 + k] + b[11] * bone[6 + k]);
    after(bone, who->bones[i], at);
    after(at, who->matrix, hand);
    return true;
}

static void in_hand(GuWorld *w, int piece, const GuMesh *m, const GuWorldPerson *who)
{
    float hand[12];
    gu_gear_hold(w->level->logic, piece, find_hand(m, who, hand) ? hand : NULL);
}

static void draw_tool(Draw *d, const GuWorldPerson *trane)
{
    float hand[12];
    const GuLogic *g = d->w->level->logic;
    int tool = gu_people_tool(g);
    if (tool == 2 && d->w->tools[2] < 0) tool = 1;  // no marker in this level's files nor in Hood 3's
    if (tool < 0 || (tool < 3 && d->w->tools[tool] < 0) || !trane->bones || !find_hand(d->w->trane.mesh, trane, hand)) return;
    for (int k = 0; k < 3; k++) hand[9 + k] += -3.8f * hand[k] + 0.5f * hand[3 + k] - 1.8f * hand[6 + k];      // from the wrist into his palm
    if (tool == 3) {                            // a sticker or poster: the picture he is about to put up, between his fingers
        const GuFreeform *f = &g->graffiti->free;
        const GuFreeArt *a = &f->art[f->first[f->kind] + f->design[f->kind]];
        int tex = a->texture ? a->texture : a->sketch;
        if (!tex) return;
        float w = f->kind == GU_FREE_POSTER ? 14 : 7, h = w * (a->width > 0 && a->height > 0 ? a->height / a->width : 1);
        float x[3], y[3], mid[3];
        for (int k = 0; k < 3; k++) {
            float lr = sqrtf(hand[0] * hand[0] + hand[1] * hand[1] + hand[2] * hand[2]), lf = sqrtf(hand[6] * hand[6] + hand[7] * hand[7] + hand[8] * hand[8]);
            x[k] = hand[6 + k] / (lf > 0 ? lf : 1) * w / 2;
            y[k] = -hand[k] / (lr > 0 ? lr : 1) * h / 2;
            mid[k] = hand[9 + k] - hand[k] / (lr > 0 ? lr : 1) * (h / 2 + 1);
        }
        static const float C[6][4] = { { -1, 1, 0, 0 }, { 1, 1, 1, 0 }, { 1, -1, 1, 1 }, { -1, 1, 0, 0 }, { 1, -1, 1, 1 }, { -1, -1, 0, 1 } };
        GuVertex v[6];
        for (int i = 0; i < 6; i++) {
            for (int k = 0; k < 3; k++) v[i].pos[k] = mid[k] + x[k] * C[i][0] + y[k] * C[i][1];
            v[i].uv[0] = C[i][2]; v[i].uv[1] = C[i][3];
            v[i].color[0] = v[i].color[1] = v[i].color[2] = v[i].color[3] = 255;
        }
        gu_gpu_matrix(d->toScreen);
        gu_gpu_state(GU_BLEND_ALPHA, GU_SAMPLE_CLAMP, true);
        gu_gpu_triangles(tex, v, 6);
        gu_gpu_matrix(NULL);
        return;
    }
    GuWorldPerson p = { hand, NULL };
    draw_person(d, &d->w->models[d->w->tools[tool]], &p);
}

static void hold(GuWorld *w, const GuWorldPerson *trane)
{
    GuLogic *g = w->level->logic;
    if (g->gear->held >= 0) in_hand(w, g->gear->held, trane && trane->bones ? w->trane.mesh : NULL, trane);
    for (int i = 0; i < g->people->count; i++) {
        GuPerson *p = &g->people->all[i];
        if (p->holds < 0) continue;
        const GuMesh *m = w->showing < 0 && p->here && p->model >= 0 ? w->models[p->model].mesh : NULL;
        GuWorldPerson q = { p->matrix, (const float (*)[12])p->pose.shown };
        p->ready = m && gu_people_pose(g->people, i, m);
        in_hand(w, p->holds, p->ready ? m : NULL, &q);
    }
}

// Puts everything where the level's logic has moved it
static void follow_logic(GuWorld *w)
{
    for (int i = 0; i < w->objectCount; i++) {
        GuWorldObject *o = &w->objects[i];
        const GuObjectNow *n = &w->level->logic->objects[o->source];
        o->seen = n->seen;
        if (!memcmp(o->matrix, n->matrix, 48)) continue;
        float low[3], high[3];
        bool sky = o->sky;
        memcpy(o->matrix, n->matrix, 48);
        memcpy(low, o->low, 12);
        memcpy(high, o->high, 12);
        place(w, o, low, high);
        o->sky = sky;
    }
}

// Draws either the sky or everything else.
static void draw_scene(Draw *d, const float *eye, const GuWorldPerson *person)
{
    GuWorld *w = d->w;
    View view;
    Later *later = w->sorted;
    int laterCount = 0;
    find_view(d->toScreen, &view);
    d->object = -2;
    d->light = -1;
    for (int i = -1; i < w->objectCount; i++) {
        const GuWorldObject *o = i < 0 ? NULL : &w->objects[i];
        if (o) {
            float a = 0;
            if (!o->seen || o->sky != d->sky || !in_view(&view, o->middle, o->radius) || (w->showing >= 0 && taken(w, i))) continue;
            for (int k = 0; k < 3; k++) a += (o->middle[k] - eye[k]) * (o->middle[k] - eye[k]);
            if (o->radius * 700.0f < sqrtf(a)) continue;       // about a pixel
            d->stats->objects++;
        }
        const GuMesh *m = model_of(w, i)->mesh;
        int first = o ? o->firstBatch : 0, count = o ? o->batchCount : m->batchCount;
        if (laterCount + count > w->sortedRoom) {
            int room = 2 * (laterCount + count) + 256;
            Later *more = realloc(later, (size_t)room * sizeof(Later));
            if (!more) continue;
            w->sorted = later = more;
            w->sortedRoom = room;
        }
        for (int b = first; b < first + count; b++) {
            GuSurface s;
            const float *middle = o ? o->middle : w->groundBall[b].middle;
            if (!o && (w->level->partUse[m->batches[b].part] != (d->sky ? GU_PART_SKY : GU_PART_GROUND) || !in_view(&view, middle, w->groundBall[b].radius))) continue;
            if (m->batches[b].kind == GU_SURF_HEAT_HAZE && !d->sky) gu_haze_add(middle, o ? o->radius : w->groundBall[b].radius, 1.0f);    // bends the picture, see gu_haze.h
            if (!look(w, i, b, &s)) continue;
            if (s.blend == GU_BLEND_NONE && !d->sky) { draw_batch(d, i, b, &s); continue; }
            float a = 0;
            if (d->sky) a = o ? -(float)o->order : 1e9f;        // not by distance: the game numbers them
            else for (int k = 0; k < 3; k++) a += (middle[k] - eye[k]) * (middle[k] - eye[k]);
            later[laterCount++] = (Later){ a, i, b };
        }
    }
    if (person) { draw_person(d, &w->trane, person); draw_tool(d, person); }
    if (w->showing < 0 && !d->sky) draw_people(d, &view, eye);
    if (w->showing >= 0 && !d->sky) draw_cast(d, &view);
    const float *toScreen = d->toScreen;
    float lifted[16];
    if (!d->sky) { nearer(toScreen, lifted); d->toScreen = lifted; d->object = -2; }
    if (laterCount) qsort(later, (size_t)laterCount, sizeof(Later), farthest_first);
    for (int i = 0; i < laterCount; i++) {
        GuSurface s;
        if (d->sky && i && later[i].away != later[i - 1].away) gu_gpu_clear_depth();
        if (look(w, later[i].object, later[i].batch, &s)) draw_batch(d, later[i].object, later[i].batch, &s);
    }
    d->toScreen = toScreen;
}

void gu_world_draw(GuWorld *w, const float *toScreen, const float *toView, const float *eye, const GuWorldPerson *trane, GuWorldStats *stats)
{
    memset(stats, 0, sizeof(*stats));
    if (!w->level) return;
    Draw d = { .w = w, .stats = stats };
    gu_haze_clear();
    end_fx(w);
    hold(w, trane);
    follow_logic(w);
    if (w->level->hasSky) {                     // seen from its own middle, so it never comes closer
        float move[12] = { 1, 0, 0, 0, 1, 0, 0, 0, 1 }, a[16], b[16];
        for (int k = 0; k < 3; k++) move[9 + k] = eye[k] - w->level->skyMiddle[k];
        times(toScreen, move, a);
        times(toView, move, b);
        d.sky = true;
        d.toScreen = a;
        d.toView = b;
        draw_scene(&d, w->level->skyMiddle, NULL);
        gu_gpu_clear_depth();
    }
    d.sky = false;
    d.toScreen = toScreen;
    d.toView = toView;
    draw_scene(&d, eye, w->hasTrane ? trane : NULL);
    const float *l = w->level->dynamicAmbient;
    float light = (l[0] + l[1] + l[2]) / 3 + 0.55f;
    w->level->logic->graffiti->light = light > 1 ? 1 : light;
    gu_graffiti_draw(w->level->logic, toScreen, eye);
    gu_particles_draw(toScreen, toView, eye);
    gu_weather_draw(w->level->collide, toScreen, toView, eye);
    gu_haze_draw(toScreen, 1.0f / 30);                  // last of the world: it bends what is behind the hot things
    stats->haze = gu_haze_count();
    gu_gpu_matrix(NULL);
}

void gu_world_particles(GuWorld *w, float seconds)
{
    if (!w->level || !w->effects || !w->effectOn) return;
    GuLogic *g = w->level->logic;
    for (int i = 0; i < g->count; i++) {
        const GuThing *t = &g->things[i];
        if (t->kind != GU_T_EFFECT || !t->text) continue;
        bool on = g->now[i].running && gu_logic_there(g, i);
        float m[12];
        gu_logic_place(g, i, m);
        if (on && !w->effectOn[i]) w->effects[i] = gu_particles_start(gu_particles_find(g->text + t->text), m, t->amount, -1);
        else if (!on && w->effectOn[i]) { gu_particles_stop(w->effects[i]); w->effects[i] = -1; }
        else if (on) gu_particles_move(w->effects[i], m);
        w->effectOn[i] = on;
    }
    gu_particles_step(seconds);
}
