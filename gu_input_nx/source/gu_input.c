// Switch (libnx) replacement for Getting Up's Xbox input layer. See gu_input.h.
// Logic mirrors the Xbox code at 0x2164e0 (poll) and 0x216990 (control update).
#include <switch.h>
#include <math.h>
#include <string.h>
#include "gu_input.h"

static PadState s_pads[GU_MAX_PADS];
static HidVibrationDeviceHandle s_vib[GU_MAX_PADS][2];
static HidVibrationDeviceHandle s_vibHandheld[2];
static bool s_vibHandheldReady;
static bool s_vibReady[GU_MAX_PADS];
static uint32_t s_mask, s_inserted, s_removed;

// Constants read from default.xbe
#define DEADZONE    13107.2f      // 0x64dc80: 0.4 * 32768, radial
#define STICK_SCALE 5.4931643e-05f// 0x64dc7c
#define AXIS_BYTE   127.0f        // 0x64dbf0
#define TRIGGER_MIN 30            // analog buttons at or below this read as 0

static const HidNpadIdType s_ids[GU_MAX_PADS] = {
    HidNpadIdType_No1, HidNpadIdType_No2, HidNpadIdType_No3, HidNpadIdType_No4
};

void gu_input_init(void)
{
    padConfigureInput(GU_MAX_PADS, HidNpadStyleSet_NpadStandard);
    for (int i = 0; i < GU_MAX_PADS; i++) {
        if (i == 0) padInitializeDefault(&s_pads[0]);  // player 1 also accepts handheld mode
        else padInitialize(&s_pads[i], s_ids[i]);
        s_vibReady[i] = false;
    }
    s_vibHandheldReady = R_SUCCEEDED(hidInitializeVibrationDevices(s_vibHandheld, 2, HidNpadIdType_Handheld,
                                                                   HidNpadStyleTag_NpadHandheld));
    s_mask = s_inserted = s_removed = 0;
}

void gu_input_exit(void) { }

void gu_input_update(void)
{
    uint32_t now = 0;
    for (int i = 0; i < GU_MAX_PADS; i++) {
        padUpdate(&s_pads[i]);
        if (padIsConnected(&s_pads[i])) now |= 1u << i;
    }
    s_inserted |= now & ~s_mask;
    s_removed  |= s_mask & ~now;
    for (int i = 0; i < GU_MAX_PADS; i++) {
        if (((now >> i) & 1) && !s_vibReady[i]) {
            u32 style = padGetStyleSet(&s_pads[i]);
            HidNpadStyleTag tag = (style & HidNpadStyleTag_NpadFullKey) ? HidNpadStyleTag_NpadFullKey
                                                                         : HidNpadStyleTag_NpadJoyDual;
            s_vibReady[i] = R_SUCCEEDED(hidInitializeVibrationDevices(s_vib[i], 2, s_ids[i], tag));
        }
        if (!((now >> i) & 1)) s_vibReady[i] = false;
    }
    s_mask = now;
}

uint32_t gu_input_connected_mask(void) { return s_mask; }

void gu_input_device_changes(uint32_t *inserted, uint32_t *removed)
{
    *inserted = s_inserted;
    *removed = s_removed;
    s_inserted = s_removed = 0;
}

// Radial deadzone exactly as the Xbox build: scale = (mag-dz)/mag * K, clamp to +-1,
// byte = (v + 1) * 127. Inside the deadzone the bytes stay at the 0x7f default.
static void stick_to_bytes(int x, int y, uint8_t *bx, uint8_t *by)
{
    float mag = sqrtf((float)(x * x + y * y));
    if (!(mag > DEADZONE)) return;
    float k = (mag - DEADZONE) / mag * STICK_SCALE;
    float vx = fminf(fmaxf((float)x * k, -1.0f), 1.0f);
    float vy = fminf(fmaxf((float)y * k, -1.0f), 1.0f);
    *bx = (uint8_t)lroundf((vx + 1.0f) * AXIS_BYTE);
    *by = (uint8_t)lroundf((vy + 1.0f) * AXIS_BYTE);
}

