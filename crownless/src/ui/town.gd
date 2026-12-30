class_name TownScreen
extends Control
## A settlement: keep, market, muster, tavern, notice board, healer.
signal closed
signal talk(scene: String)
signal assault(town: String)
signal market(town: String)
signal duty(kind: String, stage: Dictionary, job: Dictionary)
signal scenes(ids: Array)
var t := ""; var d: Dictionary; var s: Dictionary; var body: VBoxContainer; var page := "main"
func _ready():
	UI.full(self); theme = UI.theme(); mouse_filter = MOUSE_FILTER_STOP; d = Db.TOWNS[t]; s = Game.towns[t]
	body = UI.v([], 10); var p := UI.panel(body, 18); p.set_anchors_preset(PRESET_RIGHT_WIDE); p.offset_left = -690; p.offset_top = 24; p.offset_bottom = -24; p.offset_right = -30; add_child(p)
	p.modulate.a = 0; create_tween().tween_property(p, "modulate:a", 1.0, .3); draw_page()
func go(p: String): page = p; draw_page()
func _leave():
	if page == "main": closed.emit()
	else: go("main")
func _visit_keep(sc: String):
	if sc != "": talk.emit(sc)
	else: go("keep")
func _exit_tree(): Voice.stop()
## A line spoken aloud, written only when it could not be heard.
func _spoken(w: String, words: String):
	var c := Voice.caption(w, Story.fill(words))
	if c != "": body.add_child(UI.para("\"%s\"" % c, 25))
	else: body.add_child(UI.h([UI.button("Hear that again", func(): Voice.say(w, Story.fill(words)), "conversation"), UI.fill()]))
func draw_page():
	UI.clear(body); var fc: Color = Game.banner if s.fac == "player" else Db.FACTIONS[s.fac].color
	var dot := ColorRect.new(); dot.color = fc; dot.custom_minimum_size = Vector2(12, 44)
	body.add_child(UI.h([dot, UI.label(d.name, 42, UI.GOLD, "serif"), UI.fill(), UI.h([UI.icon("two-coins", 38), UI.label(str(Game.gold), 27, UI.TEXT, "bold")], 6)]))
	var fr := Db.FACTIONS[s.fac].name as String if s.fac != "player" else "Held by you"
	if page == "main": body.add_child(UI.label(fr + ("   Standing %+d" % Game.rel[s.fac] if Game.rel.has(s.fac) else ""), 23, UI.DIM)); body.add_child(UI.para(d.desc, 25)); body.add_child(UI.rule())
	if page == "main":   # the list scrolls when a town wants many things of you at once
		var whole := body; body = UI.v([], 10); _main(); whole.add_child(UI.scroll(body)); body = whole
	else: call("_" + page)
	if page == "healer": body.add_child(UI.tall(UI.gap()))
	body.add_child(UI.button("Leave" if page == "main" else "Back", _leave, "exit-door" if page == "main" else "return-arrow"))
func _row(ic: String, a: String, b: String, cb: Callable, hot := false):
	var la := UI.label(a, 27, UI.GOLD if hot else UI.TEXT, "bold"); var lb := UI.label(b, 21, UI.DIM)
	for l in [la, lb]: l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS; l.clip_text = true
	body.add_child(UI.card(UI.h([UI.icon(ic, 58, UI.GOLD if hot else UI.DIM), UI.grow(UI.v([la, lb], 0))], 18), cb, hot, 7))
