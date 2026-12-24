# Holdout

A first-person open-world RPG shooter for Android, with the original wave defence mode still in the menu.

- **The valley:** about 300 m across, with a ruined town, a settlement, a farm, a freight depot, a relay hill, a raider camp, a
  lake and a bunker. Day turns to night over 24 real minutes.
- **Loot:** hundreds of loose items to pick up, plus containers, bodies, locked boxes and doors, notes and skill books. Weight matters.
- **Weapons:** eight guns with quality levels, legendary effects and workbench mods such as suppressors and receivers.
- **Character:** levels, perks, armour, food and medicine, cooking, sneaking, lockpicking and a stamina-driven focus mode.
- **People and quests:** a main quest with two endings, side quests, repeatable bounties, a trader and a healer.
- **Danger:** a new game starts inside the settlement. Clearing a place is permanent and also keeps wandering packs away from it.
  Health returns slowly after six seconds without being hit.
- **Saving:** automatic every minute out of combat, on sleeping, on fast travel, from the pause menu and on leaving the app. One slot.
- **Wave defence:** hold the town square, buy guns and upgrades between waves.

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
| Reload, switch | buttons | R, Q or 1 to 8 | X, Y |
| Jump, crouch or sneak | buttons | Space, C | A, B |
| Grenade, melee | buttons | G, V | RB, right stick press |
| Use, take, talk (mortars in wave mode) | tap the prompt | E | LB |
| Heal, focus, light | buttons at the top | H, Z, F | D-pad down, left, up |
| Bag, perks, quests, map (armoury in wave mode) | button at the top | Tab or B | Back |

The menus need touch, a mouse or a keyboard.

## Code

`www/js`: `main.js` match and player, `enemy.js` AI, `world.js` map, collision and pathfinding, `guns.js` gun models, `view.js` first-person
animation, `models.js` soldier rig, `fx.js` particles, `post.js` image effects, `audio.js` sound, `input.js` controls.
Open world: `wild.js` terrain and places, `sky.js` day and night, `items.js` item, weapon, perk and recipe tables, `quests.js` quests,
notes and dialogue, `rpg.js` the role-playing systems and their screens.

Re-bake the art with `python3 tools/bake_textures.py app/src/main/assets/www/tex`, `python3 tools/bake_rpg.py app/src/main/assets/www/tex` (numpy, scipy, Pillow) and
`node tools/bake_models.mjs app/src/main/assets/www/model`.
