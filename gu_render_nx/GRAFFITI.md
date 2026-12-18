# Graffiti

`source/gu_graffiti.c`. Called by `gu_logic.c`, drawn by `gu_world.c` after the see-through surfaces.

## From the game (`gameinfo\tagareas.xml`, the levels' ITaggingArea)
- One square is 36 units. An area has a width, height and "Base Position"; areas lower than 3 squares begin one square up.
- Pictures: `textures\tag_art\<name>_f.stx` is the paint, `_u` the sketch. Those a level names itself are in its pak, the ones
  from Trane's book only in the `textures\tag_art` folder. Other crews' pieces are named in full.
- The can covers a radius of 17.5, fills 2 a second (1.5 for complex pieces), drips after 1.5 s on one spot. 85 % is done.
  Faster than 4.5 s a square counts as fast.
- Triggers for beginning, stopping, part done, done, big or small, fast or slow, clean or dripping. ITriggerObjective texts.
- `tr_graff_{crouch,stand,reach}_00..08`: three heights of 3 x 3 arm positions. Some levels only have `tr_grafflh_*`.

## Guesses
- The level leaves the piece to the player: one of those chosen in the black book if it fits and is of the right kind, else the largest that fits, of the newest
  Trane has by that mission.
- How fast the can moves, how long the pressure lasts (9 s), how far from the wall he stands. Fewer than 3 drips is clean.

## Tagging anywhere (`source/gu_freeform.c`)
Hold ZR within 80 units of a wall, on foot or hanging. The stick moves the tag, X puts it up, D-pad left/right another design, up/down another colour;
hold R and go left/right for another kind (marker, sticker, stencil, poster, spray can; what the level has). Red = no room. Near little room it gets smaller.
The collision also has walls that nobody can see (above Celia's railing): a tag needs something drawn under its middle and corners (`source/gu_seen.c`).
IFreeFormController challenges ("tag 5 of these") and IFreeFormSketch places count these. 62 of 64 challenges can be won in the check; the other
two (alamo_3) have no bounds in the game's files. Tagging while hanging was not tried by hand.

## The black book (`menu/black_book.c`, `source/gu_book.h`)
- Screens `blackbook_*.xbl_xml`. Four designs can be chosen of pieces, markers, spray cans, stencils, stickers and posters. They come first in a level; an empty place ("Newest")
  leaves it to the level as before. All designs can be chosen from the start, the game unlocks them one after another.
- 223 pieces, murals to wild styles, some in four sets of colours: `<name>_f`, `_f1` to `_f3` (sketches `_u1` to `_u3`). The list in the file says 100 and goes on.
- Legends: six living ones and 50 more on four pages, each with a picture and a text. Credits from `interfc\front_end\*_credits.txt`, 15 lines a page, 5 s each.

While he sprays, the game's `paintwide01-program` mist comes out of the can in its colour (its rate is set by the game, not the file).
In his hand: the can for spray and stencils, a marker pen for marker tags and etching (the film prop from Trane's Hood 3, read from that pak when a level has none),
the sticker or poster itself for those.

## Not done
Rollers, scores and reputation, the large pieces while hanging from something. `ITaggingArea_Roller_Guilty_Top` in blimp_1 and the letters on the tower in
bridge_2 had nothing to stand on in the check: they need the lift or platform there, not tried by hand.

## Checking
`host/logic_check.c` paints every area in every level. `FREE=1`: only tagging anywhere (120 of 156 marked places tagged).
