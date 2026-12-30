# Fair Copy

A first-person house you draw as you walk through it. Open a door, pick one of three rooms, and it inks itself in around you. Seven rooms across, seven deep, with a second floor over the middle, 137 rooms to find, and somewhere on the roof there's a great brass pen that needs starting.

It's a browser game with no build step. three.js is included in `vendor/`.

    npm start        # then open http://localhost:8080
    npm test         # rules, room fitting, and a full playthrough in a real browser

## How it plays

- Every doorway costs a step. Stairs are free, and beds and food give a few back. At zero the day ends and the plan fades.
- Each room can be drawn once a day unless its card says otherwise. Rooms with windows or ways out only fit along the outside walls. The west and east gardens don't join, so each needs a room that opens on its own side.
- The second floor covers the middle five by five squares. Four different rooms have a staircase up to it, and they only turn up under it.
- Only six rooms have a way out to the grounds. The front door is always open, but the gardens either side take some getting to.
- Three rooms that only fit a corner of the house have a stair up into its turret.
- Twenty of the rooms are gardens and yards with no roof, each laid out differently.
- Twelve rooms go on further than they should. Some want the right tool and some only want working out, and once one's open it's bigger every time you draw it, for good.
- Twenty-three one-of-a-kind things to find and carry for the day (I shows what you've got). Where they turn up is mostly luck.
- Ink buys better rooms, keys open locked doors, coins work in shops, blotters redeal a door, and punch cards buy permanent improvements at terminals.
- Anything you can read has a magenta ribbon, seal or tab on it. Nothing else does.
- Saves live in the browser. The menu can copy a save out as a code.

## Where things are

| File | What's in it |
| --- | --- |
| `src/data.js` | Rooms, papers, shops, improvements and **every puzzle answer** (spoilers) |
| `src/rules.js` | The game without graphics |
| `src/rooms.js`, `src/furniture.js` | What the rooms and the furniture look like |
| `src/stairs.js` | The four staircases and their landings |
| `src/outside.js` | The outside of the house, the grounds, and how the ground rolls |
| `src/world.js` | Which parts are visible, doors, collisions |
| `src/gfx.js` | Ink-and-wash shaders and the draw-in effect |
| `src/player.js`, `src/ui.js`, `src/audio.js`, `src/main.js` | Controls, screens, sound, and what ties them together |

To add a room, add a line to the room list in `data.js` and name furniture from `furniture.js`. `node test/rooms.mjs` says if anything doesn't fit or can't be reached. `node test/views.mjs <folder> sheet 0 25` takes pictures of the first 25 rooms.
