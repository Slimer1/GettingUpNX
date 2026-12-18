// Looks on GitHub for a newer release of the port and downloads it over the running .nro.
// All of it happens on a thread of its own; the start-up screen asks how it is going each frame.
#pragma once

typedef enum {
    GU_UPDATE_IDLE,         // not checked yet
    GU_UPDATE_CHECKING,
    GU_UPDATE_OFFLINE,      // the Switch is not on the internet
    GU_UPDATE_LATEST,       // this is the newest
    GU_UPDATE_NEWER,        // gu_update_version() says which
    GU_UPDATE_LOADING,      // gu_update_progress() says how far
    GU_UPDATE_DONE,         // the new .nro is in place: it runs from the next start
    GU_UPDATE_FAILED,       // gu_update_error() says why
} GuUpdateState;

const char   *gu_update_current(void);      // this build's version, "0.1.4"
void          gu_update_check(void);        // starts a check in the background, again if asked
GuUpdateState gu_update_state(void);
const char   *gu_update_version(void);      // the newer one, "0.1.5"
const char   *gu_update_error(void);
float         gu_update_progress(void);     // 0 to 1 while loading
void          gu_update_download(void);     // only once the state is GU_UPDATE_NEWER
void          gu_update_stop(void);         // waits for the thread, frees the network
