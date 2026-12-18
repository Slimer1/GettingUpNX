// Just enough of libnx for the PC to run source/main.c: buttons come from a script, pictures go to files.
#pragma once
#include <stdint.h>
#include <stdbool.h>
typedef uint64_t u64; typedef uint32_t u32; typedef uint8_t u8;
typedef struct { int x, y; } HidAnalogStickState;
typedef struct { int unused; } PadState;
enum { HidNpadButton_A = 1, HidNpadButton_B = 2, HidNpadButton_X = 4, HidNpadButton_Y = 8, HidNpadButton_L = 16, HidNpadButton_R = 32,
       HidNpadButton_ZL = 64, HidNpadButton_ZR = 128, HidNpadButton_Plus = 256, HidNpadButton_Minus = 8192, HidNpadButton_Left = 512, HidNpadButton_Right = 1024,
       HidNpadButton_Up = 2048, HidNpadButton_Down = 4096, HidNpadStyleSet_NpadStandard = 0 };
bool appletMainLoop(void);
u64  padGetButtonsDown(PadState *p);
u64  padGetButtons(PadState *p);
static inline void padConfigureInput(int n, int s) { (void)n; (void)s; }
static inline void padInitializeDefault(PadState *p) { (void)p; }
static inline void padUpdate(PadState *p) { (void)p; }
HidAnalogStickState padGetStickPos(PadState *p, int i);
u64 armGetSystemTick(void);
static inline u64 armTicksToNs(u64 t) { return t; }
static inline void consoleInit(void *p) { (void)p; }
static inline void consoleUpdate(void *p) { (void)p; }
static inline void consoleExit(void *p) { (void)p; }
