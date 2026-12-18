// Converts the game's .wma music to stereo Xbox ADPCM (.wav, format 0x69) the Switch can stream.
//   music_convert <folder of .wma> <output folder> [one file name]
// Windows decodes the WMA. Each block is then encoded with a beam search that tracks the decoder exactly,
// and decoded again with the game's own decoder to measure the noise. Existing output is skipped.
#define COBJMACROS
#include <windows.h>
#include <initguid.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "../source/gu_adpcm.h"
#pragma comment(lib, "mfplat")
#pragma comment(lib, "mfreadwrite")
#pragma comment(lib, "mfuuid")
#pragma comment(lib, "ole32")

#define BEAM 12
static const int16_t k_step[89] = {
    7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,
    209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,
    2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,
    16818,18500,20350,22385,24623,27086,29794,32767 };
static const int8_t k_move[8] = { -1,-1,-1,-1,2,4,6,8 };

typedef struct { int pred, index; double err; int parent; uint8_t code; } Node;

// Encodes 64 samples into one 36-byte mono block. Returns the step index the next block should start near.
static int encode(const int16_t *in, int index, uint8_t *block)
{
    static __declspec(thread) Node n[64][BEAM];
    int count = 0;
    for (int d = -6; d <= 6 && count < BEAM; d++) {     // the start index is free in every block
        int i = index + d * 2;
        if (i < 0 || i > 88) continue;
        n[0][count++] = (Node){ in[0], i, 0, 0, 0 };
    }
    for (int s = 1; s < 64; s++) {
        Node *out = n[s];
        int made = 0;
        for (int b = 0; b < count; b++) {
            Node *p = &n[s - 1][b];
            int step = k_step[p->index], want = in[s] - p->pred, sign = want < 0 ? 8 : 0;
            int best = abs(want) * 4 / step;
            if (best > 7) best = 7;
            for (int m = best - 1; m <= best + 1; m++) {
                if (m < 0 || m > 7) continue;
                int diff = step >> 3;
                if (m & 4) diff += step;
                if (m & 2) diff += step >> 1;
                if (m & 1) diff += step >> 2;
                int v = p->pred + (sign ? -diff : diff);
                v = v > 32767 ? 32767 : v < -32768 ? -32768 : v;
                int i = p->index + k_move[m];
                i = i < 0 ? 0 : i > 88 ? 88 : i;
                double e = p->err + (double)(v - in[s]) * (v - in[s]);
                int at, same = -1;
                for (at = 0; at < made; at++) if (out[at].pred == v && out[at].index == i) { same = at; break; }
                if (same >= 0) {
                    if (out[same].err <= e) continue;
                    memmove(out + same, out + same + 1, (size_t)(--made - same) * sizeof(Node));
                }
                if (made == BEAM && out[made - 1].err <= e) continue;
                for (at = made < BEAM ? made++ : BEAM - 1; at > 0 && out[at - 1].err > e; at--) out[at] = out[at - 1];
                out[at] = (Node){ v, i, e, b, (uint8_t)(m | sign) };
            }
        }
        count = made;
    }
    uint8_t code[64] = { 0 };
    int b = 0, next = n[63][0].index;
    for (int s = 63; s > 0; s--) { code[s - 1] = n[s][b].code; b = n[s][b].parent; }
    block[0] = (uint8_t)in[0]; block[1] = (uint8_t)(in[0] >> 8); block[2] = (uint8_t)n[0][b].index; block[3] = 0;
    for (int i = 0; i < 32; i++) block[4 + i] = (uint8_t)(code[2 * i] | code[2 * i + 1] << 4);
    return next;
}

