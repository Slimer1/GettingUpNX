// The update check: GitHub's latest release of the port, over the Switch's own TLS service (ssl:), so no other
// library is needed. The program downloads the file of its own name (GettingUp.nro or GettingUpTest.nro) from it.
#include <stdio.h>
#include "gu_update.h"

#ifndef GU_VERSION
#define GU_VERSION "0.0.0"
#endif
#define REPO "Slimer1/GettingUpNX"
#ifdef GU_UNLOCKED
#define FILE_NAME "GettingUpTest.nro"
#else
#define FILE_NAME "GettingUp.nro"
#endif

const char *gu_update_current(void) { return GU_VERSION; }

#ifndef __SWITCH__
// The PC builds never update themselves
static GuUpdateState s_state;
void gu_update_check(void) { s_state = GU_UPDATE_OFFLINE; }
GuUpdateState gu_update_state(void) { return s_state; }
const char *gu_update_version(void) { return ""; }
const char *gu_update_error(void) { return ""; }
float gu_update_progress(void) { return 0; }
void gu_update_download(void) {}
void gu_update_stop(void) {}
#else

#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <unistd.h>
#include <errno.h>
#include <netdb.h>
#include <sys/socket.h>
#include <switch.h>

extern char **__system_argv;
extern int __system_argc;

static Thread s_thread;
static bool s_threadOn, s_net, s_ssl;
static volatile GuUpdateState s_state;
static volatile bool s_wantDownload, s_quit;
static volatile size_t s_got, s_total;
static char s_version[24], s_url[512], s_error[96];

static void fail(const char *why, Result rc)
{
    if (rc) snprintf(s_error, sizeof(s_error), "%s (error %04u-%04u)", why, (unsigned)(2000 + R_MODULE(rc)), (unsigned)R_DESCRIPTION(rc));   // as the Switch writes its error codes
    else snprintf(s_error, sizeof(s_error), "%s", why);
}

// ---- one HTTPS request ----

typedef struct { uint8_t *data; size_t size, room, most; } Buf;

static bool grow(Buf *b, const void *p, size_t n)
{
    if (b->size + n > b->most) return false;
    if (b->size + n + 1 > b->room) {
        size_t room = b->room ? b->room * 2 : 65536;
        while (room < b->size + n + 1) room *= 2;
        uint8_t *d = realloc(b->data, room);
        if (!d) return false;
        b->data = d;
        b->room = room;
    }
    memcpy(b->data + b->size, p, n);
    b->size += n;
    b->data[b->size] = 0;
    return true;
}

static bool split_url(const char *url, char *host, size_t hostSize, const char **path)
{
    if (strncmp(url, "https://", 8)) return false;
    const char *h = url + 8, *slash = strchr(h, '/');
    size_t n = slash ? (size_t)(slash - h) : strlen(h);
    if (!n || n >= hostSize) return false;
    memcpy(host, h, n);
    host[n] = 0;
    *path = slash ? slash : "/";
    return true;
}

static const char *header(const char *head, const char *end, const char *name)    // the value of a header, or NULL
{
    size_t n = strlen(name);
    for (const char *p = head; p && p < end; p = strstr(p, "\r\n")) {
        if (p[0] == '\r') p += 2;
        if (p < end && !strncasecmp(p, name, n) && p[n] == ':') { p += n + 1; while (*p == ' ') p++; return p; }
    }
    return NULL;
}

