# Getting Up: Switch file layer (second piece of the port)

A Switch version of the game's Xbox file code (`Standard\Xbox\Xbox-StdFileIO.cpp`, plus the async stream
from `StdFile.cpp` and helpers from `pcStdFile.cpp`), rebuilt from `default.xbe`, and a test app that
reads the real game files with it.

## What was reverse engineered

| Xbox | Here | What it does |
|---|---|---|
| 0x26900 / 0x26aa0 | `gu_file_init` / `gu_file_exit` | Start / drain and stop the worker thread |
| 0x267f0, 0x26610, 0x26020, 0x26320 | `worker` | Take requests in order, read, copy, mark done |
| 0x26460 / 0x26510 | `gu_aio_open` / `gu_aio_close` | 0 ok, 1 open failed, 2 no name, 3 no free handle, 4 failed. Close waits for pending reads |
| 0x26bb0 / 0x26be0 | `gu_aio_read` / `gu_aio_read_sync` | Queue a read / read and wait |
| 0x26130 / 0x26010 | `gu_aio_busy` / `gu_aio_ok` | Still reading? / no read has failed? |
| vtable 0x6139f0 | `gu_stream_*` | 256 KB buffered stream |
| 0x1e070, 0x23a10, 0x239c0, 0x23a70, 0x23990, 0x23840 | `gu_fopen`, `gu_file_*` | Open, exists, size, load, delete, create folder |

Pools are the same size as on the Xbox: 64 open files and 64 queued requests.
The directory listing function (0x23b90) is not done yet.

## What is different from the Xbox, on purpose

- The Xbox reads 128 KB at a time into a staging buffer at 2 KB-aligned offsets and copies out. The
  Switch has no alignment rule, so this reads straight into the caller's memory, at any offset.
- Waiting sleeps until a read finishes, instead of polling every 1 ms.
- After a read error the Xbox never finishes that request. Here it completes, a synchronous read
  returns 4, and `gu_aio_ok()` becomes false.
- Reading past the end zero-fills the rest and counts it (`gu_aio_short_reads`). The Xbox logged it and
  left old buffer contents there.
- The stream can seek backwards out of its buffer.

Drives: `D:\` is the game folder. `Z:\` (cache), `T:\` (title data) and `U:\` (saves) become `_cache`,
`_title` and `_user` inside it. Nothing creates those folders yet.

## Running the test on the Switch

1. Copy `GettingUpFileTest.nro` to `sd:/switch/`.
2. Make `sd:/switch/GettingUp/` and copy the game's folders (`cinematics`, `dialogue`, `gameinfo`,
   `interfc`, `movies`, `music`, `pak`, `sfx`, `textures`), the `.cfg` files and `default.xbe` into it
   (2.9 GB). Leave out `decomp`.
3. Open it from the Homebrew Menu. The quick checks run by themselves.
4. Press **X** to check every file against the PC copy (3,571 checksums). **B** cancels, **+** exits.

"Write and delete" makes and removes a small file, `gu_file_test.tmp`, in the game folder.

## Building

In devkitPro's MSYS2: `make`. The Makefile uses relative paths, so spaces in folder names are fine.

PC test, from a Visual Studio x64 command prompt in this folder:

```
cl /std:c11 /O2 /D_CRT_SECURE_NO_WARNINGS /D_CRT_NONSTDC_NO_WARNINGS host\host_test.c source\gu_file.c source\gu_file_test.c
host_test.exe "C:\path\to\your\game"
```

## Files

- `source/gu_file.h`, `source/gu_file.c`: the drop-in file layer for the port
- `source/gu_file_test.c`: the checks, shared by the Switch app and the PC test
- `source/main.c`: Switch test app
- `source/manifest.inc`: path, size and CRC-32 of every game file, made from the PC copy
- `host/host_test.c`: PC test
