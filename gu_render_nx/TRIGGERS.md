# Triggers, doors, trains and other things that move

`source/gu_logic_load.c` reads what every object of a level does, `source/gu_logic.c` plays it, `menu/play.c` and
`menu/level_sound.c` show and sound it. `apps/level_viewer.c` runs it too, without films, sounds and texts.

## How it works
- Every object is a "thing". One sets off others through lists of ids ("Objects", "Pass-through triggers", "Trigger When ...").
- "Trigger Flags": 1 toggles, 2 once, 4 deaf to untrigger, 0x20 goes off when the level starts.
- "Unit" is the name of an editor prefab, not a group to trigger.
- "Cinematics" holds the ways a thing can move: u32 size, 1, n, n, then sequences of keys. Type 1001 = place, 1002 = degrees,
  1009 = always 0, 20001 = ids to trigger at that time. Places are joined by a smooth curve; how fast a point is passed depends
  on the time to both neighbours. Turning +a about y turns the heading by -a (checked against trains in bends).
- Moving brush, "Trigger Action" bits: 1 reset time, 2 reset direction, 4 start, 8 stop, 16 toggle, 32 turn round, 64 toggle
  looping, 128 / 256 play once forwards / backwards. Default 7, untrigger 8.
- Trains: the attached cars run ahead of the master, each by its number * "Car Seperation" seconds. Car bodies keep the place
  they have at the start: "ParentRelativeMtx" is wrong for trains that were turned round in the editor.
- `IMapIndexer` = on to the next level.

## Guesses, where the data does not say
- A model without a path of its own rides on the unseen moving block its middle is in (gates, lifts, falling floors).
- Swinging doors (13): hinge at the lower end for a positive turn, at the upper end for a negative one.
- He keeps the speed of a train while he jumps, and tunnel walls do not stop him on one.
- Reach of the use button, push by the side he stands at, 5 s until health comes back.

## People and graffiti
See `PEOPLE.md` and `GRAFFITI.md`. An order to someone who is not there counts as done after a moment, so that the level goes on.

Still taken as done: locks open as if he had the bolt cutters, and "Require Objectives To Be Completed?" counts as yes. A grate, gate or
place to use that nothing in the level can bring is there from the start (`free_the_way`).

## Things he moves
- A grate comes off from either side when he faces it within 58 units. It then leans beside the hole and is no longer solid.
- Solids nobody sees that belong to something that is pushed go with it.
- Vents are 48 high, so he is 44 when he crawls.

## Not done
Scripts, balance and wind on train roofs, thrown things.
Effects (`IParticleSynthEffect`) burn from the start unless ghosted; a trigger lights them, an untrigger puts them out.
Mesh effects (`.mtm`: traffic-light glows, signal lamps, the intuition marks, the stars of a finished piece) are drawn as their small models, coloured, scaled, turned and scrolled by the same curves; placed ones repeat their lifetime, bursts show it once. Fire and flare templates with the heat-haze flag, and heat-haze surfaces, bend the picture around them (`source/gu_haze.c`).
`IXMLSpecialFXTrigger` things set screen effects by name (`source/gu_screenfx.h`); rain, snow, weather fog and depth blur are left out.

## Checking
`PUSH=1` pushes and opens every gate, dumpster and grate and goes through. `SPAWNS=1` starts from every checkpoint, with `LOADED=1` as a saved game does.
`host/logic_check.c`: `<game> all` visits everything in all levels. `<game> <pak> ride <spot> <seconds>` stands still and tells where he
is taken. `<game> <pak> <prefix> <id> <distance> <turn> <height> <seconds>...` sets one thing off and takes pictures.
