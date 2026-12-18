# Getting Up renderer for Switch (started)

Four programs, all drawing with the Switch's GPU through deko3d:

- `GettingUpTextureViewer.nro` shows every texture in the game
- `GettingUpModelViewer.nro` shows every model in the level paks, with its textures and animations
- `GettingUpLevelViewer.nro` plays Trane in third person in every level: run, jump, hang, climb. Also through his eyes, or flying
- `GettingUp.nro` is the front end: start-up films, start screen, lobby, main menu, options, story films, iPod. It starts the levels, with their cutscenes: see `CUTSCENES.md`

| File | What it does |
|---|---|
| `source/gu_texture.c` | Reads `.stx` textures, loose or inside `pak\*.pak` (portable) |
| `source/gu_font.c` | Reads the game's bitmap font layouts (portable) |
| `source/gu_gpu.c`, `shaders/` | GPU start-up, texture upload, blending, depth, one basic shader |
| `source/gu_pak.c` | Walks the records of a `pak\res_*.pak` (portable) |
| `source/gu_mesh.c` | Reads `.msh` models (portable) |
| `source/gu_anim.c` | Reads `.bnm` animations and poses a skeleton (portable) |
| `source/gu_model.c` | A model with its textures on the GPU, and how each surface kind is drawn |
| `source/gu_level.c` | Reads a level (`.slp`): shapes, light, objects, sky, fog, player start (portable) |
| `source/gu_collide.c` | What is solid, and a person walking: gravity, walls, steps, jumping, crouching (portable) |
| `source/gu_player.c` | Trane: on foot, jumping, ledges, pipes and ladders, and the animation for each (portable) |
| `source/gu_scene.c` | Scenes a level plays itself, with its own cameras (portable) |
| `source/gu_gear.c` | Weapons and other things to pick up, swing and throw (portable) |
| `source/gu_world.c` | A whole level on the GPU: which parts are in view, drawing order, sky, light |
| `source/gu_cutscene.c` | Reads a cutscene: camera, who moves how, what happens when (portable) |
| `source/gu_bink.c` | Decodes the Bink films, picture and sound (portable) |
| `menu/menu.c` | The menu program: what each screen does, sounds, going from screen to screen |
| `menu/gu_saves.c` | Saved games (portable) |
| `menu/black_book.c` | The black book: lists of designs, legends, credits |
| `menu/menu_draw.c`, `gu_screen.c`, `gu_strings.c` | Menu pictures, fonts and colours; the `.xbl_xml` screens; the game's texts and film subtitles |
| `menu/play.c` | A level as the menu starts it: loading picture, cutscenes, Trane, the list that + opens |
| `menu/level_sound.c` | What is heard in a level: effects, ambience, music, spoken lines and their texts |
| `source/gu_logic.c`, `gu_logic_load.c` | Triggers, doors, trains, things to use and push: see `TRIGGERS.md` |
| `menu/gu_talk.c` | What is said when in a cutscene (portable) |
| `menu/level_voices.c` | Shouts and taunts of people in a level, from `dialogue\` (portable) |
| `source/gu_special.h` | The bosses' and other people's special moves |
| `source/gu_haze.c` | Heat haze: copies the picture and draws it back through a wobbling grid around fires, flares and heat-haze surfaces, or over the whole screen (portable) |
| `source/gu_screenfx.c` | Screen effects from the levels' `_sfx` lists: fog, heat haze, grain, blur, radial blur, bloom, trails and fades, set at the start, by triggers and when Trane goes down (portable) |
| `source/gu_weather.c` | Weather from the `_sfx` lists: rain with splashes, sheets and its sound, snow, and smoke or mist drifting with a changing wind; dry under roofs (portable) |
| `source/gu_particles.c` | Particle effects: the game's `.pgp` groups, `.ptm` templates and `tablemods.cmf` curves, made, moved and drawn as the game does (portable) |
| `source/gu_people.c`, `gu_path.c`, `gu_fight.c`, `gu_bank.c` | People, how they find their way, fighting, animations: see `PEOPLE.md` |
| `source/gu_seen.c` | What is drawn of a level's walls, as a list to search (portable) |
| `source/gu_graffiti.c`, `gu_freeform.c` | Painting in marked places, tagging anywhere: see `GRAFFITI.md` |
| `menu/gu_stages.c` | Reads the list of levels (portable) |
| `menu/gu_film.c` | Plays a film: decodes on its own thread, the picture follows the sound |
| `apps/texture_viewer.c`, `model_viewer.c`, `level_viewer.c` | The programs; `viewer.c` is what they share, `follow.c` the camera behind Trane |
| `host/texture_check.c` | PC: decodes every texture, or saves a sheet of them |
| `host/mesh_check.c` | PC: loads every model in every pak and checks the numbers, also with damaged copies |
| `host/level_check.c` | PC: reads every level and checks that all parts fit together, also with damaged copies |
| `host/collide_check.c` | PC: walks at random through every level, looking for falls out of it and people stuck in walls |
| `host/player_check.c` | PC: plays Trane at random in every level, looking for falls out of it, walls he gets into, and what he can climb |
| `host/anim_check.c` | PC: reads every animation and poses every skeleton that fits it |
| `host/menu_main.c` | PC: runs the real menu with the software GPU, saves pictures and a .wav. GU_START=screen name or GU_STAGE=level begins there |
| `host/cutscene_check.c` | PC: loads every cutscene, also damaged copies, and saves pictures of one |
| `host/logic_check.c` | PC: sets off everything in every level, rides trains, takes pictures of one thing |
| `host/menu_check.c`, `bink_check.c` | PC: check the screen reader and the film decoder |
| `host/eden_test.ps1` | PC: runs an .nro in a copy of the Eden emulator, presses keys, saves pictures |
| `host/viewer_main.c`, `soft_gpu.c`, `shim/` | PC: runs the real viewer code with a software GPU and saves its screens |

Buttons in a level, as on the Xbox with white and black on L and R and the triggers on ZL and ZR (`apps/follow.c`): left stick walk, right stick look, A jump and climb,
B use, take, push, let go (running: roll), X punch, Y kick, ZL sneak, duck and block, hold ZR for graffiti (X paints, D-pad chooses design and colour), L intuition (held: through his eyes),
hold R for the inventory (left, right), + the list. A weapon: X and Y hit, hold Y to throw. A and X together: grab someone, or knock him out from behind. The list has a line for A, B, X and Y by place instead of by letter.
In `GettingUpLevelViewer.nro` L and R change the level instead.

What is set in the options and chosen in the black book is kept in `_user\settings.txt`, in the game's folder on the card.

Saved games are in `_user\saves.txt`, up to 8 (`menu/gu_saves.h`). They are written at the start of a level and at each checkpoint (Options: autosave), and from the list that + opens.
A saved game is a level and a checkpoint: health, weapons and what was painted are not in it. Playing an earlier level again does not set it back.

Build with `make` (spaces in the path are fine). It uses `../gu_file_nx`, and the menu also `../gu_sound_nx`.
GPU errors are written to `sdmc:/switch/gu_render.log` (debug deko3d, `-ldeko3dd`; use `-ldeko3d` for release).

## STX format (version 4, little-endian)

| Offset | Meaning |
|---|---|
| 0x00 | `STX\0`, then u32 version 4 |
| 0x08 | Type: 0 = 32-bit BGRA in Xbox swizzled order, 3 = DXT1, 4 = DXT5 (1, 2, 5 exist in the code, never in the data) |
| 0x0C, 0x10 | Width, height (powers of two) |
| 0x14, 0x18 | Size of the original picture |
| 0x28 | Number of mip levels |
| 0x34 | Bytes after the header; 0x38 = offset of the pixels within them (128) |
| 0x40 | Name, 32 characters |
| 0x104 | 128-byte `BIR` block, then the levels, largest first, no padding between them |

All 2,373 loose files and 21,568 textures in paks fit this.

## Models (.msh, versions 0x90016 to 0xA0048)

`gu_mesh.c` follows the game's own reader (EMClasses.cpp) and must use every byte of a record. All 5,144 in the paks
pass: 1.8 million triangles. Another 1,199 records named `.msh` hold only placement notes, not a model.

- A file has objects (pieces of breakable things), each with parts and a skeleton. A part has batches: one surface each.
- The vertex description lists which elements are there: 0 position, 1 normal (3 bytes), 2 colour, 3 texture position,
  4 second texture position, 6 bone weights, 7 bones (3 x the place in the triangle group's own bone list).
  The offsets that follow are looked up by those numbers, not in listed order.
- Coordinates are left-handed: y up, z into the screen.
- A batch's texture numbers count from 1. Names are relative to the model's folder in the pak.
- Surface kinds, from what uses them: 0 solid, 1 see-through, 2 additive, 3 and 16 reflection, 11 glow, 12 and 17 shine,
  13 unlit, 14 unlit see-through, 15 unlit additive, 19 and 20 heat haze. Batch flag 0x1000 = cut-out (leaves, fences).

## Animations (.bnm)

`gu_anim.c` follows CBoneAnim.cpp and CIBone.cpp. All 36,635 in the paks read cleanly (1,567 different ones).

- The .bnm record in a pak holds only a place and size (last 8 of its 24 extra bytes). The data is in one block,
  whose place and size are at 0x14 and 0x18 of the pak.
- 60 frames a second. One track per moving bone. Bones are line numbers in gameinfo\bonename.txt, counting from 0,
  repeated names included.
- A track has rotation keys and position keys, packed at 2 to 11 bytes each, with the frame number in the last 10 bits.
  Rotations are x, y, z within a range kept in the track; w is worked out and never negative. Positions are within a range
  kept in the header: one for the first two tracks, one for the rest.
- A rotation replaces the bone's own; a position is added to the bone's own. No keys = the bone's own.
- Track "origin" is the movement over the ground and "root" the height and lean. The viewer leaves out the ground movement.
- The matrix stored with a model's bone goes from the model to the bone.

## Not done
Blending animations, the smaller extra tracks some animations have (header 0x34 to 0x48), the ground-height curves, and the
.ban lists of which animations each character uses (the viewer goes by matching bone names). And
lamps that light moving things: the lamp in the model viewer is my own stand-in. Levels: see `LEVELS.md`, `TRIGGERS.md`, `PEOPLE.md` and `GRAFFITI.md`.
One texture, Floor_M11 on the blimp, is missing from the game's own files.
Textures may use up to 96 MB, taken 8 MB at a time, and are freed together, newest first.

Textures of 8 rows or fewer (compressed: 32 pixels or fewer high) are put in place by the CPU: `dkCmdBufCopyBufferToImage`
stores half of such a picture outside its memory. Seen in Eden by reading every texture back; not tried on a real Switch.