static int16_t *decode_wma(const wchar_t *path, uint32_t *frames, uint32_t *rate)
{
    IMFSourceReader *r = NULL;
    IMFMediaType *t = NULL;
    uint8_t *pcm = NULL;
    size_t size = 0, room = 0;
    UINT32 ch = 0, bits = 0;
    *rate = 0;
    if (FAILED(MFCreateSourceReaderFromURL(path, NULL, &r))) return NULL;
    MFCreateMediaType(&t);
    IMFMediaType_SetGUID(t, &MF_MT_MAJOR_TYPE, &MFMediaType_Audio);
    IMFMediaType_SetGUID(t, &MF_MT_SUBTYPE, &MFAudioFormat_PCM);
    IMFMediaType_SetUINT32(t, &MF_MT_AUDIO_BITS_PER_SAMPLE, 16);
    HRESULT hr = IMFSourceReader_SetCurrentMediaType(r, (DWORD)MF_SOURCE_READER_FIRST_AUDIO_STREAM, NULL, t);
    IMFMediaType_Release(t);
    if (SUCCEEDED(hr) && SUCCEEDED(IMFSourceReader_GetCurrentMediaType(r, (DWORD)MF_SOURCE_READER_FIRST_AUDIO_STREAM, &t))) {
        IMFMediaType_GetUINT32(t, &MF_MT_AUDIO_SAMPLES_PER_SECOND, rate);
        IMFMediaType_GetUINT32(t, &MF_MT_AUDIO_NUM_CHANNELS, &ch);
        IMFMediaType_GetUINT32(t, &MF_MT_AUDIO_BITS_PER_SAMPLE, &bits);
        IMFMediaType_Release(t);
    }
    bool ok = SUCCEEDED(hr) && ch == 2 && bits == 16;
    while (ok) {
        DWORD flags = 0, len = 0;
        IMFSample *s = NULL;
        IMFMediaBuffer *b = NULL;
        BYTE *p = NULL;
        ok = SUCCEEDED(IMFSourceReader_ReadSample(r, (DWORD)MF_SOURCE_READER_FIRST_AUDIO_STREAM, 0, NULL, &flags, NULL, &s)) &&
             !(flags & MF_SOURCE_READERF_ERROR);
        if (s && ok && SUCCEEDED(IMFSample_ConvertToContiguousBuffer(s, &b)) && SUCCEEDED(IMFMediaBuffer_Lock(b, &p, NULL, &len))) {
            if (size + len > room) pcm = realloc(pcm, room = (size + len) * 2);
            memcpy(pcm + size, p, len);
            size += len;
            IMFMediaBuffer_Unlock(b);
        }
        if (b) IMFMediaBuffer_Release(b);
        if (s) IMFSample_Release(s);
        if (flags & MF_SOURCE_READERF_ENDOFSTREAM) break;
    }
    IMFSourceReader_Release(r);
    if (!ok || !size) { free(pcm); return NULL; }
    *frames = (uint32_t)(size / 4);
    return (int16_t *)pcm;
}

static wchar_t s_in[MAX_PATH], s_out[MAX_PATH], (*s_name)[128];
static LONG s_count, s_next, s_bad;
static double s_worst = 999;
static CRITICAL_SECTION s_cs;

