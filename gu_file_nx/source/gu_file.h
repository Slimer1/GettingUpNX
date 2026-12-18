// Switch replacement for Getting Up's Xbox file layer, reverse engineered from default.xbe:
//   F:\Slayer\Standard\Xbox\Xbox-StdFileIO.cpp   (async reads on a worker thread)
//   F:\Slayer\Standard\StdFile.cpp               (the buffered async stream)
//   F:\Slayer\Standard\pc\pcStdFile.cpp          (exists / size / load / delete / make folder)
//
// Plain C11 plus POSIX-style file calls, so the same source builds for the Switch and for the PC test.
// Game paths are used as the game writes them: "Pak\\res_x.pak", "D:\\Sfx\\dsstdfx.bin", any case.
// The SD card ignores case, as the Xbox did.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>

#define GU_PATH_MAX     512
#define GU_AIO_HANDLES  64       // same pool sizes as the Xbox build
#define GU_AIO_REQUESTS 64
#define GU_STREAM_BLOCK 0x40000  // default stream buffer, 256 KB

// Status codes returned by the Xbox functions (0x26460, 0x26510, 0x26bb0, 0x26be0).
typedef enum {
    GU_IO_OK = 0,
    GU_IO_OPEN_FAILED = 1,
    GU_IO_BAD_NAME = 2,
    GU_IO_NO_HANDLES = 3,
    GU_IO_FAILED = 4
} GuIoResult;

// ---- paths and start-up ----

// root is the folder holding the game's files, e.g. "sdmc:/switch/GettingUp".
bool gu_file_init(const char *root);
void gu_file_exit(void);   // waits for queued reads to finish

// "D:\X" and relative paths -> root/X. The Xbox's other drives become folders under root:
// Z: (cache) -> _cache, T: (title data) -> _title, U: (saves) -> _user.
bool gu_path_to_native(const char *gamePath, char *out, size_t outSize);

// ---- async reads (Xbox-StdFileIO.cpp) ----

typedef struct GuAioFile GuAioFile;

GuIoResult gu_aio_open(const char *gamePath, uint32_t *size, GuAioFile **file);             // 0x26460
GuIoResult gu_aio_close(GuAioFile *file);                    // 0x26510: waits for its pending reads
// Queues a read and returns at once. dst must stay valid until gu_aio_busy() is false.
GuIoResult gu_aio_read(GuAioFile *file, uint32_t offset, uint32_t size, void *dst);         // 0x26bb0
GuIoResult gu_aio_read_sync(GuAioFile *file, uint32_t offset, uint32_t size, void *dst);    // 0x26be0
bool gu_aio_busy(GuAioFile *file);                           // 0x26130
bool gu_aio_ok(void);                                        // 0x26010: false once any read has failed
uint32_t gu_aio_short_reads(void);  // reads that ran past the end of a file (the Xbox only logged these)

// ---- buffered stream (the async TStdFile, vtable 0x6139f0) ----

typedef struct {
    GuAioFile *file;
    uint8_t   *buf;
    uint32_t   blockSize, size;
    uint32_t   pos;                 // where the next read starts
    uint32_t   bufStart, bufLen;    // part of the file currently in buf
} GuStream;

bool gu_stream_open(GuStream *s, const char *gamePath, int32_t blockSize);  // < 1 = default size
bool gu_stream_close(GuStream *s);
bool gu_stream_read(GuStream *s, void *dst, uint32_t size);  // false if it hits the end or fails
void gu_stream_seek(GuStream *s, uint32_t pos);              // clamped to the file size
void gu_stream_skip(GuStream *s, uint32_t count);            // clamped to the file size
uint32_t gu_stream_tell(const GuStream *s);
uint32_t gu_stream_size(const GuStream *s);
bool gu_stream_eof(const GuStream *s);

// ---- whole-file helpers (pcStdFile.cpp) ----

FILE    *gu_fopen(const char *gamePath, const char *mode);   // 0x1e070 / 0x1e0e0
bool     gu_file_exists(const char *gamePath);               // 0x23a10
int32_t  gu_file_size(const char *gamePath);                 // 0x239c0: -1 if missing
// 0x23a70: allocates and fills *data (free() it). maxSize 0 = no limit.
bool     gu_file_load(const char *gamePath, void **data, size_t *size, int32_t maxSize);
bool     gu_file_delete(const char *gamePath);               // 0x23990
bool     gu_file_make_dir(const char *gamePath);             // 0x23840: false if it already exists
