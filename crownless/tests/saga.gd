extends Node
## Plays every objective, tale and kind of job through the real screens with a company that cannot lose.
## godot --headless --fixed-fps 20 tests/saga.tscn -- <choice 0|1|2> <first stage or ""> <last stage or ""> [tales] [jobs]
var m; var ch := 0; var bad := 0; var heard := {}; var tw := 0
func w(n := 1): for i in n: await get_tree().process_frame
func no(t): bad += 1; print("BAD ", t)
func press(root: Node, txt: String) -> bool:
	for b in root.find_children("*", "Button", true, false):
		if b.is_queued_for_deletion() or b.disabled: continue
		var ls: Array = [b.text] + b.find_children("*", "Label", true, false).map(func(l): return l.text)
		if ls.any(func(x): return x.begins_with(txt)): b.pressed.emit(); return true
	return false
func strong():
	Game.gold = 20000; Game.food = 900; Game.morale = 90
	while Game.army.size() < 40: Game.join(Db.make_unit("vale", ["sword","spear","xbow","great"].pick_random(), 4))
	for h: Hero in Game.army: for k in Db.COMBAT_IDS + ["strength","toughness","agility"]: h.skills[k] = 100.0
	for h: Hero in Game.army: h.hp = h.max_hp()
func settle():   # play out whatever is on screen
	var n := 0
	while true:
		await w(); n += 1
		if n > 6000: no("stuck at %s: modal %s over %s fade %.2f" % [Game.stage, m.modal.get_children(), m.over.get_children(), m.fade.color.a]); return
		if m.battle:
			if not m.battle.skipping: m.battle._skip()
			continue
		if m.modal.get_child_count() == 0:
			if m.queue.is_empty() and m.fade.color.a < .05: await w(3); if m.modal.get_child_count() == 0 and m.battle == null and m.queue.is_empty(): return
			if not m.queue.is_empty() and m.over.get_child_count(): m.close_over(); m._idle()
			continue
		var c = m.modal.get_child(-1)
		if c is Dialogue:
			heard[m.playing] = 1
			if c.wait_opt: var b: Array = c.opts.get_children().filter(func(x): return not x.is_queued_for_deletion()); b[mini(ch, b.size()-1)].pressed.emit()
			else:
				if c.tw: c.tw.kill()
				c.step()
		elif press(m.modal, "Continue") or press(m.modal, "The road goes on") or press(m.modal, "Fight, and skip") or press(m.modal, "Skip to the end"): pass
		else: m.close_modal()
func ride(t: String): m.close_over(); Game.pos = World.gate(t); m.world.refresh(); m.enter_town(t); await settle()
func once(s: Dictionary):
	strong(); var at: String = s.at
	if s.id == "gear": Game.auto_equip(); await ride("thornwick"); press(m.over, "The Keep"); await settle(); return
	if s.id in ["company","gather"]: Game.renown = maxi(Game.renown, 270); m.close_over(); Game.check_story(); await settle(); return
	if s.id == "prince": await ride("barrow"); if not press(m.over, "Enter the barrow"): no("no way into the barrow")
	if s.id == "prince": await settle(); return
	if s.get("kind","") == "grow": Game.renown = maxi(Game.renown, s.renown); m.close_over(); Game.check_story(); await settle(); return
	if at.begins_with("#"):
		Game.check_story(); var p := Game.story_party(at.substr(1)); if p == null: no(s.id + ": no warband"); return
		m.close_over(); Game.pos = p.pos; m._party_box(p, true); await settle(); return
	await ride(at)
	if Game.stage != s.id and not Story.active().any(func(x): return x.id == s.id): return
	match s.get("kind","talk"):
		"talk": if not press(m.over, "The Keep"): no(s.id + ": no keep row")
		"defend": if not press(m.over, "Stand with"): no(s.id + ": no defend row")
		"duel": if not press(m.over, "Face "): no(s.id + ": no duel row")
		"ruin": if not press(m.over, "Go in among"): no(s.id + ": no ruin row")
		"escort": await ride(at)
	await settle()
