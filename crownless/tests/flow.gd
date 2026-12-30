extends Node
## Drives the real main scene and photographs each screen. args: prefix, then screen names
var m; var pre := ""; var want := []
func shot(n: String):
	if not n in want: return
	RenderingServer.render_loop_enabled = true
	for i in 4: await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s_%s.png" % [pre, n]); RenderingServer.render_loop_enabled = false
func w(t: float): await get_tree().create_timer(t).timeout
func finish_talk():
	for k in 60:
		if m.modal.get_child_count() == 0 or not m.modal.get_child(-1) is Dialogue: return
		var d: Dialogue = m.modal.get_child(-1)
		if d.tw: d.tw.kill()
		d.text_l.visible_ratio = 1
		if d.wait_opt: d.wait_opt = false; var o: Array = d.S[d.i-1].opt[0]; d._jump(o[1])
		d.step()
func _ready():
	var ar := OS.get_cmdline_user_args(); pre = ar[0]; want = Array(ar).slice(1); RenderingServer.render_loop_enabled = false
	seed(4); m = load("res://src/main.tscn").instantiate(); add_child(m); Game.settings.quality = 1; m._quality(); await w(.6); await shot("title")
	m.create(); await w(.3); await shot("create"); m.cr.h.female = true; m.cr.h.head = "Rogue_Head"
	m._begin(); await w(.9); await shot("talk")
	var d: Dialogue = m.modal.get_child(-1)
	while not d.wait_opt: d.tw.kill(); d.text_l.visible_ratio = 1; d.step()
	await w(.2); await shot("choice"); finish_talk(); await w(.5); await shot("hud"); print("stage ", Game.stage, " pos ", Game.pos)
	Game.gold = 900; seed(9)
	for i in 9: Game.join(Db.make_unit("player", ["sword","xbow","spear","fire","heal","great"][i%6], 2))
	for i in 24: Game.add_item(Db.random_item(3))
	Game.auto_equip(); Game.set_stage("company")
	m.enter_town("goldhaven" if Db.TOWNS.has("goldhaven") else "highcrown"); await w(.6); await shot("town")
	var t: TownScreen = m.over.get_child(-1); t.go("recruit"); await w(.3); await shot("recruit"); t.go("tavern"); await w(.3); await shot("tavern"); t.go("board"); await w(.3); await shot("board"); t.go("healer"); await w(.2); await shot("healer"); t.go("keep"); await w(.2); await shot("keep")
	m._market(t.t); await w(.3); await shot("market"); var k: MarketScreen = m.over.get_child(-1); k.sel = 2; k.draw_all(); await w(.3); await shot("buy"); k.mode = "goods"; k.draw_all(); await w(.3); await shot("goods")
	m.close_over(); Game.towns.crossmere.fac = "player"; m.big_map(); await w(.4); await shot("map"); var mp: MapScreen = m.over.get_child(-1); mp._tap(mp.scr(Db.TOWNS.goldhaven.pos)); mp._tap(mp.view.size*.5); mp.set_zoom(.85); await w(.2); await shot("mapfar")
	m.close_over(); m.company(); await w(.3); await shot("company"); var c: CompanyScreen = m.over.get_child(-1); c.slot = "main"; c.pick = Game.inv.find_custom(func(x): return Db.item(x.id).slot == "main" and Db.can_use(c.sel.arch, x.id)); c._right(); await w(.3); await shot("gear"); c.tab = "skills"; c._right(); await w(.3); await shot("skills")
	m.close_over(); m._idle(); m.journal(); await w(.3); await shot("journal"); m.close_modal(); m.menu(); await w(.2); await shot("menu"); m.close_modal(); m.settings(); await w(.2); await shot("settings"); m.close_modal()
	var p: Party
	for q in Game.parties: if q.fac == "bandit": p = q
	Game.pos = p.pos; m.encounter(p); await w(.4); await shot("meet")
	m.fight(p, true); while m.modal.get_child_count() == 0 or m.battle: await w(.2)
	await w(.6); await shot("report"); print("flow ok"); get_tree().quit()
