# People and fighting

`source/gu_people.c` (what they do), `gu_fight.c` + `gu_fight_table.h` (the game's own table of 185 attacks, taken from default.xbe),
`gu_bank.c` (all animations of a level). Called by `gu_logic.c`.

## From the game
- Who is in a level, where, with which head and texture set ("Swappable parts", "Starting texture set": files ending in `_NN`).
- Health, blocking and aggression of each kind, their attacks, damage, reach, the frames that hit, combos and what follows what.
- Trane has 200 health. Noticing: 400 units within 120 degrees, friends within 600 join in, two attack at once.
- Orders: ICharacterGoto, patrols, guard points, IPointNPCTagger, animation sequences, backup managers, spawners, passers-by.
- People are away until something calls them, unless "Ghosted?" is 0.
- Triggers for noticing, being hit, low health and dying. "Invulnerable" people cannot be beaten.

- "Block NPC?" and "Block player?": solids that only one of them feels.
- They stand exactly where the level has them, also half in a wall or on nothing, until they walk (`fixed`).

## Guesses
- Who attacks on sight: AGRO_ONSIGHT, Disposition Enemy or Hostile, AI Controllers, or a kind that always does (guards, squads,
  dogs, bosses). The others only when hit or when a friend fights.
- Finding the way (`gu_path.c`): straight if that works, else a search over squares of 20 units, 14 of them a frame, one person at a time.
  If there is no way (he would have to climb) he is put at his place: at once if Trane is more than 600 away, else after a while.
- When they strike and how long they wait. Health coming back, 8 a second after a pause.

## Weapons (`source/gu_gear.c`)
- IThrownObject and IMeleeWeapon, 237 of them, with the game's own numbers from `gameinfo\weaponproperties.pin`: bats, pipes and boards (swing, three in a row), lids
  (also fly and stun), batteries, buckets, bottles and bricks (thrown), crates and televisions (carried in both arms, thrown), bolt cutters, golden cans (the paint lasts 25 % longer each).
- They break after so many hits. Trane drops what he holds when he is knocked down.
- Others use them, too: what "Starting Inventory Items" gives them, or (a guess) a weapon lying within 220 units. They block with it, and drop it when they are beaten.
- Bolt cutters open locked doors. Only in levels that have some; elsewhere such doors open as before. From a later checkpoint he counts as having them.
- Guesses: how near he has to be (52), how a thrown thing follows its man, which animation goes with which kind.

## Grabbing (`source/gu_grab.h`)
- A and X together, as on the Xbox. The animations come in pairs (`gb_grabf_` who grabs, `gr_grabf_` who is held), made for one place: both turned the same way, 46 units apart
  when the hands close and 56 after that.
- First they wrestle: tapping X and Y and shaking the stick wins. Then X punches, Y knees, B throws (the one thrown knocks others down). From the third blow on: elbow and power knee.
- Others grab Trane too, and he gets loose the same way. Dogs and bosses do not take part.
- From behind someone who has not noticed him, the same buttons knock him out with the spray can (`PaintCanKO_Attempt`, `tr_pistolwhip`).
- ZL sneaks as long as nobody is after him, and only blocks when someone is.
- Guesses: how much it hurts, how strong they are, how often they try it (14 % of their attacks from close by).
- The animations for grabbing are not in the files of Hood 1, Subway 2, Layup 2 and Battle 1, those for knocking out not in Hood 1's: there it cannot be done.

## Not done
Rats. Some damages of special moves are guesses (marked * in `source/gu_special.h`).
Hits, blocks and broken weapons send up the game's own sparks and splinters (`impact_hit01`/`02`, `block_impact`, `destruction_2x4`).

## Checking
`GEAR=1`: picks up, swings and throws every weapon: 237 of 237 picked up, 127 of 169 hit someone in the check, 209 of 209 thrown ones came to rest.
`host/logic_check.c` fights everyone in every level, 40 s each: 114 of 306 won by someone who only hits. It was 146 before they had weapons and could hold him. `WHO=1` says who was not beaten, `WHERE=1` where everyone is,
`TRACE=<name>` shows one fight. `ARMED=1`: who brings or finds a weapon. `GRAB=1`: all kinds of grabbing (`TRAIL=<which>`). `CLIMBS=1`: whether they get up and down every pipe and ladder. `PLACES=1 WHO=1` lists who is not where the level has him, and who cannot get where he should go (15 of 398).
`STORY="<thing>@<seconds> *<thing to set off>@<seconds>"` puts Trane at things, one after the other.
