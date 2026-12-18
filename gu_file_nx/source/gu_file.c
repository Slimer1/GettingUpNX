// Switch replacement for Getting Up's Xbox file layer. See gu_file.h.
//
// The Xbox build runs one worker thread that takes requests in order, reads 128 KB at a time into a
// staging buffer (the Xbox needs 2 KB aligned offsets and sizes) and copies to the caller. The Switch
// has no alignment rule, so this reads straight into the caller's memory. Waiting uses condition
// variables where the Xbox code polls with SleepEx(1).
#include <stdlib.h>
#include <string.h>
#include <fcntl.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <threads.h>
#include "gu_file.h"

#ifdef _WIN32               // PC test build only
#include <io.h>
#include <direct.h>
#define mkdir(path, mode) _mkdir(path)
#define open  _open
#define read  _read
#define close _close
#define lseek _lseek
#define OPEN_FLAGS (_O_RDONLY | _O_BINARY)
#else
#include <unistd.h>
#define OPEN_FLAGS O_RDONLY
#endif

#define READ_CHUNK 0x100000     // most to ask the filesystem for in one call

struct GuAioFile {
    int fd;
    int pending;                // reads queued or running
    bool used;
    bool failed;
};

typedef struct {
    GuAioFile *file;
    uint32_t offset, size;
    uint8_t *dst;
    GuIoResult *result;         // set for synchronous reads
    bool *done;
} Request;

static char      s_root[GU_PATH_MAX];
static GuAioFile s_files[GU_AIO_HANDLES];
static Request   s_queue[GU_AIO_REQUESTS];
static int       s_head, s_count;
static bool      s_running, s_quit, s_failed;
static uint32_t  s_shortReads;
static mtx_t     s_lock;
static cnd_t     s_work;        // a request was queued, or time to quit
static cnd_t     s_done;        // a request finished
static thrd_t    s_thread;

// ---- paths ----

bool gu_path_to_native(const char *p, char *out, size_t outSize)
{
    if (!p || !*p || !outSize) return false;
    const char *sub = "";
    if (p[1] == ':') {
        switch (p[0] | 0x20) {
            case 'd': break;
            case 'z': sub = "/_cache"; break;
            case 't': sub = "/_title"; break;
            case 'u': sub = "/_user";  break;
            default:  return false;
        }
        p += 2;
    }
    int n = snprintf(out, outSize, "%s%s/", s_root, sub);
    if (n < 0 || (size_t)n >= outSize) return false;
    size_t o = (size_t)n;
    for (; *p; p++) {
        char c = *p == '\\' ? '/' : *p;
        if (c == '/' && out[o - 1] == '/') continue;    // no doubled slashes
        if (o + 1 >= outSize) return false;
        out[o++] = c;
    }
    out[o] = '\0';
    return true;
}

// ---- worker ----

// Returns false on a read error. Past the end of the file the rest is zeroed and *isShort is set.
static bool read_at(int fd, uint32_t offset, uint8_t *dst, uint32_t size, bool *isShort)
{
    *isShort = false;
    if (lseek(fd, (long)offset, SEEK_SET) < 0) return false;
    while (size) {
        uint32_t want = size > READ_CHUNK ? READ_CHUNK : size;
        int got = (int)read(fd, dst, want);
        if (got < 0) return false;
        if (got == 0) {
            memset(dst, 0, size);
            *isShort = true;
            return true;
        }
        dst += got;
        size -= (uint32_t)got;
    }
    return true;
}

static int worker(void *arg)
{
    (void)arg;
    mtx_lock(&s_lock);
    for (;;) {
        while (!s_count && !s_quit) cnd_wait(&s_work, &s_lock);
        if (!s_count) break;    // quitting, and everything queued has been read
        Request r = s_queue[s_head];
        s_head = (s_head + 1) % GU_AIO_REQUESTS;
        s_count--;
        mtx_unlock(&s_lock);

        // Only this thread touches the descriptor while the file has reads pending.
        bool isShort;
        bool ok = read_at(r.file->fd, r.offset, r.dst, r.size, &isShort);

        mtx_lock(&s_lock);
        if (!ok) { r.file->failed = true; s_failed = true; }
        if (isShort) s_shortReads++;
        if (r.result) *r.result = ok ? GU_IO_OK : GU_IO_FAILED;
        if (r.done) *r.done = true;
        r.file->pending--;
        cnd_broadcast(&s_done);
    }
    mtx_unlock(&s_lock);
    return 0;
}

