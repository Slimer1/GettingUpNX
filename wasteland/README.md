# Ashland: camp to nation

A post-apocalyptic city builder for Android, in the spirit of SimCity and Timberborn. The bombs fell long ago. You lead a handful of survivors into the ruins of a **real city** and grow them from a **Camp** into a **Settlement**, **Village**, **Town**, **City** and finally a **Nation**.

## Playing

- **Android:** download `Ashland.apk` from the latest build of the *Ashland Android build* workflow (Actions tab, the run's *Artifacts*), or from a release tagged `ashland-v…`. Copy it to the phone and open it; Android asks you to allow installs from that source.
- **Browser:** serve the `web/` folder (for example `python3 -m http.server` inside it) and open `index.html`. It also works on a phone's browser.

## The game

- **Real maps.** London, Manchester, New York, Washington D.C., Boston and Las Vegas are built in, each an 8 × 8 km square, 480 × 480 tiles of about 17 m: real rivers and coasts, real streets, ruins where the city stood, dead forest where the parks were, and real district names. In the Android app, **Anywhere on Earth** builds a map of any latitude and longitude (or your own location) from live elevation and OpenStreetMap data.
- **Survival.** Settlers eat and drink every day. Rain catchers give clean water; pumps give a lot of dirty water that makes people sick until you purify it. Gardens and farms grow best on old farmland.
- **Finite resources.** Scavengers strip ruins for scrap and woodcutters fell dead trees, and both run out. Plant tree nurseries, move on, or trade.
- **Production chains.** Wood and scrap become parts in a workshop; parts build better homes, purifiers, clinics, turbines and, at the end, a fusion reactor and the Capitol.
- **Workers and builders.** Every job needs a settler; anyone without a job builds. Pause buildings to free hands.
- **Dangers.** Raiders attack every week or so (watchtowers, walls, militia, turrets), rad storms cut water and spread sickness, and blast craters glow with radiation.
- **Growth.** Free beds and happy settlers attract newcomers. Each tier unlocks buildings and widens the land you can build on. Build the Capitol and declare a nation to win.
- **3D.** A tilting, turning 3D view (drag, pinch, twist or ⟲ ⟳): real terrain heights, ruined skylines where the city stood, dead forests, toxic rivers, day and night with firelight and lit windows, rad storms.
- **Clear before you build.** Ruins, trees and scrub must be cleared first (Tools, Clear land, drag a box). Builders salvage them for scrap and wood.
- **Plots and paths.** Every building sits on a paved plot with footpaths around it; plots and paths next to each other join up, and join roads.
- **Settlers use roads.** People walk real routes between homes, jobs and building sites, and prefer roads and paths when they're on the way.
- **Visible work.** Woodcutters walk to a tree, chop it and carry the log home; scavengers dig through ruins and haul scrap; builders hammer at sites and clear land with axes and picks; farmers hoe their beds; hunters head into the woods; guards patrol. Trees and ruins shrink as they're worked, and each delivery shows what was really produced.
- **Upgrades.** Tap a building to upgrade it in place: tent to shack to house, flats to tower block, watchtower to turret ("All" upgrades every one of that kind you can afford). The Campfire grows into a Meeting hall, a Town hall and a City hall, each with more beds, storage, defence and happiness. A Village needs a Meeting hall and a City needs a Town hall.
- **Looks.** Weathered, detailed buildings with filmic lighting, soft contact shadows, chimney and campfire smoke, and ground that blends between terrain with loose stones and dead grass.
- **Clear HUD.** Every resource has its own icon (bread, water drop, log, scrap, gear, med kit, bottle cap, lightning, shield). A jobless counter shows settlers without a job and any empty jobs; tap it, or the people counter, for who is working, building, idle or sick.
- **Careful placement.** Tap to put a building's outline down, then drag it, nudge it with the arrow buttons (or arrow keys), or tap somewhere else. Tap the outline again, press Build or Enter to build it.
- **A fine building grid.** The map is split three times finer each way, and every building has a size of its own: a tent is 1 × 1 tile, a shack 2 × 2, a house 3 × 3, a market 5 × 5, a farm 8 × 8. Upgrading a tent to a shack, or a shack to a house, spreads it onto the free, cleared ground beside it. Buildings sit close together with narrow footpaths and one-tile roads between them, and the ground between neighbouring buildings and along roads settles into gentle slopes instead of steps. Coasts, rivers and the borders between kinds of ground follow rounded, natural lines, and the old highways and canals are smooth curves.
- **Trees and ruins you clear piece by piece.** A single tile of forest or ruins holds a lone tree, a junk heap or a car wreck: two or three pieces, cleared in moments. A big ruined block or a stand of old trees covers 3 × 3 tiles and holds 50 to 100 pieces; clearing any of it clears the whole thing. Ruined blocks have broken-off wings, slabs hanging out of the breaks, shopfronts, water tanks and rubble; trees come as pines, leafy trees, dead trees and bushes, and they sway in the wind.
- **Food from many sources.** Besides gardens, hunters and farms there are fishing huts on the shore, mushroom cellars that work on any ground, hen coops and orchards.
- **Construction.** Placing a building reserves its materials; builders (everyone without a job, as real people) and haulers carry them from the stores to the site, and it is built only as far as the materials that have arrived. Sites show half-built stages: hollow walls rising inside a timber frame, the roof last, delivered materials piled at the corner. Cancelling a site returns what was brought to it.
- **Priorities.** Building sites and workplaces have a Low / Normal / High priority. High-priority sites get builders and deliveries first; high-priority workplaces are staffed first.
- **Carrying, like Timberborn.** Each building has its own small stock of what it needs and what it makes (shown when you tap it). Nothing moves by itself: workers fetch supplies from the stores and carry their output back, and a building stops when its input runs dry or its output fills up. A **hauling post** (set its haulers with − and +) does nothing but carry, keeping every building topped up and emptied. You can set the number of workers in any building.
- **Wellbeing.** People score points for each need met: fed, watered, clean water, a bed, good homes, fun, health, medical care and clean air (20 in all). Higher wellbeing means faster work and walking and a longer life (45 to 125 days); settlers now die of old age.
- **Over a hundred buildings.** v0.16 added 53: homes from trailers and log cabins to terrace rows, domes, bunkers and manors; food from trappers, pig pens, goat pastures, bee hives, greenhouses, marsh paddies, fish farms and algae vats; water from cisterns, solar stills, boiling vats and deep boreholes; industry such as lumber and salvage yards, junk sorters, smelters, foundries, toolsmiths, foresters, silos and old-world vaults; power from charcoal burners, biogas, water wheels, solar arrays and geothermal plants, plus an isotope centrifuge; libraries, observatories, a university, chapels, gardens, fight pits, theatres, bathhouses, apothecaries, radio stations, inns and trading posts; and sniper nests, pillboxes, gatehouses, mortar pits and radar.
- **314 technologies.** Besides the original 14, 60 lines of research with five levels each, grouped into Food, Water, Industry, Power, Science, People and Defence tabs. Each level needs the one before and later levels need a bigger settlement; they raise output, cut inputs and power use, and improve storage, beds, comfort, fun, healing, defence, trade, building speed, health and lifespan.
- **Shore works.** A water pump runs a pipe down into the river to a strainer cage marked by a buoy; while it works, bulges of water run up the pipe and ripples gather round the intake. Waterworks have a heavier intake, the water decontaminator also pours cleaned water back from an outfall pipe, and the fishing hut builds a jetty with a moored boat and casts a line that bobs as fish bite.
- **A whole country.** Play Great Britain, or a random made-up country, as a grid of 8 km regions. The country overview is baked from real elevation and land cover (`tools/bake_country.py`, 2 km cells), and each region's detailed map is grown from it the first time you go there, seamless with its neighbours; regions holding London or Manchester use their detailed baked maps. Start in one region; from Town onward, send settlers to found a camp in a neighbouring region (Town 2 regions, City 4, Nation any number; Nation needs 3). Each region keeps its own save, stores and clock; research is shared.
- **Radiation in three layers.** Ground radiation stays put on the land. Air radiation rises off hot ground and blows in with rad storms; a slowly turning wind carries it, it spreads out and dissipates. Water radiation soaks into rivers and lakes from hot banks and spreads along the water, killing fish and making pump water unsafe. The Radiation button cycles through ground, air (with wind arrows) and water views.
- **Nuclear power.** A soil leacher, an air scrubber and a water decontaminator each clean one kind of radiation and pack what they remove into isotopes, the fuel for the nuclear reactor. Where it's clean, they make none.
- **Know before you build.** Picking a building in the build menu shows what it does: its description, workers, what it makes and uses, how much it holds and what it needs.
- **What you see is what gets made.** Every worker in a woodcutter, scavenger post, garden, farm, well, pump, workshop or lab is a real person in the simulation. They walk to the trees or ruins they are working, take them apart one piece at a time (a "+1" pops up over them for each piece, and the tree or heap loses exactly that piece), pile up a load of a few pieces, carry it on their head to the nearest store or the campfire, and only then is it added to your stocks ("+3 wood" at the store). Distance matters: a store close to the work means more trips and more goods.
- **People at work.** Settlers are small jointed figures with hats, packs and scarves: they swing their arms and legs as they walk, raise an axe or pick over their heads and bring it down, and carry loads home over their heads.
- **Hand-painted, high-detail ground.** Each kind of ground (dust, scrub, forest floor, farmland, rubble, rock, marsh, mud, snow) has its own painted texture about twenty times sharper than before, drawn in the same chunky style as the buildings: faceted stones, cracks, grass tufts, leaf litter, furrows. Neighbouring kinds blend through soft, uneven edges, steep slopes turn to rock, and close up the surface has bumps. The ground mesh is three times finer, with smooth curves between heights.
- **Water physics.** Rivers and lakes are a shallow-water simulation: water flows downhill from springs and upstream edges to its outlet, fills hollows and finds its own level. Storms swell the rivers until they spill over low banks, and the flood soaks away afterwards. Working pumps and waterworks draw water off. The surface ripples and foams along the simulated current, with clear shallows and a sky sheen.
- **A land with real shape.** The ground follows the real elevation, raised so it reads, with rolling hills that climb away from the rivers so water runs along the valley floors. The ground is shaded by height and slope (damp dark hollows, pale dusty heights, bare rock on steep sides), and the edges of the map are cut away to show layers of earth. Each building levels a pad for itself when you place it.
- **Running water.** Rivers are one smooth surface with a current that runs downstream toward where the river leaves the map. The water ripples and carries flecks of foam, flowing fast in narrow channels and drifting slowly on wide water and ponds.
- **Turn buildings.** While placing, press ↻ (or R) to turn the building; an arrow on the ground shows which way the front faces. Tap a finished building and press Turn to face it another way.
- **Buildings that look like what they are.** A tarp funnel over a rain barrel, a cast-iron hand pump and trough, beds with corn, cabbages and a scarecrow, a boiler with a flywheel and chimney, a sawtooth workshop with a gear sign, a junkyard with a wrecked car and crane, a saloon with a false front and swing doors, a schoolhouse with a bell and swings, a hospital with a helipad and ambulance, a fusion reactor with a glowing ring and cooling tower, and more.
- **More water.** Dug wells give clean water anywhere the ground isn't irradiated; moisture condensers pull clean water from the air on power; the Waterworks turns a river or lake into lots of clean water.
- **Research.** Archives and Research labs make research points. Spend them in Research on technologies: better tools, crop rotation, charcoal filters, carpentry, field medicine, shelving, fortification, engine tuning, trade routes, drip irrigation, literacy, decontamination, prefab housing and cold fusion.
- **Slow time.** One real second is five game minutes (a day takes about five minutes); the fast buttons run at 3× and 10×.
- Autosave, speed controls, a market and travelling caravans. Graphics can be set to low in the menu for older phones.

## Layout

```
web/            the game (plain HTML, CSS and JavaScript; no build step)
  js/data.js    buildings, tiers, terrain and balance numbers
  js/map.js     loading maps, random maps, and live maps of any place
  js/sim.js     the simulation, events and saving
  js/render3d.js 3D drawing: terrain, ruins, trees, buildings, people
  js/path.js    walking routes (A*, prefers roads)
  vendor/       three.js (MIT licence)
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
