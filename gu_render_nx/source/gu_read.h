// Reading the game's packed files: used by gu_mesh.c and gu_level.c.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>
#include "gu_mesh.h"

// Reads forwards and never past the end: after a bad read everything returns 0 and ok is false.
typedef struct { const uint8_t *p, *end; bool ok; } In;

static inline const uint8_t *raw(In *in, size_t n)
{
    static const uint8_t none[256];
    if (n > (size_t)(in->end - in->p)) { in->ok = false; in->p = in->end; return n <= sizeof(none) ? none : NULL; }
    const uint8_t *r = in->p;
    in->p += n;
    return r;
}
static inline uint32_t u16(In *in) { const uint8_t *p = raw(in, 2); return p[0] | p[1] << 8; }
static inline uint32_t u32(In *in) { const uint8_t *p = raw(in, 4); return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }
static inline bool flag(In *in) { uint32_t v = u32(in); if (v > 1) in->ok = false; return v != 0; }
static inline void floats(In *in, float *f, int n) { memcpy(f, raw(in, (size_t)n * 4), (size_t)n * 4); }
static inline void name32(In *in, char *out) { memcpy(out, raw(in, 32), 32); out[32] = 0; }
// Lists start with the room they had and how many there are.
static inline uint32_t list(In *in, size_t smallest)
{
    u32(in);
    uint32_t n = u32(in);
    if (!in->ok || (smallest && n > (size_t)(in->end - in->p) / smallest)) { in->ok = false; return 0; }
    return n;
}
static inline void skip_string(In *in) { raw(in, u32(in)); if (!in->p) in->ok = false; }

// Room for n more of something. Space is doubled, so that adding many small pieces stays quick.
static inline size_t room(size_t n) { size_t r = 16; while (r < n) r *= 2; return r; }
static inline void *grow(In *in, void *list, int have, uint32_t more, size_t each)
{
    size_t all = (size_t)have + more + 1;
    if (!list || room((size_t)have + 1) != room(all)) {
        void *p = realloc(list, room(all) * each);
        if (!p) { in->ok = false; return list; }
        list = p;
    }
    memset((uint8_t *)list + (size_t)have * each, 0, ((size_t)more + 1) * each);
    return list;
}

// One part of a model, added to m. Levels are made of these too.
void gu_mesh_read_part(In *in, GuMesh *m, uint32_t version, int object);

// The properties of a level's objects: a name, then a size that counts itself and that much data
typedef struct { const char *s; uint32_t n; } Text;     // inside the data, no 0 at the end
static inline Text text(In *in)
{
    Text t;
    t.n = u32(in);
    t.s = (const char *)raw(in, t.n);
    if (!t.s) t.n = 0;
    return t;
}
static inline bool is(Text t, const char *s) { return t.n == strlen(s) && !memcmp(t.s, s, t.n); }
static inline In inside(In *in)
{
    uint32_t n = u32(in);
    if (n < 4 || n - 4 > (size_t)(in->end - in->p)) { in->ok = false; n = 4; }
    In v = { in->p, in->p + (n - 4), in->ok };
    in->p = v.end;
    return v;
}
static inline bool number(In v) { return v.end - v.p == 4; }
static inline bool yes(In v) { return number(v) && u32(&v) != 0; }
static inline float real(In v) { float f = 0; if (number(v)) memcpy(&f, v.p, 4); return f; }
