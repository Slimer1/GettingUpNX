extends Node
## Campaign state and rules. Everything that gets saved lives here.
signal changed
signal toast(text: String, icon: String)
signal story_scene(id: String)

const VERSION := 1
var active := false
var me: Hero
var army: Array = []           # Heroes, the heir first
var inv: Array = []            # {id,q}
var goods := {}
var gold := 200; var food := 30.0; var renown := 0; var morale := 70.0
var time := 8.0                # hours since the campaign began
var pos := Vector2(-113, 118)
var banner := Color(.16,.36,.78)
var rel := {}
var wars: Array = []
var towns := {}
var parties: Array = []
var next_id := 1
var stage := "audience"; var flags := {}
var quests: Array = []         # side quests
var tales := {}                # companion -> how far into their own story
var journal: Array = []
var stats := {"won":0,"lost":0,"slain":0,"fallen":0}
var map_seen := {}
var settings := {"music":.6,"sfx":.8,"quality":1,"speed":1.0,"tips":true,"voice":1.0,"subs":false}

func _ready():
	randomize()
	var f := FileAccess.open("user://settings.dat", FileAccess.READ)
	if f:
		var s = f.get_var()
		if s is Dictionary: settings.merge(s, true)
func save_settings():
	var f := FileAccess.open("user://settings.dat", FileAccess.WRITE)
	if f: f.store_var(settings)

# ---------------------------------------------------------------- new game
const BACKGROUNDS := {
	"soldier":{"onehand":14,"shield":10,"toughness":10,"tactics":8},"hunter":{"marksman":15,"agility":12,"scouting":12,"light":8},
	"scholar":{"fire":13,"restoration":10,"medicine":10,"tactics":6},"courtier":{"leadership":14,"barter":14,"onehand":8,"evasion":8}}
func _first_rel() -> Dictionary:
	var o := {}
	for f in Db.REALMS: o[f] = Db.FACTIONS[f].rel
	return o
## A mage heir carries the finest staff of every other element too, and may take up any of them.
func _heir_staves():
	if me.arch != "mage" or flags.has("staves"): return
	flags.staves = true
	for e in ["frost","storm","heal"]: inv.append(Db.best_kit("mage", e).main)
func new_game(h: Hero, col: Color, back: String):
	banner = col; me = h; h.fac = "player"; h.special = "heir"; h.title = "Crownless Heir"
	for s in Db.SKILLS: h.skills[s] = maxf(h.skills.get(s, 1.0), 3.0)
	for s in BACKGROUNDS[back]: h.skills[s] = float(BACKGROUNDS[back][s])
	h.arch = Db.HEIR_CLASS[back]; h.equip = Db.best_kit(h.arch)
	h.hp = h.max_hp()
	army = [h]; inv = []; goods = {}; gold = 200 if back != "courtier" else 320; food = 36; renown = 0; morale = 70; time = 8; pos = World.gate("highcrown") + Vector2(1,1)
	rel = _first_rel(); wars = []; parties = []; next_id = 1; stage = "audience"; flags = {"back":back,"royal_kit":true}; quests = []; journal = []; tales = {}
	stats = {"won":0,"lost":0,"slain":0,"fallen":0}; _heir_staves()
	for a in ["sword","spear","xbow"]: join(Db.make_unit("vale", a, 1))
	towns = {}
	_found_towns()
	_populate()
	active = true
	note("You ride out in the finest %s's arms the royal armoury holds." % Db.CLASSES[h.arch].name)
	note("Your father has sent you out of Highcrown with three soldiers and two hundred crowns.")

## How many warbands roam: the same density as one per few towns, whatever the size of the map.
const BANDITS := 190; const PATROLS := 12; const HOLLOW := 18
func _found_towns(): for t in Db.TOWNS: if not towns.has(t): towns[t] = {"fac":Db.TOWNS[t].fac,"stock":[],"recruits":[],"garr":[],"board":[]}
func _populate():
	for i in BANDITS - 6: spawn_bandits()
	for f in Db.REALMS: for i in PATROLS: spawn_patrol(f)
	for i in HOLLOW: spawn_hollow()

func join(h: Hero):
	h.fac = "player"; army.append(h); changed.emit()

func capacity() -> int: return mini(90, 9 + int(me.sk("leadership")*.55) + int(renown*.06))
func best(skill: String) -> float:
	var b := 0.0
	for h in army:
		if h.special != "": b = maxf(b, h.sk(skill))
	return b
func army_power() -> float:
	var p := 0.0
	for h in army: if h.hp > h.max_hp()*.25: p += h.power()*(.5 + .5*h.hp/h.max_hp())
	return p
