extends Node
## Checks the story scripts: places, speakers, branches, prizes and recordings. godot --headless tests/lint.tscn
var bad := 0
func no(t): bad += 1; print("BAD ", t)
func _ready():
	await get_tree().process_frame
	var words := 0; var n := 0; var ids := {}; var mute := 0; var spoken := 0
	Game.me = Db.make_unit("vale","sword",1)
	var all := []; for a in Saga.acts: if Story.idx(a) == 0: no("act before unknown stage " + a)
	for a in Saga.acts.values(): all.append_array(a)
	for t in Saga.tales: if not Story.COMPANIONS.has(t): no("tale of nobody " + t)
	for a in Saga.tales.values(): all.append_array(a)
	for s in all:
		if ids.has(s.id): no("twice " + s.id)
		ids[s.id] = 1; var at: String = s.get("near", s.at)
		if s.kind != "grow":
			if not Db.TOWNS.has(at): no("%s: no such place %s" % [s.id, at]); continue
			var ty: String = Db.TOWNS[at].type
			if s.kind == "talk" and ty != "city": no("%s: %s has no keep" % [s.id, at])
			if s.kind == "ruin" and ty != "ruin": no("%s: %s is no ruin" % [s.id, at])
			if s.kind in ["defend","duel"] and ty == "ruin" and at != "the_drowned_abbey": no("%s: %s is a ruin" % [s.id, at])
			if s.kind == "fight" and s.goal.find(Db.TOWNS[at].name) < 0: print("  note %s goal does not name %s: %s" % [s.id, at, s.goal])
			if s.kind in ["talk","go","defend","duel","escort","ruin"] and s.goal.find(Db.TOWNS[at].name) < 0: no("%s: goal does not name %s: %s" % [s.id, Db.TOWNS[at].name, s.goal])
		if s.has("fac") and not Db.FACTIONS.has(s.fac): no(s.id + " fac " + s.fac)
		if s.kind in ["fight","defend","duel","escort"] and s.band == "": no(s.id + " has no name for the foe")
	for id in Story.TALK:
		var sc: Array = Story.TALK[id]; var labels := sc.filter(func(e): return e.has("l")).map(func(e): return e.l)
		for e in sc:
			if e.has("t"):
				n += 1; words += e.t.split(" ").size()
				if not id in ["r_town","p_meet","p_foe"] and e.w != "" and not Story.CAST.has(e.w) and not Story.COMPANIONS.has(e.w): no("%s: nobody called %s" % [id, e.w])
				for f in [false, true]:
					Game.me.female = f; var t := Story.fill(e.t); if "{" in t: no("%s: %s" % [id, t])
					spoken += 1; if Voice.find(e.w, t) == null: mute += 1; if mute < 4: print("  silent: %s %s" % [id, t.left(50)])
			if e.has("opt"): for o in e.opt: if not o[1] in labels: no("%s: no branch %s" % [id, o[1]])
			if e.has("go") and not e.go in labels: no("%s: no branch %s" % [id, e.go])
			if e.has("do"):
				var a: PackedStringArray = e.do.split(":")
				if a[0] == "item" and not Db.items.has(a[1]): no("%s: no item %s" % [id, a[1]])
				if a[0] == "rel" and not a[1] in Db.REALMS: no("%s: rel %s" % [id, a[1]])
				if not a[0] in ["stage","next","judged","flag","gold","renown","item","rel","rel_here","morale","truce","war","peace","give_recruits","practice","credits"]: no("%s: command %s" % [id, e.do])
	for c in Story.CAST: if not Story.CAST[c].get("unseen", false): Story.cast_hero(c)
	for c in Story.CAST: for g in Story.CAST[c].gear: if not Db.items.has(g): no("%s wears unknown %s" % [c, g])
	print("%d main objectives, %d in tales, %d scenes, %d lines, %d words; %d of %d readings silent; %d bad" % [Story.STAGES.size(), all.size() - (Story.STAGES.size() - Story.CORE.size()), Story.TALK.size(), n, words, mute, spoken, bad]); get_tree().quit()