func _ready():
	var ar := OS.get_cmdline_user_args(); ch = int(ar[0]); seed(ch + 3); var t0 := Time.get_ticks_msec()
	m = load("res://src/main.tscn").instantiate(); add_child(m); await w(3); m.create(); await w(2); m.cr.back = ["soldier","hunter","scholar"][ch]; m._begin(); await settle()
	Engine.time_scale = 6.0
	if ar.size() > 1 and ar[1] != "": m.close_over(); Game.renown = 200; for f in ["ally_sun","ally_sylv"]: Game.flags[f] = "1"
	if ar.size() > 1 and ar[1] != "": Game.set_stage(ar[1]); await settle()
	var last: String = ar[2] if ar.size() > 2 else ""; var done := 0; var reps := 0; var prev := ""
	while Game.stage != "done" and Game.stage != last and last != "none":
		var id := Game.stage; reps = reps + 1 if id == prev else 0; prev = id
		if reps > 4: no("%s will not finish" % id); break
		await once(Story.stage()); if Game.stage != id: done += 1
	print("walked %d objectives, now at %s, ending %s, allies %s, war %s, day %d" % [done, Game.stage, Game.flags.get("ending","-"), Game.flags.keys().filter(func(k): return k.begins_with("ally")), Game.wars, Game.day()])
	if "tales" in ar:
		for c in Story.COMPANIONS:
			var h := TownScreen.companion_hero(c); h.fac = "player"; h.battles = 5; Game.army = Game.army.slice(0, 40); Game.join(h); Game._wake_tales()
			if not Game.tales.has(c): no("tale of %s did not start" % c); continue
			var k := 0
			while Game.tales.has(c) and k < 6: k += 1; await once(Saga.tales[c][Game.tales[c]])
			if Game.tales.has(c): no("tale of %s will not finish" % c)
			else: print("tale of %s told" % c)
	if "jobs" in ar:
		Game.renown = maxi(Game.renown, 120); m.close_over()
		for kd in ["bounty","deliver","levy","escort","rescue","relic","defend","duel","mystery","supply","judge","judge","judge","judge","judge","judge","judge"]:
			strong(); Game.army = Game.army.slice(0, 40); var t: String = Db.TOWNS.keys().filter(func(x): return Db.TOWNS[x].type == ("city" if randf() < .5 else "village") and not Game.hostile(Game.towns[x].fac)).pick_random(); await ride(t)
			var q := Jobs.make(t, kd); Game.towns[t].board = [q]; var g0 := Game.gold; var r0 := Game.renown
			if m.over.get_child_count() == 0 or not press(m.over, "Notice board"): no("no board in " + t); continue
			await w(2); if not press(m.over, "Accept"): no(kd + ": no accept"); continue
			await settle()
			match q.kind:
				"bounty","rescue":
					var p: Party = Game.parties.filter(func(x): return x.quest == q.id)[0]; m.close_over(); Game.pos = p.pos; m._party_box(p, true); await settle()
				"deliver": await ride(q.to)
				"levy": press(m.over, "Notice board"); await w(2); press(m.over, "Release")
				"escort":
					m.close_over(); var a: Vector2 = Db.TOWNS[q.to].pos; Game.pos = a + (Db.TOWNS[t].pos - a).normalized()*25.0; Game.ambush_check(); var am := Game.parties.filter(func(x): return x.quest == q.id)
					if am.is_empty(): no("no ambush")
					else: m._party_box(am[0], true); await settle()
					await ride(q.to)
				"relic": await ride(q.to); press(m.over, "Search among"); await settle(); await ride(t)
				"defend": press(m.over, "Stand with"); await settle()
				"duel": press(m.over, "Face "); await settle()
				"mystery":
					for x in q.asks.duplicate(): await ride(x)
					await ride(t); press(m.over, "Name the thief"); await w(2)
					if ch == 1: var wr: int = (q.thief+1)%3; q.clear = []; m.over.get_child(-1).go("accuse"); await w(2); press(m.over, q.sus[wr])
					else: press(m.over, q.sus[q.thief])
					await settle()
				"supply": Game.goods[q.good] = q.n; m.over.get_child(-1).go("main"); await w(2); press(m.over, "Hand over"); await settle()
			await w(2)
			if q in Game.quests: no("%s (%s) did not finish" % [kd, q.kind])
			else: print("job %s: %+d crowns %+d renown" % [q.kind, Game.gold - g0, Game.renown - r0])
	print("scenes heard %d, bad %d, %ds" % [heard.size(), bad, (Time.get_ticks_msec()-t0)/1000]); Game.save_game("saga"); get_tree().quit()
