// pak\res_*.pak: every record is a 24-byte header (1, its own offset, total size, data size, 0, name length),
// the file name, 24 more bytes, then the data.
// pak\res_*_segNN.pak: from 0x800, records of a 48-byte header (name without folder, kind, where the next one starts, size)
// and the data, up to the place given at offset 4 of the file. After that come level pieces: see gu_level.h.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef struct {
    char           name[200];       // as the game writes it, e.g. meshes\chars\trane\trane_act1.msh
    const uint8_t *data;            // inside the pak's memory
    size_t         size;            // 0 when only the name is stored
    bool           animation;       // .bnm and most .cin: data points into the pak's animation block
    bool           segment;         // from a _segNN pak: the name is only the file's, without folder or .msh/.stx
    uint32_t       hash;            // of the name without folder and ending, for gu_pak_find
} GuPakRecord;

// Walks a pak held in memory. Start with *at = 0; false when there are no more.
bool gu_pak_next(const void *pak, size_t size, size_t *at, GuPakRecord *r);
bool gu_pak_segment_next(const void *pak, size_t size, size_t *at, GuPakRecord *r);     // the same for _segNN paks

// The record of a model or texture, by its whole name. Big levels keep only a stub of it in the main pak and the real
// one in a segment, so give the records of all the level's paks together. NULL if there is none.
const GuPakRecord *gu_pak_find(const GuPakRecord *records, int count, const char *name);

// Works out which file a model's texture name means: "..\..\Shared\Can" in meshes\props\x.msh is meshes\shared\can.stx.
void gu_pak_texture_path(const char *model, const char *texture, char *out, size_t outSize);
