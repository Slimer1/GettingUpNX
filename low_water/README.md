# Low Water

A first-person house-drafting mystery that runs in the browser. Separate from the Switch port in the rest of this repository.

Run it with any static server (`npm start`, then open http://localhost:8080). There is no build step.

## How it's laid out

- `src/data.js`: every room, letter, clue and solution. **Story and balance changes start here.** Spoilers throughout.
- `src/rules.js`: grid, dealing, tide, puzzles, saving. No graphics, so it runs in node.
- `src/rooms.js`: what each room looks like and what can be touched in it.
- `src/gfx.js`: the pen-and-wash renderer. `src/world.js`: doors, passages, visibility. `src/player.js`, `src/ui.js`, `src/audio.js`, `src/main.js`.
- `vendor/`: three.js 0.170 (MIT).

To add a room: one `R(...)` line in `data.js` and one function of the same name in `rooms.js`.

## Tests

`npm test` checks the rules, plays 3,000 days with a simple bot to report the odds, then plays the real page from the first door to both endings (needs Playwright).
