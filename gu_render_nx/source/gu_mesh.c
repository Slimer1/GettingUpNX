#include <stdlib.h>
#include <string.h>
#include "gu_read.h"
#include "gu_texture.h"

#define MAGIC 0xf8c203a1u

static void add_triangle(GuMesh *m, uint32_t a, uint32_t b, uint32_t c)
{
    if (a == b || b == c || a == c) return;         // strips are joined with empty triangles
    m->indices[m->indexCount++] = a;
    m->indices[m->indexCount++] = b;
    m->indices[m->indexCount++] = c;
}

// 10 is an unused block
enum { HAS_POS = 0, HAS_NORMAL = 1, HAS_COLOR = 2, HAS_UV = 3, HAS_UV2 = 4, HAS_UV3 = 5, HAS_WEIGHTS = 6, HAS_BONES = 7, HAS_ELEMENTS = 11 };

static void read_batch(In *in, GuMesh *m, uint32_t version)
{
    GuMeshBatch *b = &m->batches[m->batchCount++];
    b->part = m->partCount - 1;
    b->flags = u32(in);
    raw(in, 4 + 4 + 4 + 1);                         // colour, two numbers, one more flag byte
    b->kind = (int)u32(in);                         // a row of the part's surface table for now
    for (int i = 0; i < 4; i++) {
        float strength = raw(in, 1)[0] / 255.0f;
        raw(in, 8);
        int t = (int)u32(in);                       // counted from 1
        if (i < 3) { b->strength[i] = strength; b->texture[i] = t - 1; }
    }
    b->firstIndex = m->indexCount;
    if (!flag(in)) return;

    const uint8_t *f = raw(in, 35);                 // which elements, their types, and where each number of element starts
    int at[HAS_ELEMENTS], elements = f[33], stride = f[34];
    for (int i = 0; i < HAS_ELEMENTS; i++) at[i] = -1;
    for (int i = 0; i < elements && i < HAS_ELEMENTS; i++)
        if (f[i] < HAS_ELEMENTS && f[22 + f[i]] != 255) at[f[i]] = f[22 + f[i]];
    uint32_t count = u32(in), first = m->vertexCount;
    if (!in->ok || at[HAS_POS] < 0 || !stride || count > (size_t)(in->end - in->p) / (size_t)stride) { in->ok = false; return; }
    static const uint8_t size[HAS_ELEMENTS] = { 12, 4, 4, 8, 8, 8, 4, 4, 0, 0, 0 };
    int skin = at[HAS_WEIGHTS] >= 0 && at[HAS_BONES] >= 0 ? at[HAS_WEIGHTS] : -1;
    for (int i = 0; i < HAS_ELEMENTS; i++) if (at[i] >= 0 && at[i] + size[i] > stride) { in->ok = false; return; }

    const uint8_t *v = raw(in, (size_t)count * (size_t)stride);
    m->vertices = grow(in, m->vertices, (int)first, count, sizeof(GuMeshVertex));
    if (!in->ok) return;
    for (uint32_t i = 0; i < count; i++, v += stride) {
        GuMeshVertex *o = &m->vertices[first + i];
        memcpy(o->pos, v + at[HAS_POS], 12);
        if (at[HAS_NORMAL] >= 0) memcpy(o->normal, v + at[HAS_NORMAL], 3);
        if (at[HAS_UV] >= 0) memcpy(o->uv, v + at[HAS_UV], 8);
        if (at[HAS_UV2] >= 0) memcpy(o->uv2, v + at[HAS_UV2], 8);
        if (at[HAS_UV3] >= 0) memcpy(o->uv3, v + at[HAS_UV3], 8);
        if (at[HAS_COLOR] >= 0) memcpy(o->color, v + at[HAS_COLOR], 4);
        else memset(o->color, 255, 4);
        if (skin >= 0) {
            memcpy(o->weight, v + skin, 4);
            memcpy(o->bone, v + at[HAS_BONES], 4);
        }
    }
    m->vertexCount += count;

    uint32_t groups = list(in, 32);
    for (uint32_t g = 0; g < groups && in->ok; g++) {
        uint32_t bones = list(in, 2);               // the bones this group uses
        const uint8_t *bone = raw(in, bones * 2u);
        uint32_t n = list(in, 2);
        const uint8_t *idx = raw(in, n * 2u);
        bool strip = flag(in);
        flag(in);
        u16(in);                                    // vertices used
        uint32_t triangles = version >= 0x9001c ? u16(in) : 0;
        u32(in);
        if (!in->ok) return;
        m->indices = grow(in, m->indices, (int)m->indexCount, n * 3, sizeof(uint32_t));
        if (!in->ok) return;
        uint32_t before = m->indexCount;
        #define AT(i) (first + (idx[2 * (i)] | (uint32_t)idx[2 * (i) + 1] << 8))
        for (uint32_t i = 0; i < n; i++) if (AT(i) >= m->vertexCount) { in->ok = false; return; }
        if (strip) for (uint32_t i = 0; i + 2 < n; i++) add_triangle(m, AT(i), AT(i + 1 + (i & 1)), AT(i + 2 - (i & 1)));
        else       for (uint32_t i = 0; i + 2 < n; i += 3) add_triangle(m, AT(i), AT(i + 1), AT(i + 2));
        if (strip && triangles && m->indexCount - before != triangles * 3) in->ok = false;
        // Bones are stored as 3 x their place in the group's own list. normal[3] marks the ones done.
        if (skin >= 0) for (uint32_t i = 0; i < n; i++) {
            GuMeshVertex *o = &m->vertices[AT(i)];
            if (o->normal[3]) continue;
            o->normal[3] = 1;
            for (int k = 0; k < 4; k++) {
                uint32_t b3 = o->bone[k] / 3u;
                if (!o->weight[k]) o->bone[k] = 0;
                else if (b3 >= bones || bone[2 * b3 + 1]) { in->ok = false; return; }
                else o->bone[k] = bone[2 * b3];
            }
        }
        #undef AT
    }
    b->indexCount = m->indexCount - b->firstIndex;
}

