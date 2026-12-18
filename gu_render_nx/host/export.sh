#!/bin/sh
# export.sh <decomp folder> <repository folder>: copies the port's own code into the repository folder, without builds,
# test lists made from the game's files, or anything else that comes from the game. Run it before each release.
set -e
from="$1"; to="$2"
[ -d "$from/gu_render_nx" ] && [ -n "$to" ] || { echo "usage: export.sh <decomp folder> <repository folder>"; exit 1; }
mkdir -p "$to"
for d in gu_render_nx gu_file_nx gu_sound_nx gu_input_nx; do
    rm -rf "$to/$d"
    mkdir -p "$to/$d"
    (cd "$from/$d" && find . -type f \
        ! -path "./build/*" ! -name "*.elf" ! -name "*.nro" ! -name "*.nacp" ! -name "*.nso" ! -name "*.o" ! -name "*.d" \
        ! -name "*.map" ! -name "*.lst" ! -name "*.exe" ! -name "*.obj" ! -name "*.pdb" ! -name "*.ilk" \
        ! -name "icon.jpg" ! -name "manifest.inc" ! -name "music_list.inc" ! -name "sfx_list.inc" ! -name "eden_test.ps1" \
        -print) | while read -r f; do mkdir -p "$to/$d/$(dirname "$f")"; cp "$from/$d/$f" "$to/$d/$f"; done
done
echo "exported to $to"