func fit() -> Array: return army.filter(func(h): return h.hp > h.max_hp()*.25)
func day() -> int: return int(time/24.0) + 1
func hour() -> float: return fposmod(time, 24.0)
func wages() -> int:
	var w := 0
	for h in army: w += h.wage()
	return w
func hostile(f: String) -> bool: return f in ["bandit","hollow"] or f in wars
func say(t: String, icon := ""): toast.emit(t, icon)
func note(t: String): journal.push_front([day(), t]); if journal.size() > 60: journal.pop_back()

func march_speed() -> float:
	var s := 6.2 + best("scouting")*.018 - army.size()*.016
	return maxf(3.4, s)
func sight() -> float: return 26.0 + best("scouting")*.25

# ---------------------------------------------------------------- economy
func price_buy(it: Dictionary) -> int: return maxi(1, int(Db.item_price(it) * (1.15 - best("barter")*.0025)))
func price_sell(it: Dictionary) -> int: return 0 if it.get("royal", false) else maxi(1, int(Db.item_price(it) * (.42 + best("barter")*.0022)))
func good_price(t: String, g: String) -> int:
	var d: Dictionary = Db.TOWNS[t]; var p: float = Db.GOODS[g][2]
	if d.get("makes","") == g: p *= .55
	elif d.get("wants","") == g: p *= 1.75
	else: p *= .9 + .35*absf(sin(hash(t+g)*.001 + day()*.3))
	return maxi(1, roundi(p))
func add_item(it: Dictionary): inv.append(it); changed.emit()
func sort_inv(): inv.sort_custom(func(a, b): return Db.item_price(a) > Db.item_price(b))

## Shelves, recruits and notices change every three days, but only where you go to see them.
func freshen(t: String):
	if day() - int(towns[t].get("day", -9)) >= 3: restock(t)
func restock(t: String):
	var d: Dictionary = Db.TOWNS[t]; var s: Dictionary = towns[t]
	if d.type == "ruin": return
	s.stock = []; s.recruits = []; s.day = day()
	var lvl: float = 1.0 + d.get("size", 1)*.55 + minf(1.2, renown/250.0)
	if d.type == "city":
		for i in 9 + d.size*3:
			var it := Db.random_item(clampi(roundi(randfn(lvl, .7)), 1, 5), .02*d.size)
			s.stock.append(it)
		for m in d.spec:
			for sl in ["head","body","arms","legs"]: if randf() < .75: s.stock.append(Db.make_item(m+"_"+sl))
		for w in ["sword","spear","xbow_light","buckler"]: if randf() < .6: s.stock.append(Db.make_item(w))
		s.stock.sort_custom(func(a, b): return Db.items[a.id].slot + str(1e6-Db.item_price(a)) < Db.items[b.id].slot + str(1e6-Db.item_price(b)))
	var f: String = d.fac
	for i in ((4 + d.size) if d.type == "city" else 5):
		var arch: String = Db.FACTIONS[f].hire.pick_random()
		s.recruits.append(Db.make_unit(f, arch, 1 if d.type == "village" or randf() < .62 else 2 if randf() < .85 else 3))
	if s.board.size() < 2: s.board.append(make_quest(t))

func make_quest(t: String) -> Dictionary: return Jobs.make(t)

func finish_quest(q: Dictionary):
	quests.erase(q); gold += q.gold; add_renown(q.renown)
	if q.kind == "judge": var u: Array = flags.get("judged", []); u.append(q.case); flags.judged = u
	var f: String = towns[q.from].fac
	if rel.has(f): rel[f] = mini(100, rel[f] + 5)
	me.train("leadership", 14); say("%s — %d crowns" % [q.title, q.gold], "coins"); note("Finished: " + q.title); Sfx.ui("coin")

func add_renown(n: int):
	renown += n; changed.emit()

func heal_cost() -> int:
	var c := 0.0
	for h in army: c += (h.max_hp() - h.hp)*.22
	return int(ceil(c))

func auto_equip():
	## Best kit to the people who can use it, strongest first.
	var order := army.duplicate(); order.sort_custom(func(a, b): return a == me or b != me and ((a.special != "" and b.special == "") or ((a.special != "") == (b.special != "") and a.level() > b.level())))
	for h: Hero in order:
		for sl in Db.SLOTS:
			var bi := -1; var bs := (gear_value(h, h.equip[sl]) if h.equip.has(sl) else 0.0) + .01
			for i in inv.size():
				if Db.items[inv[i].id].slot != sl or not Db.can_use(h.arch, inv[i].id): continue
				var s := gear_value(h, inv[i])
				if s > bs*1.02: bs = s; bi = i
			if bi >= 0:
				var it: Dictionary = inv[bi]; inv.remove_at(bi); inv.append_array(h.put(it))
	flags.equipped = true; changed.emit()