## What the story, your companions and the people here want of you in this place.
func _duties():
	for s in Story.active():
		if s.get("at","") != t: continue
		match s.get("kind",""):
			"defend": _row("castle", "Stand with " + d.name, s.band + " are coming", func(): duty.emit("defend", s, {}), true)
			"duel": _row("broadsword", "Face " + s.band, "Single combat. You alone", func(): duty.emit("duel", s, {}), true)
			"ruin": _row("crossed-swords", "Go in among the dead", s.goal, func(): duty.emit("ruin", s, {}), true)
	for q in Game.quests:
		if q.kind == "relic" and q.to == t and not q.has("have"): _row("laurels", "Search among the dead", q.title, func(): duty.emit("ruin", {"at":t}, q), true)
		if q.from != t: continue
		match q.kind:
			"defend": _row("castle", "Stand with " + d.name, "The raiders are close. Due by day %d" % q.due, func(): duty.emit("defend", {}, q), true)
			"duel": _row("broadsword", "Face " + q.name, "Single combat. You alone", func(): duty.emit("duel", {}, q), true)
			"judge": _row("crown", "Hear the quarrel", "They are waiting for your judgement", func(): scenes.emit(["j_" + q.case]), true)
			"mystery": _row("conversation", "Name the thief", "You have asked everyone" if q.asks.is_empty() else "Still to ask in " + " and ".join(q.asks.map(func(x): return Db.TOWNS[x].name)), func(): go("accuse"), q.asks.is_empty())
			"supply":
				var have: int = Game.goods.get(q.good, 0); _row("wheat", "Hand over the supplies", "%s: you carry %d of %d" % [Db.GOODS[q.good][0], have, q.n], func():
					if Jobs.supply(q): scenes.emit(["d_supply"])
					else: Game.say("You need %d loads." % q.n, "wheat"), have >= q.n)
func _accuse():
	var l := UI.v([], 12)
	for q in Game.quests:
		if q.kind != "mystery" or q.from != t: continue
		l.add_child(UI.label(q.title, 28, UI.GOLD, "serif")); l.add_child(UI.para(q.text, 24, UI.DIM))
		for i in 3: var b := UI.button(q.sus[i] + ("   (cleared)" if i in q.clear else ""), func(): scenes.emit([Jobs.accuse(q, i)])); b.disabled = i in q.clear; l.add_child(b)
	body.add_child(UI.scroll(l))
func _main():
	if d.type == "ruin":
		_duties()
		if t != "barrow":
			if body.find_children("*", "Button", true, false).size() > 0: return   # one way in is enough
			if Game.day() - int(s.get("cleared", -99)) < 21: body.add_child(UI.para("You have broken the dead here and emptied the vaults. Something will find its way back in time.", 25, UI.DIM))
			else: _row("crossed-swords", "Go in among the dead", "Good arms were buried here, and so were their owners", func(): assault.emit(t), true)
			return
		if Game.stage == "prince": _row("crossed-swords", "Enter the barrow", "Your brother is waiting. So are his.", func(): assault.emit(t), true)
		else: body.add_child(UI.para("The doors of the barrow are shut and something behind them is not asleep. Not yet.", 25, UI.DIM))
		return
	_duties()
	if Game.hostile(s.fac):
		if Story.scene_at(t) != "": _row("castle", "The Keep", "You are expected, under a flag of truce", _visit_keep.bind(Story.scene_at(t)), true)
		body.add_child(UI.para("The gates are barred against you. About %d soldiers hold the wall." % Game.garrison(t).size() if d.type == "city" else "Shutters close as you pass. No one here will trade with you while the war lasts.", 25))
		if d.type == "city": _row("crossed-swords", "Storm the walls", "Take the city, if your company is strong enough", func(): assault.emit(t), true)
		return
	var sc := Story.scene_at(t)
	if d.type == "city": _row("castle", "The Keep", Story.CAST[d.lord].name if d.get("lord","") != "" and s.fac == d.fac else "The castellan", _visit_keep.bind(sc), sc != "")
	if d.type == "city": _row("market", "Market", "Arms, armour, food and trade goods", func(): market.emit(t))
	else: _row("wheat", "Buy provisions", "20 days' food for one soldier: %d crowns" % _food_price(), func(): _buy_food())
	_row("barracks3", "Recruit", "%d willing to follow you" % s.recruits.size(), func(): go("recruit"))
	var cid := _companion(); _row("tavern", "Tavern", "Someone here is asking about you" if cid != "" else "Rumours and warm benches", func(): go("tavern"), cid != "")
	_row("scroll-unfurled", "Notice board", ["Nothing posted","One job posted"][s.board.size()] if s.board.size() < 2 else "%d jobs posted" % s.board.size(), func(): go("board"))
	_row("church", "Healer and yard", "Mend the wounded, drill the able", func(): go("healer"))
