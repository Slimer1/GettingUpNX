# Cutscenes inside levels, and starting levels from the menu

`source/gu_cutscene.c` reads a cutscene, `gu_world.c` finds its people and props and draws them, `menu/play.c` plays it.

## Files
- `cinematics\<M##>\CIN_*.dlc`: camera, people and props. The level pak lists them as `.cin`, but for most it holds only the
  first lines, so **the `cinematics` folder must be on the card**. The level says so on screen if they are missing.
- `.xbl_xml` of the same name, in the pak: what happens at which frame (texts, pictures, hiding things, black screens).
- `music\CIN_*.wma`: music and effects, no voices. Often some seconds longer than the picture.
- `dialogue\m??_dialogue.ddb`, in the pak: which spoken line starts when (`menu/gu_talk.c`). Each line has the number of the next one;
  only the first has the name of the cutscene. `CIN_x_TWO` and `_TV` are other people talking in CIN_x. Time is 1000 + seconds.
  The lines themselves are in `dialogue\all_dialogue.rpx`, their texts in `gameinfo\strings\<same m??>_dialogue.str` (Tranes_Hood_3 uses m13,
  beef_1 m14, bulletproof_0 and 1 m15). 350 lines: all in order, none after the end of its sound. No lines: M01_AAA, M02_040, M04_030, M11_030.
- Fonts 15 and 16 (`font_opcredits_gb01`, `gl01`) are only in the paks of M00_CIV_Intro_1 and M01_HOO_Tranes_Hood_1.

## Facts
- 60 frames a second, one camera key every 2 frames. The number of actors is at 0x68.
- The camera's angle is horizontal. The original closes black bars to about 71 to 75 % of the height, so its picture is
  nearly 16:9: here it fills the screen, without bars.
- Screens in the level (`IMovieBillboard`: the side of the blimp, televisions) show a 64 x 64 film from `movies\English`, again and again, on the
  first surface of their "Linked Mesh". Those with trigger flag 0x20 run from the start, also behind the opening cutscene. One at a time.
- No camera keys (CIN_M01_CRE) = the game goes on and only the texts are shown.
- The picture follows the sound: 0.05 s behind what is mixed, which is when it is heard.
- Which cutscenes a level begins with comes from the links of `IPointSpawnPlayer`, as with the start place.
- M01_HOO_Tranes_Hood_4 begins in a window over nothing: the game walks Trane in (`ICharacterGoto`). Here he starts where that ends.

## Scenes in the level itself (`source/gu_scene.c`)
`ICutscene` with cameras and directors of its own: no file, it runs in the level and moves Trane. A or B skips it; what it would still have done happens at once.
What was shown once is not shown again after he dies, nor when a saved game goes on.

## Levels from the menu
`gameinfo\missionlist.txt` has the order, names, loading pictures and story films (`menu/gu_stages.c`).
Mission select, the magazine stand and New Game start levels. The list that + opens is the port's own, not the game's pause menu.

## Particles
`CinEvent_LoadFX` ties an effect to an actor: `IDS_FX_...` (`gameinfo\strings\fx_strings.str` names its particle group), a handle and the
bone it comes from (`ATT-fx01` in the spray cans). People have no such bone (`ATT_Trane`): their effects come from the head.
`CinEvent_TriggerFX` starts or stops a handle at a frame. A puff that has ended starts again while it is on. All 37 map to a
particle group of their level.

## Not done
- Cutscenes that a fight or a graffiti objective starts: watch them from the + list. Those that triggers start play by themselves.
- Swapped textures, the news and video camera frames,
  hood up or down, real shadows.
- People or things whose model is in no pak of the level: a second Celia in CIN_M01_AAA (the one who is seen is there), a few televisions and microphones,
  some guards in M06_1, the police cars in one scene.
- The arenas (M12) are not in the menu. The film after the last level, M11_010, is only in the film list.

## Checks on the PC
`host/cutscene_check.c` loads every cutscene of every level, also damaged copies, and saves pictures of one.
`host/menu_main.c`: GU_STAGE=M01_HOO_Tranes_Hood_1 starts in that level.