func gear_value(h: Hero, it: Dictionary) -> float:
	var d: Dictionary = Db.items[it.id]; var s := Db.item_score(it)
	var caster := h.arch == "mage"
	match d.kind:
		"weapon":
			s *= .35 + h.sk(d.skill)/45.0
			if d.hands == 2 and h.equip.has("off"): s *= .8
			if caster and h.equip.has("main") and d.skill != h.weapon().skill: s *= .3   # never talk a mage out of the element you chose
		"shield":
			if h.weapon().hands == 2: return 0.0
			if d.id == "tome": return s if caster else 0.0
			if caster or h.weapon().ranged: return s*.5
		"armour":
			if d.cls == "heavy" and (caster or h.arch in ["xbow","rogue"]): s *= .45
			if d.spell > 0 and not caster: s *= .3
	return s

# ---------------------------------------------------------------- time
func pass_hours(dt: float):
	var d0 := day(); time += dt
	food -= army.size()*dt/24.0
	var med := best("medicine")
	for h: Hero in army:
		if h.hp < h.max_hp(): h.hp = minf(h.max_hp(), h.hp + dt*(1.1 + med*.035)*(1.0 if food > 0 else .2))
	if day() != d0: new_day()

func new_day():
	var w := wages()
	if gold >= w: gold -= w
	else:
		gold = 0; morale -= 14; say("You cannot make the wages. The camp is sour about it.", "coins")
	if food <= 0:
		food = 0; morale -= 12; say("The food has run out.", "wheat")
	else: morale = lerpf(morale, 65.0 + best("leadership")*.3, .15)
	if goods.get("ale", 0) > 0 and morale < 80 and army.size() > 5: goods.ale -= 1; morale += 8
	morale = clampf(morale, 0, 100)
	if morale < 22:
		var c := army.filter(func(h): return h.special == "")
		if c.size() > 0: var x: Hero = c.pick_random(); army.erase(x); say(x.name + " has deserted.", "run")
	var tax := 0
	for t in towns: if towns[t].fac == "player": tax += 45*Db.TOWNS[t].get("size", 1)
	if tax: gold += tax; say("Your cities send %d crowns." % tax, "coins")
	for q in quests.duplicate():
		if q.get("due", 0) > 0 and day() > q.due: Jobs.late(q)
	var nb := 0; var nh := 0; var np := {}
	for p: Party in parties:
		if p.tag == "" and p.quest < 0:
			if p.fac == "bandit": nb += 1
			elif p.fac == "hollow": nh += 1
			else: np[p.fac] = np.get(p.fac, 0) + 1
	var by := parties.filter(func(p): return p.fac == "bandit" and p.pos.distance_to(pos) < 75.0).size()
	for i in clampi(6 - by, 0, 3): spawn_bandits(75.0)   # cleared country fills again around you first
	for i in clampi(BANDITS - nb, 0, 11): spawn_bandits()
	for i in clampi((HOLLOW if not Story.past("risen") else HOLLOW + 10) - nh, 0, 5): spawn_hollow()
	for f in Db.REALMS:
		for i in clampi(PATROLS - np.get(f, 0), 0, 3): if holds(f) > 0: spawn_patrol(f)
	if me: me.train("leadership", 1.0 + army.size()*.12)
	_wake_tales()
	check_story(); changed.emit(); save_game("auto")

func holds(f: String) -> int:
	var n := 0
	for t in towns: if towns[t].fac == f and Db.TOWNS[t].type == "city": n += 1
	return n

# ---------------------------------------------------------------- warbands
var world_data: WorldData
func wd() -> WorldData:
	if world_data == null: world_data = load("res://gen/world.res")
	return world_data

func open_spot(c: Vector2, r0: float, r1: float) -> Vector2:
	for i in 400:
		var p := c + Vector2.from_angle(randf()*TAU)*randf_range(r0, r1)
		if wd().walk_at(p.x, p.y) in [1,2]: return p   # the bake closes every pocket that cannot be reached
	return c

func spawn_near(c: Vector2, r0: float, r1: float, fac: String, n: int, tier: float, nm: String) -> Party:
	var p := Party.new(); p.id = next_id; next_id += 1; p.name = nm; p.fac = fac; p.pos = open_spot(c, r0, r1); p.goal = p.pos
	p.units = Db.make_band(fac, n, tier); p.speed = clampf(5.6 - n*.03, 3.6, 5.6); parties.append(p); return p

## A roaming band whose soldiers are only drawn up when you come near, sized to the company you lead by then.
func spawn_roaming(c: Vector2, r0: float, r1: float, fac: String, spec: Dictionary, nm: String) -> Party:
	var p := Party.new(); p.id = next_id; next_id += 1; p.name = nm; p.fac = fac; p.pos = open_spot(c, r0, r1); p.goal = p.pos; p.spec = spec; parties.append(p); return p