static bool fetch_once(const char *url, const char *accept, Buf *raw, bool counts)
{
    char host[128];
    const char *path;
    if (!split_url(url, host, sizeof(host), &path)) { fail("Bad address", 0); return false; }
    struct addrinfo hints = { .ai_family = AF_INET, .ai_socktype = SOCK_STREAM }, *ai = NULL;
    if (getaddrinfo(host, "443", &hints, &ai) || !ai) { fail("Could not find GitHub (DNS)", 0); return false; }
    int fd = socket(ai->ai_family, ai->ai_socktype, ai->ai_protocol);
    bool ok = fd >= 0 && !connect(fd, ai->ai_addr, ai->ai_addrlen);
    freeaddrinfo(ai);
    if (!ok) { if (fd >= 0) close(fd); fail("Could not connect to GitHub", 0); return false; }

    SslContext ctx;
    SslConnection conn;
    bool haveCtx = false, haveConn = false;
    int sslFd = -1;
    Result rc = sslCreateContext(&ctx, SslVersion_Auto);
    if ((ok = R_SUCCEEDED(rc))) haveCtx = true; else fail("TLS context", rc);
    if (ok && R_FAILED(rc = sslContextCreateConnection(&ctx, &conn))) { ok = false; fail("TLS connection", rc); }
    if (ok) haveConn = true;
    // The socket goes to the TLS service through libnx, which turns the program's file number into the service's own
    if (ok) { errno = 0; sslFd = socketSslConnectionSetSocketDescriptor(&conn, fd); if (sslFd < 0 && errno != ENOENT) { ok = false; fail("TLS socket", 0); } }
    if (ok && R_FAILED(rc = sslConnectionSetHostName(&conn, host, strlen(host) + 1))) { ok = false; fail("TLS host name", rc); }
    if (ok && R_FAILED(rc = sslConnectionDoHandshake(&conn, NULL, NULL, NULL, 0))) { ok = false; fail("Secure connection to GitHub failed", rc); }
    if (ok) {
        char req[1024];
        int n = snprintf(req, sizeof(req), "GET %s HTTP/1.1\r\nHost: %s\r\nUser-Agent: GettingUpNX-updater\r\nAccept: %s\r\n"
                         "Connection: close\r\n\r\n", path, host, accept);
        u32 wrote = 0;
        ok = n > 0 && n < (int)sizeof(req) && R_SUCCEEDED(rc = sslConnectionWrite(&conn, req, (u32)n, &wrote)) && wrote == (u32)n;
        if (!ok) fail("Could not send the request", rc);
    }
    static uint8_t chunk[16384];
    if (counts) { s_got = 0; s_total = 0; }
    while (ok && !s_quit) {
        u32 got = 0;
        if (R_FAILED(sslConnectionRead(&conn, chunk, sizeof(chunk), &got)) || !got) break;     // the end, or the server closed it
        if (!grow(raw, chunk, got)) { ok = false; fail("Too big, or out of memory", 0); break; }
        if (counts) {
            s_got = raw->size;
            const char *end = s_total ? NULL : strstr((const char *)raw->data, "\r\n\r\n"), *len = end ? header((const char *)raw->data, end, "Content-Length") : NULL;
            if (len) s_total = strtoul(len, NULL, 10) + (size_t)(end + 4 - (const char *)raw->data);
        }
    }
    if (haveConn) sslConnectionClose(&conn);
    if (haveCtx) sslContextClose(&ctx);
    if (sslFd >= 0) close(sslFd);
    if (fd >= 0) close(fd);                         // after the TLS service is done with it
    if (ok && !raw->size) { ok = false; fail("GitHub sent nothing back", 0); }
    return ok;
}

