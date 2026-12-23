# Holdout

A first-person wave shooter for Android: hold a ruined market town against soldiers coming in from four roads.

- **Guns:** carbine, AKM, pump shotgun, bolt-action sniper and pistol, each with its own sights, recoil, reload and sound.
- **Enemies:** riflemen who use cover and throw grenades, rushers from wave 2 and armoured heavies from wave 4.
- **Between waves:** the armoury sells guns, ammo, upgrades, armour, stims and mortar strikes. Ten kills in a row also earn a strike.
- **Settings:** three graphics levels, sensitivity, aim assist, automatic fire, three difficulties.

Everything is made in this folder: guns are modelled in code, soldiers and textures are baked by the scripts in `tools/`, and
sound is synthesised at start-up. The only third-party code is [three.js](https://threejs.org) (MIT), in `www/vendor`.

## Build

Needs JDK 17+, Gradle 8.9+ and the Android SDK (platform 35).

    ANDROID_HOME=/path/to/sdk gradle assembleRelease

The APK lands in `app/build/outputs/apk/release/`. It is signed with the shared key in `app/sideload.keystore`, which is fine for
side-loading; use a private key for a store release. Needs Android 8.0+ with an up-to-date Android System WebView.

To play in a desktop browser, serve `app/src/main/assets/www` with any static web server.

## Controls

| | Touch | Keyboard and mouse | Gamepad |
|---|---|---|---|
| Move, sprint | left stick, push far up to sprint | WASD, Shift | left stick, press to sprint |
| Look | drag on the right | mouse | right stick |
| Fire, aim | buttons (drag them to look too) | left, right button | RT, LT |
| Reload, switch | buttons | R, Q or 1 to 5 | X, Y |
| Jump, crouch | buttons | Space, C | A, B |
| Grenade, melee, mortars | buttons | G, V, E | RB, right stick press, LB |
| Armoury, next wave | buttons at the top between waves | B, Enter | Back, D-pad up |

## Code

`www/js`: `main.js` match and player, `enemy.js` AI, `world.js` map, collision and pathfinding, `guns.js` gun models, `view.js` first-person
animation, `models.js` soldier rig, `fx.js` particles, `post.js` image effects, `audio.js` sound, `input.js` controls.

Re-bake the art with `python3 tools/bake_textures.py app/src/main/assets/www/tex` (numpy, scipy, Pillow) and
`node tools/bake_models.mjs app/src/main/assets/www/model`.