func muster(p: Party):
	var k: float = p.spec.k; var q: float = p.spec.t; p.spec = {}; var n := 0; var tier := 1.0
	match p.fac:
		"bandit": n = clampi(int(k*maxi(7, army.size())), 3, 42); tier = 1.0 + minf(2.3, renown/170.0)*q
		"hollow": n = clampi(int(k*maxi(10, army.size())), 8, 44); tier = 1.4 + minf(2.0, renown/200.0)
		_: n = int(k) + mini(20, renown/25); tier = 1.9 + minf(1.6, renown/320.0)
	p.units = Db.make_band(p.fac, n, tier); p.speed = clampf(5.6 - n*.03, 3.6, 5.6)
var lived := []
func spawn_bandits(within := 1e9):
	if lived.is_empty(): lived = Db.TOWNS.keys().filter(func(x): return Db.TOWNS[x].type != "ruin")
	var c := lived if within > 1e8 else lived.filter(func(x): return Db.TOWNS[x].pos.distance_to(pos) < within)
	if c.is_empty(): return
	var t: Dictionary = Db.TOWNS[c.pick_random()]
	var p := spawn_roaming(t.pos, 12, 26, "bandit", {"k":randf_range(.45, 1.15),"t":randf_range(.6,1.1)}, ["Footpads","Outlaws","Deserters","Highwaymen","Reavers"].pick_random())
	for i in 4: if p.pos.distance_to(pos) < 20: p.pos = open_spot(t.pos, 14, 34); p.goal = p.pos
func spawn_patrol(f: String):
	var c := towns.keys().filter(func(x): return towns[x].fac == f and Db.TOWNS[x].type == "city")
	if c.is_empty(): return
	var t: String = c.pick_random(); spawn_roaming(Db.TOWNS[t].pos, 6, 14, f, {"k":randi_range(14, 24),"t":1.0}, Db.FACTIONS[f].adj + " patrol").home = t
func spawn_hollow():
	var t: String = Db.TOWNS.keys().filter(func(x): return Db.TOWNS[x].type == "ruin" and WorldData.region(Db.TOWNS[x].pos) == "ash").pick_random()   # they roam the dead lands; other ruins keep theirs in
	spawn_roaming(Db.TOWNS[t].pos, 8, 55, "hollow", {"k":randf_range(.6,1.2),"t":1.0}, "The Hollow")

func story_party(tag: String) -> Party:
	for p: Party in parties: if p.tag == tag: return p
	return null
## A beaten story army must never linger: fighting it again would rewind the story.
func drop_old_story_parties():
	var live := Story.active().map(func(s): return s.id if s.has("kind") else s.at.trim_prefix("#"))
	parties = parties.filter(func(p): return p.tag == "" or p.tag in live or (p.tag == "prince" and stage == "prince"))
func ensure_story_party(tag: String):
	if story_party(tag) or flags.get("due", "") == tag: return
	var p: Party; var s := Story.find(tag)
	if s.has("kind"):
		p = spawn_near(Db.TOWNS[s.near].pos, 12, 24, s.fac, band_size(s.k), band_tier(s.fac, band_size(s.k), s.k), s.band); p.mode = "camp"; p.tag = tag; return
	match tag:
		"crows": p = spawn_near(Db.TOWNS.thornwick.pos + Vector2(20,-8), 0, 7, "bandit", 7, 1.0, "The Crow Gang"); p.mode = "camp"
		"reavers": p = spawn_near(Db.TOWNS.goldhaven.pos + Vector2(12,20), 0, 10, "bandit", 18, 1.9, "Salt Reavers"); p.mode = "camp"
		"risen": p = spawn_near(Db.TOWNS.mosswatch.pos + Vector2(22,6), 0, 10, "hollow", 20, 2.0, "The Drilled Dead"); p.mode = "camp"
		"vashka":
			p = spawn_near(Db.TOWNS.ironpass.pos + Vector2(-8,14), 0, 7, "korr", clampi(int(army.size()*.9), 31, 58), band_tier("korr", clampi(int(army.size()*.9), 31, 58), 1.0, 2.2), "Vashka Dren's host"); p.mode = "camp"
			var v := Db.make_unit("korr", "great", 5); var c := Story.cast_hero("vashka"); v.name = c.name; v.title = "Warlord"; v.head = c.head; v.hair = c.hair; v.skin = c.skin; v.equip = c.equip; v.skills.toughness = 80.0; v.hp = v.max_hp(); p.units[0] = v
		"host": p = spawn_near(Db.TOWNS.highcrown.pos + Vector2(8,-13), 0, 7, "hollow", clampi(int(army.size()*1.05), 48, 76), band_tier("hollow", clampi(int(army.size()*1.05), 48, 76), 1.15, 2.8), "The Hollow host"); p.mode = "camp"
	p.tag = tag