func _food_price() -> int: return 12 if d.get("makes","") == "grain" or d.type == "village" else 17
func _buy_food():
	var c := _food_price()
	if Game.gold < c: Game.say("Not enough coin.", "two-coins"); return
	Game.gold -= c; Game.food += 20; Sfx.ui("coin"); Game.changed.emit(); draw_page()
func _keep():
	var l: String = d.get("lord","")
	if l != "" and s.fac == d.fac:
		body.add_child(UI.figure(Story.cast_hero(l), Vector2(600, 330), true, "Idle")); body.add_child(UI.label(Story.CAST[l].name, 29, UI.GOLD, "serif")); var x: Array = Saga.lines("i_" + l).pick_random(); _spoken(x[0], x[1])
	else: body.add_child(UI.para("The castellan bows a careful distance and reports the walls sound, the granary half full, and the rats fully employed." if s.fac != "player" else "Your banner hangs over the hall. The city pays you %d crowns a day." % (45*d.size), 26))
	if s.fac in Game.rel:
		var c := 150
		_row("trade", "Offer a gift", "%d crowns to improve your standing" % c, func():
			if Game.gold < c: Game.say("Not enough coin.", "two-coins"); return
			Game.gold -= c; Game.rel[s.fac] = mini(100, Game.rel[s.fac] + 8); Sfx.ui("coin"); Game.changed.emit(); draw_page())
	body.add_child(UI.tall(UI.gap()))
func _recruit():
	body.add_child(UI.label("Recruits   %d of %d places filled" % [Game.army.size(), Game.capacity()], 25, UI.DIM)); var l := UI.v([], 8)
	for h: Hero in s.recruits:
		var c := h.hire_cost(); var top := []; for k in Db.main_skills(h): top.append("%s %d" % [Db.SKILLS[k][0], int(h.sk(k))])
		var b := UI.button(str(c), func():
			if Game.army.size() >= Game.capacity(): Game.say("You can lead no more yet. Raise Leadership or renown.", "rally-the-troops"); return
			if Game.gold < c: Game.say("Not enough coin.", "two-coins"); return
			Game.gold -= c; s.recruits.erase(h); Game.join(h); Sfx.ui("equip"); Game.check_story(); draw_page(), "two-coins", true); b.custom_minimum_size.x = 130
		l.add_child(UI.panel(UI.h([UI.class_badge(h.arch, 52), UI.grow(UI.v([UI.label(h.name, 24, UI.TEXT, "bold"), UI.label("%s, level %d   %s" % [Db.class_text(h), h.level(), top[0]], 20, UI.DIM)], 0)), b], 14), 10, "card"))
	if s.recruits.is_empty(): l.add_child(UI.para("No one left to ask. Come back in a few days.", 24, UI.DIM))
	body.add_child(UI.scroll(l))
func _companion() -> String:
	for c in Story.COMPANIONS: if Story.COMPANIONS[c].town == t and not Game.flags.has("comp_" + c) and Story.past("gear"): return c
	return ""
static func companion_hero(id: String) -> Hero:
	var c: Dictionary = Story.COMPANIONS[id]; seed(hash(id)); var h := Db.make_unit("player", c.arch, c.tier); randomize()
	h.name = c.name; h.title = c.title; h.female = c.female; h.head = c.head; h.hair = c.hair; h.skin = c.skin; h.special = id; h.equip.erase("head")
	for k in Db.main_skills(h): h.skills[k] = maxf(h.skills[k], 34.0)
	h.skills[{"amity":"medicine","bjarke":"toughness","sefa":"barter","tobias":"scouting","ilse":"agility","dregan":"tactics"}[id]] = 32.0; h.hp = h.max_hp(); return h
