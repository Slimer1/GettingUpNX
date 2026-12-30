extends Node
## Headless bot: plays the campaign through the real main scene. godot --headless --fixed-fps 20 tests/play.tscn -- <seed> [seconds] [resume]
var m; var t0 := 0; var limit := 55.0; var last := ""; var fights := [0,0]; var log_n := 0; var choice := 0
func say(s): print("d%-3d %-12s army %2d/%2d pow %5.1f gold %5d ren %3d food %3d  %s" % [Game.day(), Game.stage, Game.army.size(), Game.capacity(), Game.army_power(), Game.gold, Game.renown, int(Game.food), s])
func over() -> bool: return (Time.get_ticks_msec()-t0)/1000.0 > limit
func w(n := 1): for i in n: await get_tree().process_frame
func click(root: Node, txt: String) -> bool:
	for b in root.find_children("*", "Button", true, false):
		if (b as Button).text.begins_with(txt) and not b.disabled: b.pressed.emit(); return true
	return false
func settle_ui():
	## clear dialogue, battles and reports until the map is free or a town is open
	var n := 0
	while not over():
		await w(); n += 1
		if n > 3000:
			var c0 = m.modal.get_child(-1) if m.modal.get_child_count() else null
			say("STUCK in ui: modal %s over %s queue %s playing '%s' fade %.2f met %s inparties %s hunt %s texts %s" % [c0, m.over.get_children(), m.queue, m.playing, m.fade.color.a, met, met in Game.parties, hunt, c0.find_children("*","Button",true,false).map(func(b): return b.text) if c0 else []]); return
		if m.battle: if not m.battle.skipping: m.battle._skip()
		if m.battle: continue
		if m.modal.get_child_count() == 0:
			if m.queue.is_empty() and m.fade.color.a < .5: return
			if m.over.get_child_count(): click(m.over, "Leave")   # scenes wait until you step out of town
			continue
		var c = m.modal.get_child(-1)
		if c is Dialogue:
			if c.tw: c.tw.kill()
			if c.wait_opt: c.wait_opt = false; var o: Array = c.S[c.i-1].opt; c._jump(o[choice % o.size()][1])
			c.step()
		elif not click(m.modal, "Continue") and not click(m.modal, "The road goes on"):
			var p = met; met = null
			if p == null: for x in Game.parties: if x.mode != "camp" and Game.foe(x) and x.pos.distance_to(Game.pos) < .1: p = x
			if p == null: for x in Game.parties: if (x.tag != "" or x.quest >= 0) and x.pos.distance_to(Game.pos) < .1: p = x
			if p == null: click(m.modal, "Leave them"); click(m.modal, "Ride on"); m.close_modal() if m.modal.get_child_count() else null; continue
			if Game.foe(p) or p == hunt:
				if Game.army_power()/maxf(.1, p.power()) > .85 or p == hunt or p.mode == "hunt": fights[0] += 1; var won0: int = Game.stats.won; m.fight(p, true); await w(3); while m.battle == null and not over(): await w()
				else: m._withdraw(p)
			else: p.cool = 5; m.close_modal()
func start(resume: bool):
	if resume: Game.load_game("bot"); m.start_world(); return
	m.create(); await w(2); m.cr.back = ["soldier","hunter","scholar","courtier"][choice % 4]; m._begin()
var lost_at := {}
func press(root: Node, txt: String) -> bool:
	for b in root.find_children("*", "Button", true, false):
		if not b.is_queued_for_deletion() and not b.disabled and b.find_children("*", "Label", true, false).any(func(l): return l.text.begins_with(txt)): b.pressed.emit(); return true
	return false
