# Firstgreen

An incremental terraforming game for Android. Warm a frozen planet, fill it with oxygen, plant it, and watch it turn green.

## How it plays

- **Tap the planet** to add heat, oxygen or seeds, whichever tab is open. Hold to keep tapping, drag to turn the globe.
- **Heat and oxygen** limit how far life can spread: the lower one is the ceiling. Keeping them level gives a balance bonus.
- **Plants** earn seeds, and seeds buy machines and more plants. There are 57 things to buy, and every 25 of anything doubles its output.
- **The groundskeeper**, hired with blooms, buys the items you tick for you.
- **A world that reaches 100% life is thriving.** Travelling on resets seeds and machines, makes everything 60% stronger, and pays blooms for upgrades.
- **Begin again** after three or more worlds: back to Pell with nothing but starseeds, which grow a 160-part star tree you keep for good.
- **The globe shows the real readings.** Ice, seas, clouds, sky colour and tundra all follow the temperature and oxygen on the gauges.
- Eight named worlds, each with its own twist, then endless uncharted ones. Worlds keep growing for 4 hours or more while you are away.

It works offline, asks for no internet permission, and has no ads.

## Building

You need JDK 17+ and the Android SDK (platform 35), with `ANDROID_HOME` set.

```sh
./gradlew assembleDebug     # app/build/outputs/apk/debug/app-debug.apk
```

Debug builds are signed with the shared test key in `app/debug.keystore`, so a new build installs over the last one and keeps the save. A store release needs its own private key.

To play in a desktop browser, open `app/src/main/assets/index.html`.

## Where things are

| Path | What |
|---|---|
| `app/src/main/assets/js/core.js` | The rules, costs, worlds and upgrades. Balance changes go here |
| `app/src/main/assets/js/skills.js` | The star tree: names, prices and effects |
| `app/src/main/assets/js/planet.js` | The globe shader and terrain |
| `app/src/main/assets/js/life.js` | The 3D plants, machines, moons and rings |
| `app/src/main/assets/js/ui.js` | Buttons, touch, sheets, saving |
| `app/src/main/java/app/firstgreen/MainActivity.java` | The Android shell (a WebView) |

## Tests

```sh
node --test tests/core.test.js   # the rules, including a bot that finishes ten worlds
node tests/pace.js 10            # how long each world takes
node tests/play.js               # the real page in a browser (needs playwright)
```

The typeface is Gabarito, under the SIL Open Font License.
