extends Node
## Everyone holds only what their class may use; the heir starts in the best of it; old saves are put right.
var bad := 0
func ok(c: bool, s: String): if not c: bad += 1; print("FAIL ", s)
func legal(h: Hero, w: String): for s in h.equip: ok(Db.can_use(h.arch, h.equip[s].id), "%s: %s holds %s" % [w, h.arch, h.equip[s].id])
func _ready():
	for f in Db.FACTIONS: for a in Db.ARCH: for t in 5: for i in 12: if f != "hollow": legal(Db.make_unit(f, a, t+1), "unit " + f)
	for i in 40: for h in Db.make_band("hollow", 8, 1 + i % 5): legal(h, "hollow")
	for id in Db.items: ok(not Db.users(id).is_empty(), "nobody can use " + id)
	var town := TownScreen.new(); for c in Story.COMPANIONS: legal(town.companion_hero(c), "companion " + c)
	town.free()
	for b in Db.HEIR_CLASS:
		Game.new_game(Hero.new(), Color.BLUE, b); var me: Hero = Game.me
		print(b, " ", me.arch, " ", me.equip.values().map(func(x): return x.id), " speed %.2f armour %d dmg %d every %.1f level %d power %.1f" % [me.speed(), me.armour(), me.damage(), me.interval(), me.level(), me.power()])
		for h in Game.army: legal(h, "start " + b)
		for s in me.equip: ok(me.equip[s].q == 4, "not legendary"); ok(Game.price_sell(me.equip[s]) == 0, "royal gear sells")
		# everything in the baggage twice over, then auto-equip
		for id in Db.items: for k in 2: Game.inv.append({"id":id,"q":1})
		for a in Db.ARCH: Game.join(Db.make_unit("vale", a, 1))
		var before: Array = me.equip.values().map(func(x): return x.id); Game.auto_equip()
		for h in Game.army: legal(h, "auto"); ok(h.equip.has("main"), "unarmed")
		ok(Game.army[0] == me, "heir first"); print("   after auto: ", before == me.equip.values().map(func(x): return x.id))
		# a 1.2 save: leather heir of class sword, a mage in plate
		Game.flags.erase("royal_kit"); me.arch = "sword"; me.equip = {"body":{"id":"leather_body","q":2},"main":{"id":"greatsword","q":1}}; Game.inv = []
		var mage := Db.make_unit("vale", "fire", 1); mage.equip = {"body":{"id":"steel_body","q":1},"main":{"id":"steelsword","q":1}}; Game.army = [me, mage]
		Game.save_game("classtest"); ok(Game.load_game("classtest"), "load"); me = Game.me
		ok(me.arch == Db.HEIR_CLASS[b] and me.equip.main.q == 4, "heir not upgraded"); for h in Game.army: legal(h, "migrated"); ok(Game.army[1].equip.main.id == "wand_ember", "mage rearmed")
		var ids: Array = Game.inv.map(func(x): return x.id); ids.sort(); ok(ids == ["greatsword","leather_body","steel_body","steelsword"], "baggage " + str(ids))
		var n := Game.inv.size(); Game.save_game("classtest"); Game.load_game("classtest"); ok(Game.inv.size() == n, "migrated twice")
	print("bad ", bad); get_tree().quit()