## Story duties inside a settlement. False if the company is not ready for it yet.
func duty(s: Dictionary) -> bool:
	var need: float = float(lost_at.get(s.id, 0))*1.15
	if Game.army_power() < need: return false
	var won: int = Game.stats.won; var id: String = Game.stage; hunt = null
	if s.kind == "ruin":
		var g := Game.ruin_guard(s.at, true)
		if Game.army_power()/g.power() < 1.1: Game.parties.erase(g); return false
		met = g; hunt = g
	if not press(m.over, {"defend":"Stand with","duel":"Face ","ruin":"Go in among"}[s.kind]): say("NO ROW %s labels %s modal %s" % [s.id, m.over.find_children("*","Label",true,false).map(func(l): return l.text.left(24)), m.modal.get_children()]); return false
	await w(2); click(m.modal, "Skip to the end"); await settle_ui(); fights[0] += 1
	await w(4); await settle_ui()
	if Game.stage == id: lost_at[s.id] = Game.army_power(); say("lost at %s (%s)" % [s.id, s.kind])
	return true
var met = null; var hunt = null
func travel(pos: Vector2, town := "", p = null):
	m.close_over(); m._idle(); hunt = p; var n := 0; m.world.go_to(p.pos if p else pos, town, p)
	while not over():
		await w(); n += 1
		for k in 12:   # many small steps per frame: same rules, less waiting
			if m.world.busy or not m.world.moving or m.modal.get_child_count() or m.over.get_child_count(): break
			m.world._advance(.2)
		if m.modal.get_child_count() or m.battle:
			var had = met; await settle_ui()
			if had == p and p != null: return
			if m.over.get_child_count(): return
			m.world.go_to(p.pos if p else pos, town, p)
		if m.over.get_child_count(): return
		if p and not p in Game.parties: return
		if n % 200 == 0: m.world.go_to(p.pos if p else pos, town, p)
		if n > 9000: say("STUCK travelling to %s %s from %s busy %s wait %s path %d over %d queue %s battle %s" % [town, pos, Game.pos, m.world.busy, m.world.waiting, m.world.path.size(), m.over.get_child_count(), m.queue, m.battle]); return
func near(filter: Callable) -> String:
	var b := ""; var bd := 1e9
	for t in Db.TOWNS:
		if Db.TOWNS[t].type == "ruin" or Game.hostile(Game.towns[t].fac) or not filter.call(t): continue
		var d: float = Db.TOWNS[t].pos.distance_to(Game.pos)
		if d < bd: bd = d; b = t
	return b
func shop():
	var t: String = m.cur_town
	if t == "" or m.over.get_child_count() == 0: return
	var s: Dictionary = Game.towns[t]; var scr = m.over.get_child(-1)
	var junk: Array; Game.auto_equip()
	junk = Game.inv.duplicate(); for x in junk: Game.gold += Game.price_sell(x); Game.inv.erase(x)
	if Game.gold >= Game.heal_cost(): Game.gold -= Game.heal_cost(); for h in Game.army: h.hp = h.max_hp()
	while Game.food < Game.army.size()*8 and Game.gold > 17: Game.gold -= 17; Game.food += 20
	for h in s.recruits.duplicate():
		if Game.army.size() < Game.capacity() and Game.gold > h.hire_cost() + Game.army.size()*8: Game.gold -= h.hire_cost(); s.recruits.erase(h); Game.join(h)
	for it in s.stock.duplicate():
		var pr := Game.price_buy(it); if pr < Game.gold*.35 and Game.gold > 250 and Db.items[it.id].tier >= 2: Game.gold -= pr; s.stock.erase(it); Game.add_item(it)
	Game.auto_equip()
	for q in s.board.duplicate(): if q.kind in ["bounty","deliver","escort","rescue"] and Game.quests.size() < 4: Jobs.accept(q)
	Game.check_story(); await w(3); await settle_ui()
	if is_instance_valid(scr) and scr is TownScreen and scr.is_inside_tree(): scr.go("main")