## Story warbands are matched to the company you lead when they appear: k is how much of your strength they bring.
## Tried with real companies, bands of about your own strength are beaten with four in five of yours still standing.
func band_size(k: float) -> int: return clampi(int(k*.85*maxi(9, army.size())), 7, 64)
func band_tier(f: String, n: int, k: float, least := 1.0) -> float:
	var want := 0.0; for h: Hero in army: want += h.power()
	want *= k*.9/n; var t := least
	while t < 4.8:
		var p := 0.0; for h in Db.make_band(f, 10, t): p += h.power()*.1
		if p >= want: break
		t += .3
	return t
func foe(p: Party) -> bool: return hostile(p.fac) or p.tag != ""

## Those who watch the road strike before you reach the gates.
func ambush_check():
	for s in Story.active():
		if s.get("kind","") == "escort" and not flags.has("amb_" + s.id): _ambush(s.at, s.fac, band_size(s.k), s.band, s.id, -1)
	for q in quests: if q.kind == "escort" and not q.has("met") and not q.has("clear"): _ambush(q.to, "bandit", q.n, q.name, "", q.id)
func _ambush(to: String, fac: String, n: int, nm: String, tag: String, qid: int):
	var c: Vector2 = Db.TOWNS[to].pos; var d := c.distance_to(pos)
	if d > 34 or d < 11: return
	if qid < 0: flags["amb_" + tag] = "met"
	else: Jobs.by_id(qid).met = true
	var p := spawn_near(pos + (c - pos).normalized()*8.0, 0, 3, fac, n, band_tier(fac, n, .85), nm); p.tag = tag; p.quest = qid; p.mode = "hunt"
	say("%s are on the road ahead" % (nm.left(1).to_upper() + nm.substr(1)), "crossed-swords")
## Whoever still bars the way into `t`, if you are escorting someone there.
func waylaid(t: String) -> Party:
	for s in Story.active():
		if s.get("kind","") == "escort" and s.at == t and flags.get("amb_" + s.id, "") != "won":
			var p := story_party(s.id)
			if p == null: p = spawn_near(pos, 0, 1, s.fac, band_size(s.k), band_tier(s.fac, band_size(s.k), s.k), s.band); p.tag = s.id; flags["amb_" + s.id] = "met"
			return p
	for q in quests:
		if q.kind == "escort" and q.to == t and not q.has("clear"):
			for p: Party in parties: if p.quest == q.id: return p
			var p := spawn_near(pos, 0, 1, "bandit", q.n, band_tier("bandit", q.n, .85), q.name); p.quest = q.id; q.met = true; return p
	return null

# ---------------------------------------------------------------- story
## Companions speak of their own troubles once they have fought beside you.
func _wake_tales():
	if not tales.is_empty(): return
	for h: Hero in army:
		if Saga.tales.has(h.special) and not flags.has("tale_" + h.special) and h.battles >= 3:
			tales[h.special] = 0; flags["tale_" + h.special] = "on"; var s: Dictionary = Saga.tales[h.special][0]
			say("%s asks a favour: %s" % [h.name, s.goal], "conversation"); note(s.title + ": " + s.goal); if s.at.begins_with("#"): ensure_story_party(s.id)
			return
## A told scene moves its story on.
func advance(id: String):
	if flags.get("due","") == id: flags.erase("due")
	var s := Story.find(id)
	if s.get("tale","") == "":
		if stage == id: set_stage(Story.STAGES[Story.idx(id)+1].id)
		return
	var t: String = s.tale
	if not tales.has(t) or Saga.tales[t][tales[t]].id != id: return
	tales[t] += 1
	if tales[t] >= Saga.tales[t].size(): tales.erase(t); flags["tale_" + t] = "done"; note(s.title + ": it is finished."); morale = minf(100, morale + 10); say(s.title + ": finished", "laurels")
	else:
		var n: Dictionary = Saga.tales[t][tales[t]]; note(n.title + ": " + n.goal); say(n.goal, "scroll-unfurled"); if n.at.begins_with("#"): ensure_story_party(n.id)
	drop_old_story_parties(); changed.emit()
func set_stage(id: String):
	stage = id; var s := Story.stage(); note(s.title + ": " + s.goal)
	drop_old_story_parties()
	if id == "vashka": declare_war("korr")
	if s.at.begins_with("#"): ensure_story_party(s.at.substr(1))
	say(s.goal, "scroll-unfurled"); check_story.call_deferred(); changed.emit()