// GET url, following GitHub's redirects. The body goes to out, without chunked transfer framing
static bool fetch(const char *url, const char *accept, Buf *out, size_t most, bool counts)
{
    char at[1024];
    snprintf(at, sizeof(at), "%s", url);
    for (int hop = 0; hop < 5; hop++) {
        Buf raw = { .most = most + 65536 };
        bool ok = fetch_once(at, accept, &raw, counts);
        const char *end = ok ? strstr((const char *)raw.data, "\r\n\r\n") : NULL;
        int status = 0;
        if (end) sscanf((const char *)raw.data, "HTTP/%*s %d", &status);
        if (!end || !status) { if (ok) fail("GitHub's answer could not be read", 0); free(raw.data); return false; }
        const char *body = end + 4;
        if (status >= 300 && status < 400) {
            const char *to = header((const char *)raw.data, end, "Location");
            size_t n = to ? strcspn(to, "\r\n") : 0;
            if (!n || n >= sizeof(at)) { fail("Bad redirect", 0); free(raw.data); return false; }
            memcpy(at, to, n);
            at[n] = 0;
            free(raw.data);
            continue;
        }
        if (status != 200) {
            char why[48];
            snprintf(why, sizeof(why), status == 403 ? "GitHub is busy, try later (403)" : status == 404 ? "No release found (404)" : "GitHub answered %d", status);
            fail(why, 0);
            free(raw.data);
            return false;
        }
        const char *te = header((const char *)raw.data, end, "Transfer-Encoding");
        size_t left = raw.size - (size_t)(body - (const char *)raw.data);
        out->most = most;
        if (te && !strncasecmp(te, "chunked", 7)) {
            const char *p = body, *stop = body + left;
            while (ok && p < stop) {
                char *after;
                unsigned long n = strtoul(p, &after, 16);
                const char *line = strstr(after, "\r\n");
                if (!line || !n) break;
                p = line + 2;
                if ((size_t)(stop - p) < n) { ok = false; break; }
                ok = grow(out, p, n);
                p += n + 2;
            }
        } else ok = grow(out, body, left);
        free(raw.data);
        if (!ok || !out->size) { fail("GitHub's answer was cut short", 0); return false; }
        return true;
    }
    fail("Too many redirects", 0);
    return false;
}

// ---- what is new ----

static bool newer(const char *have, const char *seen)       // "0.1.0" against "v0.1.1"
{
    int a[3] = { 0 }, b[3] = { 0 };
    sscanf(have, "%d.%d.%d", &a[0], &a[1], &a[2]);
    if (*seen == 'v' || *seen == 'V') seen++;
    if (sscanf(seen, "%d.%d.%d", &b[0], &b[1], &b[2]) < 2) return false;
    for (int i = 0; i < 3; i++) if (a[i] != b[i]) return b[i] > a[i];
    return false;
}

static bool json_string(const char *from, const char *key, char *out, size_t size)
{
    char k[64];
    snprintf(k, sizeof(k), "\"%s\"", key);
    const char *p = strstr(from, k);
    if (!p) return false;
    p = strchr(p + strlen(k), '"');
    if (!p) return false;
    const char *e = strchr(++p, '"');
    if (!e || (size_t)(e - p) >= size) return false;
    memcpy(out, p, (size_t)(e - p));
    out[e - p] = 0;
    return true;
}

static void check(void)
{
    Buf json = { 0 };
    if (!fetch("https://api.github.com/repos/" REPO "/releases/latest", "application/vnd.github+json", &json, 1 << 20, false)) {
        free(json.data);
        s_state = GU_UPDATE_FAILED;
        return;
    }
    char tag[24] = "";
    bool found = false;
    json_string((const char *)json.data, "tag_name", tag, sizeof(tag));
    for (const char *p = (const char *)json.data; !found && (p = strstr(p, "\"browser_download_url\"")); p++) {
        char url[512];
        if (!json_string(p, "browser_download_url", url, sizeof(url))) break;
        size_t n = strlen(url), w = strlen("/" FILE_NAME);
        if (n > w && !strcasecmp(url + n - w, "/" FILE_NAME)) { snprintf(s_url, sizeof(s_url), "%s", url); found = true; }
    }
    free(json.data);
    if (!*tag) { fail("GitHub's answer had no version", 0); s_state = GU_UPDATE_FAILED; return; }
    snprintf(s_version, sizeof(s_version), "%s", tag[0] == 'v' || tag[0] == 'V' ? tag + 1 : tag);
    s_state = found && newer(GU_VERSION, tag) ? GU_UPDATE_NEWER : GU_UPDATE_LATEST;
}

static void own_path(char *out, size_t size)       // where this .nro was started from
{
    const char *a = __system_argc > 0 && __system_argv ? __system_argv[0] : NULL;
    size_t n = a ? strlen(a) : 0;
    if (a && n > 4 && !strncmp(a, "sdmc:/", 6) && !strcasecmp(a + n - 4, ".nro")) snprintf(out, size, "%s", a);
    else snprintf(out, size, "sdmc:/switch/" FILE_NAME);
}

