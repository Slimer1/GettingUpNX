extends Node
## Taps the real "Give chase" button with touch events, then hunts fleeing parties until caught.
var m; var met = null
func touch(p: Vector2, down: bool):
	var e := InputEventScreenTouch.new(); e.index = 0; e.position = p; e.pressed = down; Input.parse_input_event(e)
func w(n: int): for i in n: await get_tree().process_frame
func _ready():
	seed(5); m = load("res://src/main.tscn").instantiate(); add_child(m); await w(3); m.create(); await w(2)
	Game.new_game(m.cr.h, Color.BLUE, "soldier"); Game.stage = "company"; m.start_world(); m.world.met.connect(func(p): met = p); await w(40)
	for i in 8: Game.join(Db.make_unit("player","sword",3))
	var bad := 0
	for k in 8:
		UI.clear(m.modal); UI.clear(m.over); m.cur_town = ""; m.world.town_view = ""; m.queue.clear(); m.world.halt(); met = null
		var near := 5.0 + k; Game.parties = Game.parties.filter(func(q): return false)
		var p := Game.spawn_near(Game.pos, near, near + 1.0, "bandit", 5 + k, 1.0, "Quarry"); m.world.refresh(); m._idle()
		m._party_box(p, false); await w(4)
		var b: Button
		for x in m.modal.find_children("*","Button",true,false): if x.text == "Give chase": b = x
		var at: Vector2 = get_window().get_final_transform() * b.get_global_rect().get_center(); touch(at, true); await w(2); touch(at, false); await w(2)
		var ok: bool = m.world.chase == p; var n := 0
		while met == null and n < 1500 and m.world.chase == p: m.world._advance(.05); n += 1; if n % 30 == 0: await w(1)
		print("start %.1f  chasing after tap: %s  caught: %s after %.0fs at 1x, gap %.1f" % [near, ok, met == p, n*.05, p.pos.distance_to(Game.pos)])
		if not ok or met != p: bad += 1
	print("chase failures ", bad)
	# a story scene that triggers in town must play on leaving
	UI.clear(m.modal); UI.clear(m.over); m.queue.clear(); m.enter_town("crossmere"); await w(3)
	Game.stage = "company"; Game.renown = 60
	while Game.army.size() < 15: Game.join(Db.make_unit("player","sword",1))
	Game.check_story(); await w(5); var waits: bool = m.queue == ["letter"] and m.modal.get_child_count() == 0
	for x in m.over.find_children("*","Button",true,false): if x.text == "Leave": x.pressed.emit(); break
	await w(5); print("scene waits in town: %s  plays on leaving: %s" % [waits, m.modal.get_child_count() == 1 and m.modal.get_child(0) is Dialogue]); get_tree().quit()
