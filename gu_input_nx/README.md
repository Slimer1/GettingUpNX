# Getting Up: Switch input layer (first piece of the port)

A libnx version of the game's Xbox controller code (`EInput\Xbox\i_xinput.cpp`), rebuilt from
`default.xbe`, plus a test app that shows what the game engine would receive.

## What was reverse engineered

- **Poll (Xbox 0x2164e0):** reads `XInputGetState` into a 0x30-byte record: 6 axis bytes (centre 0x7f)
  then 16 button bytes. Sticks use a **radial deadzone of 0.4** (13107.2), are rescaled and clamped to
  ±1, then stored as `(v+1)*127`. **The right stick is negated.** Analog buttons ≤ 30 read as 0. On the
  D-pad, Up wins over Down and Left wins over Right.
- **Control update (0x216990):** axes become `byte/254*2-1`, buttons `byte/255`, and each keeps
  "frames active / frames inactive" counters (12 bytes per control).
- **Device handling (0x216e00 / 0x216f40):** up to 4 pads, `XGetDevices` / `XGetDeviceChanges` masks,
  connect/disconnect callback.
- **Rumble (0x216c10):** `XInputSetState` with left/right motor speeds.

The Switch version keeps all of that and swaps the Xbox calls for libnx (`padGetStickPos`,
`padGetButtons`, `hidSendVibrationValues`).

## Button mapping (by position, as on the Xbox pad)

| Xbox | Switch |
|---|---|
| A (bottom) / B (right) / X (left) / Y (top) | B / A / Y / X |
| Black / White | L / R |
| Left / Right trigger | ZL / ZR (digital on Switch, so 0 or full) |
| Start / Back | + / − |
| Stick clicks, D-pad | same |

## Build (on your PC)

1. Open **devkitPro → MSYS2** from the Start menu. If `make` complains about libnx, install it with
   `pacman -S switch-dev`.
2. Run:
   ```
   cd gu_input_nx
   mv Makefile.txt Makefile
   make
   ```
3. Copy `GettingUpInputTest.nro` to `sd:/switch/` and open it from the Homebrew Menu.

## Using the test app

Each connected player shows LX/LY/RX/RY as the engine sees them and every held button with how many
frames it's been held. Hold **ZL** / **ZR** for left/right rumble. Hold **+ and −** together to exit.

Things to check: sticks read ±1.00 at full tilt and 0.00 inside the deadzone, the right stick reads
inverted (that's what the Xbox code does), and the counters count up while held.

## Files

- `source/gu_input.h`, `source/gu_input.c`: the drop-in input layer for the port
- `source/main.c`: test app
- `Makefile.txt`: standard libnx build (rename to `Makefile`; it couldn't be saved under that name remotely)