// A list of names: where each one starts, then all the letters.
static uint32_t read_names(In *in, GuMesh *m, bool keep)
{
    raw(in, 8);
    uint32_t bytes = u32(in), n = list(in, 4);
    const uint8_t *at = raw(in, n * 4u), *text = raw(in, bytes);
    if (!in->ok || !keep) return n;
    m->textures = grow(in, m->textures, m->textureCount, n, 128);
    m->pictures = grow(in, m->pictures, m->textureCount, n, sizeof(*m->pictures));
    if (!in->ok) return 0;
    for (uint32_t i = 0; i < n; i++) {
        uint32_t o = at[4 * i] | at[4 * i + 1] << 8 | at[4 * i + 2] << 16 | (uint32_t)at[4 * i + 3] << 24;
        char *out = m->textures[m->textureCount++];
        for (int k = 0; k < 127 && o < bytes && text[o]; k++) out[k] = (char)text[o++];
    }
    return n;
}

void gu_mesh_read_part(In *in, GuMesh *m, uint32_t version, int object)
{
    GuMeshPart *p = &m->parts[m->partCount++];
    p->object = object;
    name32(in, p->name);
    raw(in, 16);                                    // middle and radius
    p->shadowOnly = flag(in);
    flag(in); flag(in); flag(in);
    u32(in); u32(in);
    flag(in); flag(in);
    if (list(in, 0)) in->ok = false;                // the artists' version of the mesh: never in the shipped files

    uint32_t batches = list(in, 77);
    int firstBatch = m->batchCount;
    m->batches = grow(in, m->batches, m->batchCount, batches, sizeof(GuMeshBatch));
    for (uint32_t i = 0; i < batches && in->ok; i++) read_batch(in, m, version);

    int firstTexture = m->textureCount;
    int textures = (int)read_names(in, m, true);
    read_names(in, m, false);                       // material names
    uint32_t pictures = list(in, 260);              // built-in pictures: light maps, only in levels. Numbered after the names
    m->textures = grow(in, m->textures, m->textureCount, pictures, 128);
    m->pictures = grow(in, m->pictures, m->textureCount, pictures, sizeof(*m->pictures));
    for (uint32_t i = 0; i < pictures && in->ok; i++) {
        GuTexture t;
        if (!gu_texture_parse(in->p, (size_t)(in->end - in->p), &t)) { in->ok = false; break; }
        m->pictures[m->textureCount++] = raw(in, t.recordSize);
        textures++;
    }
    uint32_t kinds = list(in, 56);                  // surface table: kind, number of textures, 12 numbers
    const uint8_t *kind = raw(in, kinds * 56u);
    if (!in->ok) return;
    for (int i = firstBatch; i < m->batchCount; i++) {
        GuMeshBatch *b = &m->batches[i];
        if ((uint32_t)b->kind >= kinds) { in->ok = false; return; }
        int count = kind[56 * b->kind + 4];
        b->kind = kind[56 * b->kind];
        for (int k = 0; k < 3; k++) {
            if (k >= count) { b->texture[k] = -1; continue; }       // unused ones can hold any number
            if (b->texture[k] >= textures) { in->ok = false; return; }
            b->texture[k] = b->texture[k] < 0 ? -1 : b->texture[k] + firstTexture;
        }
    }
    floats(in, p->min, 3);
    floats(in, p->max, 3);
    bool extra = flag(in);
    if (extra && version < 0xa0044) { raw(in, list(in, 8) * 8u); raw(in, 24); }
    if (version > 0xa0043) raw(in, list(in, 12) * 12u);
    flag(in); flag(in);
}