func check_story():
	if not active: return
	if stage == "gear" and flags.has("equipped") and not flags.has("gear_told"): flags.gear_told = true; say("Your soldiers are armed. Speak to Captain Holt.", "scroll-unfurled")
	if stage == "company" and army.size() >= 14 and renown >= 40: story_scene.emit("letter")
	if stage == "gather" and army.size() >= 32 and renown >= 260: story_scene.emit("siege_news")
	for s in Story.active():
		if s.at.begins_with("#"): ensure_story_party(s.at.substr(1))
		if s.get("kind","") == "grow" and army.size() >= s.army and renown >= s.renown: story_scene.emit(s.id)

func run_do(cmd: String):
	var a := cmd.split(":")
	match a[0]:
		"stage": set_stage(Story.way_to(a[1], stage))
		"next": advance(a[1])
		"judged": for q in quests.duplicate(): if q.kind == "judge" and q.from == flags.get("here",""): finish_quest(q)
		"truce": wars.erase("korr"); say("Safe conduct through Korrath", "scroll-unfurled")
		"morale": morale = minf(100, morale + int(a[1])); say("+%s morale" % a[1], "hearts")
		"rel_here":
			var f: String = towns[flags.get("here","highcrown")].fac
			if rel.has(f): rel[f] = clampi(rel[f] + int(a[1]), -100, 100)
		"flag": flags[a[1]] = a[2]
		"gold": gold += int(a[1]); say("+%s crowns" % a[1], "coins"); Sfx.ui("coin")
		"renown": add_renown(int(a[1])); say("+%s renown" % a[1], "laurels")
		"item": add_item({"id":a[1],"q":int(a[2])}); say("Received " + Db.item_name({"id":a[1],"q":int(a[2])}), "swap-bag"); Sfx.ui("equip")
		"rel": rel[a[1]] = clampi(rel[a[1]] + int(a[2]), -100, 100)
		"war": declare_war(a[1])
		"peace": wars.erase(a[1]); rel[a[1]] = maxi(rel[a[1]], 0)
		"give_recruits":
			for x in ["sword","spear","xbow","great"]:
				var h := Db.make_unit("vale", x, 1); h.equip = {}; join(h)
			for x in ["sword","spear","xbow_light","woodaxe","buckler","roundshield","leather_body","leather_body","cloth_body","iron_head","leather_head","leather_legs","leather_legs","iron_body"]: inv.append({"id":x,"q":1})
			say("Four recruits join you", "rally-the-troops")
	changed.emit()

func declare_war(f: String):
	if not f in wars: wars.append(f); rel[f] = mini(rel.get(f,0), -50); say("War with " + Db.FACTIONS[f].name, "crossed-swords"); note("War with %s." % Db.FACTIONS[f].name)
	if f == "vale" and rel.vale > -50: rel.vale = -50

## Allies who answer the call for the last battles, depending on who you won over.
func allies_for(tag: String) -> Array:
	var o := []
	if tag in ["host","prince"] or tag.begins_with("nor"):
		var who := Db.REALMS.filter(func(f): return f == "vale" or flags.has("ally_" + f))
		for f in who: o.append_array(Db.make_band(f, clampi(int(32.0/who.size()), 4, 8) - (0 if tag in ["host","prince"] else 2), 2.7))
	return o

