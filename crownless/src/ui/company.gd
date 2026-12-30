class_name CompanyScreen
extends Control
## Everyone you lead: their gear, and every one of their skills.
signal closed
var sel: Hero; var tab := "gear"; var slot := ""; var root: VBoxContainer; var list: VBoxContainer; var mid: VBoxContainer; var right: VBoxContainer; var head: HBoxContainer; var pick := -1; var ls: ScrollContainer; var flt := ""
func _ready():
	UI.full(self); theme = UI.theme(); mouse_filter = MOUSE_FILTER_STOP; sel = Game.me
	var bg := UI.backdrop(); add_child(bg)
	root = UI.v([], 14); UI.full(root); root.offset_left = 36; root.offset_right = -36; root.offset_top = 22; root.offset_bottom = -22; add_child(root)
	head = UI.h([], 14); root.add_child(head)
	list = UI.v([], 7); ls = UI.scroll(list); ls.custom_minimum_size.x = 340; ls.size_flags_horizontal = SIZE_FILL; mid = UI.v([], 8); mid.custom_minimum_size.x = 350; right = UI.v([], 10); UI.grow(right)
	var mp := UI.panel(mid, 16); var rp := UI.panel(right, 16); UI.grow(rp); root.add_child(UI.tall(UI.h([ls, mp, rp], 16))); draw_all()
func draw_all(): _head(); _list(); _mid(); _right()
func _head():
	UI.clear(head); head.add_child(UI.shadowed(UI.label("Company", 44, UI.GOLD, "serif"))); head.add_child(UI.shadowed(UI.label("%d of %d soldiers   Wages %d a day" % [Game.army.size(), Game.capacity(), Game.wages()], 25, UI.TEXT, "bold"))); head.add_child(UI.fill())
	head.add_child(UI.button("Auto-equip everyone", func(): Game.auto_equip(); Sfx.ui("equip"); pick = -1; draw_all(), "armor-upgrade", true)); head.add_child(UI.iconbtn("cancel", func(): closed.emit()))
func _list():
	UI.clear(list)
	for h: Hero in Game.army:
		var hurt := h.hp < h.max_hp()*.98; var nm := UI.label(h.name, 24, UI.GOLD if h.special != "" else UI.TEXT, "bold"); nm.clip_text = true; UI.grow(nm)
		var c := UI.v([UI.h([nm, UI.label("Lv %d" % h.level(), 21, UI.DIM)]), UI.label(Db.class_text(h), 20, UI.DIM), UI.bar(h.hp/h.max_hp(), UI.GOOD if not hurt else UI.BAR if h.hp > h.max_hp()*.4 else UI.BAD, 10)], 3)
		list.add_child(UI.card(UI.h([UI.class_badge(h.arch, 50), UI.grow(c)], 10), func(): sel = h; pick = -1; _list(); _mid(); _right(), h == sel, 10))
func _mid():
	UI.clear(mid); mid.add_child(UI.label(sel.name, 30, UI.TEXT, "serif")); mid.add_child(UI.h([UI.class_badge(sel.arch, 46), UI.v([UI.label("%s, level %d" % [Db.class_text(sel), sel.level()], 25, UI.TEXT, "bold"), UI.label(sel.title, 20, UI.DIM)], 0)], 10))
	var f := UI.figure(sel, Vector2(350, 330)); mid.add_child(f)
	var st := GridContainer.new(); st.columns = 2; st.add_theme_constant_override("h_separation", 18); st.add_theme_constant_override("v_separation", 0)
	for x in [["Health","%d / %d" % [int(sel.hp), int(sel.max_hp())]],["Armour",str(int(sel.armour()))],["Damage",str(int(sel.damage()))],["Every","%.1f s" % sel.interval()],["Speed","%.1f m/s" % sel.speed()],["Block, dodge","%d%%, %d%%" % [int(sel.block_chance()*100), int(sel.dodge_chance()*100)]],["Kills",str(sel.kills)],["Battles",str(sel.battles)]]:
		st.add_child(UI.grow(UI.h([UI.label(x[0], 21, UI.DIM), UI.fill(), UI.label(x[1], 22, UI.TEXT, "bold")], 4)))
	mid.add_child(st)
	if sel.special == "": mid.add_child(UI.button("Dismiss from service", _dismiss))
	elif Story.COMPANIONS.has(sel.special): mid.add_child(UI.para(Story.COMPANIONS[sel.special].bio, 20, UI.DIM))
func _dismiss():
	for s in sel.equip: Game.inv.append(sel.equip[s])
	Game.army.erase(sel); sel = Game.me; Game.changed.emit(); draw_all()
