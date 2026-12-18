# Levels

`gu_level.c` reads all 47 playable levels, `gu_world.c` draws them. The menu's own pak (`res_m_rhapsody_shell`) has no level
this can read. What moves and what can be used is in `TRIGGERS.md`. People are in `PEOPLE.md`; particles in `source/gu_particles.h`.

## The segment paks (_segNN)
From 0x800: records of 0x30 bytes {name[32], kind (0 texture, 4 model), next position, size, hash}, each followed by its data.
The 8 streamed levels keep only stubs of their models in the main pak; the real ones are here, found by file name.

## Sections and brushes
A level has two lists of shapes. Sections are the ground. Brushes (doors, moving walls, see-through barriers) are stored around
0,0,0 and drawn only where an object with that `__handle` puts them. "Invisible", "Ghosted?" and "__disableSceneRender" hide one.

## Sky
`ISectorSkybox` names a section far from the level, holding a small scene of the sky. It is drawn first, as if the camera stood
at that object, then the depth is cleared. Its objects are painted in order of "Skybox Render Priority" (2 = backdrop, up to
22), not by distance: some levels hold a night sky and a sunset at once. "u/v scrolling speed" is in the data, but IStatic's
code only tests it for zero, so nothing scrolls here.

## How the game colours a surface (decoded from default.xbe, `host/notes/psh.js`, `vsh.js`)
v = clamp(baked colour + ambient). t0, t1, t2 = the surface's textures, k = strength of t1.
- 0, 1, 2, 9, 13, 14, 15, 20: `t0*v`
- 3, 12, 16: `t0*v + t1 * t0.a*v.a*k` (t1 looked up by the normal as the camera sees it)
- 4: `mix(t0, t1, t1.a) * v` (t1 uses the second uv); 5: the same with `t1.a*k`, t1 looked up by normal
- 6, 7: `t0*v*t1`, t1 = light map; 10: `mix(t0, t1, t1.a) * v * t2`, t2 = light map (third uv)
- 11: `t0 * mix(v, 1, t0.a)`; 17: `t0*v*alpha + t1*t1.a*k`
- Fog: `mix(fog colour, colour, max(1 - amount, 1 - (distance - from) / (to - from)))`
- Batch flag 0x20 = seen from both sides; all others are hidden from behind (render state 0x93, FUN_001ff050).
  In hood_1 a stencil ("HE KNEW") looks mirrored from the start room: that is its back, seen through the hall wall.

## Objects
Scale multiplies on top of the matrix. "Ghosted?" = not there at the start (234 of 235 broken versions have it).
No `Transform` = standing at 0,0,0 (assumed). Skip the baked light if its colour count differs from the mesh (2 objects).

The scripts in `host/notes` are the explorations; `slp.js` and `ent.js` walk a whole level.
"Mesh Default Alpha" = how solid it is (two cloud layers).

## What is solid
Convex shapes, each the space behind 4 to 23 planes. `gu_collide.c` holds them, 31,214 in the 47 levels.
- In the .slp: one tree per brush (in the brush's own space, placed by the object with that `__handle`), a list of small world
  pieces, then the main tree of the world. A tree is: shapes, nodes, planes, and lists about surfaces that are skipped.
- A shape's data: u8 faces, corners, edges, planes; corners x 12 bytes; edges x 2; faces x 8; then one u16 per plane, its
  number in the tree's planes. Use those planes: the stored corners leave out the sides that nobody can see.
- Node: i16 kind (0 cut, 1 solid, 2 empty), then plane and two steps, or the shape. Not used here: a plain search is fast enough.
- Not solid: `Ghosted?`, `Collideable?` = "No Collision", `Block player?` = 0. Invisible brushes are solid.
  `One-way Collision Mode?` lets you through in one direction (its sign comes from reading the code, not from playing).
- Models are not solid themselves, unless `Auto generate bound?` (a box around them) or a `.xbl_gin` file beside the model
  (boxes: middle, size, rotation). Most furniture is covered by world shapes instead.
- 44 shapes are refused: those looked at enclose nothing, their planes miss each other by a unit or two.
- What is drawn is often 1 in front of the solid wall, and some roads 4 above the solid ground. The game's data is like that.

People are upright cylinders. The game's numbers: height 78, radius 16, gravity 384, step 18, steepest slope normal y 0.71.
My own, as they were not found: jump 300 (59 units up; 315, 65 up, while running), crouched height 48. Walking and running come from the animations: 80 and 173.
Two levels (bulletproof_0, blind_justice_0) have no ground at their start: they look like cutscenes. The viewer flies there.

## Climbing (`gu_player.c`)
- A shape's face has a plane number and a surface number; the surface says what can be done there: 0x0002 hang, 0x0100 step up,
  0x1000 vault, 0x0800 no hanging down. The plane number counts in the whole tree, not in the shape's own list.
- Ledges are the top edges of faces that allow hanging, joined where they meet.
- Poles, ladders, girders and pipes are level objects with a top, a direction and a height.
- Trane's 31 animations are copied out of the level's pak. Speeds were measured from them: creep 116, along a ledge 49.
  He hangs 128 below the ledge.
- Hanging from a pipe or ledge, up or A pulls him onto it if there is room to stand; A there jumps straight up to the next one. Where there is none above, and on
  ladders, poles and upright pipes, the first A makes him look over his shoulder and the second one leaps away. Jumping at a pipe catches it.
- My own numbers: jump, leap 300 ahead and 150 up, slide 130, reach (a ledge 62 to 134 above the feet), and everything about the camera.
- Going along (`ledge_open`) needs less room than grabbing (`ledge_free`). He gets past brackets and branching pipes, and over gaps of up to 26
  (`passable`, `next_ledge`). `HANG=1` in `host/logic_check.c` goes along every ledge both ways and says where he stops.
- `ledge_free` looks at his head and shoulders only: hanging legs can go through things.
- In random play he is now and then up to 1 unit inside a wall after letting go (4 moments in 47 levels).

The start of a level is followed from `IPointSpawnPlayer` through its cutscene to the last `ITeleportTarget`.
Hood 1: a heap blocks the corridor. The way on is the pipe at 193, 1492, then left along the pipe above the heap.
Other ways are opened by triggers: see `TRIGGERS.md`.

## Pictures on walls
Most graffiti lies exactly on its wall. Everything see-through is drawn 1/1500 of its distance nearer, with a depth bias too.
Without it graffiti is striped or gone in Eden.

## Not done
Wall hugging, fences, beams, real shadows, the solid shapes of people and thrown things, "Render as backdrop?" (43 objects on the blimp), "Light intensity"
(12 objects), distance fades, and "Draw order in group" for anything but the sky.
3 objects have no model in the game's files (`graffshell01_m02`, `lightclouds01_m07` twice).