# ---------------------------------------------------------------- after a battle
func settle(res: Dictionary, p: Party, ctx := {}) -> Dictionary:
	## res: {won, fallen:[Hero], enemy_dead:int, enemy:[Hero], dead_enemy:[Hero]}
	var rep := {"won":res.won,"dead":[],"hurt":[],"loot":[],"gold":0,"renown":0,"gains":[]}
	var med := best("medicine")
	for h: Hero in army: h.battles += 1
	for h: Hero in res.fallen:
		if not h in army: continue
		h.hp = h.max_hp()*.12
		if h.special == "" and randf() < clampf(.42 - med*.0032 - h.sk("toughness")*.0022, .05, .5): army.erase(h); rep.dead.append(h); stats.fallen += 1
		else: rep.hurt.append(h)
	for h: Hero in army:
		var g := 0
		for k in h.gains: g += h.gains[k]
		if g: rep.gains.append([h, h.gains.duplicate()])
		h.gains = {}
	rep.gains.sort_custom(func(a, b): return _sum(a[1]) > _sum(b[1]))
	stats.slain += res.dead_enemy.size()
	me.train("tactics", 10 + res.enemy.size()*.9); me.train("leadership", 3 + res.enemy.size()*.35)
	for h in army: if h.special != "": h.train("medicine", 4.0*res.fallen.size() + 3)
	if res.won:
		stats.won += 1; morale = minf(100, morale + 9)
		var xp := 0.0
		for e: Hero in res.enemy: rep.gold += int(1 + e.level()*randf_range(.5,1.5)); xp += e.power()
		var ratio := clampf(xp/maxf(1.0, res.get("our_power", xp)), .25, 2.2)
		rep.renown = maxi(1, int((2 + res.enemy.size()*.42)*ratio))
		for e: Hero in res.enemy:
			for s in e.equip: if randf() < (.17 if s != "main" else .22): rep.loot.append({"id":e.equip[s].id,"q":mini(e.equip[s].q, 2) if randf() < .9 else e.equip[s].q})
		if randf() < .22 + res.enemy.size()*.006: rep.loot.append(Db.random_item(clampi(2 + int(renown/140.0), 2, 4), .12))
		gold += rep.gold; renown += rep.renown; inv.append_array(rep.loot)
		food += res.enemy.size()*.6
		if p:
			parties.erase(p)
			if p.fac in rel: rel[p.fac] = maxi(-100, rel[p.fac] - 4)
			if p.fac in ["bandit","hollow"]:
				for f in rel: rel[f] = mini(100, rel[f] + 1)
			if p.fac == "hollow" and p.home != "":
				towns[p.home].cleared = day(); for i in 3: var it := Db.random_item(4, .25); rep.loot.append(it); inv.append(it)
				note("You broke the dead of %s and opened its vaults." % Db.TOWNS[p.home].name)
			for q in quests.duplicate():
				if q.kind == "relic" and q.to == p.home and p.home != "": q.have = true; q.text = "You have it. Take it home to %s." % Db.TOWNS[q.from].name; say("You found what was lost", "laurels")
				if q.id != p.quest: continue
				match q.kind:
					"bounty": finish_quest(q)
					"escort": q.clear = true; q.text = "The road is clear. See them to the gates of %s." % Db.TOWNS[q.to].name
					"rescue":
						finish_quest(q); rep.scene = "d_rescue"
						for i in mini(2 + randi()%2, capacity() - army.size()): var h := Db.make_unit("vale", ["sword","spear","xbow"].pick_random(), 1 + randi()%2); h.battles = 0; join(h); rep.joined = rep.get("joined", 0) + 1
			var st := Story.find(p.tag) if p.tag != "" else {}
			if st.get("kind","") == "escort": flags["amb_" + p.tag] = "won"
			elif st.has("kind"): flags.due = p.tag; rep.scene = p.tag
			for s in Story.active(): if s.get("kind","") == "ruin" and s.at == p.home: flags.due = s.id; rep.scene = s.id
			match p.tag:
				"crows": set_stage("crows_done")
				"reavers": set_stage("reavers_done")
				"risen": rep.scene = "ring"
				"vashka": rep.scene = "vashka_won"
				"host": rep.scene = "corvin1"
				"prince": rep.scene = "corvin_won"
		if ctx.has("stage"): flags.due = ctx.stage; rep.scene = ctx.stage
		if ctx.has("job"): finish_quest(ctx.job); rep.scene = "d_defend"
		if ctx.get("siege", "") != "":
			var t: String = ctx.siege; var old: String = towns[t].fac; towns[t].fac = "player"; towns[t].garr = []
			rep.renown += 40; renown += 40; note("You have taken %s." % Db.TOWNS[t].name); say(Db.TOWNS[t].name + " is yours", "castle")
			if holds(old) == 0: note(Db.FACTIONS[old].name + " has no cities left."); wars.erase(old)
	else:
		if ctx.has("job"): Jobs.late(ctx.job)
		if p and Story.find(p.tag).has("kind"): parties.erase(p)   # they regroup, sized to whoever comes back
		if p and p.quest >= 0 and p.mode == "hunt": p.pos = open_spot(Db.TOWNS[Jobs.by_id(p.quest).to].pos, 10, 18); p.mode = "camp"
		stats.lost += 1; morale = maxf(10, morale - 16)
		var lost := int(gold*.25); gold -= lost; rep.gold = -lost
		if not ctx.get("escaped", false):
			var bestt := ""; var bd := 1e9
			for t in Db.TOWNS:
				if Db.TOWNS[t].type == "ruin" or hostile(towns[t].fac): continue
				var d: float = Db.TOWNS[t].pos.distance_to(pos)
				if d < bd: bd = d; bestt = t
			pos = World.gate(bestt); rep.town = bestt; time += 20
			for h: Hero in army: h.hp = maxf(h.hp, h.max_hp()*.35)
	changed.emit(); check_story.call_deferred()
	return rep
func _sum(d: Dictionary) -> int:
	var s := 0
	for k in d: s += d[k]
	return s

