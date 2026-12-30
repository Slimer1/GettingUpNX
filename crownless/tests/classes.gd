extends Node
## Everyone holds only what their class may use; the heir starts in the best of it; old saves are put right.
var bad := 0
func ok(c: bool, s: String): if not c: bad += 1; print("FAIL ", s)
func legal(h: Hero, w: String): for s in h.equip: ok(Db.can_use(h.arch, h.equip[s].id), "%s: %s holds %s" % [w, h.arch, h.equip[s].id])
func _ready():
	for f in Db.FACTIONS: for a in Db.ARCH.keys() + Db.ELEM.keys(): for t in 5: for i in 12: if f != "hollow": legal(Db.make_unit(f, a, t+1), "unit " + f)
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
		for a in Db.ARCH.keys() + Db.ELEM.keys(): Game.join(Db.make_unit("vale", a, 1))
		var before: Array = me.equip.values().map(func(x): return x.id); Game.auto_equip()
		for h in Game.army: legal(h, "auto"); ok(h.equip.has("main"), "unarmed")
		ok(Game.army[0] == me, "heir first"); print("   after auto: ", before == me.equip.values().map(func(x): return x.id))
		# a 1.2 save: leather heir of class sword, a mage in plate
		Game.flags.erase("royal_kit"); Game.flags.erase("staves"); me.arch = "sword"; me.equip = {"body":{"id":"leather_body","q":2},"main":{"id":"greatsword","q":1}}; Game.inv = []
		var mage := Db.make_unit("vale", "fire", 1); mage.arch = "fire"; mage.equip = {"body":{"id":"steel_body","q":1},"main":{"id":"steelsword","q":1}}; Game.army = [me, mage]
		Game.save_game("classtest"); ok(Game.load_game("classtest"), "load"); me = Game.me
		ok(me.arch == Db.HEIR_CLASS[b] and me.equip.main.q == 4, "heir not upgraded"); for h in Game.army: legal(h, "migrated"); ok(Game.army[1].equip.main.id == "wand_ember" and Game.army[1].arch == "mage", "mage rearmed")
		var ids: Array = Game.inv.map(func(x): return x.id); ids.sort(); ok(ids == (["greatsword","leather_body","staff_bone","staff_dawn","staff_storm","steel_body","steelsword"] if b == "scholar" else ["greatsword","leather_body","steel_body","steelsword"]), "baggage " + str(ids))
		var n := Game.inv.size(); Game.save_game("classtest"); Game.load_game("classtest"); ok(Game.inv.size() == n, "migrated twice")
	# one mage, any element: the weapon in hand decides what is cast and what is learned
	var m := Db.make_unit("vale","mage",2); m.special = "heir"
	for e in Db.ELEM:
		m.equip = {"main":{"id":Db.ARCH_WPN[e][2][0],"q":1}}; var was: Dictionary = m.skills.duplicate(); m.hp = m.max_hp()*(.5 if e == "heal" else 1.0)
		ok(Db.can_use("mage", m.equip.main.id) and Db.element(m) == e, "element " + e); seed(4)
		var us := [m]; for i in 9: us.append(Db.make_unit("vale","sword",2))
		var them := []; for i in 10: them.append(Db.make_unit("korr","sword",2))
		var s := BattleSim.new(); s.log_events = false; s.setup(us, [], them, 5)
		for i in 4000: if not s.over: s.step()
		var grew := Db.ELEM.keys().filter(func(x): return m.skills[Db.ELEM[x].skill] > was[Db.ELEM[x].skill]); ok(grew == [e], "%s taught %s" % [e, grew]); print("cast ", e, ": ", Db.class_text(m), ", learned ", grew, " +%.1f" % (m.skills[Db.ELEM[e].skill] - was[Db.ELEM[e].skill]))
	# auto-equip never changes the chosen element, however fine the other staves are
	for e in Db.ELEM:
		Game.new_game(Hero.new(), Color.BLUE, "soldier"); var h := Db.make_unit("vale", e, 1); Game.join(h)
		for x in Db.ELEM: if x != e: Game.inv.append({"id":Db.ARCH_WPN[x][2][0],"q":2})
		Game.auto_equip(); ok(Db.element(h) == e, "auto-equip turned %s to %s" % [e, Db.element(h)])
		Game.inv.append({"id":Db.ARCH_WPN[e][2][0],"q":2}); Game.auto_equip(); ok(h.equip.main.id == Db.ARCH_WPN[e][2][0], "kept the poorer weapon")
	print("bad ", bad); get_tree().quit()
