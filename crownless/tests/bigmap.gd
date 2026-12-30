extends Node
## Costs of the great map, and moving a save from the old one (put it at user://save_old.dat).
func ms(t: int) -> float: return (Time.get_ticks_usec()-t)/1000.0
func _ready():
	var bad := 0; var t := Time.get_ticks_usec(); Game.wd(); print("world data %.0f ms" % ms(t)); t = Time.get_ticks_usec(); World.grid(); print("walk grid %.0f ms" % ms(t))
	t = Time.get_ticks_usec(); Game.new_game(Db.make_unit("vale","sword",2), Color.BLUE, "soldier"); print("new game %.0f ms, %d warbands" % [ms(t), Game.parties.size()])
	t = Time.get_ticks_usec(); Game.save_game("big"); print("save %.0f ms, %d KB" % [ms(t), FileAccess.get_file_as_bytes(Game.path("big")).size()/1024]); t = Time.get_ticks_usec(); Game.load_game("big"); print("load %.0f ms" % ms(t))
	var worst := 0.0; for a in Db.TOWNS: t = Time.get_ticks_usec(); var r := World.route(Game.pos, World.gate(a)); worst = maxf(worst, ms(t)); if r.size() < 2: bad += 1; print("no route ", a)
	print("slowest route %.0f ms" % worst)
	t = Time.get_ticks_usec(); var w := World.new(); add_child(w); print("world built %.0f ms, %d squares %d towns %d figures" % [ms(t), w.cells.size(), w.town_nodes.size(), w.tokens.size()])
	var cw := 0.0; for i in range(0, 144, 7): if not w.cells.has(i): t = Time.get_ticks_usec(); w._cell(i); cw = maxf(cw, ms(t))
	var tw := 0.0; for a in Db.TOWNS: if not w.town_nodes.has(a): t = Time.get_ticks_usec(); w._town(a); tw = maxf(tw, ms(t))
	print("slowest square %.0f ms, slowest town %.0f ms" % [cw, tw]); t = Time.get_ticks_usec(); for i in 300: w._stream(); w._tokens()
	print("stream check %.2f ms" % (ms(t)/300)); t = Time.get_ticks_usec(); for i in 100: w._advance(.03)
	print("map step %.2f ms" % (ms(t)/100))
	# towns keep the old spacing
	var near := []
	for a in Db.TOWNS:
		var d := 1e9
		for b in Db.TOWNS: if a != b: d = minf(d, Db.TOWNS[a].pos.distance_to(Db.TOWNS[b].pos))
		near.append(d)
	near.sort(); print("places %d, nearest neighbour min %.0f median %.0f max %.0f" % [Db.TOWNS.size(), near[0], near[48], near[-1]])
	w.queue_free()
	if Game.has_save("old"):
		var o := Game.peek("old"); var ok := Game.load_game("old"); print("old save: %s, was at %s on day %d, now %s near %s, army %d of %d, gold %d of %d, stage %s, warbands %d, quests %s" % [ok, o.pos, int(o.time/24)+1, Game.pos, Db.TOWNS.keys().filter(func(x): return World.gate(x) == Game.pos), Game.army.size(), o.army.size(), Game.gold, o.gold, Game.stage, Game.parties.size(), Game.quests.map(func(q): return [q.title, Game.parties.filter(func(p): return p.quest == q.id).size()])])
		if Game.towns.size() != 96 or Game.army.size() != o.army.size() or Game.gold != o.gold: bad += 1
		if Story.stage().at.begins_with("#") and Game.story_party(Story.stage().at.substr(1)) == null: bad += 1; print("story army missing")
		var n := Game.pos; Game.save_game("old2"); Game.load_game("old2"); if Game.pos != n: bad += 1; print("moved twice")
	print("bad ", bad); get_tree().quit()