static void read_object(In *in, GuMesh *m, uint32_t version, int object)
{
    skip_string(in);
    flag(in);
    uint32_t parts = list(in, 100);
    m->parts = grow(in, m->parts, m->partCount, parts, sizeof(GuMeshPart));
    for (uint32_t i = 0; i < parts && in->ok; i++) gu_mesh_read_part(in, m, version, object);
    uint32_t bones = list(in, 82);
    if (object == 0) {
        m->bones = grow(in, m->bones, 0, bones, sizeof(GuMeshBone));
        if (in->ok) m->boneCount = (int)bones;
    }
    for (uint32_t i = 0; i < bones && in->ok; i++) {
        GuMeshBone b;
        name32(in, b.name);
        floats(in, b.matrix, 12);
        b.parent = (int)u16(in);
        if (b.parent == 0xffff) b.parent = -1;
        if (b.parent >= (int)bones) in->ok = false;
        if (object == 0) m->bones[i] = b;
    }
    raw(in, 96);                                    // where the object was in the artists' scene, and the reverse
    raw(in, list(in, 4) * 4u);
}

bool gu_mesh_is_model(const void *data, size_t size)
{
    In in = { data, (const uint8_t *)data + size, true };
    return size > 8 && u32(&in) == MAGIC;
}

GuMesh *gu_mesh_load(const void *data, size_t size)
{
    if (!gu_mesh_is_model(data, size)) return NULL;
    In in = { data, (const uint8_t *)data + size, true };
    GuMesh *m = calloc(1, sizeof(*m));
    if (!m) return NULL;
    u32(&in);
    m->version = u32(&in);
    if (m->version < 0x90016 || m->version > 0xa0048) in.ok = false;    // all that the game ships with
    for (uint32_t n = list(&in, 12); n && in.ok; n--) {     // object names, and the parts in each
        skip_string(&in);
        for (uint32_t k = list(&in, 4); k && in.ok; k--) skip_string(&in);
    }
    m->objectCount = (int)u32(&in);
    u32(&in);
    for (int i = 0; i < m->objectCount && in.ok; i++) read_object(&in, m, m->version, i);
    raw(&in, (size_t)m->partCount * 4);
    if (!in.ok || in.end - in.p >= 0x800) { gu_mesh_free(m); return NULL; }     // segments pad to 0x800

    bool any = false;
    for (int i = 0; i < m->batchCount; i++) {
        const GuMeshPart *p = &m->parts[m->batches[i].part];
        if (p->shadowOnly || !m->batches[i].indexCount) continue;
        for (int k = 0; k < 3; k++) {
            if (!any || p->min[k] < m->min[k]) m->min[k] = p->min[k];
            if (!any || p->max[k] > m->max[k]) m->max[k] = p->max[k];
        }
        any = true;
    }
    return m;
}

void gu_mesh_free(GuMesh *m)
{
    if (!m) return;
    free(m->parts); free(m->batches); free(m->bones); free(m->textures); free(m->pictures); free(m->vertices); free(m->indices);
    free(m);
}
