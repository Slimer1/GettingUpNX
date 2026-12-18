# Getting Up: Switch sound layer (third piece of the port)

A Switch version of the game's Xbox sound code (`ESound\XBoxSound.cpp`, `gensound.cpp`), rebuilt from
`default.xbe`, and a test app that plays the real effects, dialogue and music.

## Formats

- **Effects, `sfx\*.wxb`:** WAV files holding Xbox ADPCM (format 0x69), mono, 22,050 Hz (three are 44,100).
- **Dialogue, `dialogue\all_dialogue*.rpx`:** a 32-byte header (version 1, line count), then 44 bytes per
  line sorted by name: 32-byte name, offset, size, time stamp. Each line is the same kind of WAV.
- **Xbox ADPCM block:** 36 bytes for 64 samples: one full sample, a step index, then 63 four-bit codes
  (the 64th is unused). After 63 codes the step index matches the next block's header on every block of
  all 554 effects and all five dialogue files, which is how the decoder was checked.
- **Music, `music\*.wma`:** 251 stereo tracks at 44,100 Hz, 8 hours in all: WMA 2 at 128 kbit/s, every file made and
  packed the same way. `gu_wma.c` decodes them as they play. The code tables in `wma_tables.inc` are the game's own,
  taken from `default.xbe`. A track is its stated length rounded up to 2048 samples, as Windows ends them.

## Rules copied from the Xbox code

| Xbox | Rule |
|---|---|
| 0x213890 | Volume to decibels: 20 log10, silent below 1% |
| 0x213c20, 0x214390 | 3D volume falls in a straight line from min to max distance, then is cubed |
| 0x2139e0 | Master, effects, voice and music sliders |
| 0x213390, 0x214680 | 24 sounds at once; music may replace the lowest-priority one |
| 0x214710 | At most 3 copies of a sound: the farthest fades out over 0.2 s for a closer one |
| 0x214be0 | Fades |
| 0x213e40 | 3D sounds stop once out of range, unless told to keep going |
| 0x215710 | Dialogue loads in 64 KB pieces while the game runs |
| 0x215d80-0x216140 | Music is streamed, and loops by going back to the start of the file |
| 0x362b10, 0x363eb0 | Music that follows the action: a random choice for each mood, with a lead-in before fights |

## What is different from the Xbox

- The Xbox audio chip decoded and mixed. Here `gu_sound_mix` does it: cubic resampling to 48 kHz stereo.
- Volume changes are spread over 5 ms so they don't click.
- Left/right is a constant-power pan. The Xbox used surround or headphone positioning.
- Music is read about 6 seconds ahead by the mixer, so it plays on while a level loads. The Xbox kept 1.1 s.
- A fight's lead-in runs straight into its loop. The Xbox started the loop on the next frame.
- A fade out starts from the current volume. The Xbox jumped to full first.

## Not done yet

- Choosing the mood. `gu_dynamic_music_update` is told what is happening; the game code that works it out
  (who is nearby, health, opponents beaten) is not ported, nor are each level's own track lists.
- Ambience and story music taking turns with each other (the music types at 0x17e780).
- Room echo. The Xbox got it from its audio chip using `dsstdfx.bin`.
- Deciding when a wall blocks a sound. That test belongs to the game's world code; the volume drop itself
  is here (`occlusion`).

## Running the test on the Switch

1. Copy `GettingUpSoundTest.nro` to `sd:/switch/`. It uses the game files already in `sd:/switch/GettingUp/`.
   For music, also copy the game's `music` folder to `sd:/switch/GettingUp/music/` (450 MB).
   The converted `music_nx` folder is no longer used.
2. Open it from the Homebrew Menu. It first checks all 554 effects, then shows the list.

| Button | |
|---|---|
| D-pad | Move (left and right jump a page) |
| A / X | Play once / loop |
| Y | Loop it circling around you; push the left stick up to send it farther away |
| L / R | Hold for slower / faster |
| ZR / ZL | Music that follows the action: next mood / off |
| − | Switch between effects, dialogue and music |
| B / + | Stop everything / exit |

## Building

In devkitPro's MSYS2: `make`. It uses `gu_file.c` from `../gu_file_nx`, so keep the two folders side by side.

PC tests, from a Visual Studio x64 command prompt in this folder:

```
cl /std:c11 /O2 /D_CRT_SECURE_NO_WARNINGS /D_CRT_NONSTDC_NO_WARNINGS /I..\gu_file_nx\source host\host_test.c source\gu_sound.c source\gu_adpcm.c source\gu_wma.c ..\gu_file_nx\source\gu_file.c
host_test.exe "C:\path\to\your\game"
```

`host\music_test.c` is built the same way, with `source\gu_dynamic_music.c` added. The music decoder is
checked against Windows' own, track by track (a third argument damages the data first):

```
cl /std:c11 /O2 /D_CRT_SECURE_NO_WARNINGS host\wma_check.c source\gu_wma.c source\gu_adpcm.c
wma_check.exe "C:\path\to\your\game\music"
```

## Files

- `source/gu_sound.h`, `source/gu_sound.c`: the sound layer and mixer
- `source/gu_dynamic_music.h`, `source/gu_dynamic_music.c`: music that follows the action
- `source/gu_adpcm.h`, `source/gu_adpcm.c`: the Xbox ADPCM decoder
- `source/gu_wma.h`, `source/gu_wma.c`, `source/wma_tables.inc`: the music decoder
- `source/gu_audio_out.c`: Switch audio output
- `source/main.c`, `source/sfx_list.inc`, `source/music_list.inc`: Switch test app
- `host/host_test.c`: PC test of the mixer. `host/adpcm_check.c`: checks the decoder on every sound.
  `host/music_test.c`: checks streaming. `host/wma_check.c`: compares the music
  decoder with Windows'. `host/music_convert.c`: the old converter, now only its Windows side is used, for that check