bool gu_file_init(const char *root)
{
    if (s_running || !root || !*root) return false;
    size_t n = strlen(root);
    if (n >= sizeof(s_root)) return false;
    memcpy(s_root, root, n + 1);
    while (n && (s_root[n - 1] == '/' || s_root[n - 1] == '\\')) s_root[--n] = '\0';

    memset(s_files, 0, sizeof(s_files));
    s_head = s_count = 0;
    s_quit = s_failed = false;
    s_shortReads = 0;
    if (mtx_init(&s_lock, mtx_plain) != thrd_success) return false;
    if (cnd_init(&s_work) != thrd_success) { mtx_destroy(&s_lock); return false; }
    if (cnd_init(&s_done) != thrd_success) { cnd_destroy(&s_work); mtx_destroy(&s_lock); return false; }
    if (thrd_create(&s_thread, worker, NULL) != thrd_success) {
        cnd_destroy(&s_done); cnd_destroy(&s_work); mtx_destroy(&s_lock);
        return false;
    }
    s_running = true;
    return true;
}

void gu_file_exit(void)
{
    if (!s_running) return;
    mtx_lock(&s_lock);
    s_quit = true;
    cnd_signal(&s_work);
    mtx_unlock(&s_lock);
    thrd_join(s_thread, NULL);
    for (int i = 0; i < GU_AIO_HANDLES; i++)
        if (s_files[i].used) close(s_files[i].fd);
    cnd_destroy(&s_done);
    cnd_destroy(&s_work);
    mtx_destroy(&s_lock);
    s_running = false;
}

// ---- async reads ----

GuIoResult gu_aio_open(const char *gamePath, uint32_t *size, GuAioFile **file)
{
    char path[GU_PATH_MAX];
    *file = NULL;
    if (!s_running) return GU_IO_FAILED;
    if (!gu_path_to_native(gamePath, path, sizeof(path))) return GU_IO_BAD_NAME;

    int fd = open(path, OPEN_FLAGS);
    if (fd < 0) return GU_IO_OPEN_FAILED;
    struct stat st;
    if (fstat(fd, &st) != 0) { close(fd); return GU_IO_FAILED; }

    mtx_lock(&s_lock);
    GuAioFile *f = NULL;
    for (int i = 0; i < GU_AIO_HANDLES && !f; i++)
        if (!s_files[i].used) f = &s_files[i];
    if (f) {
        f->fd = fd;
        f->pending = 0;
        f->failed = false;
        f->used = true;
    }
    mtx_unlock(&s_lock);
    if (!f) { close(fd); return GU_IO_NO_HANDLES; }
    if (size) *size = (uint32_t)st.st_size;
    *file = f;
    return GU_IO_OK;
}

GuIoResult gu_aio_close(GuAioFile *f)
{
    if (!f) return GU_IO_FAILED;
    mtx_lock(&s_lock);
    while (f->pending) cnd_wait(&s_done, &s_lock);
    mtx_unlock(&s_lock);
    int r = close(f->fd);               // without the lock: it can be slow, and the music polls from the mixer
    mtx_lock(&s_lock);
    f->used = false;
    mtx_unlock(&s_lock);
    return r == 0 ? GU_IO_OK : GU_IO_FAILED;
}

// Call with s_lock held and a free slot in the queue.
static void push(GuAioFile *f, uint32_t offset, uint32_t size, void *dst, GuIoResult *result, bool *done)
{
    Request *r = &s_queue[(s_head + s_count) % GU_AIO_REQUESTS];
    r->file = f;
    r->offset = offset;
    r->size = size;
    r->dst = dst;
    r->result = result;
    r->done = done;
    s_count++;
    f->pending++;
    cnd_signal(&s_work);
}

GuIoResult gu_aio_read(GuAioFile *f, uint32_t offset, uint32_t size, void *dst)
{
    if (!f || !dst) return GU_IO_FAILED;
    GuIoResult r = GU_IO_FAILED;
    mtx_lock(&s_lock);
    if (s_count < GU_AIO_REQUESTS) {
        push(f, offset, size, dst, NULL, NULL);
        r = GU_IO_OK;
    }
    mtx_unlock(&s_lock);
    return r;
}

GuIoResult gu_aio_read_sync(GuAioFile *f, uint32_t offset, uint32_t size, void *dst)
{
    if (!f || !dst) return GU_IO_FAILED;
    GuIoResult r = GU_IO_FAILED;
    bool done = false;
    mtx_lock(&s_lock);
    while (s_count == GU_AIO_REQUESTS) cnd_wait(&s_done, &s_lock);
    push(f, offset, size, dst, &r, &done);      // runs after everything already queued, as on Xbox
    while (!done) cnd_wait(&s_done, &s_lock);
    mtx_unlock(&s_lock);
    return r;
}

