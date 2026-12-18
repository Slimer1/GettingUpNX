// Runs the same file layer and checks on a PC: host_test <game folder>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <direct.h>
#include "../source/gu_file.h"
#include "../source/gu_file_test.h"

static double seconds(void) { struct timespec t; timespec_get(&t, TIME_UTC); return t.tv_sec + t.tv_nsec / 1e9; }
static void frame(void) { }
static void result(const char *n, bool ok, const char *d) { printf("%s  %-17s %s\n", ok ? "PASS" : "FAIL", n, d); }
static bool progress(int f, int n, uint64_t b, int bad)
{
    if (f == n) printf("%d files, %.0f MB, %d bad\n", n, b / 1e6, bad);
    return true;
}

int main(int argc, char **argv)
{
    if (argc < 2 || !gu_file_init(argv[1])) { printf("usage: host_test <game folder>\n"); return 2; }
    const GuTestHooks h = { result, progress, frame, seconds };
    int fails = gu_test_quick(&h);

    // Creating a folder: true once, false when it is already there
    char dir[GU_PATH_MAX];
    bool made = gu_file_make_dir("gu_dir_test"), twice = gu_file_make_dir("gu_dir_test");
    bool gone = gu_path_to_native("gu_dir_test", dir, sizeof(dir)) && _rmdir(dir) == 0;
    result("Create folder", made && !twice && gone, "");
    fails += !(made && !twice && gone);

    // Pool limits: 64 files open, then code 3, then a slot comes back after a close
    GuAioFile *f[GU_AIO_HANDLES + 1];
    uint32_t size;
    int opened = 0;
    while (opened < GU_AIO_HANDLES && gu_aio_open("vars_xbox.cfg", &size, &f[opened]) == GU_IO_OK) opened++;
    GuIoResult over = gu_aio_open("vars_xbox.cfg", &size, &f[GU_AIO_HANDLES]);
    gu_aio_close(f[0]);
    bool again = gu_aio_open("vars_xbox.cfg", &size, &f[0]) == GU_IO_OK;
    bool ok = opened == GU_AIO_HANDLES && over == GU_IO_NO_HANDLES && again;
    result("64-file limit", ok, "");
    fails += !ok;

    // Flood the queue, then close straight away: close must wait for every accepted read
    static uint8_t buf[2000][64];
    int accepted = 0, refused = 0, wrong = 0;
    uint8_t want[64];
    gu_aio_read_sync(f[1], 0, 64, want);
    static bool took[2000];
    for (int i = 0; i < 2000; i++) {
        took[i] = gu_aio_read(f[1 + i % 60], 0, 64, buf[i]) == GU_IO_OK;
        if (took[i]) accepted++; else refused++;
    }
    for (int i = 0; i < opened; i++) gu_aio_close(f[i]);
    for (int i = 0; i < 2000; i++)
        if (took[i]) for (int k = 0; k < 64; k++) if (buf[i][k] != want[k]) { wrong++; break; }
    char d[96];
    snprintf(d, sizeof(d), "%d accepted, %d refused when full, %d wrong", accepted, refused, wrong);
    result("Queue flood", !wrong && accepted >= GU_AIO_REQUESTS, d);
    fails += wrong || accepted < GU_AIO_REQUESTS;

    int bad = gu_test_all_files(&h);
    gu_file_exit();
    printf("%d failed checks, %d bad files\n", fails, bad);
    return fails || bad;
}
