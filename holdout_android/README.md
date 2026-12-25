# Holdout

A first-person open-world RPG shooter for Android, with the original wave defence mode still in the menu.

- **Look:** hand-inked cartoon. Light falls in flat steps, shade is hatched with pen strokes, everything has a dark outline, and the
  textures are painted.
- **The country:** 10 by 10 miles, with about 600 settlements joined by roads, hundreds of smaller places between them, and the
  hand-built valley in the middle. It loads around you as you go. Day turns to night over 24 real minutes.
- **Settlements:** roughly 260 are friendly, with traders, healers and bounties. The rest belong to raiders, the Company or the hollow.
  Clear one, raise your flag there, bring people in and build it up through five sizes. Settlers pay a little every day.
- **Pick-up truck:** parked by the gate of the first settlement. It follows you when you fast travel from beside it.
- **Loot:** hundreds of loose items to pick up, plus containers, bodies, locked boxes and doors, notes and skill books. Weight matters.
- **Weapons:** nine kinds of gun from nine makers, 81 separate models in all, with levels, five qualities, legendary effects and workbench mods. Calder Arms
  builds realistic guns. Brannigan's run on brass and steam, the Brood's are alive, Lumen's are white shells with lit elemental cells,
  and the rest are striped, patched together from scrap, candy pink, pixel camouflaged or far too wide.
- **Ammunition:** six kinds, pistol, SMG, assault rifle, sniper, shotgun and launcher. Older saves are converted when loaded.
- **Characters:** eleven sculpts with moving eyes, brows and mouths. They shift their weight, gesture, reload, throw, react to where they
  are hit and fall over physically. Enemies carry the gun you can take off them.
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
| Reload, switch | buttons | R, Q or 1 to 9 | X, Y |
| Jump, crouch or sneak | buttons | Space, C | A, B |
| Grenade, melee | buttons | G, V | RB, right stick press |
| Use, take, talk (mortars in wave mode) | tap the prompt | E | LB |
| Heal, focus, light | buttons at the top | H, Z, F | D-pad down, left, up |
| Drive the truck | left stick, buttons for brake and lights | WASD, Space, F, E to get out | left stick, A, D-pad up, LB |
| Bag, perks, quests, map (armoury in wave mode) | button at the top | Tab or B | Back |

The menus need touch, a mouse or a keyboard.

## Code

`www/js`: `main.js` match and player, `enemy.js` AI, `world.js` map, collision and pathfinding, `guns.js` the gun builder and Calder's guns,
`arsenal.js`, `steam.js`, `alien.js`, `neon.js` and `launchers.js` the other makers' guns, `kit2.js` their extra parts, `props.js` pickups, `toon.js` flat light, hatching and the signal for the ink lines, `view.js` first-person
animation, `models.js` soldier rig, `fx.js` particles, `post.js` ink lines and image effects, `audio.js` sound, `input.js` controls.
Open world: `atlas.js` the map plan, `wild.js` streamed terrain and the valley, `towns.js` generated settlements, `realm.js` owning settlements,
the map and travel, `car.js` the truck, `makers.js` gun makers, `sky.js` day and night, `items.js` item, weapon, perk and recipe tables, `quests.js` quests,
notes and dialogue, `rpg.js` the role-playing systems and their screens.

Re-bake the art with `python3 tools/bake_toon.py app/src/main/assets/www/tex` (numpy, scipy, Pillow) and
`node tools/bake_models.mjs app/src/main/assets/www/model` (needs `npm install meshoptimizer`, or `MESHOPT` pointing at its `meshopt_simplifier.js`).
