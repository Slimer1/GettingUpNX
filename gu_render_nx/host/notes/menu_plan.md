# Main menu + films: where it stands (2026-12-16)

`GettingUpMenu.nro` is written. Checked on the PC (every reachable screen, also with /fsanitize=address) and in Eden
(start-up films, start screen, lobby, iPod, New Game + intro, main menu, movies menu, a long film with subtitles).
Needs on the card in /switch/GettingUp: pak, interfc, gameinfo, movies, sfx, music.

Facts worth keeping:
- Film sound track 0 is English (0x1fa2d0). Film names per screen change: `transition_film` in menu.c.
- Some menu pictures are only in the loose `interfc` folder, not in the shell pak (magazine stand, versus, concept art).
- A text's rotation turns the other way from a picture's. AnimatingTrane is additive unless it is the "Master" one.
- The lobby's two resting positions (68 and -70) were measured from the films before and after it.
- Two black desktop screenshots of Eden in a row: try an older .nro first. PrintWindow gave black for everything once;
  reading the frame back from the GPU to the card showed that the program was fine.

Saves: `gu_saves.h`.
Not done: cheat codes, black book pages beyond the first two, credits, concept art
viewer, beat down arenas, unlocks list, mission summary, changing the controller layout, vibration setting (kept only
until the program closes, like all options). The four controller layout names are all drawn dim.
In-level cutscenes (ICutscene) are separate and not part of this.
Guesses: exact flicker and blink times, iPod list slant, the question when leaving (the Xbox game had no way to quit).

Scripts here: `menu_screen_parser.js` (exact .xbl_xml reader), `menu_screen_tree.js` (needs it as ./scr.js and the
shell pak unpacked in ./shell), `menu_classes.js`.