## The dead who keep a ruin. They gather again some weeks after being broken.
func ruin_guard(t: String, always := false) -> Party:
	if not always and day() - int(towns[t].get("cleared", -99)) < 21: return null
	for p: Party in parties.duplicate():
		if p.home == t and p.fac == "hollow":
			if not always: return p
			parties.erase(p)   # the story and paid work call for a fair fight, not the hardest one
	var p := spawn_near(Db.TOWNS[t].pos, 0, 1, "hollow", band_size(.9) if always else clampi(int(army.size()*1.15), 14, 60), band_tier("hollow", band_size(.9), .9) if always else 1.8 + minf(1.8, renown/260.0), "The dead of " + Db.TOWNS[t].name)
	p.home = t; p.mode = "camp"; p.pos = Db.TOWNS[t].pos; return p
func garrison(t: String) -> Array:
	if towns[t].garr.is_empty(): towns[t].garr = Db.make_band(towns[t].fac, Db.TOWNS[t].get("garr", 12), 2.5)
	return towns[t].garr

# ---------------------------------------------------------------- saves
func path(slot: String) -> String: return "user://save_%s.dat" % slot
func has_save(slot: String) -> bool: return FileAccess.file_exists(path(slot))
const PLAIN := ["inv","goods","gold","food","renown","morale","time","pos","banner","rel","wars","next_id","stage","flags","quests","journal","stats","tales"]
const MAP := 3                 # saves from smaller maps are moved onto this one
func save_game(slot := "auto") -> bool:
	if not active: return false
	var d := {"v":VERSION,"map":MAP,"army":army.map(func(h): return h.to_dict()),"parties":parties.map(func(p): return p.to_dict()),"towns":{}, "when":Time.get_datetime_string_from_system()}
	for k in PLAIN: d[k] = get(k)
	for t in towns: d.towns[t] = {"fac":towns[t].fac,"day":towns[t].get("day",-9),"stock":towns[t].stock,"board":towns[t].board,"recruits":towns[t].recruits.map(func(h): return h.to_dict()),"cleared":towns[t].get("cleared",-99),"garr":towns[t].garr.map(func(h): return h.to_dict())}
	# write beside, then swap, so a killed app never leaves half a save
	var f := FileAccess.open(path(slot)+".tmp", FileAccess.WRITE)
	if f == null: return false
	f.store_var(d); f.close()
	return DirAccess.rename_absolute(path(slot)+".tmp", path(slot)) == OK
func peek(slot: String) -> Dictionary:
	var f := FileAccess.open(path(slot), FileAccess.READ)
	if f == null: return {}
	var d = f.get_var()
	return d if d is Dictionary and d.has("army") else {}
## Brings older saves in line with the class rules: misfit gear goes to the baggage.
func fit_classes():
	if not flags.has("royal_kit"):
		flags.royal_kit = true; me.arch = Db.HEIR_CLASS[flags.get("back","soldier")]
		for s in me.equip: inv.append(me.equip[s])
		me.equip = Db.best_kit(me.arch); say("The royal armoury has sent you the finest arms of your class.", "crown")
	_heir_staves()
	for h: Hero in army: _strip(h, true)
	for t in towns: for h: Hero in towns[t].recruits: _strip(h, false)
func _strip(h: Hero, keep: bool):
	var armed := h.equip.has("main")   # someone unarmed by choice stays unarmed
	for s in h.equip.keys():
		if Db.can_use(h.arch, h.equip[s].id) or (h == me and h.equip[s].id == "crown_head"): continue
		if keep: inv.append(h.equip[s])
		h.equip.erase(s)
	if armed and not h.equip.has("main"): h.equip.main = {"id":Db.first_arms(h),"q":1}
func _move_to_great_map(old: Dictionary):
	var near := "highcrown"
	for t in old: if Db.TOWNS[t].type != "ruin" and old[t].distance_to(pos) < old[near].distance_to(pos): near = t
	pos = World.gate(near); parties = []; _found_towns(); _populate(); active = true
	for q in quests:
		if q.kind == "deliver": q.due += 8
		if q.kind in ["bounty","rescue"]: Jobs.camp(q)
	check_story()
	say("The realm has grown. You are outside %s." % Db.TOWNS[near].name, "treasure-map")
func load_game(slot: String) -> bool:
	var d := peek(slot)
	if d.is_empty(): return false
	tales = {}
	for k in PLAIN: if d.has(k): set(k, d[k])
	army = d.army.map(func(h): return Hero.from_dict(h)); me = army[0]
	parties = d.parties.map(func(p): return Party.from_dict(p)); towns = {}
	for t in d.towns:
		towns[t] = d.towns[t]; towns[t].recruits = towns[t].recruits.map(func(h): return Hero.from_dict(h)); towns[t].garr = towns[t].garr.map(func(h): return Hero.from_dict(h))
	var r := _first_rel(); r.merge(rel, true); rel = r
	if d.get("map", 1) < MAP: _move_to_great_map(OldPlaces.FIRST if d.get("map", 1) == 1 else OldPlaces.SECOND)
	drop_old_story_parties(); fit_classes(); active = true; changed.emit()
	return true