var main_sc: ScrollContainer; var sc_key := []
func _right():
	# redrawing the same list keeps its place
	var key := [sel, tab, slot]; var at := main_sc.scroll_vertical if is_instance_valid(main_sc) and key == sc_key else 0; sc_key = key
	UI.clear(right); var tabs := UI.h([], 8)
	for t in [["gear","Gear"],["skills","Skills"]]:
		var b := UI.button(t[1], func(): tab = t[0]; _right()); UI.grow(b); if tab == t[0]: b.add_theme_stylebox_override("normal", UI.style("tab_sel", 12))
		tabs.add_child(b)
	right.add_child(tabs)
	if tab == "skills": _skills()
	else: _gear()
	if at > 0:
		UI.scroll_to(main_sc, at)
func _skills():
	var g := GridContainer.new(); g.columns = 2; g.add_theme_constant_override("h_separation", 28); g.add_theme_constant_override("v_separation", 7)
	var last := ""
	for s in Db.SKILLS:
		var d: Array = Db.SKILLS[s]
		if d[1] != last:
			last = d[1]
			if g.get_child_count() % 2: g.add_child(UI.gap())
			g.add_child(UI.label(last, 24, UI.GOLD, "serif")); g.add_child(UI.gap())
		var v: float = sel.skills.get(s, 1.0)
		var row := UI.h([UI.badge(d[2], 38, {"Combat":Color(.76,.30,.20),"Body":Color(.30,.55,.24),"Magic":Color(.50,.36,.74),"Command":Color(.20,.45,.76)}[d[1]]), UI.grow(UI.v([UI.h([UI.grow(UI.label(d[0], 23)), UI.label(str(int(v)), 24, UI.TEXT, "bold")]), UI.bar(v - floorf(v), UI.BAR, 9)], 2))], 10); var c := UI.card(row, func(): Game.say(d[3], d[2]), false, 7); UI.grow(c); g.add_child(c)
	main_sc = UI.scroll(g); right.add_child(main_sc); right.add_child(UI.para("Skills only rise by being used. The thin bar is progress to the next level.", 20, UI.DIM))
func _gear():
	var row := GridContainer.new(); row.columns = 7; row.add_theme_constant_override("h_separation", 6)
	for s in Db.SLOTS:
		var inner: Control
		if sel.equip.has(s): inner = UI.item_tile(sel.equip[s], 62)
		else: inner = UI.icon({"head":"visored-helm","body":"breastplate","arms":"gauntlet","legs":"leg-armor","cape":"cape","main":"broadsword","off":"round-shield"}[s], 58, Color(.44,.29,.19,.35))
		inner.size_flags_horizontal = SIZE_SHRINK_CENTER
		var nm := UI.label(Db.SLOT_NAMES[s], 17, UI.DIM); nm.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; var c := UI.card(UI.v([inner, nm], 0), func(): slot = "" if slot == s else s; pick = -1; _right(), slot == s, 6); UI.grow(c); row.add_child(c)
	right.add_child(row)
	var items := []
	for i in Game.inv.size(): if (slot == "" or Db.item(Game.inv[i].id).slot == slot) and Db.can_use(sel.arch, Game.inv[i].id): items.append(i)
	items.sort_custom(func(a, b): return Db.item_price(Game.inv[a]) > Db.item_price(Game.inv[b]))
	var g := GridContainer.new(); g.columns = 3; g.add_theme_constant_override("h_separation", 8); g.add_theme_constant_override("v_separation", 8)
	for i in items.slice(0, 90): var c: Button = Bag.card(Game.inv[i], func(): pick = i; _right(), pick == i, -1, 118); UI.grow(c); g.add_child(c)
	if pick >= 0 and not pick in items: pick = -1
	var side := UI.v([], 8); side.custom_minimum_size.x = 218
	if pick >= 0 and pick < Game.inv.size():
		var it: Dictionary = Game.inv[pick]; var sl: String = Db.item(it.id).slot
		var dd := Bag.detail(it, sel.equip.get(sl))
		if sl == "main": var sk: String = Db.item(it.id).skill; dd.add_child(UI.label("%s skill: %d" % [Db.SKILLS[sk][0], int(sel.sk(sk))], 21, UI.TEXT, "bold"))
		side.add_child(UI.scroll(dd)); side.add_child(UI.button("Equip", func(): Game.inv.remove_at(pick); Game.inv.append_array(sel.put(it)); Game.flags.equipped = true; Game.changed.emit(); Game.check_story(); pick = -1; Sfx.ui("equip"); draw_all(), "", true))
	elif slot != "" and sel.equip.has(slot):
		side.add_child(UI.scroll(Bag.detail(sel.equip[slot]))); side.add_child(UI.button("Remove", func(): Game.inv.append(sel.equip[slot]); sel.equip.erase(slot); Game.changed.emit(); Sfx.ui("equip"); draw_all()))
	else: side.add_child(UI.para(Db.CLASSES[sel.arch].desc + ".\n\nOnly gear this class can use is shown.", 22, UI.DIM))
	if items.is_empty(): g.columns = 1; g.add_child(UI.para("Nothing in the baggage a %s can use here. Markets and battlefields both supply." % Db.CLASSES[sel.arch].name, 23, UI.DIM))
	main_sc = UI.scroll(g); right.add_child(UI.tall(UI.h([main_sc, side], 14)))
