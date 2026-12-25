# Furthest Field

An alien called Oolu lands on a farm, promises the farmer a reward, and says: come and find me in the Android Galaxy.
You start with a hoe.

- **Earth is 2.5D.** Dig from the side, carry ore to the barn, build machines, research, and turn the grain silo into a ship.
- **Then the camera lets go.** From lift-off on, the game is full 3D: free flight between worlds, and small round planets you walk all the way round.
- **It ends.** Three ships, seven worlds, two androids who want things, and the reward. A focused run takes about four hours by the test player's estimate.

Android 7 or later. No permissions, no internet, no adverts. It saves by itself, and machines keep working for up to 8 hours while it is closed.

## Controls

| | Touch | Keyboard |
|---|---|---|
| Walk, dig, climb, steer | drag the left thumb | arrows or WASD |
| Look around (3D) | drag on the right | |
| Main button | tap or hold it | Space or E |
| Hop | Hop button | F |
| Open a machine | tap it | |

## Building it

Needs Node 20+, and for the app a JDK 17+, Gradle 8.9+ and the Android SDK (platform 35).

```
npm install
npm run build        # dist/index.html, playable in a browser, and the copy inside the Android app
npm run apk          # android/app/build/outputs/apk/debug/app-debug.apk
npm test             # rules, balance, and a simulated player who finishes the game
npm run test:play    # drives the real game in Chromium through its controls (needs Playwright)
```

`android/` also opens in Android Studio. `app/test.keystore` is a public test key, so that test builds can update each other. Make a private one before publishing to a store.

## Where things are

| File | What |
|---|---|
| `src/data.js` | every item, machine, cost, planet and line of dialogue. Change the balance here |
| `src/state.js` | the rules, with no graphics |
| `src/earth.js` | the 2.5D farm and mine, the opening and the launch |
| `src/space.js`, `src/planet.js` | 3D flight, 3D planets and the ending |
| `src/models.js`, `src/audio.js` | all models, sounds and music, made in code |
| `src/ui.js`, `src/index.html` | buttons, panels, speech |

Uses three.js (MIT), and the fonts Alfa Slab One and Barlow (SIL Open Font License).
