class_name Jobs
extends Object
## Work found on notice boards. Each job is a plain dictionary, so it can be saved as it is.
const KINDS := ["bounty","bounty","deliver","levy","escort","rescue","relic","defend","duel","mystery","supply","judge"]
const NEEDS_CITY := ["levy"]
const ICON := {"bounty":"crossed-swords","deliver":"scroll-unfurled","levy":"rally-the-troops","escort":"run","rescue":"rally-the-troops","relic":"laurels","defend":"castle","duel":"broadsword","mystery":"conversation","supply":"wheat","judge":"crown"}
const DISPUTES := ["well","deserter","goat","mill","healer","soldier"]
const FOLK := ["Wat the cooper","Nell the brewer","Old Hobb","Agnes at the forge","Piers the carter","Joan Fletcher","Simkin the miller","Tilda the midwife","Ralf the shepherd","Margery Stout"]
const GANGS := ["the Red Hand","the Gallows Nine","the Ditch Wolves","Mother Skint's lot","the Unpaid","the Tollmen","the Barefoot Company"]

static func near(t: String, lo: float, hi: float, ok: Callable) -> Array:
	var p: Vector2 = Db.TOWNS[t].pos
	return Db.TOWNS.keys().filter(func(x): var d: float = Db.TOWNS[x].pos.distance_to(p); return x != t and d >= lo and d <= hi and ok.call(x))
static func open(x: String) -> bool: return Db.TOWNS[x].type != "ruin" and not Game.hostile(Game.towns[x].fac)

static func make(t: String, k := "") -> Dictionary:
	var T := Db.TOWNS; var here: String = T[t].name; var n0 := Game.army.size()
	if k == "": k = KINDS.pick_random()
	var o := {"kind":k,"from":t,"id":Game.next_id}
	match k:
		"bounty":
			o.n = clampi(int(n0*randf_range(.6,1.1)), 5, 34); o.gold = 50 + o.n*11; o.renown = 4 + o.n/3; o.name = GANGS.pick_random()
			o.title = "Bounty: " + o.name; o.text = "About %d outlaws are robbing the roads near %s. Bring proof they have stopped." % [o.n, here]
		"deliver":
			var c := near(t, 0, 125, open)
			if c.is_empty(): return make(t, "bounty")
			o.to = c.pick_random(); var dist: float = T[t].pos.distance_to(T[o.to].pos); o.gold = 40 + int(dist*1.5); o.renown = 4; o.due = 0
			o.days = 3 + int(dist/22.0); o.title = "Dispatch to " + T[o.to].name; o.text = "A sealed chest must reach %s within %d days. Do not open it. Do not ask." % [T[o.to].name, o.days]
		"levy":
			o.n = 2 + randi()%2; o.lvl = 10 + int(Game.renown/40.0); o.gold = o.n*(70 + o.lvl*6); o.renown = 9
			o.title = "Trained hands wanted"; o.text = "The watch at %s will pay well for %d soldiers of level %d or better, released into their service." % [here, o.n, o.lvl]
		"escort":
			var c := near(t, 30, 130, open).filter(func(x): return T[x].type == "city")
			if c.is_empty(): return make(t, "bounty")
			o.to = c.pick_random(); var dist: float = T[t].pos.distance_to(T[o.to].pos); o.n = clampi(int(n0*randf_range(.6,1.0)), 5, 34); o.gold = 70 + int(dist*1.2) + o.n*7; o.renown = 6 + o.n/4; o.name = GANGS.pick_random()
			o.title = "Safe passage to " + T[o.to].name; o.text = "Travellers from %s need an escort to %s. Someone is watching that road, so expect a fight before the gates." % [here, T[o.to].name]
		"rescue":
			o.n = clampi(int(n0*randf_range(.65,1.05)), 5, 34); o.gold = 30 + o.n*7; o.renown = 7 + o.n/3; o.name = GANGS.pick_random()
			o.title = "Held for ransom"; o.text = "%s took prisoners from %s and are camped nearby. Break the camp and bring them out. Some may want to join you." % [o.name.left(1).to_upper() + o.name.substr(1), here]
		"relic":
			var c := near(t, 0, 200, func(x): return T[x].type == "ruin" and x != "barrow")
			if c.is_empty(): return make(t, "bounty")
			c.sort_custom(func(a, b): return T[a].pos.distance_to(T[t].pos) < T[b].pos.distance_to(T[t].pos)); o.to = c[randi() % mini(2, c.size())]
			o.gold = 170 + mini(200, Game.renown/3); o.renown = 14; o.title = "Lost in " + T[o.to].name.replace("The ", "the "); o.text = "Something precious to %s lies in %s, among the dead. Go in, take it back, and bring it home." % [here, T[o.to].name.replace("The ", "the ")]
		"defend":
			o.n = clampi(int(n0*randf_range(.85,1.25)), 6, 42); o.gold = 45 + o.n*9; o.renown = 8 + o.n/3; o.days = 2; o.due = 0
			o.title = "Stand with " + here; o.text = "About %d raiders will come for %s within two days. The villagers will fight beside you if you stay." % [o.n, here]
		"duel":
			o.arch = ["sword","great","rogue","spear"].pick_random(); o.name = "Ser " + Db.rand_name(randf() < .45); o.gold = 60 + int(Game.me.level()*4); o.renown = 8
			o.title = "A challenge from " + o.name; o.text = "Single combat with blunted steel, in the yard at %s. You alone, with what you carry. Nobody dies of it." % here
		"mystery":
			var c := near(t, 0, 90, open); c.sort_custom(func(a, b): return T[a].pos.distance_to(T[t].pos) < T[b].pos.distance_to(T[t].pos)); c = c.slice(0, 5); c.shuffle()
			if c.size() < 2: return make(t, "bounty")
			var f := FOLK.duplicate(); f.shuffle(); o.sus = f.slice(0, 3); o.thief = randi() % 3; o.asks = c.slice(0, 2); o.clear = []; o.gold = 130 + mini(120, Game.renown/4); o.renown = 10
			o.title = "Who robbed %s?" % here; o.text = "It was %s, %s or %s. Ask in %s and %s, then come back and name the thief." % [o.sus[0], o.sus[1], o.sus[2], T[o.asks[0]].name, T[o.asks[1]].name]
		"supply":
			o.good = ["grain","salt","furs","iron_ore","ale"].filter(func(g): return T[t].get("makes","") != g).pick_random(); o.n = randi_range(4, 8); o.gold = int(Db.GOODS[o.good][2]*o.n*1.9) + 30; o.renown = 7
			o.title = "%s has run out" % here; o.text = "Bring %d loads of %s to %s. City markets sell it, cheapest where it is made." % [o.n, Db.GOODS[o.good][0].to_lower(), here]
		"judge":
			var used: Array = Game.flags.get("judged", []); var c := DISPUTES.filter(func(x): return not x in used)
			if c.is_empty(): return make(t, "bounty")
			o.case = c.pick_random(); o.gold = 30; o.renown = 4; o.title = "A quarrel in " + here; o.text = "Two sides, no peace, and nobody local they will both listen to. Hear them out and give judgement."
	Game.next_id += 1; return o

