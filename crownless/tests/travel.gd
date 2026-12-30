extends Node
## The map screen by touch, a long ride watched for stutter, and a ruin fought, looted and quiet afterwards.
var m; var bad := 0
func touch(p: Vector2, down: bool): var e := InputEventScreenTouch.new(); e.position = p; e.pressed = down; Input.parse_input_event(e)
func w(n: int): for i in n: await get_tree().process_frame
func ok(c: bool, s: String): print("ok    " if c else "FAIL  ", s); bad += 0 if c else 1
func press(root: Node, t: String) -> bool:
	for b in root.find_children("*","Button",true,false): if b.text.begins_with(t) and not b.disabled: b.pressed.emit(); return true
	return false
func _ready():
	seed(6); m = load("res://src/main.tscn").instantiate(); add_child(m); await w(3); m.create(); await w(2)
	Game.new_game(m.cr.h, Color.BLUE, "soldier"); Game.stage = "gather"; m.start_world(); await w(20); Game.parties = []; Game.food = 9e5
	m.big_map(); await w(6); var k: MapScreen = m.over.get_child(-1); var x := get_window().get_final_transform()*k.view.get_global_transform(); var c := k.view.size*.5
	var was := k.eye; touch(x*c, true); await w(1)
	for i in 8: var e := InputEventScreenDrag.new(); e.position = x*(c - Vector2(12*(i+1),0)); e.relative = Vector2(-12,0)*x.get_scale(); Input.parse_input_event(e); await w(1)
	touch(x*(c - Vector2(96,0)), false); await w(3); ok(k.eye.x > was.x + 15 and k.sel == "", "map drags (%.0f units)" % (k.eye.x - was.x))
	k.look(Db.TOWNS.crossmere.pos); await w(3); var p := x*k.scr(Db.TOWNS.crossmere.pos); touch(p, true); await w(2); touch(p, false); await w(3); ok(k.sel == "crossmere", "tap picks a town")
	ok(press(k, "March there"), "march button"); await w(3); ok(m.over.get_child_count() == 0 and m.world.moving and m.world.target_town == "crossmere", "marching")
	# ride right across the realm, one campaign frame at a time
	m.world.go_to(Db.TOWNS.karrgard.pos, "karrgard"); var worst := 0.0; var over8 := 0; var n := 0; var t0: float = Game.time
	while m.world.moving and n < 9000: var t := Time.get_ticks_usec(); m.world._process(.066); var d := (Time.get_ticks_usec()-t)/1000.0; worst = maxf(worst, d); over8 += 1 if d > 8 else 0; n += 1; if n % 40 == 0: await w(1)
	ok(m.cur_town == "karrgard", "arrived after %.1f days, %d frames, slowest %.1f ms, %d over 8 ms, %d squares %d towns kept" % [(Game.time-t0)/24, n, worst, over8, m.world.cells.size(), m.world.town_nodes.size()])
	m.close_over(); m._idle(); await w(2)
	# a ruin
	for i in 40: var h := Db.make_unit("vale", ["sword","spear","xbow"][i%3], 4); Game.join(h)
	var r := "frostgrave"; Game.pos = World.gate(r); m.enter_town(r); await w(4); var inv := Game.inv.size()
	m._assault(r); await w(3); var g := Game.ruin_guard(r); ok(g != null and g.units.size() >= 14, "the dead hold it (%d)" % g.units.size())
	m.fight(g, true); await w(5); var q := 0
	while m.modal.get_child_count() == 0 and q < 2000: await w(1); q += 1
	ok(Game.inv.size() >= inv + 3 and Game.ruin_guard(r) == null, "looted %d items, quiet now" % (Game.inv.size()-inv)); Game.save_game("tr"); Game.load_game("tr"); ok(Game.ruin_guard(r) == null, "still quiet after loading")
	print("travel failures ", bad); get_tree().quit()
