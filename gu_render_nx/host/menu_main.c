// Runs the menu on a PC: <program> <game folder> <script> <output prefix>. See soft_gpu.c.
// Sound is mixed in step with the pictures and saved as <output prefix>.wav.
#define GU_HOST
#define main app_main
#define gu_file_init(x) gu_file_init(g_root)
static const char *g_root;
#include "../apps/viewer.c"
#include "../menu/menu.c"
#undef main
#undef gu_file_init
void host_script(const char *script, const char *prefix);
extern void (*g_hostFrame)(void);
static FILE *s_wav;
static uint32_t s_bytes;
static void mix(void)
{
    static double left;
    const char *ms = getenv("GU_FRAME_MS");
    int16_t b[2 * 4800];
    left += (ms ? atoi(ms) : 1000 / 60.0) * 48;
    while (left >= 1) {
        int n = left > 1024 ? 1024 : (int)left;
        gu_sound_mix(b, n);
        left -= n;
        if (s_wav) { fwrite(b, 4, (size_t)n, s_wav); s_bytes += (uint32_t)n * 4; }
    }
}
bool gu_audio_out_start(void) { g_hostFrame = mix; return true; }
void gu_audio_out_stop(void) { g_hostFrame = NULL; }
int main(int argc, char **argv)
{
    if (argc < 4) return 2;
    g_root = argv[1];
    host_script(argv[2], argv[3]);
    char n[300];
    uint32_t h[11] = { 0x46464952, 0, 0x45564157, 0x20746d66, 16, 0x20001, 48000, 192000, 0x100004, 0x61746164, 0 };
    snprintf(n, sizeof(n), "%s.wav", argv[3]);
    if ((s_wav = fopen(n, "wb"))) fwrite(h, 4, 11, s_wav);
    int r = app_main(0, NULL);
    if (s_wav) { h[1] = s_bytes + 36; h[10] = s_bytes; rewind(s_wav); fwrite(h, 4, 11, s_wav); fclose(s_wav); }
    return r;
}