static func accept(q: Dictionary):
	Game.quests.append(q); Game.towns[q.from].board.erase(q)
	if q.kind in ["bounty","rescue"]: camp(q)
	if q.has("days"): q.due = Game.day() + q.days
	Game.note("Took work: " + q.title); Game.changed.emit()
static func camp(q: Dictionary):
	var p := Game.spawn_near(Db.TOWNS[q.from].pos, 13, 24, "bandit", q.n, 1.0 + minf(2.2, Game.renown/170.0), q.name); p.quest = q.id; p.mode = "camp"
## What the client says when you take the job.
static func intro(q: Dictionary) -> Array:
	var id: String = "q_" + q.kind
	if Story.TALK.has(id + "2") and randf() < .5: id += "2"
	return [id, "j_" + q.case] if q.kind == "judge" else [id]
static func late(q: Dictionary):
	Game.quests.erase(q); Game.say("Too late: " + q.title, "scroll-unfurled")
	if q.kind == "defend":
		var f: String = Game.towns[q.from].fac; Game.towns[q.from].recruits = []; Game.note("%s was raided, and you were not there." % Db.TOWNS[q.from].name)
		if Game.rel.has(f): Game.rel[f] = maxi(-100, Game.rel[f] - 8)
static func by_id(id: int) -> Dictionary:
	for q in Game.quests: if q.id == id: return q
	return {}
## Where a job wants you next: a settlement, or "" when a marked warband is the target.
static func goal(q: Dictionary) -> String:
	match q.kind:
		"deliver","escort": return q.to
		"relic": return q.from if q.has("have") else q.to
		"mystery": return q.asks[0] if not q.asks.is_empty() else q.from
		"bounty","rescue": return ""
	return q.from
## Scenes and payments due on entering a settlement.
static func arrive(t: String) -> Array:
	var o := []
	for q in Game.quests.duplicate():
		match q.kind:
			"deliver": if q.to == t: Game.finish_quest(q)
			"escort": if q.to == t and q.has("clear"): Game.finish_quest(q); o.append("d_escort")
			"relic": if q.from == t and q.has("have"): Game.finish_quest(q); o.append("d_relic")
			"mystery":
				if t in q.asks:
					q.asks.erase(t); var left := [0,1,2].filter(func(i): return i != q.thief and not i in q.clear); var i: int = left.pick_random(); q.clear.append(i)
					o.append("c_1" if q.clear.size() == 1 else "c_2"); q.text = "It was not %s. %s" % [" or ".join(q.clear.map(func(k): return q.sus[k])), "Go back to %s and name the thief." % Db.TOWNS[q.from].name if q.asks.is_empty() else "Ask in %s next." % Db.TOWNS[q.asks[0]].name]
					Game.say("It was not " + q.sus[i], "conversation"); Game.note("%s: it was not %s." % [q.title, q.sus[i]])
	return o
static func accuse(q: Dictionary, i: int) -> String:
	if i == q.thief: Game.finish_quest(q); return "d_right"
	Game.quests.erase(q); Game.note("%s: you named the wrong one." % q.title); var f: String = Game.towns[q.from].fac
	if Game.rel.has(f): Game.rel[f] = maxi(-100, Game.rel[f] - 6)
	return "d_wrong"
static func supply(q: Dictionary) -> bool:
	if Game.goods.get(q.good, 0) < q.n: return false
	Game.goods[q.good] -= q.n; Game.finish_quest(q); return true
