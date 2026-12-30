extends Node
## Drags every list with touch events starting on a tile or button: it must scroll and press nothing. Then taps must still work.
var m; var bad := 0; var pressed := 0
func touch(p: Vector2, down: bool): var e := InputEventScreenTouch.new(); e.position = p; e.pressed = down; Input.parse_input_event(e)
func w(n: int): for i in n: await get_tree().process_frame
func ok(c: bool, s: String): print("ok    " if c else "FAIL  ", s); bad += 0 if c else 1
func scrolls() -> Array: return (m.over.find_children("*","ScrollContainer",true,false) + m.modal.find_children("*","ScrollContainer",true,false)).filter(func(s): return s.is_visible_in_tree() and s.get_v_scroll_bar().max_value > s.size.y + 30)
func target(s: ScrollContainer) -> Button:
	var r := s.get_global_rect()
	for b: Button in s.find_children("*","Button",true,false):
		var c := b.get_global_rect().get_center()
		if r.has_point(c) and c.y > r.get_center().y - 60 and not b.disabled: return b
	return null
func drag(s: ScrollContainer, nm: String):
	var b := target(s); if b == null: print("      no button in ", nm); return
	s.scroll_vertical = 0; pressed = 0; b.pressed.connect(func(): pressed += 1); await w(2)
	var x := get_window().get_final_transform(); var p := b.get_global_rect().get_center(); touch(x*p, true); await w(2)
	for i in 10:
		var e := InputEventScreenDrag.new(); e.position = x*(p - Vector2(0, 14*(i+1))); e.relative = x.basis_xform(Vector2(0,-14)); e.velocity = e.relative*30; Input.parse_input_event(e); await w(1)
	var got := s.scroll_vertical; touch(x*(p - Vector2(0,140)), false); await w(2)
	ok(got > 40 and pressed == 0, "%s: scrolled %d px, stray presses %d" % [nm, got, pressed])
func all(nm: String):
	await w(4); var l := scrolls(); if l.is_empty(): ok(false, nm + ": nothing to scroll")
	for i in l.size(): if is_instance_valid(l[i]): await drag(l[i], "%s #%d" % [nm, i])
func _ready():
	seed(4); m = load("res://src/main.tscn").instantiate(); add_child(m); await w(3); m.create(); await w(2)
	Game.new_game(m.cr.h, Color.BLUE, "soldier"); Game.stage = "company"; Game.gold = 9000; m.start_world(); await w(20)
	for i in 14: Game.join(Db.make_unit("player", ["sword","xbow","fire"][i % 3], 2))
	for i in 60: Game.inv.append(Db.random_item(3))
	Game.freshen("goldhaven"); var s: Dictionary = Game.towns.goldhaven
	for i in 30: s.stock.append(Db.random_item(3)); s.recruits.append(Db.make_unit("sun","spear",1)); s.board.append(s.board[0] if s.board else {"title":"Job","text":"Text","gold":1,"renown":1})
	m.enter_town("goldhaven"); await w(20); m.over.get_child(-1).go("recruit"); await all("recruit"); m.over.get_child(-1).go("board"); await all("board")
	m.close_over(); await w(3); var k := MarketScreen.new(); k.t = "goldhaven"; m.over.add_child(k); await all("market buy")
	var q: ScrollContainer = k.root.get_meta("sc"); q.scroll_vertical = 400; await w(3); var qb := target(q); var qw := q.scroll_vertical; var qp: Vector2 = get_window().get_final_transform() * qb.get_global_rect().get_center(); touch(qp, true); await w(2); touch(qp, false); await w(8)
	q = k.root.get_meta("sc"); ok(k.sel >= 0 and qw > 300 and q.scroll_vertical == qw, "market list stays put after a tap (%d to %d)" % [qw, q.scroll_vertical]); k.mode = "sell"; k.sel = -1; k.draw_all(); await all("market sell")
	k.queue_free(); await w(3); m.company(); await w(3); var c: CompanyScreen = m.over.get_child(-1); await all("company gear"); c.tab = "skills"; c._right(); await all("company skills")
	# a tap still selects, and the list stays where it was
	c.tab = "gear"; c._right(); await w(4); var g: ScrollContainer = c.right.find_children("*","ScrollContainer",true,false)[0]; g.scroll_vertical = 400; await w(3); var was := g.scroll_vertical; print("      max ", g.get_v_scroll_bar().max_value - g.size.y)
	var b := target(g); var p: Vector2 = get_window().get_final_transform() * b.get_global_rect().get_center(); touch(p, true); await w(2); touch(p, false); await w(5)
	g = c.right.find_children("*","ScrollContainer",true,false)[0]; ok(c.pick >= 0, "tap selects a tile"); ok(was > 50 and g.scroll_vertical == was, "gear list stays put after a tap (%d to %d)" % [was, g.scroll_vertical])
	var ls: ScrollContainer = c.list.get_parent(); ls.scroll_vertical = 200; await w(3); b = target(ls); p = get_window().get_final_transform() * b.get_global_rect().get_center(); var old := c.sel; touch(p, true); await w(2); touch(p, false); await w(5)
	ok(c.sel != old, "tap selects a soldier"); ok(ls.scroll_vertical == 200, "soldier list stays put (%d)" % ls.scroll_vertical)
	print("scroll failures ", bad); get_tree().quit()
