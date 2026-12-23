// Ashland: the research tree. Besides the hand-made technologies in data.js there are 60 lines of research, five
// levels each (300 technologies). Each level needs the one before it; later levels need a bigger settlement.
// Every technology carries effects (fx), which A.techFx folds into multipliers the simulation reads.
window.ASH = window.ASH || {};
(() => {
  const A = ASH;
  A.TECH_GROUPS = [
    { id: "food", name: "Food" }, { id: "water", name: "Water" }, { id: "ind", name: "Industry" }, { id: "power", name: "Power" },
    { id: "sci", name: "Science" }, { id: "people", name: "People" }, { id: "def", name: "Defence" },
  ];
  // the hand-made technologies: their groups
  const OLD = { tools: "ind", crops: "food", filters: "water", carpentry: "people", medicine: "people", shelving: "ind", walls: "def", engines: "power", trade: "people", irrigation: "food", schooling: "sci", decon: "sci", prefab: "people", fusion: "power" };
  for (const t of A.TECH) t.grp = OLD[t.id] || "sci";

  // [id, name, group, effect, who, % per level, first tier, first cost, level names]
  // effect: make (who make more), use (who use less of their inputs), power (who make more power), drain (power used),
  // store, beds, joy, def, heal, purify, build, sick, life, iso, caps, comfort
  const LV = ["I", "II", "III", "IV", "V"];
  const LINES = [
    // food
    ["garden", "Raised beds", "food", "make", "k:garden", 8, 0, 12, "Scrap gardens make"],
    ["farmf", "Field drainage", "food", "make", "k:farm", 8, 2, 30, "Irrigated farms make"],
    ["orch", "Grafting", "food", "make", "k:orchard", 8, 2, 30, "Orchards make"],
    ["hunt", "Tracking", "food", "make", "k:hunter,trapper", 8, 0, 12, "Hunters and trappers bring in"],
    ["fish", "Net mending", "food", "make", "k:fisher,fishfarm", 8, 0, 14, "Fishing huts and fish farms catch"],
    ["fung", "Spore culture", "food", "make", "k:cellar", 9, 1, 18, "Mushroom cellars grow"],
    ["hens", "Brooding", "food", "make", "k:coop", 9, 1, 18, "Hen coops lay"],
    ["stock", "Animal husbandry", "food", "make", "k:piggery,goats", 8, 1, 22, "Pig pens and goat pastures make"],
    ["hive", "Beekeeping", "food", "make", "k:bees", 10, 1, 16, "Bee hives make"],
    ["glass", "Glasshouse craft", "food", "make", "k:greenhouse,hydro,algae", 8, 2, 34, "Greenhouses, hydroponics and algae vats grow"],
    ["paddy", "Terracing", "food", "make", "k:paddy", 9, 2, 30, "Marsh paddies grow"],
    ["smoke", "Curing", "food", "make", "k:smokehouse", 9, 1, 20, "Smokehouses make"],
    ["thrift", "Thrift", "food", "use", "res:food", 6, 1, 26, "Food-growing buildings use"],
    // water
    ["catch", "Gutters", "water", "make", "k:rain,cistern,still", 9, 0, 12, "Rain catchers, cisterns and stills collect"],
    ["dig", "Well digging", "water", "make", "k:well,borehole", 8, 0, 14, "Wells and boreholes draw"],
    ["pumps", "Pump valves", "water", "make", "k:pump,waterworks", 8, 0, 16, "Pumps and waterworks move"],
    ["cond", "Cold coils", "water", "make", "k:condenser", 10, 2, 30, "Condensers pull"],
    ["sand", "Sand filters", "water", "purify", "all", 10, 1, 20, "Purifiers and boiling vats clean"],
    ["pipes", "Leak fixing", "water", "use", "res:water", 7, 1, 24, "Buildings use"],
    // industry
    ["scav", "Scrap sorting", "ind", "make", "k:scav,salvage,sorter", 8, 0, 14, "Scavengers, salvage yards and junk sorters find"],
    ["axe", "Felling", "ind", "make", "k:lumber,lumberyard", 8, 0, 14, "Woodcutters and lumber yards cut"],
    ["smith", "Metalwork", "ind", "make", "k:workshop,smelter,foundry", 8, 1, 22, "Workshops, smelters and foundries make"],
    ["frugal", "Offcuts", "ind", "use", "res:parts", 6, 1, 26, "Workshops, smelters and foundries use"],
    ["plant", "Seed banks", "ind", "make", "k:nursery,forester", 12, 1, 18, "Nurseries and foresters plant"],
    ["store", "Stacking", "ind", "store", "all", 6, 1, 20, "Stores hold"],
    ["mask", "Dust masks", "people", "sick", "all", 5, 0, 16, "People fall sick"],
    ["tools2", "Toolmaking", "ind", "make", "k:toolsmith,electronics", 8, 2, 30, "Toolsmiths and electronics benches work"],
    ["build", "Scaffolding", "ind", "build", "all", 7, 0, 16, "Builders work"],
    // power
    ["burn", "Fireboxes", "power", "power", "k:generator,charcoal", 8, 1, 22, "Wood generators and charcoal burners make"],
    ["wind", "Blade pitch", "power", "power", "k:windmill", 9, 2, 28, "Wind turbines make"],
    ["sun", "Panel cleaning", "power", "power", "k:solar", 10, 3, 40, "Solar arrays make"],
    ["hydro", "Millraces", "power", "power", "k:watermill", 9, 2, 30, "Water wheels make"],
    ["gas", "Digesters", "power", "power", "k:biogas", 9, 2, 30, "Biogas digesters make"],
    ["atom", "Fuel rods", "power", "power", "k:reactor", 7, 4, 70, "Reactors make"],
    ["deep", "Deep drilling", "power", "power", "k:geothermal", 8, 4, 70, "Geothermal plants make"],
    ["grid", "Insulation", "power", "drain", "all", 5, 2, 32, "Buildings need"],
    ["isot", "Isotope recovery", "power", "iso", "all", 10, 3, 44, "Cleaners and centrifuges make"],
    // science
    ["books", "Cataloguing", "sci", "make", "k:archive,library", 9, 1, 18, "Archives and libraries make"],
    ["labs", "Lab methods", "sci", "make", "k:lab,observatory,university", 8, 3, 44, "Labs, observatories and universities make"],
    ["scrub", "Filter media", "sci", "make", "scrub", 10, 3, 40, "Air scrubbers, soil leachers and water decontaminators clean"],
    ["teach", "Teaching", "sci", "make", "boost", 10, 3, 40, "Schools, toolsmiths and radio stations work"],
    ["medsx", "Pharmacy", "sci", "make", "res:meds", 9, 1, 22, "Clinics, hospitals and apothecaries make"],
    // people
    ["heal", "Nursing", "people", "heal", "all", 10, 1, 20, "Clinics and hospitals heal"],
    ["hyg", "Hygiene", "people", "sick", "all", 6, 1, 22, "People fall sick"],
    ["age", "Old age care", "people", "life", "all", 3, 2, 30, "People live longer: lifespan"],
    ["fun", "Festivals", "people", "joy", "all", 8, 1, 20, "Saloons, chapels and theatres cheer people"],
    ["homes", "Bunk building", "people", "beds", "all", 5, 1, 24, "Homes hold"],
    ["cosy", "Home comforts", "people", "comfort", "all", 10, 2, 28, "Homes are"],
    ["barter", "Haggling", "people", "caps", "all", 10, 2, 28, "Markets, inns and trading posts make"],
    ["drill", "Work songs", "people", "make", "jobs", 2, 1, 30, "Every staffed building works"],
    ["cook", "Camp kitchens", "people", "make", "k:bar,bath", 10, 1, 20, "Saloons and bathhouses run"],
    // defence
    ["guard", "Drill", "def", "def", "all", 7, 0, 16, "Defence is"],
    ["walls2", "Earthworks", "def", "def", "k:wall,gate,pillbox", 0, 1, 20, "Walls, gates and pillboxes are"],
    ["aim", "Marksmanship", "def", "make", "k:watch,sniper,turret", 10, 0, 16, "Watchtowers, sniper nests and turrets are"],
    ["arty", "Ranging", "def", "make", "k:mortar,radar", 10, 3, 40, "Mortar pits and radar are"],
    ["militia", "Militia training", "def", "make", "k:barracks", 10, 3, 40, "Barracks are"],
    ["scout", "Scouting", "def", "def", "all", 4, 2, 30, "Defence is"],
    ["salv2", "Ruin maps", "ind", "make", "mine", 6, 2, 30, "Scavengers and woodcutters gather"],
    ["spin", "Centrifuge tuning", "power", "make", "k:centrifuge", 9, 4, 70, "Isotope centrifuges make"],
    ["glean", "Gleaning", "food", "make", "soil", 6, 1, 24, "Fields, gardens and orchards grow"],
  ];
  // walls2 strengthens the walls with a flat defence multiplier
  const UNIT = { make: "more", use: "less", power: "more power", drain: "less power", store: "more", beds: "more people", joy: "more", def: "stronger", heal: "more", purify: "more water", build: "faster", sick: "less often", life: "days", iso: "more isotopes", caps: "more caps", comfort: "more comfortable" };
  for (const [id, name, grp, m, of, pct0, tier0, cost0, who] of LINES) {
    const pct = pct0 || 8;
    for (let l = 0; l < 5; l++) {
      const tid = id + (l + 1), tier = Math.min(4, tier0 + Math.floor(l * 0.75 + (tier0 >= 3 ? 0 : 0.5))), cost = Math.round(cost0 * Math.pow(1.75, l) / 5) * 5;
      const x = m === "life" ? pct : pct / 100;
      const desc = m === "life" ? `${who} +${pct} days.` : m === "make" && (of === "jobs" || of === "boost") ? `${who} ${pct}% better.` : `${who} ${pct}% ${UNIT[m]}.`;
      A.TECH.push({ id: tid, name: `${name} ${LV[l]}`, cost, tier: Math.max(tier, 0), need: l ? id + l : undefined, grp, line: id, lvl: l, desc, fx: [{ m, of: of.startsWith("k:") ? { k: of.slice(2).split(",") } : of, x }] });
    }
  }

  // which buildings a selector covers
  const B = A.B;
  const covers = (of, k) => {
    const b = B[k]; if (!b) return false;
    if (of === "all") return true;
    if (typeof of === "object") return of.k.includes(k);
    if (of.startsWith("res:")) { const r = of.slice(4); return !!(b.make && b.make[r]) || (r !== "food" && r !== "meds" && !!(b.use && b.use[r])); }
    if (of === "mine") return !!b.mine;
    if (of === "soil") return !!b.soil;
    if (of === "scrub") return !!b.scrub;
    if (of === "boost") return !!b.boost;
    if (of === "jobs") return !!b.jobs;
    return false;
  };
  // Effects of everything researched so far, cached until the list changes:
  // per building: make, use and power multipliers; global: the rest
  A.techFx = G => {
    const key = G.tech.length + ":" + (G.tech[G.tech.length - 1] || "");
    if (G._tfx && G._tfx.key === key) return G._tfx;
    const per = {}, g = { drain: 1, store: 1, beds: 1, joy: 1, def: 1, heal: 1, purify: 1, build: 1, sick: 1, life: 0, iso: 1, caps: 1, comfort: 1 };
    const pk = k => per[k] ||= { make: 1, use: 1, power: 1, def: 1 };
    const byId = A._techById ||= Object.fromEntries(A.TECH.map(t => [t.id, t]));
    for (const id of G.tech) {
      const t = byId[id]; if (!t || !t.fx) continue;
      for (const e of t.fx) {
        if (e.m === "make" || e.m === "power") { for (const k in B) if (covers(e.of, k)) pk(k)[e.m] *= 1 + e.x; }
        else if (e.m === "use") { for (const k in B) if (covers(e.of, k)) { const p = pk(k); p.use *= 1 - e.x; p.useOf = e.of.slice(4); } }
        else if (e.m === "def" && typeof e.of === "object") { for (const k of e.of.k) pk(k).def *= 1 + e.x; }
        else if (e.m === "drain" || e.m === "sick") g[e.m] *= 1 - e.x;
        else if (e.m === "life") g.life += e.x;
        else g[e.m] *= 1 + e.x;
      }
    }
    const none = { make: 1, use: 1, power: 1, def: 1 };
    return (G._tfx = { key, g, of: k => per[k] || none });
  };
})();