bool gu_input_poll(int port, GuPadSample *out)
{
    memset(out, 0, sizeof(*out));
    memset(out->axis, 0x7f, GU_NUM_AXES);
    if (port < 0 || port >= GU_MAX_PADS) return false;
    PadState *p = &s_pads[port];
    if (!padIsConnected(p)) return false;

    HidAnalogStickState l = padGetStickPos(p, 0);
    HidAnalogStickState r = padGetStickPos(p, 1);
    int lx = l.x < -32767 ? -32767 : l.x, ly = l.y < -32767 ? -32767 : l.y;
    int rx = r.x < -32767 ? -32767 : r.x, ry = r.y < -32767 ? -32767 : r.y;
    stick_to_bytes(lx, ly, &out->axis[0], &out->axis[1]);
    stick_to_bytes(-rx, -ry, &out->axis[3], &out->axis[4]);  // Xbox build negates the right stick

    u64 b = padGetButtons(p);
    // Xbox face buttons by position: A bottom, B right, X left, Y top.
    // Switch bottom is B, right is A, left is Y, top is X.
    if (b & HidNpadButton_B)  out->button[GU_BTN_A] = 255;
    if (b & HidNpadButton_A)  out->button[GU_BTN_B] = 255;
    if (b & HidNpadButton_Y)  out->button[GU_BTN_X] = 255;
    if (b & HidNpadButton_X)  out->button[GU_BTN_Y] = 255;
    if (b & HidNpadButton_L)  out->button[GU_BTN_BLACK] = 255;   // Xbox Black/White -> L/R
    if (b & HidNpadButton_R)  out->button[GU_BTN_WHITE] = 255;
    if (b & HidNpadButton_ZL) out->button[GU_BTN_LTRIGGER] = 255; // Switch triggers are digital
    if (b & HidNpadButton_ZR) out->button[GU_BTN_RTRIGGER] = 255;
    if (b & HidNpadButton_Plus)  out->button[GU_BTN_START] = 255;
    if (b & HidNpadButton_Minus) out->button[GU_BTN_BACK] = 255;
    if (b & HidNpadButton_StickL) out->button[GU_BTN_LTHUMB] = 255;
    if (b & HidNpadButton_StickR) out->button[GU_BTN_RTHUMB] = 255;
    // D-pad: the Xbox code lets Up win over Down and Left win over Right
    if (b & HidNpadButton_Up)         out->button[GU_BTN_DPAD_UP] = 255;
    else if (b & HidNpadButton_Down)  out->button[GU_BTN_DPAD_DOWN] = 255;
    if (b & HidNpadButton_Left)       out->button[GU_BTN_DPAD_LEFT] = 255;
    else if (b & HidNpadButton_Right) out->button[GU_BTN_DPAD_RIGHT] = 255;
    (void)TRIGGER_MIN;
    return true;
}

static void update_one(GuControl *c, float v)
{
    if (v == 0.0f) { c->framesActive = 0; c->framesInactive++; }
    else           { c->framesActive++;   c->framesInactive = 0; }
    c->value = v;
}

void gu_input_update_controls(const GuPadSample *s, GuPadControls *c)
{
    for (int i = 0; i < GU_NUM_AXES; i++)
        update_one(&c->axis[i], (float)s->axis[i] * 0.003937008f * 2.0f - 1.0f);   // /254
    for (int i = 0; i < GU_NUM_BUTTONS; i++)
        update_one(&c->button[i], (float)s->button[i] * 0.003921569f);             // /255
}

void gu_input_set_rumble(int port, uint16_t leftMotor, uint16_t rightMotor)
{
    if (port < 0 || port >= GU_MAX_PADS) return;
    HidVibrationDeviceHandle *h;
    if (port == 0 && (padGetStyleSet(&s_pads[0]) & HidNpadStyleTag_NpadHandheld)) {
        if (!s_vibHandheldReady) return;
        h = s_vibHandheld;
    } else {
        if (!s_vibReady[port]) return;
        h = s_vib[port];
    }
    // Xbox left motor is the heavy low-frequency one, right is the light high-frequency one.
    float lo = leftMotor / 65535.0f, hi = rightMotor / 65535.0f;
    HidVibrationValue v[2];
    for (int i = 0; i < 2; i++) {
        v[i].amp_low = lo;  v[i].freq_low = 160.0f;
        v[i].amp_high = hi; v[i].freq_high = 320.0f;
    }
    hidSendVibrationValues(h, v, 2);
}
