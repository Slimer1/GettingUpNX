// Test app for the Getting Up file layer on Switch. Reads the game's own files from the SD card.
// Shows the quick checks at start. X = check every file, B = cancel that, + = exit.
#include <switch.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_file.h"
#include "gu_file_test.h"

static PadState s_pad;
static u64 s_lastDraw;
static int s_listed;

static const char *k_roots[] = { "sdmc:/switch/GettingUp", "sdmc:/GettingUp" };

static double seconds(void) { return armTicksToNs(armGetSystemTick()) / 1e9; }
static void frame(void) { appletMainLoop(); consoleUpdate(NULL); }

static void result(const char *name, bool pass, const char *detail)
{
    if (!pass && s_listed++ >= 20) return;     // keep a long list of bad files on one screen
    printf("%s %-17s\x1b[0m %s\x1b[K\n", pass ? "\x1b[32m PASS" : "\x1b[31m FAIL", name, detail);
    consoleUpdate(NULL);
}

static bool progress(int file, int files, u64 bytes, int bad)
{
    if (file < files && armTicksToNs(armGetSystemTick() - s_lastDraw) < 100000000ull) return true;
    s_lastDraw = armGetSystemTick();
    printf("\r File %d of %d, %.0f MB read, %d bad (B = cancel)\x1b[K", file, files, bytes / 1e6, bad);
    consoleUpdate(NULL);
    padUpdate(&s_pad);
    return appletMainLoop() && !(padGetButtonsDown(&s_pad) & HidNpadButton_B);
}

int main(int argc, char **argv)
{
    consoleInit(NULL);
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    padInitializeDefault(&s_pad);
    printf("Getting Up - Switch file layer test\n\n");

    bool found = false;
    for (int i = 0; i < 2 && !found; i++) {
        if (!gu_file_init(k_roots[i])) { printf("Could not start the file thread.\n"); break; }
        found = gu_file_exists("vars_xbox.cfg");
        if (found) printf("Game files: %s\n\n", k_roots[i]);
        else gu_file_exit();
    }

    const GuTestHooks hooks = { result, progress, frame, seconds };
    if (found) {
        int fails = gu_test_quick(&hooks);
        if (fails) printf("\n%d check(s) failed.\n", fails);
        else printf("\nAll quick checks passed.\n");
        printf("X = check every file (2.9 GB, takes a while)   + = exit\n\n");
    } else {
        printf("Game files not found. Copy the game's folders and .cfg files to\n  %s\n\n+ = exit\n", k_roots[0]);
    }

    while (appletMainLoop()) {
        padUpdate(&s_pad);
        u64 down = padGetButtonsDown(&s_pad);
        if (down & HidNpadButton_Plus) break;
        if (found && (down & HidNpadButton_X)) {
            consoleClear();
            s_listed = 0;
            double t = seconds();
            appletSetAutoSleepDisabled(true);
            int bad = gu_test_all_files(&hooks);
            appletSetAutoSleepDisabled(false);
            if (bad < 0) printf("\n\nCancelled.\n");
            else printf("\n\n%d files checked in %.0f s, %d bad.\n", g_manifestCount, seconds() - t, bad);
            printf("X = run again   + = exit\n");
        }
        consoleUpdate(NULL);
    }
    if (found) gu_file_exit();
    consoleExit(NULL);
    return 0;
}
