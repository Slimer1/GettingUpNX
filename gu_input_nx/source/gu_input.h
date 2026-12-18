// Switch (libnx) replacement for Getting Up's Xbox input layer
// (F:\Slayer\Engine\EInput\Xbox\i_xinput.cpp), reverse engineered from default.xbe.
//
// The engine reads each controller into a 0x30-byte sample record (see GuPadSample) and then
// converts it into 6 axes and 16 buttons, each with held/released frame counters (GuControl).
// This file reproduces both stages so the rest of the engine can stay unchanged.
#pragma once
#include <stdint.h>
#include <stdbool.h>

#define GU_MAX_PADS     4
#define GU_NUM_AXES     6
#define GU_NUM_BUTTONS 16

// Raw per-poll record, identical layout to the Xbox build (0x30 bytes).
// Axes: 0 = neutral-ish low, 127 = centre, 254 = full. Buttons: 0..255.
typedef struct {
    uint8_t axis[GU_NUM_AXES];       // 0x00: LX, LY, (unused), RX, RY, (unused)
    uint8_t button[GU_NUM_BUTTONS];  // 0x06: see GuButton
    uint8_t pad[0x30 - GU_NUM_AXES - GU_NUM_BUTTONS];
} GuPadSample;
_Static_assert(sizeof(GuPadSample) == 0x30, "sample record must be 0x30 bytes");

// Button order used by the engine (Xbox names).
typedef enum {
    GU_BTN_A = 0, GU_BTN_B, GU_BTN_X, GU_BTN_Y,
    GU_BTN_BLACK, GU_BTN_WHITE, GU_BTN_LTRIGGER, GU_BTN_RTRIGGER,
    GU_BTN_START, GU_BTN_BACK, GU_BTN_LTHUMB, GU_BTN_RTHUMB,
    GU_BTN_DPAD_UP, GU_BTN_DPAD_DOWN, GU_BTN_DPAD_LEFT, GU_BTN_DPAD_RIGHT
} GuButton;

// One control as the engine stores it (12 bytes, same as Xbox build).
typedef struct {
    int32_t framesActive;    // consecutive updates with a non-zero value
    int32_t framesInactive;  // consecutive updates at zero
    float   value;           // axes -1..1, buttons 0..1
} GuControl;

typedef struct {
    GuControl axis[GU_NUM_AXES];
    GuControl button[GU_NUM_BUTTONS];
} GuPadControls;

void gu_input_init(void);
void gu_input_exit(void);

// Call once per frame before polling: reads all controllers and tracks plug/unplug.
void gu_input_update(void);

// Equivalent of XGetDeviceChanges: bitmask of ports connected / disconnected since last call.
void gu_input_device_changes(uint32_t *inserted, uint32_t *removed);
uint32_t gu_input_connected_mask(void);

// Equivalent of the pad poll at 0x2164e0: fills one sample record for a port.
bool gu_input_poll(int port, GuPadSample *out);

// Equivalent of 0x216990: turns a sample into axis/button values with frame counters.
void gu_input_update_controls(const GuPadSample *s, GuPadControls *c);

// Equivalent of XInputSetState rumble: Xbox motor speeds 0..65535.
void gu_input_set_rumble(int port, uint16_t leftMotor, uint16_t rightMotor);
