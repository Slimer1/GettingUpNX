// Checks the cutscenes of a level: <program> <game folder> <res_....pak or "all"> [<output prefix> <cutscene> <how many pictures>]
// Lists them, tries damaged copies of them, and draws pictures spread over one. Links with soft_gpu.c.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdbool.h>
#include <dirent.h>
#define gu_file_init(x) gu_file_init(g_root)
static const char *g_root;
#include "../apps/viewer.c"
#undef gu_file_init
#include "../source/gu_world.h"

void host_script(const char *script, const char *prefix);
static GuWorld s_w;
static int s_tried, s_accepted;

static void damage(const GuPakRecord *r, int count)
{
    for (int i = 0; i < count; i++) {
        size_t n = strlen(r[i].name);
        if (n < 5 || _stricmp(r[i].name + n - 4, ".cin") || !r[i].animation) continue;
        const GuPakRecord *e = NULL;
        for (int k = 0; k < count; k++) if (r[k].hash == r[i].hash && strstr(r[k].name, ".xbl_xml")) e = &r[k];
        for (int t = 0; t < 60; t++) {
            size_t size = t % 3 ? r[i].size : (size_t)rand() % r[i].size;
            uint8_t *p = malloc(size + 1), *q = e ? malloc(e->size + 1) : NULL;
            GuCutscene c;
            memcpy(p, r[i].data, size);
            if (q) memcpy(q, e->data, e->size);
            for (int z = 0; z < 1 + t % 5 && size; z++) p[(size_t)rand() % (t % 2 && size > 0x200 ? 0x200 : size)] = (uint8_t)rand();
            for (int z = 0; q && z < t % 7; z++) q[(size_t)rand() % e->size] = (uint8_t)rand();
            s_tried++;
            if (gu_cutscene_load("x", p, size, q, e ? e->size : 0, &c)) {
                s_accepted++;
                free(p); free(q); p = q = NULL;
                for (int f = 0; f < c.frames && f < 4000; f += 37) {
                    GuCutCamera cam;
                    float cf;
                    gu_cutscene_camera(&c, (float)f, &cam);
                    for (int a = 0; a < c.actorCount; a++) { gu_cutscene_clip(&c, a, (float)f, &cf); gu_cutscene_hidden(&c, GU_CUT_HIDE, c.actors[a].node, (float)f); }
                }
                gu_cutscene_free(&c);
            }
            free(p); free(q);
        }
    }
}

static void check(const char *pak)
{
    if (!gu_world_load(pak, 1, &s_w, damage)) { printf("%s: cannot load\n", pak); return; }
    printf("%s: films", pak);
    for (int i = 0; i < s_w.level->filmCount; i++) printf(" %s(%d)", s_w.level->films[i], gu_world_find_cutscene(&s_w, s_w.level->films[i]));
    printf("   textures %.1f MB, shapes %.1f MB, %d models\n", gu_gpu_texture_bytes() / 1048576.0, gu_gpu_geometry_bytes() / 1048576.0, s_w.modelCount);
    for (int i = 0; i < s_w.cutsceneCount; i++) {
        const GuWorldCutscene *c = &s_w.cutscenes[i];
        printf("   %-14s %5d frames %3d actors %3d clips %3d events %2d shots, without model:", c->film.name, c->film.frames, c->film.actorCount, c->film.clipCount, c->film.eventCount, c->film.shots);
        for (int k = 0; k < c->film.actorCount; k++) if (c->model[k] < 0) printf(" %s", c->film.actors[k].node);
        printf("\n");
    }
}

int main(int argc, char **argv)
{
    if (argc < 3) return 2;
    g_root = argv[1];
    host_script("................................................................................................................................................................", argc > 3 ? argv[3] : "x");
    if (!viewer_start("Check")) return 1;
    if (!strcmp(argv[2], "all")) {
        char native[GU_PATH_MAX];
        gu_path_to_native("pak", native, sizeof(native));
        DIR *d = opendir(native);
        for (struct dirent *e; (e = readdir(d)); ) if (!_strnicmp(e->d_name, "res_m", 5) && e->d_name[5] >= '0' && e->d_name[5] <= '9' && !strstr(e->d_name, "_seg")) check(e->d_name);
        closedir(d);
    } else check(argv[2]);
    printf("%d damaged copies, %d still readable\n", s_tried, s_accepted);
    if (argc < 6 || !s_w.level) return 0;
    int at = gu_world_find_cutscene(&s_w, argv[4]), n = atoi(argv[5]);
    if (at < 0) return 1;
    char stars[200];
    memset(stars, '*', 199);
    stars[199] = 0;
    gu_logic_start(s_w.level->logic, -1, NULL, 0);
    host_script(stars, argv[3]);
    for (int i = 0; i < n; i++) {
        appletMainLoop();
        float f = argc > 6 ? (float)atof(argv[6]) + i * (float)atof(argv[7]) : s_w.cutscenes[at].film.frames * (i + 0.5f) / n, m[16], v[16];
        GuCutCamera c;
        GuWorldStats st;
        if (!gu_cutscene_camera(&s_w.cutscenes[at].film, f, &c)) continue;
        s_w.showing = at;
        s_w.showTime = f;
        gu_gpu_begin(0, 0, 0);
        gu_world_movie(&s_w, 0.1f);
        viewer_look(m, v, c.eye, c.right, c.up, c.ahead, 0, c.wide, 4, 20000);
        gu_world_draw(&s_w, m, v, c.eye, NULL, &st);
        gu_gpu_end();
    }
    return 0;
}
