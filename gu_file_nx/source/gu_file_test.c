#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gu_file.h"
#include "gu_file_test.h"
#ifdef __ARM_FEATURE_CRC32
#include <arm_acle.h>
#endif

const GuManifestEntry g_manifest[] = {
#include "manifest.inc"
};
const int g_manifestCount = sizeof(g_manifest) / sizeof(g_manifest[0]);

// CRC-32 (zlib polynomial). Start with crc = 0 and feed the result back in.
static uint32_t crc32(uint32_t crc, const uint8_t *p, size_t n)
{
    crc = ~crc;
#ifdef __ARM_FEATURE_CRC32
    for (; n >= 8; n -= 8, p += 8) { uint64_t v; memcpy(&v, p, 8); crc = __crc32d(crc, v); }
    for (; n; n--) crc = __crc32b(crc, *p++);
#else
    static uint32_t t[256];
    if (!t[1])
        for (uint32_t i = 0; i < 256; i++) {
            uint32_t c = i;
            for (int k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
            t[i] = c;
        }
    while (n--) crc = t[(crc ^ *p++) & 255] ^ (crc >> 8);
#endif
    return ~crc;
}

static const GuManifestEntry *entry(const char *path)
{
    for (int i = 0; i < g_manifestCount; i++)
        if (!strcmp(g_manifest[i].path, path)) return &g_manifest[i];
    return NULL;
}

static const char *k_files[] = {
    "vars_xbox.cfg", "gameinfo\\strings\\fx_strings.str", "cinematics\\M01\\cin_m01_000.dlc",
    "interfc\\fonts\\font_chinese.stx", "sfx\\2x4_drop.wxb", "music\\ambient_ac.wma",
    "movies\\English\\01_Start.bik", "pak\\res_m02_hoo_subway_1a_seg00.pak"
};
#define NFILES ((int)(sizeof(k_files) / sizeof(k_files[0])))

// Each file moves through this the way the game's own loaders do: queue 64 KB, come back next frame.
typedef struct { GuAioFile *f; uint8_t *data; uint32_t size, at; bool done; } Load;

static int test_async(const GuTestHooks *h)
{
    Load l[NFILES];
    memset(l, 0, sizeof(l));
    char d[96];
    int bad = 0, left = 0, frames = 0;
    for (int i = 0; i < NFILES; i++) {
        const GuManifestEntry *e = entry(k_files[i]);
        if (e && gu_aio_open(k_files[i], &l[i].size, &l[i].f) == GU_IO_OK) {
            l[i].data = malloc(l[i].size);
            if (l[i].size == e->size && l[i].data) { left++; continue; }
            gu_aio_close(l[i].f);
        }
        l[i].done = true;
        bad++;
    }
    while (left) {
        for (int i = 0; i < NFILES; i++) {
            if (l[i].done || gu_aio_busy(l[i].f)) continue;
            if (l[i].at < l[i].size) {
                uint32_t n = l[i].size - l[i].at;
                if (n > 0x10000) n = 0x10000;
                if (gu_aio_read(l[i].f, l[i].at, n, l[i].data + l[i].at) == GU_IO_OK) l[i].at += n;
            } else {
                gu_aio_close(l[i].f);
                if (crc32(0, l[i].data, l[i].size) != entry(k_files[i])->crc) bad++;
                l[i].done = true;
                left--;
            }
        }
        frames++;
        h->frame();
    }
    for (int i = 0; i < NFILES; i++) free(l[i].data);
    snprintf(d, sizeof(d), "%d files at once, %d wrong, %d frames", NFILES, bad, frames);
    h->result("Async loading", bad == 0 && gu_aio_ok(), d);
    return bad != 0 || !gu_aio_ok();
}

int gu_test_quick(const GuTestHooks *h)
{
    int fails = 0;
    char d[128];
#define CHECK(name, ok) do { bool ok_ = (ok); h->result(name, ok_, d); fails += !ok_; d[0] = 0; } while (0)
    d[0] = 0;

    // Error codes
    GuAioFile *f = NULL;
    uint32_t size = 0;
    GuIoResult missing = gu_aio_open("pak\\no_such_file.pak", &size, &f);
    GuIoResult empty = gu_aio_open("", &size, &f);
    snprintf(d, sizeof(d), "missing=%d (want 1), no name=%d (want 2)", missing, empty);
    CHECK("Error codes", missing == GU_IO_OPEN_FAILED && empty == GU_IO_BAD_NAME);

    // Path styles the game uses, including the wrong case
    const char *bik = "movies\\English\\01_Start.bik";
    CHECK("Path styles", gu_file_exists(bik) && gu_file_exists("D:\\movies\\English\\01_Start.bik") &&
          gu_file_exists("movies/English/01_Start.bik") && gu_file_exists("\\movies\\\\English\\01_Start.bik"));
    CHECK("Ignores case", gu_file_exists("MOVIES\\english\\01_START.BIK"));

    fails += test_async(h);

    // Reads at awkward offsets, compared with the whole file
    const char *pak = "pak\\res_m02_hoo_subway_1a_seg00.pak";
    const GuManifestEntry *e = entry(pak);
    void *whole = NULL;
    size_t wholeSize = 0;
    bool loaded = e && gu_file_load(pak, &whole, &wholeSize, 0) && wholeSize == e->size &&
                  crc32(0, whole, wholeSize) == e->crc;
    snprintf(d, sizeof(d), "%u bytes", (unsigned)wholeSize);
    CHECK("Whole-file load", loaded);
    uint8_t *buf = malloc(0x50000);
    if (loaded && buf) {
        const uint8_t *w = whole;
        static const uint32_t at[][2] = {
            {0, 1}, {1, 2047}, {2047, 2}, {2049, 0x20000}, {0x1ffff, 0x20001}, {12345, 0x4ffff}, {0x40000, 0x40000}
        };
        int bad = 0, n = (int)(sizeof(at) / sizeof(at[0]));
        bool ok = gu_aio_open(pak, &size, &f) == GU_IO_OK;
        for (int i = 0; ok && i < n; i++)
            if (gu_aio_read_sync(f, at[i][0], at[i][1], buf) != GU_IO_OK || memcmp(buf, w + at[i][0], at[i][1])) bad++;
        // The last bytes of the file, then past the end: zero-filled and counted, as a warning
        uint32_t before = gu_aio_short_reads();
        if (ok && (gu_aio_read_sync(f, size - 10, 10, buf) != GU_IO_OK || memcmp(buf, w + size - 10, 10))) bad++;
        bool clean = gu_aio_short_reads() == before;
        memset(buf, 0xAA, 20);
        static const uint8_t zero[10];
        bool tail = ok && gu_aio_read_sync(f, size - 10, 20, buf) == GU_IO_OK && !memcmp(buf, w + size - 10, 10) &&
                    !memcmp(buf + 10, zero, 10) && gu_aio_short_reads() == before + 1;
        if (ok) gu_aio_close(f);
        snprintf(d, sizeof(d), "%d wrong", bad);
        CHECK("Odd offsets", ok && !bad);
        CHECK("Read past end", clean && tail);

        // The 256 KB stream, with sizes that don't line up with its buffer
        GuStream s;
        ok = gu_stream_open(&s, pak, 0) && gu_stream_size(&s) == wholeSize;
        uint32_t pos = 0, step = 1;
        while (ok && !gu_stream_eof(&s)) {
            uint32_t k = gu_stream_size(&s) - pos < step ? gu_stream_size(&s) - pos : step;
            ok = gu_stream_read(&s, buf, k) && !memcmp(buf, w + pos, k);
            pos += k;
            step = (step * 3 + 7) % 0x50000;
        }
        ok = ok && pos == wholeSize && !gu_stream_read(&s, buf, 1);
        snprintf(d, sizeof(d), "stopped at %u of %u", (unsigned)pos, (unsigned)wholeSize);
        CHECK("Stream read", ok);
        gu_stream_seek(&s, 0x3fffe);
        ok = gu_stream_read(&s, buf, 8) && !memcmp(buf, w + 0x3fffe, 8);
        gu_stream_seek(&s, 100);                    // backwards, out of the buffer
        ok = ok && gu_stream_read(&s, buf, 8) && !memcmp(buf, w + 100, 8);
        gu_stream_skip(&s, 0x60000);
        ok = ok && gu_stream_tell(&s) == 108 + 0x60000 && gu_stream_read(&s, buf, 8) && !memcmp(buf, w + 108 + 0x60000, 8);
        gu_stream_seek(&s, 0xffffffffu);
        ok = ok && gu_stream_eof(&s);
        CHECK("Stream seek", gu_stream_close(&s) && ok);
    }
    free(buf);
    free(whole);

    // Writing, for settings and saves. Uses a scratch file next to the game data.
    FILE *o = gu_fopen("gu_file_test.tmp", "wb");
    bool ok = o && fwrite("Getting Up", 1, 10, o) == 10;
    if (o) ok = fclose(o) == 0 && ok;
    void *back = NULL;
    size_t backSize = 0;
    ok = ok && gu_file_load("gu_file_test.tmp", &back, &backSize, 0) && backSize == 10 && !memcmp(back, "Getting Up", 10);
    free(back);
    CHECK("Write and delete", ok && gu_file_delete("gu_file_test.tmp") && !gu_file_exists("gu_file_test.tmp"));

    // Speed: one real level, in one request
    pak = "pak\\res_m01_hoo_tranes_hood_1.pak";
    e = entry(pak);
    uint8_t *level = NULL;
    ok = false;
    double t = 0;
    if (e && gu_aio_open(pak, &size, &f) == GU_IO_OK) {
        if (size == e->size && (level = malloc(size))) {
            t = h->seconds();
            ok = gu_aio_read_sync(f, 0, size, level) == GU_IO_OK;
            t = h->seconds() - t;
            ok = ok && crc32(0, level, size) == e->crc;
        }
        gu_aio_close(f);
    }
    free(level);
    snprintf(d, sizeof(d), "%.1f MB in %.2f s (%.0f MB/s)", size / 1e6, t, t > 0 ? size / 1e6 / t : 0);
    CHECK("Load a level", ok);
    CHECK("No read errors", gu_aio_ok());
    return fails;
#undef CHECK
}

int gu_test_all_files(const GuTestHooks *h)
{
    enum { CHUNK = 0x100000 };
    uint8_t *buf = malloc(CHUNK);
    if (!buf) return g_manifestCount;
    int bad = 0;
    uint64_t total = 0;
    for (int i = 0; i < g_manifestCount; i++) {
        const GuManifestEntry *e = &g_manifest[i];
        GuAioFile *f;
        uint32_t size = 0, crc = 0;
        GuIoResult r = gu_aio_open(e->path, &size, &f);
        bool ok = r == GU_IO_OK && size == e->size;
        if (r == GU_IO_OK) {
            for (uint32_t at = 0; ok && at < size; ) {
                uint32_t n = size - at < CHUNK ? size - at : CHUNK;
                ok = gu_aio_read_sync(f, at, n, buf) == GU_IO_OK;
                crc = crc32(crc, buf, n);
                at += n;
                total += n;
                if (!h->progress(i, g_manifestCount, total, bad)) { gu_aio_close(f); free(buf); return -1; }
            }
            gu_aio_close(f);
        }
        if (!ok || crc != e->crc) {
            bad++;
            h->result(e->path, false, r != GU_IO_OK ? "missing" : size != e->size ? "wrong size" : "wrong contents");
        }
    }
    free(buf);
    h->progress(g_manifestCount, g_manifestCount, total, bad);
    return bad;
}
