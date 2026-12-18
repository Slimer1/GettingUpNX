// Model viewer for Getting Up on Switch: every model in the game's level paks, moving if it has a skeleton.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <math.h>
#include <dirent.h>
#include "viewer.h"
#include "gu_model.h"

#define FRONT       3.14159265f     // characters face into the screen at 0
#define MAX_PAKS    128
#define MAX_RECORDS 8192

static char        s_paks[MAX_PAKS][100];
static int         s_pakCount;
static uint8_t    *s_pak;               // the open pak, whole
static GuPakRecord *s_rec;
static int         s_recCount;
static int        *s_list, s_count;     // which records are models, by name
static GuModel     s_model;

typedef struct { GuAnim anim; const char *name; } Anim;
static GuBoneNames s_names;
static Anim       *s_anims;             // all in the open pak, by name
static int         s_animCount;
static int        *s_fits, s_fitCount;  // which of them suit the model on screen

static int by_text(const void *a, const void *b) { return strcasecmp(a, b); }
static int by_name(const void *a, const void *b) { return strcasecmp(s_rec[*(const int *)a].name, s_rec[*(const int *)b].name); }

static int by_anim(const void *a, const void *b) { return strcasecmp(((const Anim *)a)->name, ((const Anim *)b)->name); }

static bool contains(const char *s, const char *part)
{
    for (size_t l = strlen(part); *s; s++) if (!strncasecmp(s, part, l)) return true;
    return false;
}

// Lists the animations that move this model's bones, and picks one to start with: standing still, by the same character.
static int find_anims(const GuMesh *m, const char *model)
{
    int best = 0, bestScore = -1;
    s_fitCount = 0;
    for (int i = 0; i < s_animCount; i++) {
        GuAnimBinding b;
        const char *name = s_anims[i].name;
        if (!gu_anim_bind(&s_anims[i].anim, &s_names, m, &b) || b.matched * 10 < (s_anims[i].anim.tracks - 1) * 8) continue;
        char folder[40] = "";                   // animation\\trane\\tr_walk.bnm: trane
        const char *from = strchr(name, '\\'), *to = from ? strchr(from + 1, '\\') : NULL;
        if (to && to - from < 40) { memcpy(folder, from + 1, (size_t)(to - from - 1)); folder[to - from - 1] = 0; }
        const char *file = strrchr(name, '\\'), *after = file ? strchr(file, '_') : NULL;      // \\tr_idle...: _idle...
        int score = (contains(name, "idle") ? 2 : 0) + (after && !strncasecmp(after, "_idle", 5) ? 1 : 0) + (b.matched * 2 > m->boneCount ? 8 : 0) +
                    (folder[0] && contains(model, folder) ? 6 : !strcasecmp(folder, "peds") ? 2 : 0);
        if (score > bestScore) { bestScore = score; best = s_fitCount; }
        s_fits[s_fitCount++] = i;
    }
    return best;
}

// Some moves start high on a ledge or pole. This is how far the first frame puts the model from where it was made.
static void start_offset(const GuAnim *a, const GuAnimBinding *b, const GuMesh *m, float out[3])
{
    static float pose[GU_MAX_BONES][12];
    const float *r = m->bones[0].matrix, *p = pose[0];
    float rest[3];
    gu_anim_pose(a, b, m, 0, pose, NULL);
    for (int k = 0; k < 3; k++) rest[k] = -(r[9] * r[3 * k] + r[10] * r[3 * k + 1] + r[11] * r[3 * k + 2]);
    for (int k = 0; k < 3; k++) out[k] = rest[0] * p[k] + rest[1] * p[3 + k] + rest[2] * p[6 + k] + p[9 + k] - rest[k];
}

static void find_paks(void)
{
    char native[GU_PATH_MAX];
    DIR *d = gu_path_to_native("pak", native, sizeof(native)) ? opendir(native) : NULL;
    if (!d) return;
    for (struct dirent *e; (e = readdir(d)) && s_pakCount < MAX_PAKS; ) {
        size_t l = strlen(e->d_name);       // the _segNN paks hold only level pieces
        if (l > 4 && l < 90 && !strcasecmp(e->d_name + l - 4, ".pak") && !strstr(e->d_name, "_seg"))
            strcpy(s_paks[s_pakCount++], e->d_name);
    }
    closedir(d);
    qsort(s_paks, (size_t)s_pakCount, sizeof(s_paks[0]), by_text);
}

