# Fair Copy for Android

The whole of the browser game in `../fair_copy`, on Godot 4.4.1. The game's own code runs unchanged inside a JavaScript engine in the app, and Godot does everything you see, hear and touch.

- `js/` stands in for a web page: it listens to the game and passes on what there is to draw, say and play. `node tools/bundle.mjs` packs it with the game into `data/game.js`, in older JavaScript, which is all the phone's engine reads
- `js/props.js` puts proper models in place of the plain furniture. They come from free (CC0) packs, listed in `props/LICENSES.txt`; `props/list.txt` says which model is which, and `tools/props.py <packs>` turns them into `js/props.data.js`
- `js/art.js` is the pictures on the walls, drawn in pen and wash. `js/dom.js` gives every line in them (and in the plans) an unsteady hand, and `shaders/line.gdshader` and `ink.gdshader` do the same for the rooms
- `js/drawers.js` is the drawers that open, and what's in them
- `load.gd` is the loading page. The game builds in one go, so the page is redrawn from inside the building
- `native/` is the plugin that holds JavaScriptCore; `native/build.sh` says what it needs and puts the results in `addon/` (libraries aren't kept in git)
- `main.gd` builds the scene from what the game says, and does the light, sky, grass, sound, saving and touch
- `looks.gd` is where rooms get their character: wallpaper, floor, colour of light, what drifts in the air, and the sky for each day. `fx.gd` puts it up
- `ui.gd` and `paint.gd` are the menus and the drawn pictures; `shaders/` is the look
- `node tools/bake.mjs` writes the lawns and every sound effect (`data/`, `sound/`, not kept in git)
- Export: `godot --headless --path . --export-debug Android build/fair-copy.apk`, with the Android SDK, a JDK and a debug keystore set in Godot's editor settings. 64-bit phones only
- Checks: `godot --headless --path . -- --test=list.json` plays a list of steps; `test/drive.gd` says what they can be
