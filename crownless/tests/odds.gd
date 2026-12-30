extends Node
## Win rates of a saved company against story bands. godot --headless tests/odds.tscn -- <slot> <fac> <n,n,..> <tier,tier..> [tries]
func _ready():
	await get_tree().process_frame
	var a := OS.get_cmdline_user_args(); Game.load_game(a[0]); var tries := int(a[4]) if a.size() > 4 else 6; var o := "%d men, renown %d, power %d |" % [Game.army.size(), Game.renown, Game.army_power()]
	for h: Hero in Game.army: h.hp = h.max_hp()
	var d := Game.army.map(func(h): return h.to_dict())
	for ns in a[2].split(","): for ts in a[3].split(","):
		var won := 0; var left := 0.0; var pw := 0.0
		for i in tries:
			var me := d.map(func(x): return Hero.from_dict(x.duplicate(true))); var foe := Db.make_band(a[1], int(float(ns)*me.size()), float(ts)); for f in foe: pw += f.power()/tries
			var s = load("res://src/battle/sim.gd").new(); s.setup(me, [], foe, i)
			while not s.fast(200): pass
			var r: Dictionary = s.result(); won += int(r.won); left += 1.0 - float(r.fallen.size())/me.size()
		o += "  %s×t%s: %d/%d stand %d%% (r%.2f)" % [ns, ts, won, tries, left/tries*100, Game.army_power()/pw]
	print(o); get_tree().quit()