static void open_pak(int i)
{
    char path[120];
    void *data;
    size_t size;
    free(s_pak);
    s_pak = NULL;
    s_recCount = s_count = s_animCount = s_fitCount = 0;
    gu_bone_names_free(&s_names);
    snprintf(path, sizeof(path), "pak\\%s", s_paks[i]);
    if (!gu_file_load(path, &data, &size, 0)) return;
    s_pak = data;
    for (size_t at = 0; s_recCount < MAX_RECORDS && gu_pak_next(s_pak, size, &at, &s_rec[s_recCount]); ) {
        const GuPakRecord *r = &s_rec[s_recCount];
        if (r->animation) {
            if (gu_anim_parse(r->data, r->size, &s_anims[s_animCount].anim)) s_anims[s_animCount++].name = r->name;
        } else if (gu_mesh_is_model(r->data, r->size)) s_list[s_count++] = s_recCount;
        else if (r->size && !strcasecmp(r->name, "gameinfo\\bonename.txt")) {
            gu_bone_names_free(&s_names);
            gu_bone_names_load(r->data, r->size, &s_names);
        }
        s_recCount++;
    }
    qsort(s_list, (size_t)s_count, sizeof(int), by_name);
    qsort(s_anims, (size_t)s_animCount, sizeof(Anim), by_anim);
}

// The model with this name in the open pak, or Trane (he has two outfits), or the first one
static int find_model(const char *name)
{
    static const char trane[] = "meshes\\chars\\trane\\trane_act";
    for (int i = 0; i < s_count; i++) if (!strncasecmp(s_rec[s_list[i]].name, name, strlen(name))) return i;
    for (int i = 0; i < s_count; i++) if (!strncasecmp(s_rec[s_list[i]].name, trane, strlen(trane))) return i;
    return 0;
}

