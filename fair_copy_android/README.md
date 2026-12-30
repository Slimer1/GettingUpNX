# Fair Copy for Android (preview)

Godot 4.4.1 version of the browser game in `../fair_copy`. So far it is a place to walk about in: eleven rooms on two floors, and the grounds.

- `tools/bake.mjs` takes the rooms out of the browser game and writes `data/` (not kept in git): `node tools/bake.mjs`
- `main.gd` builds the house from `data/`, lights it, and does the walking and touch controls
- `*.gdshader` hold the look: materials and wallpaper, pen lines, pictures, grass, sky
- Export: `godot --headless --path . --export-debug Android build/fair-copy.apk`, with the Android SDK, a JDK and a debug keystore set in Godot's editor settings
- Checks: `godot --headless --path . -- --shots=list.json`, where the list holds `walk`, `thumbs` or picture entries (see `take()` in `main.gd`)
