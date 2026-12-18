# Ashland: camp to nation

A post-apocalyptic city builder for Android, in the spirit of SimCity and Timberborn. The bombs fell long ago. You lead a handful of survivors into the ruins of a **real city** and grow them from a **Camp** into a **Settlement**, **Village**, **Town**, **City** and finally a **Nation**.

## Playing

- **Android:** download `Ashland.apk` from the latest build of the *Ashland Android build* workflow (Actions tab, the run's *Artifacts*), or from a release tagged `ashland-v…`. Copy it to the phone and open it; Android asks you to allow installs from that source.
- **Browser:** serve the `web/` folder (for example `python3 -m http.server` inside it) and open `index.html`. It also works on a phone's browser.

## The game

- **Real maps.** London, Manchester, New York, Washington D.C., Boston and Las Vegas are built in, each an 8 × 8 km square at 50 m a tile: real rivers and coasts, real streets, ruins where the city stood, dead forest where the parks were, and real district names. In the Android app, **Anywhere on Earth** builds a map of any latitude and longitude (or your own location) from live elevation and OpenStreetMap data.
- **Survival.** Settlers eat and drink every day. Rain catchers give clean water; pumps give a lot of dirty water that makes people sick until you purify it. Gardens and farms grow best on old farmland.
- **Finite resources.** Scavengers strip ruins for scrap and woodcutters fell dead trees, and both run out. Plant tree nurseries, move on, or trade.
- **Production chains.** Wood and scrap become parts in a workshop; parts build better homes, purifiers, clinics, turbines and, at the end, a fusion reactor and the Capitol.
- **Workers and builders.** Every job needs a settler; anyone without a job builds. Pause buildings to free hands.
- **Dangers.** Raiders attack every week or so (watchtowers, walls, militia, turrets), rad storms cut water and spread sickness, and blast craters glow with radiation.
- **Growth.** Free beds and happy settlers attract newcomers. Each tier unlocks buildings and widens the land you can build on. Build the Capitol and declare a nation to win.
- Day and night, autosave, speed controls, a market and travelling caravans.

## Layout

```
web/            the game (plain HTML, CSS and JavaScript; no build step)
  js/data.js    buildings, tiers, terrain and balance numbers
  js/map.js     loading maps, random maps, and live maps of any place
  js/sim.js     the simulation, events and saving
  js/render.js  drawing the map, buildings and people
  js/ui.js      screens, HUD, touch input and the main loop
  maps/*.js     baked real-world maps
android/        a small Android app that shows web/ full screen (WebView)
tools/          the map baker (Python)
```

## Building the APK yourself

You need JDK 17, Gradle 8.14 and the Android SDK (platform 35):

```
gradle -p android assembleDebug
```

The APK appears in `android/app/build/outputs/apk/debug/`. The app's assets are the `web/` folder itself, so any change to the game is in the next build.

## Adding a city

Add it to `PRESETS` in `tools/bake_map.py` (id, name, latitude, longitude, one-line description), then:

```
pip install rasterio pyarrow shapely pillow numpy
python3 tools/bake_map.py <id>
```

and add the id to `A.PRESET_IDS` in `web/js/map.js`.

## Map data

- Elevation: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS (Mapzen; sources include SRTM, NED and others).
- Land cover: [ESA WorldCover 10 m 2021](https://esa-worldcover.org/) (CC BY 4.0), © ESA WorldCover project 2021, Contains modified Copernicus Sentinel data (2021).
- Roads and district names: [Overture Maps](https://overturemaps.org/) (ODbL), which includes © OpenStreetMap contributors.
- Live maps: © OpenStreetMap contributors (ODbL), through the Overpass API.

Ashland is an original game. It is inspired by post-apocalyptic fiction but uses no names, characters or art from any existing game.
