// Test app for the Getting Up input layer on Switch.
// Shows exactly what the game engine would receive from each controller.
// Hold ZL / ZR to test rumble. Hold + and - together to exit.
#include <switch.h>
#include <stdio.h>
#include "gu_input.h"

static const char *k_buttonNames[GU_NUM_BUTTONS] = {
    "A", "B", "X", "Y", "Black", "White", "LTrig", "RTrig",
    "Start", "Back", "LThumb", "RThumb", "Up", "Down", "Left", "Right"
};
static const char *k_axisNames[GU_NUM_AXES] = { "LX", "LY", "--", "RX", "RY", "--" };

int main(int argc, char **argv)
{
    consoleInit(NULL);
    gu_input_init();

    GuPadControls controls[GU_MAX_PADS] = {0};
    char events[4][64] = {{0}};
    int nevents = 0;

    while (appletMainLoop()) {
        gu_input_update();

        uint32_t ins, rem;
        gu_input_device_changes(&ins, &rem);
        for (int p = 0; p < GU_MAX_PADS; p++) {
            if ((ins >> p) & 1) snprintf(events[nevents++ % 4], 64, "Controller %d connected   ", p + 1);
            if ((rem >> p) & 1) snprintf(events[nevents++ % 4], 64, "Controller %d disconnected", p + 1);
        }

        printf("\x1b[1;1HGetting Up - Switch input layer test        (hold + and - to exit)\n");
        printf("Values are what the game engine sees. Buttons use Xbox names.\n\n");

        bool quit = false;
        for (int p = 0; p < GU_MAX_PADS; p++) {
            GuPadSample s;
            bool ok = gu_input_poll(p, &s);
            if (!ok) {
                printf("Player %d: not connected%-60s\n\n\n\n\n", p + 1, "");
                continue;
            }
            gu_input_update_controls(&s, &controls[p]);
            GuPadControls *c = &controls[p];

            printf("Player %d:", p + 1);
            for (int a = 0; a < GU_NUM_AXES; a++)
                if (a != 2 && a != 5) printf("  %s %+5.2f", k_axisNames[a], c->axis[a].value);
            printf("%-20s\n ", "");
            int shown = 0;
            for (int b = 0; b < GU_NUM_BUTTONS; b++) {
                if (c->button[b].value > 0.0f) {
                    printf(" %s(%d)", k_buttonNames[b], c->button[b].framesActive);
                    shown++;
                }
            }
            printf("%-70s\n\n\n\n", shown ? "" : " (no buttons held)");

            gu_input_set_rumble(p,
                c->button[GU_BTN_LTRIGGER].value > 0 ? 40000 : 0,
                c->button[GU_BTN_RTRIGGER].value > 0 ? 40000 : 0);

            if (c->button[GU_BTN_START].value > 0 && c->button[GU_BTN_BACK].value > 0) quit = true;
        }

        printf("Events:\n");
        for (int i = 0; i < 4; i++) printf("  %-60s\n", events[(nevents + i) % 4]);

        consoleUpdate(NULL);
        if (quit) break;
    }

    for (int p = 0; p < GU_MAX_PADS; p++) gu_input_set_rumble(p, 0, 0);
    gu_input_exit();
    consoleExit(NULL);
    return 0;
}
