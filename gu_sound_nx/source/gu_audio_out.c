// Plays gu_sound_mix() through the Switch's audio output: 48 kHz stereo, three 21 ms buffers.
#include <switch.h>
#include <stdlib.h>
#include <string.h>
#include "gu_sound.h"

#define FRAMES  1024
#define BUFFERS 3
#define BYTES   (FRAMES * 2 * sizeof(int16_t))      // exactly 0x1000, as audout wants

static Thread         s_thread;
static AudioOutBuffer s_buf[BUFFERS];
static void          *s_mem;
static volatile bool  s_run;
static volatile float s_load;

static void fill(AudioOutBuffer *b)
{
    u64 t = armGetSystemTick();
    gu_sound_mix(b->buffer, FRAMES);
    armDCacheFlush(b->buffer, BYTES);
    float used = armTicksToNs(armGetSystemTick() - t) / (FRAMES * 1e9f / GU_MIX_RATE);
    s_load = s_load * 0.95f + used * 0.05f;
    audoutAppendAudioOutBuffer(b);
}

static void audio_thread(void *arg)
{
    (void)arg;
    for (int i = 0; i < BUFFERS; i++) fill(&s_buf[i]);
    while (s_run) {
        AudioOutBuffer *done = NULL;
        u32 count = 0;
        if (R_FAILED(audoutWaitPlayFinish(&done, &count, 100000000ull))) continue;
        while (done && count) {
            fill(done);
            done = NULL;
            if (R_FAILED(audoutGetReleasedAudioOutBuffer(&done, &count))) break;
        }
    }
}

bool gu_audio_out_start(void)
{
    if (s_run) return true;
    if (R_FAILED(audoutInitialize())) return false;
    if (audoutGetSampleRate() != GU_MIX_RATE || audoutGetChannelCount() != 2 ||
        !(s_mem = aligned_alloc(0x1000, BYTES * BUFFERS)) || R_FAILED(audoutStartAudioOut())) {
        free(s_mem);
        s_mem = NULL;
        audoutExit();
        return false;
    }
    memset(s_buf, 0, sizeof(s_buf));
    for (int i = 0; i < BUFFERS; i++) {
        s_buf[i].buffer = (u8 *)s_mem + i * BYTES;
        s_buf[i].buffer_size = s_buf[i].data_size = BYTES;
    }
    s_run = true;
    s_load = 0.0f;
    // One step above the game's own threads, so a busy frame can't starve the sound
    if (R_SUCCEEDED(threadCreate(&s_thread, audio_thread, NULL, NULL, 0x20000, 0x2B, -2))) {
        if (R_SUCCEEDED(threadStart(&s_thread))) return true;
        threadClose(&s_thread);
    }
    s_run = false;
    audoutStopAudioOut();
    audoutExit();
    free(s_mem);
    s_mem = NULL;
    return false;
}

void gu_audio_out_stop(void)
{
    if (!s_run) return;
    s_run = false;
    threadWaitForExit(&s_thread);
    threadClose(&s_thread);
    audoutStopAudioOut();
    audoutExit();
    free(s_mem);
    s_mem = NULL;
}

float gu_audio_out_load(void) { return s_load; }
