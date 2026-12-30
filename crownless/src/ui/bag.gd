class_name Bag
extends Object
## Item cards and detail panels shared by the market and company screens.
const FILTERS := [["All",""],["Weapons","main"],["Shields","off"],["Head","head"],["Body","body"],["Hands","arms"],["Legs","legs"],["Cloaks","cape"]]
static func card(it: Dictionary, cb: Callable, sel := false, price := -1, w := 150) -> Button:
	var q := UI.label(Db.item_name(it), 19, Db.QUALITY_COL[it.q], "bold"); q.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; q.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; q.custom_minimum_size = Vector2(w-20, 46); q.vertical_alignment = VERTICAL_ALIGNMENT_CENTER; q.max_lines_visible = 2; q.add_theme_constant_override("line_spacing", -4)
	var ic := UI.item_tile(it, 82); var l := [ic, q]
	if price >= 0: var p := UI.h([UI.icon("two-coins", 20), UI.label(str(price), 21, UI.GOLD, "bold")], 5); p.alignment = BoxContainer.ALIGNMENT_CENTER; l.append(p)
	var c := UI.card(UI.v(l, 2), cb, sel, 8); c.clip_contents = true; return c
static func detail(it: Dictionary, cmp = null) -> VBoxContainer:
	var d := Db.item(it.id); var ic := UI.item_tile(it, 150); var o := UI.v([ic, UI.label(Db.item_name(it), 29, Db.QUALITY_COL[it.q], "serif")], 6); (o.get_child(1) as Label).autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	o.add_child(UI.label(Db.SLOT_NAMES[d.slot], 21, UI.DIM))
	var us := UI.h([], 5); for a in Db.users(it.id): if Db.users(it.id).size() < Db.CLASSES.size(): us.add_child(UI.class_badge(a, 34))
	o.add_child(us); o.add_child(UI.para("For: " + Db.users_text(it.id), 20, UI.DIM))
	for s in Db.item_lines(it): o.add_child(UI.label(s, 23))
	if cmp != null: var a := Db.item_score(it); var b := Db.item_score(cmp); o.add_child(UI.label("%s than the %s in hand" % ["Better" if a > b else "Weaker", Db.item_name(cmp)] if d.slot == "main" else "%s than the %s worn" % ["Better" if a > b else "Weaker", Db.item_name(cmp)], 21, UI.GOOD if a > b else UI.BAD)); (o.get_child(-1) as Label).autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return o
static func filters(cur: String, cb: Callable) -> HBoxContainer:
	var r := UI.h([], 6)
	for f in FILTERS:
		var b := UI.button(f[0], cb.bind(f[1])); var on: bool = f[1] == cur; b.add_theme_font_size_override("font_size", 21); b.custom_minimum_size.y = 52; UI.grow(b)
		b.add_theme_stylebox_override("normal", UI.style("tab_sel" if on else "tab", 9))
		r.add_child(b)
	return r