bool gu_aio_busy(GuAioFile *f)
{
    if (!f) return false;
    mtx_lock(&s_lock);
    bool b = f->pending != 0;
    mtx_unlock(&s_lock);
    return b;
}

bool gu_aio_ok(void)
{
    mtx_lock(&s_lock);
    bool ok = !s_failed;
    mtx_unlock(&s_lock);
    return ok;
}

uint32_t gu_aio_short_reads(void)
{
    mtx_lock(&s_lock);
    uint32_t n = s_shortReads;
    mtx_unlock(&s_lock);
    return n;
}

// ---- buffered stream ----

bool gu_stream_open(GuStream *s, const char *gamePath, int32_t blockSize)
{
    memset(s, 0, sizeof(*s));
    s->blockSize = blockSize < 1 ? GU_STREAM_BLOCK : (uint32_t)blockSize;
    if (gu_aio_open(gamePath, &s->size, &s->file) != GU_IO_OK) return false;
    s->buf = malloc(s->blockSize);
    if (!s->buf) { gu_aio_close(s->file); s->file = NULL; return false; }
    return true;
}

bool gu_stream_close(GuStream *s)
{
    bool ok = s->file && gu_aio_close(s->file) == GU_IO_OK;
    free(s->buf);
    memset(s, 0, sizeof(*s));
    return ok;
}

bool gu_stream_read(GuStream *s, void *dst, uint32_t size)
{
    if (!dst) return size == 0;                 // as 0x1f280
    if (!s->file) return false;
    uint8_t *d = dst;
    while (size) {
        if (s->pos >= s->size) return false;    // like the Xbox, what was available has been copied
        if (s->pos < s->bufStart || s->pos - s->bufStart >= s->bufLen) {
            uint32_t start = s->pos - s->pos % s->blockSize;
            uint32_t len = s->size - start < s->blockSize ? s->size - start : s->blockSize;
            s->bufLen = 0;
            if (gu_aio_read_sync(s->file, start, len, s->buf) != GU_IO_OK) return false;
            s->bufStart = start;
            s->bufLen = len;
        }
        uint32_t at = s->pos - s->bufStart;
        uint32_t n = s->bufLen - at < size ? s->bufLen - at : size;
        memcpy(d, s->buf + at, n);
        d += n;
        s->pos += n;
        size -= n;
    }
    return true;
}

void gu_stream_seek(GuStream *s, uint32_t pos) { s->pos = pos > s->size ? s->size : pos; }

void gu_stream_skip(GuStream *s, uint32_t count)
{
    s->pos = count > s->size - s->pos ? s->size : s->pos + count;
}

uint32_t gu_stream_tell(const GuStream *s) { return s->pos; }
uint32_t gu_stream_size(const GuStream *s) { return s->size; }
bool gu_stream_eof(const GuStream *s) { return s->pos == s->size; }

// ---- whole-file helpers ----

FILE *gu_fopen(const char *gamePath, const char *mode)
{
    char path[GU_PATH_MAX];
    return gu_path_to_native(gamePath, path, sizeof(path)) ? fopen(path, mode) : NULL;
}

bool gu_file_exists(const char *gamePath)
{
    FILE *f = gu_fopen(gamePath, "rb");
    if (f) fclose(f);
    return f != NULL;
}

int32_t gu_file_size(const char *gamePath)
{
    FILE *f = gu_fopen(gamePath, "rb");
    if (!f) return -1;
    long n = fseek(f, 0, SEEK_END) == 0 ? ftell(f) : -1;
    fclose(f);
    return (int32_t)n;
}

bool gu_file_load(const char *gamePath, void **data, size_t *size, int32_t maxSize)
{
    *data = NULL;
    *size = 0;
    int32_t n = gu_file_size(gamePath);
    if (n < 0 || (maxSize != 0 && maxSize < n)) return false;
    FILE *f = gu_fopen(gamePath, "rb");
    if (!f) return false;
    void *p = malloc(n ? (size_t)n : 1);
    bool ok = p && fread(p, 1, (size_t)n, f) == (size_t)n;
    fclose(f);
    if (!ok) { free(p); return false; }
    *data = p;
    *size = (size_t)n;
    return true;
}

bool gu_file_delete(const char *gamePath)
{
    char path[GU_PATH_MAX];
    return gu_path_to_native(gamePath, path, sizeof(path)) && remove(path) == 0;
}

bool gu_file_make_dir(const char *gamePath)
{
    char path[GU_PATH_MAX];
    return gu_path_to_native(gamePath, path, sizeof(path)) && mkdir(path, 0777) == 0;
}
