#include <string.h>
#include <stdio.h>
#ifdef _MSC_VER
#define strcasecmp _stricmp
#define strncasecmp _strnicmp
#else
#include <strings.h>
#endif
#include "gu_pak.h"

static uint32_t u32(const uint8_t *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }

static uint32_t name_hash(const char *name)
{
    const char *from = strrchr(name, '\\'), *to;
    from = from ? from + 1 : name;
    to = strrchr(from, '.');
    if (!to) to = from + strlen(from);
    uint32_t h = 2166136261u;
    for (int i = 0; from < to && i < 31; from++, i++) {     // segments cut names at 31 letters
        char c = *from;
        h = (h ^ (uint8_t)(c >= 'A' && c <= 'Z' ? c + 32 : c)) * 16777619u;
    }
    return h;
}

bool gu_pak_next(const void *pak, size_t size, size_t *at, GuPakRecord *r)
{
    const uint8_t *b = pak;
    for (size_t i = *at; i + 48 <= size; i++) {     // records touch each other, except between sections
        const uint8_t *p = b + i;
        if (p[0] != 1 || u32(p) != 1 || u32(p + 4) != i) continue;
        uint32_t total = u32(p + 8), data = u32(p + 12), name = u32(p + 20);
        if (!name || name >= sizeof(r->name) || data > size || total > size - i || total < 48 + name + data) continue;
        memcpy(r->name, p + 24, name);
        r->name[name] = 0;
        r->data = p + 48 + name;
        r->size = data;
        r->animation = false;
        r->segment = false;
        r->hash = name_hash(r->name);
        // Animations are kept together in a block named in the pak's header (place, size). Their records give a place in it.
        const uint8_t *extra = p + 24 + name;
        if (!data && (u32(extra + 8) == 10 || u32(extra + 8) == 0x12) && size >= 0x1c) {
            uint32_t block = u32(b + 0x14), blockSize = u32(b + 0x18), from = u32(extra + 16), length = u32(extra + 20);
            if (block <= size && blockSize <= size - block && from <= blockSize && length <= blockSize - from) {
                r->data = b + block + from;
                r->size = length;
                r->animation = true;
            }
        }
        *at = i + total;
        return true;
    }
    *at = size;
    return false;
}

void gu_pak_texture_path(const char *model, const char *texture, char *out, size_t outSize)
{
    char dir[200];
    snprintf(dir, sizeof(dir), "%s", model);
    char *cut = strrchr(dir, '\\');
    if (cut) *cut = 0; else dir[0] = 0;
    while (!strncmp(texture, "..\\", 3)) {
        texture += 3;
        cut = strrchr(dir, '\\');
        if (cut) *cut = 0; else dir[0] = 0;
    }
    snprintf(out, outSize, "%s%s%s.stx", dir, dir[0] ? "\\" : "", texture);
}

bool gu_pak_segment_next(const void *pak, size_t size, size_t *at, GuPakRecord *r)
{
    const uint8_t *b = pak;
    if (size < 0x800) return false;
    size_t end = u32(b + 4), i = *at ? *at : 0x800;
    if (end > size || i >= end || end - i < 48) return false;
    uint32_t length = u32(b + i + 40);
    if (length < 48 || length > end - i) return false;
    memset(r, 0, sizeof(*r));
    memcpy(r->name, b + i, 32);
    r->data = b + i + 48;
    r->size = length - 48;                  // up to 2047 bytes of padding included
    r->segment = true;
    r->hash = name_hash(r->name);
    *at = i + length;
    return true;
}

const GuPakRecord *gu_pak_find(const GuPakRecord *records, int count, const char *name)
{
    static const uint8_t model[4] = { 0xa1, 0x03, 0xc2, 0xf8 };
    uint32_t h = name_hash(name);
    size_t l = strlen(name);
    bool mesh = l > 4 && !strcasecmp(name + l - 4, ".msh");
    const char *file = strrchr(name, '\\');
    file = file ? file + 1 : name;
    const GuPakRecord *found = NULL;
    for (int i = 0; i < count; i++) {
        const GuPakRecord *r = &records[i];
        if (r->hash != h || r->size < 4 || r->animation || (mesh != !memcmp(r->data, model, 4))) continue;
        if (!r->segment && !strcasecmp(r->name, name)) return r;
        size_t n = strlen(r->name);
        if (!found && r->segment && !strncasecmp(r->name, file, n) && (file[n] == '.' || n == 31)) found = r;
    }
    return found;
}