func _ready():
	var ar := OS.get_cmdline_user_args(); seed(int(ar[0])); choice = int(ar[0]); if ar.size() > 1: limit = float(ar[1])
	t0 = Time.get_ticks_msec();
	m = load("res://src/main.tscn").instantiate(); add_child(m); await w(3); await start(ar.size() > 2)
	m.world.met.connect(func(p): met = p); await settle_ui()
	while not over() and Game.stage != "done":
		if Game.stage != last:
			last = Game.stage; say("")
			var a := JSON.stringify(Game.army.map(func(h): return h.to_dict())); var g0 := Game.gold; Game.save_game("bot"); var ok: bool = Game.load_game("bot"); var b := JSON.stringify(Game.army.map(func(h): return h.to_dict()))
			if not ok or a != b or g0 != Game.gold: say("SAVE MISMATCH")
			m.start_world(); m.world.met.connect(func(p): met = p); met = null; hunt = null; await w(2); await settle_ui()
			if Game.stage != last: continue
		var at: String = Story.stage().at; var hurt := 0; for h: Hero in Game.army: if h.hp < h.max_hp()*.6: hurt += 1
		if hurt > Game.army.size()*.3 or (Game.food < Game.army.size()*2 and Game.gold > 40):
			var t := near(func(x): return true); await travel(Db.TOWNS[t].pos, t)
			if m.over.get_child_count(): await shop(); if hurt: Game.pass_hours(12); for h in Game.army: h.hp = minf(h.max_hp(), h.hp + h.max_hp()*.3)
			m.close_over(); continue
		if Game.stage == "gear": Game.auto_equip(); at = "thornwick"
		if at != "" and not at.begins_with("#"):
			await travel(Db.TOWNS[at].pos, at)
			if at == "barrow":
				if m.over.get_child_count():
					if Game.army_power() < 60 and false: pass
					m._assault("barrow"); await w(2); hunt = Game.story_party("prince"); met = hunt; await settle_ui()
				continue
			var sc := Story.scene_at(at)
			if m.cur_town == at and sc != "": UI.clear(m.over); m._scene(sc); await settle_ui()
			var st := Story.stage()
			if m.cur_town == at and st.at == at and st.get("kind","") in ["defend","duel","ruin"] and m.over.get_child_count():
				if await duty(st): continue
				if m.over.get_child_count() and Db.TOWNS[at].type != "ruin": await shop()
				m.close_over(); await grow(); continue
			if m.over.get_child_count() and Db.TOWNS[at].type != "ruin": await shop()
			continue
		if at.begins_with("#"):
			Game.ensure_story_party(at.substr(1)); var p = Game.story_party(at.substr(1)); var ap := 0.0; for h in Game.allies_for(p.tag): ap += h.power()
			if (Game.army_power()+ap)/p.power() > .95: await travel(p.pos, "", p); continue
		await grow()
	await settle_ui(); say("END won %d lost %d slain %d fallen %d ending %s time %ds" % [Game.stats.won, Game.stats.lost, Game.stats.slain, Game.stats.fallen, Game.flags.get("ending","-"), (Time.get_ticks_msec()-t0)/1000]); Game.save_game("bot"); get_tree().quit()
func grow():
	# grow: hunt something beatable, otherwise visit a town
	var best = null; var bs := 0.0
	for p in Game.parties: if Game.hostile(p.fac) and p.tag == "":
		var d: float = p.pos.distance_to(Game.pos)
		if d > 60: continue   # asking a far band its strength would muster it
		var r: float = Game.army_power()/maxf(.1, p.power())
		if r > 1.35 and d < 60: var sc: float = p.power()/(12.0+d); if sc > bs: bs = sc; best = p
	if best and log_n % 3 != 2: await travel(best.pos, "", best)
	else:
		var here: String = m.cur_town; var ts := Db.TOWNS.keys().filter(func(x): return Db.TOWNS[x].type != "ruin" and not Game.hostile(Game.towns[x].fac)); ts.sort_custom(func(a, b): return Db.TOWNS[a].pos.distance_to(Game.pos) < Db.TOWNS[b].pos.distance_to(Game.pos)); var t: String = ts[1 + randi() % mini(3, ts.size()-1)]
		await travel(Db.TOWNS[t].pos, t); if m.over.get_child_count(): await shop(); m.close_over()
	log_n += 1
	if log_n % 12 == 0: say("...")
