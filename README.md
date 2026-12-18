# Getting Up for Nintendo Switch — version 0.1.4

An unofficial, fan-made engine that runs **Marc Ecko's Getting Up: Contents Under Pressure** (Xbox, 2006) as Switch homebrew.
It was written from scratch to read the game's own files. **No part of the game is included here.** No models, textures,
films, music, sounds, text or code from the game are in this repository: you need your own copy of the Xbox game, and the
port reads everything it needs from it, including a few decoder tables it reads out of your `default.xbe`.

This is an early version. The menus, films, music and the first levels can be played; expect bugs and unfinished parts.

## What you need

- A Switch that can run homebrew (Atmosphère with the Homebrew Menu), or the Eden / Ryujinx emulator
- A microSD card with about 6 GB free
- **Your own copy** of the Xbox game, with its files copied off the disc (the folder with `default.xbe` in it)

## Installing on a Switch

1. Download from the [Releases](../../releases) page:
   - `GettingUp.nro`: the game as a fresh copy starts, with levels and films unlocked as you play.
   - `GettingUpTest.nro` (optional): every level and film open from the start, and a "Next level" line in the pause list.
2. Copy them to the SD card in `sdmc:/switch/`.
3. Copy the files of your Xbox game into `sdmc:/switch/GettingUp/`, so that it looks like this:

   ```
   sdmc:/switch/GettingUp/
       default.xbe
       default_xbox.cfg  (and the other .cfg files)
       cinematics/
       dialogue/
       gameinfo/
       interfc/
       movies/
       music/
       pak/
       sfx/
       textures/
   ```

   `sdmc:/GettingUp/` works too. Keep the folder and file names exactly as they are on the disc.
4. Open the Homebrew Menu (hold **R** while starting a game, or open the Album) and start **Getting Up**.
   Starting from a game title gives it more memory than the Album does.

### The start-up screen

Before the game starts, the port shows a screen of its own:

- **Updates:** when the Switch is online, it asks GitHub for a newer release and says what it found: up to date, a newer version, offline, or why the check failed. **Download version X** saves the new file over the old one; it runs from the next start. **Check for updates now** asks again.
- **Settings:** check for updates at start, skip the intro films, screen effects (glow and heat haze), show the frame rate, subtitles, vibration, camera inversion and the three volumes. They are kept in `_user/settings.txt` with the game's own options.
- **A** or **+** on **Start the game** goes on to the game.

If the game files are not found, the port says so on screen. If films or music stay silent or blank, check that
`default.xbe` is in the folder: the film and music decoders need it.

## Installing on Eden or Ryujinx

Put the game files in the emulator's SD card folder under `switch/GettingUp/` as above, then open `GettingUp.nro` from
the emulator's *File → Load File*.

## Controls

The buttons sit where they were on the Xbox controller: the triggers are ZL and ZR, and the Xbox's white and black buttons are L and R.

| Button | In a level |
|---|---|
| Left stick / right stick | Walk / look |
| A | Jump, climb |
| B | Use, take, push, let go; roll while running |
| X / Y | Punch / kick. With a weapon: hit; hold Y to throw |
| A + X | Grab someone, or knock them out from behind |
| ZL | Sneak, duck, block |
| ZR (hold) | Graffiti: X paints, the D-pad picks the design and colour |
| L | Intuition (hold: look through Trane's eyes) |
| R (hold) | Inventory |
| + | Pause list |

## Building it yourself

You need [devkitPro](https://devkitpro.org/wiki/Getting_Started) with the `switch-dev` group and `deko3d`.

```sh
cd gu_render_nx
make
```

This builds `GettingUp.nro`, `GettingUpTest.nro` (every level and film open from the start, for testing) and a few viewers (textures, models, levels) next to the Makefile. To give the program a home
menu icon, put your own 256×256 `icon.jpg` beside the Makefile before building.

| Folder | What is in it |
|---|---|
| `gu_render_nx/` | The engine and the game: graphics, levels, people, fights, graffiti, menus, films. See its own README |
| `gu_file_nx/` | Reading the game's files and paks from the SD card |
| `gu_sound_nx/` | Sound effects, music and spoken lines |
| `gu_input_nx/` | The controller |

## Legal

This project is not made by, endorsed by or connected with Atari, Ecko Unltd., The Collective or Nintendo. All names of
the game belong to their owners. Please don't share the game's files: buy the game.