static void convert(const wchar_t *name)
{
    wchar_t in[MAX_PATH], out[MAX_PATH], tmp[MAX_PATH];
    uint32_t frames, rate;
    swprintf(in, MAX_PATH, L"%ls\\%ls", s_in, name);
    swprintf(out, MAX_PATH, L"%ls\\%.*ls.wav", s_out, (int)(wcslen(name) - 4), name);
    swprintf(tmp, MAX_PATH, L"%ls.part", out);
    if (GetFileAttributesW(out) != INVALID_FILE_ATTRIBUTES) return;
    int16_t *pcm = decode_wma(in, &frames, &rate);
    if (!pcm) { InterlockedIncrement(&s_bad); printf("FAILED to decode %ls\n", name); return; }

    uint32_t blocks = (frames + 63) / 64, bytes = blocks * 72;
    uint8_t *file = calloc(1, 60 + bytes), *h = file;
    int index[2] = { 20, 20 };
    double noise = 0, signal = 0;
    #define U32(at, v) (*(uint32_t *)(h + (at)) = (uint32_t)(v))
    #define U16(at, v) (*(uint16_t *)(h + (at)) = (uint16_t)(v))
    memcpy(h, "RIFF", 4); U32(4, 52 + bytes); memcpy(h + 8, "WAVEfmt ", 8); U32(16, 20);
    U16(20, 0x69); U16(22, 2); U32(24, rate); U32(28, rate * 72 / 64); U16(32, 72); U16(34, 4); U16(36, 2); U16(38, 64);
    memcpy(h + 40, "fact", 4); U32(44, 4); U32(48, frames);         // exact length, so loops have no gap
    memcpy(h + 52, "data", 4); U32(56, bytes);
    for (uint32_t b = 0; b < blocks; b++) {
        for (int c = 0; c < 2; c++) {
            int16_t x[64], y[64];
            uint8_t block[36], *o = file + 60 + b * 72 + c * 4;
            for (uint32_t i = 0; i < 64; i++) {
                uint32_t f = b * 64 + i;
                x[i] = pcm[2 * (f < frames ? f : frames - 1) + c];
            }
            index[c] = encode(x, index[c], block);
            for (int w = 0; w < 9; w++) memcpy(o + w * 8, block + w * 4, 4);    // left and right take turns, 4 bytes each
            gu_adpcm_decode(block, y);
            for (int i = 0; i < 64; i++) { signal += (double)x[i] * x[i]; noise += (double)(x[i] - y[i]) * (x[i] - y[i]); }
        }
    }
    FILE *f = _wfopen(tmp, L"wb");
    bool ok = f && fwrite(file, 1, 60 + bytes, f) == 60 + bytes;
    if (f && fclose(f)) ok = false;
    ok = ok && MoveFileW(tmp, out);
    double snr = 10 * log10((signal + 1) / (noise + 1));
    EnterCriticalSection(&s_cs);
    if (!ok) { s_bad++; printf("FAILED to write %ls\n", out); }
    if (snr < s_worst) s_worst = snr;
    printf("%-40ls %7.2f s  %u Hz  %5.1f dB\n", name, frames / (double)rate, rate, snr);
    fflush(stdout);
    LeaveCriticalSection(&s_cs);
    free(file);
    free(pcm);
}

static DWORD WINAPI worker(void *x)
{
    CoInitializeEx(NULL, COINIT_MULTITHREADED);
    for (LONG i; (i = InterlockedIncrement(&s_next) - 1) < s_count; ) convert(s_name[i]);
    CoUninitialize();
    return 0;
}

#ifdef GU_WMA_CHECK
#define wmain converter_main
#endif
int wmain(int argc, wchar_t **argv)
{
    if (argc < 3) { printf("music_convert <folder of .wma> <output folder> [one file name]\n"); return 2; }
    wcscpy(s_in, argv[1]);
    wcscpy(s_out, argv[2]);
    CreateDirectoryW(s_out, NULL);
    InitializeCriticalSection(&s_cs);
    CoInitializeEx(NULL, COINIT_MULTITHREADED);
    MFStartup(MF_VERSION, MFSTARTUP_FULL);
    s_name = calloc(4096, sizeof(*s_name));
    wchar_t find[MAX_PATH];
    swprintf(find, MAX_PATH, L"%ls\\%ls", s_in, argc > 3 ? argv[3] : L"*.wma");
    WIN32_FIND_DATAW d;
    HANDLE h = FindFirstFileW(find, &d);
    if (h != INVALID_HANDLE_VALUE) do { if (s_count < 4096) wcscpy(s_name[s_count++], d.cFileName); } while (FindNextFileW(h, &d));
    SYSTEM_INFO si;
    GetSystemInfo(&si);
    HANDLE t[64];
    int n = (int)si.dwNumberOfProcessors > 64 ? 64 : (int)si.dwNumberOfProcessors;
    for (int i = 0; i < n; i++) t[i] = CreateThread(NULL, 0, worker, NULL, 0, NULL);
    WaitForMultipleObjects(n, t, TRUE, INFINITE);
    printf("%ld files, %ld failed, lowest signal to noise %.1f dB\n", s_count, s_bad, s_worst);
    MFShutdown();
    return s_bad != 0;
}