static void download(void)
{
    Buf nro = { 0 };
    bool ok = fetch(s_url, "application/octet-stream", &nro, 64u << 20, true);
    if (ok && (nro.size < 0x20 || memcmp(nro.data + 0x10, "NRO0", 4))) { ok = false; fail("The download is not a Switch program", 0); }
    char path[512], part[520];
    own_path(path, sizeof(path));
    snprintf(part, sizeof(part), "%s.part", path);
    if (ok) {
        FILE *f = fopen(part, "wb");
        ok = f && fwrite(nro.data, 1, nro.size, f) == nro.size;
        if (f && fclose(f)) ok = false;
        if (!ok) { remove(part); fail("Could not write to the SD card", 0); }
    }
    free(nro.data);
    if (ok) { remove(path); ok = !rename(part, path); if (!ok) fail("Could not replace the old file", 0); }    // the running program is in memory: its file can go
    s_state = ok ? GU_UPDATE_DONE : GU_UPDATE_FAILED;
}

static void run(void *arg)
{
    (void)arg;
    if (s_wantDownload) { s_wantDownload = false; download(); }
    else check();
}

static bool network(void)                           // on the internet, and the sockets and TLS service ready
{
    NifmInternetConnectionType type;
    NifmInternetConnectionStatus status = NifmInternetConnectionStatus_ConnectingUnknown1;
    u32 strength = 0;
    bool online = false;
    if (R_SUCCEEDED(nifmInitialize(NifmServiceType_User))) {
        online = R_SUCCEEDED(nifmGetInternetConnectionStatus(&type, &strength, &status)) && status == NifmInternetConnectionStatus_Connected;
        nifmExit();
    }
    if (!online) return false;
    if (!s_net) s_net = R_SUCCEEDED(socketInitializeDefault());
    Result rc = 0;
    if (s_net && !s_ssl) s_ssl = R_SUCCEEDED(rc = sslInitialize(3));
    if (!s_net) fail("Network sockets would not start", 0);
    else if (!s_ssl) fail("The Switch's TLS service would not start", rc);
    return s_net && s_ssl;
}

static void begin(void)                             // runs run() on its thread
{
    if (s_threadOn) { threadWaitForExit(&s_thread); threadClose(&s_thread); s_threadOn = false; }
    s_quit = false;
    if (R_FAILED(threadCreate(&s_thread, run, NULL, NULL, 0x20000, 0x2c, -2))) { fail("Could not start the check", 0); s_state = GU_UPDATE_FAILED; return; }
    s_threadOn = R_SUCCEEDED(threadStart(&s_thread));
    if (!s_threadOn) { threadClose(&s_thread); fail("Could not start the check", 0); s_state = GU_UPDATE_FAILED; }
}

void gu_update_check(void)
{
    if (s_state == GU_UPDATE_CHECKING || s_state == GU_UPDATE_LOADING) return;
    *s_error = 0;
    bool online = network();
    if (!online) { s_state = *s_error ? GU_UPDATE_FAILED : GU_UPDATE_OFFLINE; return; }
    s_state = GU_UPDATE_CHECKING;
    s_wantDownload = false;
    begin();
}

GuUpdateState gu_update_state(void) { return s_state; }
const char *gu_update_version(void) { return s_version; }
const char *gu_update_error(void) { return s_error; }
float gu_update_progress(void) { return s_total ? (float)s_got / (float)s_total : 0; }

void gu_update_download(void)
{
    if (s_state != GU_UPDATE_NEWER) return;
    s_state = GU_UPDATE_LOADING;
    s_wantDownload = true;
    begin();
}

void gu_update_stop(void)
{
    s_quit = true;
    if (s_threadOn) { threadWaitForExit(&s_thread); threadClose(&s_thread); s_threadOn = false; }
    if (s_ssl) { sslExit(); s_ssl = false; }
    if (s_net) { socketExit(); s_net = false; }
}
#endif