int main(int argc, char **argv)
{
    if (!viewer_start("Switch model viewer")) return 0;
    int mark = gu_gpu_texture_mark();
    s_rec = malloc(sizeof(GuPakRecord) * MAX_RECORDS);
    s_list = malloc(sizeof(int) * MAX_RECORDS);
    s_anims = malloc(sizeof(Anim) * MAX_RECORDS);
    s_fits = malloc(sizeof(int) * MAX_RECORDS);
    if (s_rec && s_list && s_anims && s_fits) find_paks();

    int pak = 0, openPak = -1, cur = 0, shown = -1;
    float turn = FRONT + 0.4f, tilt = 0.15f, zoom = 1.0f, lift = 0.0f, fps = 60.0f;
    bool spin = false, play = true;
    int anim = 0;
    float frame = 0, hold = 0;
    char keep[200] = "meshes\\chars\\trane\\trane_act";
    u64 then = armGetSystemTick();

    while (appletMainLoop()) {
        u64 now = armGetSystemTick();
        float dt = armTicksToNs(now - then) / 1e9f;
        then = now;
        if (dt > 0.0f) fps = fps * 0.95f + 0.05f / dt;
        if (dt > 0.1f) dt = 0.1f;           // loading is not turning
        padUpdate(&g_pad);
        u64 down = padGetButtonsDown(&g_pad), held = padGetButtons(&g_pad);
        if (down & HidNpadButton_Plus) break;

        int jump = (down & HidNpadButton_R) ? 1 : (down & HidNpadButton_L) ? -1 : 0;
        if (s_pakCount && jump) pak = (pak + jump + s_pakCount) % s_pakCount;
        if (s_pakCount && pak != openPak) {
            if (s_count) snprintf(keep, sizeof(keep), "%s", s_rec[s_list[cur]].name);
            open_pak(pak);
            openPak = pak;
            cur = find_model(keep);         // stay on the same model if this level has it too
            shown = -1;
        }
        int step = (down & HidNpadButton_Right) ? 1 : (down & HidNpadButton_Left) ? -1 : (down & HidNpadButton_Down) ? 10 : (down & HidNpadButton_Up) ? -10 : 0;
        if (s_count && step) cur = ((cur + step) % s_count + s_count) % s_count;
        if (down & HidNpadButton_A) spin = !spin;
        if (down & HidNpadButton_B || cur != shown) { zoom = 1.0f; lift = 0.0f; tilt = 0.15f; if (down & HidNpadButton_B) turn = FRONT; }

        if (cur != shown) {
            gu_gpu_texture_free_to(mark);
            gu_gpu_geometry_free_all();
            gu_model_free(&s_model);
            if (s_count) gu_model_load(&s_rec[s_list[cur]], s_rec, s_recCount, &s_model);
            shown = cur;
            anim = s_model.mesh ? find_anims(s_model.mesh, s_rec[s_list[cur]].name) : (s_fitCount = 0);
            frame = 0;
        }
        // X / Y: one animation at a time, or quickly while held
        hold = held & (HidNpadButton_X | HidNpadButton_Y) ? hold + dt : 0;
        int other = (down & HidNpadButton_X) ? 1 : (down & HidNpadButton_Y) ? -1 : 0;
        if (hold > 0.5f) { other = held & HidNpadButton_X ? 1 : -1; hold -= 0.08f; }
        if (s_fitCount && other) { anim = (anim + other + s_fitCount) % s_fitCount; frame = 0; play = true; }
        if (down & HidNpadButton_Minus) play = !play;

        HidAnalogStickState l = padGetStickPos(&g_pad, 0), r = padGetStickPos(&g_pad, 1);
        bool moved = abs(l.x) > 3000 || abs(l.y) > 3000;
        if (moved) { turn += dt * 3.0f * l.x / 32767.0f; tilt -= dt * 2.0f * l.y / 32767.0f; }
        else if (spin) turn += dt * 0.6f;
        if (tilt > 1.5f) tilt = 1.5f;
        if (tilt < -1.5f) tilt = -1.5f;
        if (abs(r.y) > 3000) lift += dt * r.y / 32767.0f * zoom;
        if (held & HidNpadButton_ZR) zoom *= 1.0f - 1.2f * dt;
        if (held & HidNpadButton_ZL) zoom *= 1.0f + 1.2f * dt;
        if (zoom < 0.02f) zoom = 0.02f;
        if (zoom > 4.0f) zoom = 4.0f;

        gu_gpu_begin(0.16f, 0.18f, 0.21f);
        const GuMesh *m = s_model.mesh;
        int drawn = 0;
        if (m) {
            float centre[3], half = 0, toScreen[16], toView[16];
            for (int k = 0; k < 3; k++) {
                centre[k] = (m->min[k] + m->max[k]) / 2;
                half += (m->max[k] - m->min[k]) * (m->max[k] - m->min[k]) / 4;
            }
            half = sqrtf(half);
            if (half < 0.01f) half = 0.01f;
            centre[1] += lift * half;
            GuAnimBinding bind;
            const GuAnim *a = play && s_fitCount ? &s_anims[s_fits[anim]].anim : NULL;
            if (a && gu_anim_bind(a, &s_names, m, &bind)) {
                static float pose[GU_MAX_BONES][12];
                frame += dt * GU_ANIM_FPS;
                if (frame >= a->frames) frame = fmodf(frame, (float)a->frames);
                gu_anim_pose(a, &bind, m, frame, pose, NULL);
                gu_gpu_mesh_bones((const float (*)[12])pose, m->boneCount);
                float from[3];
                start_offset(a, &bind, m, from);
                if (from[0] * from[0] + from[1] * from[1] + from[2] * from[2] > half * half * 0.25f)
                    for (int k = 0; k < 3; k++) centre[k] += from[k];
            }
            float away = half * 2.5f * zoom, nearest = away - half * 1.5f;
            if (nearest < half * 0.01f) nearest = half * 0.01f;
            viewer_orbit(toScreen, toView, centre, turn, tilt, away, nearest, away + half * 3.0f);
            gu_gpu_mesh_matrices(toScreen, toView);
            gu_model_draw(&s_model);
            for (int i = 0; i < m->batchCount; i++) if (!m->parts[m->batches[i].part].shadowOnly) drawn += (int)m->batches[i].indexCount / 3;
        }

        char line[300];
        snprintf(line, sizeof(line), "%s   (%d of %d)", s_pakCount ? s_paks[pak] : "no paks found", s_pakCount ? pak + 1 : 0, s_pakCount);
        viewer_text(40, 14, 0xffb020, line);
        snprintf(line, sizeof(line), "%d of %d   %.0f fps", s_count ? cur + 1 : 0, s_count, fps);
        viewer_text(1040, 14, 0xa0a8b0, line);
        viewer_text(40, 636, 0xffffff, s_count ? s_rec[s_list[cur]].name : "no models in this pak");
        if (m) {
            snprintf(line, sizeof(line), "%d triangles   %d surfaces   %d bones   %d textures   %d missing", drawn, m->batchCount, m->boneCount, m->textureCount, s_model.missing);
            float end = viewer_text(40, 660, 0xa0a8b0, line);
            if (!s_model.visible) viewer_text(end + 30, 660, 0xffb020, "heat haze only: not drawn yet");
        } else if (s_count) viewer_text(40, 660, 0xff6050, "could not load this model");
        if (s_fitCount) {
            const Anim *a = &s_anims[s_fits[anim]];
            snprintf(line, sizeof(line), "%s   (%d of %d)   %.1f seconds%s", a->name, anim + 1, s_fitCount, a->anim.frames / GU_ANIM_FPS, play ? "" : "   off");
            viewer_text(40, 612, 0x80d0ff, line);
        }
        viewer_text(40, 686, 0xa0a8b0, "D-pad model   L / R level   X / Y animation   - stop   sticks turn, raise   ZL / ZR zoom   A spin   B front   + exit");
        gu_gpu_end();
    }
    gu_model_free(&s_model);
    gu_bone_names_free(&s_names);
    viewer_stop();
    return 0;
}