func _tavern():
	var id := _companion()
	if id != "":
		var c: Dictionary = Story.COMPANIONS[id]; var h := companion_hero(id)
		body.add_child(UI.figure(h, Vector2(600, 220), true, "Idle")); body.add_child(UI.label("%s, %s" % [c.name, c.title], 27, UI.GOLD, "serif")); _spoken(id, Saga.lines("s_" + id)[0][1]); body.add_child(UI.para(c.bio + " Companions never die in battle and take no wage.", 21, UI.DIM))
		body.add_child(UI.button("Take into service for %d crowns" % c.cost, func():
			if Game.army.size() >= Game.capacity(): Game.say("You can lead no more yet.", "rally-the-troops"); return
			if Game.gold < c.cost: Game.say("Not enough coin.", "two-coins"); return
			Game.gold -= c.cost; Game.flags["comp_"+id] = true; h.fac = "player"; Game.join(h); Game.note(c.name + " joined your company."); Sfx.ui("level"); draw_page(), "conversation", true))
	else:
		var r := Saga.lines("r_town"); var x: Array = r[(Game.day() + hash(t)) % r.size()]; body.add_child(UI.icon("beer-stein", 90, UI.GOLD)); _spoken(x[0], x[1])
	body.add_child(UI.tall(UI.gap()))
	body.add_child(UI.button("Buy a round: %d crowns, lifts morale" % (Game.army.size()*2), func():
		var c := Game.army.size()*2
		if Game.gold < c: Game.say("Not enough coin.", "two-coins"); return
		Game.gold -= c; Game.morale = minf(100, Game.morale + 12); Sfx.ui("shout"); Game.changed.emit(); draw_page()))
func _board():
	var l := UI.v([], 10)
	for q in s.board: l.add_child(UI.panel(UI.v([UI.h([UI.icon(Jobs.ICON[q.kind], 40), UI.label(q.title, 26, UI.TEXT, "bold")], 10), UI.para(q.text, 23, UI.DIM), UI.h([UI.icon("two-coins", 24), UI.label("%d crowns, %d renown" % [q.gold, q.renown], 23, UI.GOLD, "bold"), UI.fill(), UI.button("Accept", func(): Jobs.accept(q); Sfx.ui("open"); scenes.emit(Jobs.intro(q)))])], 6), 16, "card"))
	for q in Game.quests:
		if q.kind == "levy" and q.from == t:
			var c := Game.army.filter(func(h): return h.special == "" and h.level() >= q.lvl); c.sort_custom(func(a, b): return a.level() < b.level())
			var b := UI.button("Release %d soldiers" % q.n, func():
				for h in c.slice(0, q.n): Game.army.erase(h)
				Game.finish_quest(q); draw_page(), "", true); b.disabled = c.size() < q.n
			l.add_child(UI.panel(UI.v([UI.label(q.title, 25, UI.GOLD, "bold"), UI.para("You have %d soldiers of level %d or better." % [c.size(), q.lvl], 22, UI.DIM), b], 6), 16))
	if l.get_child_count() == 0: l.add_child(UI.para("Nothing but an old notice about a goat.", 25, UI.DIM))
	body.add_child(UI.scroll(l))
func _healer():
	var c := Game.heal_cost()
	if c > 0: _row("medical-pack", "Mend the company", "%d crowns, everyone back to full health" % c, func():
		if Game.gold < c: Game.say("Not enough coin.", "two-coins"); return
		Game.gold -= c; for h: Hero in Game.army: h.hp = h.max_hp()
		Sfx.ui("heal"); Game.changed.emit(); draw_page())
	else: body.add_child(UI.para("The healer looks your people over and finds nothing worth charging for.", 25, UI.DIM))
	var k := Game.army.size()*4
	_row("sword-brandish", "Drill for a day", "%d crowns. Everyone practises with what they carry" % k, func():
		if Game.gold < k: Game.say("Not enough coin.", "two-coins"); return
		Game.gold -= k; Game.pass_hours(12); var up := 0
		for h: Hero in Game.army:
			h.gains = {}; h.train(h.weapon().skill, 5.0); h.train("strength", 2.5); h.train("agility", 2.5); h.train("toughness", 1.5); if h.equip.has("off"): h.train("shield", 4)
			for g in h.gains: up += h.gains[g]
			h.gains = {}
		Sfx.ui("level"); Game.say("Drill done: %d skill levels gained" % up, "strong"); Game.changed.emit(); draw_page())
	_row("campfire", "Rest until morning", "Free. Wounds knit slowly", func(): Game.pass_hours(fposmod(31.0 - Game.hour(), 24.0) if fposmod(31.0 - Game.hour(), 24.0) > 1 else 24.0); Game.say("Morning, day %d" % Game.day(), "sun"); draw_page())
