// Looks on GitHub for a newer release of the port, when the Switch is online, and downloads it over the running .nro.
// All of it happens on a thread of its own; the menu asks how it is going each frame.
#pragma once

typedef enum {
    GU_UPDATE_IDLE,         // not checked, offline, or nothing newer
    GU_UPDATE_CHECKING,
    GU_UPDATE_NEWER,        // gu_update_version() says which
    GU_UPDATE_LOADING,
    GU_UPDATE_DONE,         // the new .nro is in place: it runs from the next start
    GU_UPDATE_FAILED,
} GuUpdateState;

void          gu_update_start(void);        // checks in the background; nothing happens when offline
GuUpdateState gu_update_state(void);
const char   *gu_update_version(void);      // "0.1.1"
void          gu_update_download(void);     // only once the state is GU_UPDATE_NEWER
void          gu_update_seen(void);         // the menu has told the player: back to idle
void          gu_update_stop(void);         // waits for the thread
