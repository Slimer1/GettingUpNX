#include <stdio.h>
#include <string.h>
#include "gu_file.h"
#include "gu_xbe.h"

static uint32_t u32(const uint8_t *p) { return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }

bool gu_xbe_read(uint32_t va, void *out, uint32_t size)
{
    FILE *f = gu_fopen("default.xbe", "rb");
    if (!f) return false;
    uint8_t head[0x180], sec[56];
    bool ok = fread(head, 1, sizeof(head), f) == sizeof(head) && !memcmp(head, "XBEH", 4);
    uint32_t base = ok ? u32(head + 0x104) : 0, count = ok ? u32(head + 0x11c) : 0, at = ok ? u32(head + 0x120) : 0;
    ok = ok && at >= base && count < 256;
    for (uint32_t i = 0; ok && i < count; i++) {                // each section: where it is loaded, and where in the file
        if (fseek(f, (long)(at - base + i * 56), SEEK_SET) || fread(sec, 1, 56, f) != 56) { ok = false; break; }
        uint32_t addr = u32(sec + 4), raw = u32(sec + 12), rawSize = u32(sec + 16);
        if (va < addr || va - addr + (uint64_t)size > rawSize) continue;
        ok = !fseek(f, (long)(raw + (va - addr)), SEEK_SET) && fread(out, 1, size, f) == size;
        fclose(f);
        return ok;
    }
    fclose(f);
    return false;
}
