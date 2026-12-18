// Checks for the file layer, shared by the Switch app and the PC test.
#pragma once
#include <stdbool.h>
#include <stdint.h>

typedef struct { const char *path; uint32_t size, crc; } GuManifestEntry;
extern const GuManifestEntry g_manifest[];
extern const int g_manifestCount;

typedef struct {
    void (*result)(const char *name, bool pass, const char *detail);
    // Progress of the full check. Return false to cancel.
    bool (*progress)(int file, int files, uint64_t bytes, int bad);
    // Called while async reads are running, like one frame of the game.
    void (*frame)(void);
    double (*seconds)(void);
} GuTestHooks;

int gu_test_quick(const GuTestHooks *h);    // returns the number of failed checks
int gu_test_all_files(const GuTestHooks *h); // returns bad files, or -1 if cancelled
