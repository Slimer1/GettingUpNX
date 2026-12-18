// Decodes the game's music and compares it with what Windows makes of the same file.
//   wma_check <music folder> [one file name] [damage]
#define GU_WMA_CHECK
#include "music_convert.c"
#undef wmain
#include "../source/gu_wma.h"
static CRITICAL_SECTION s_print;
static int s_bad2, s_damage;
static double s_worst2 = 999;
static void compare(const wchar_t *name)
{
    wchar_t in[MAX_PATH];
    swprintf(in, MAX_PATH, L"%ls\\%ls", s_in, name);
    FILE *f = _wfopen(in, L"rb");
    if (!f) return;
    fseek(f, 0, SEEK_END); long size = ftell(f); rewind(f);
    uint8_t *d = malloc(size); fread(d, 1, size, f); fclose(f);
    GuWmaInfo info;
    GuWma *w = gu_wma_new();
    if (!gu_wma_open(d, size, size, &info)) { printf("%ls: not read\n", name); s_bad2++; return; }
    if (s_damage) {
        static float o[2][GU_WMA_FRAME]; uint32_t frames = 0; srand(size);
        for (uint32_t p = 0; p < info.packets; p++) {
            uint8_t *q = malloc(GU_WMA_PACKET); memcpy(q, d + info.start + p * GU_WMA_PACKET, GU_WMA_PACKET);
            for (int k = rand() % 6; k > 0; k--) q[27 + (rand() % 4 ? rand() % 5945 : rand() % 4)] ^= 1 << rand() % 8;
            gu_wma_packet(w, q); free(q);
            while (gu_wma_frame(w, o)) frames++;
        }
        printf("%ls: %u frames, %u damaged\n", name, frames, gu_wma_errors(w));
        free(w); free(d); return;
    }
    uint32_t room = info.packets * 16 * GU_WMA_FRAME, n = 0, frames, rate;
    float *mine = malloc(room * 8), (*o)[GU_WMA_FRAME] = malloc(sizeof(float) * 2 * GU_WMA_FRAME);
    LARGE_INTEGER t0, t1, hz; QueryPerformanceCounter(&t0);
    for (uint32_t p = 0; p < info.packets; p++) {
        gu_wma_packet(w, d + info.start + p * GU_WMA_PACKET);
        while (gu_wma_frame(w, o)) { for (int i = 0; i < GU_WMA_FRAME; i++) { mine[2 * (n + i)] = o[0][i]; mine[2 * (n + i) + 1] = o[1][i]; } n += GU_WMA_FRAME; }
    }
    QueryPerformanceCounter(&t1); QueryPerformanceFrequency(&hz);
    int16_t *ref = decode_wma(in, &frames, &rate);
    if (!ref) { printf("%ls: Windows cannot read it\n", name); s_bad2++; return; }
    double best = -999; int where = 0, sign = 1;
    for (int shift = 0; shift <= 8192; shift += 1024) for (int g = -1; g <= 1; g += 2) {       // who starts where
        double e = 0, s = 0;
        for (uint32_t i = 0; i < frames; i++) { int64_t m = (int64_t)i + shift; if (m < 0 || m >= n) continue;
            for (int c = 0; c < 2; c++) { double a = ref[2 * i + c], b = g * mine[2 * m + c]; b = b > 32767 ? 32767 : b < -32768 ? -32768 : b; s += a * a; e += (a - b) * (a - b); } }
        double db = 10 * log10((s + 1) / (e + 1)); if (db > best) { best = db; where = shift; sign = g; }
    }
    double far_ = 0, sq = 0, gain1 = 0, gain2 = 0; uint32_t cnt = 0;
    for (uint32_t i = 0; i < frames && i + where < n; i++) for (int c = 0; c < 2; c++) { double a = ref[2 * i + c], b = sign * mine[2 * (i + where) + c]; b = b > 32767 ? 32767 : b < -32768 ? -32768 : b; double e = fabs(a - b); if (e > far_) far_ = e; sq += e * e; cnt++; gain1 += a * b; gain2 += b * b; }
    double pre = 0; for (int i = 0; i < 2 * where; i++) pre = fmax(pre, fabs(mine[i]));
    double tail = 0; for (uint32_t i = n - where; i < frames; i++) tail = fmax(tail, abs(ref[2 * i]));
    printf("[rms %.3f most %.1f gain %.6f | before start up to %.0f | last %d samples of Windows' up to %.0f | mine-win %d win-header %d] ", sqrt(sq / cnt), far_, gain1 / gain2, pre, (int)(frames - (n - where)), tail, (int)(n - frames), (int)(frames - info.frames * GU_WMA_FRAME));
    EnterCriticalSection(&s_print);
    if (best < s_worst2) s_worst2 = best;
    if (best < 45 || gu_wma_errors(w)) s_bad2++;
    printf("%-34ls mine %9u (%u)  Windows %9u  header %9u  shift %5d x%2d  %6.1f dB  %u errors  %.0fx\n", name, n, n / 2048, frames, info.frames * GU_WMA_FRAME, where, sign, best, gu_wma_errors(w), n / 44100.0 / ((double)(t1.QuadPart - t0.QuadPart) / hz.QuadPart));
    LeaveCriticalSection(&s_print);
    free(ref); free(mine); free(o); free(w); free(d);
}
static DWORD WINAPI worker2(void *x) { CoInitializeEx(NULL, COINIT_MULTITHREADED); for (LONG i; (i = InterlockedIncrement(&s_next) - 1) < s_count; ) compare(s_name[i]); return 0; }
int wmain(int argc, wchar_t **argv)
{
    InitializeCriticalSection(&s_print); CoInitializeEx(NULL, COINIT_MULTITHREADED); MFStartup(MF_VERSION, MFSTARTUP_FULL);
    wcscpy(s_in, argv[1]); s_damage = argc > 3; s_name = calloc(4096, sizeof(*s_name)); free(gu_wma_new());
    wchar_t find[MAX_PATH]; swprintf(find, MAX_PATH, L"%ls\\%ls", s_in, argc > 2 ? argv[2] : L"*.wma");
    WIN32_FIND_DATAW d; HANDLE h = FindFirstFileW(find, &d);
    if (h != INVALID_HANDLE_VALUE) do wcscpy(s_name[s_count++], d.cFileName); while (FindNextFileW(h, &d));
    HANDLE t[8]; for (int i = 0; i < 8; i++) t[i] = CreateThread(NULL, 0, worker2, NULL, 0, NULL);
    WaitForMultipleObjects(8, t, TRUE, INFINITE);
    printf("%ld files, %d bad, worst %.1f dB\n", s_count, s_bad2, s_worst2);
    return s_bad2 != 0;
}
