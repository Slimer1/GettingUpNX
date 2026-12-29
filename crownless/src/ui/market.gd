class_name MarketScreen
extends Control
signal closed
var t := ""; var mode := "buy"; var flt := ""; var sel := -1; var root: VBoxContainer
func _ready():
	UI.full(self); theme = UI.theme(); mouse_filter = MOUSE_FILTER_STOP
	var bg := UI.backdrop(); add_child(bg); root = UI.v([], 14); UI.full(root); root.offset_left = 36; root.offset_right = -36; root.offset_top = 22; root.offset_bottom = -22; add_child(root); draw_all()
func draw_all(keep := false):
	var sc := 0
	if keep and root.has_meta("sc") and is_instance_valid(root.get_meta("sc")): sc = root.get_meta("sc").scroll_vertical
	UI.clear(root); var hd := UI.h([UI.shadowed(UI.label(Db.TOWNS[t].name + " market", 42, UI.GOLD, "serif")), UI.gap(20)], 10); root.add_child(hd)
	for m in [["buy","Buy"],["sell","Sell"],["goods","Food and goods"]]:
		var b := UI.button(m[1], func(): mode = m[0]; sel = -1; draw_all()); if mode == m[0]: b.add_theme_stylebox_override("normal", UI.style("tab_sel", 14))
		hd.add_child(b)
	hd.add_child(UI.fill()); hd.add_child(UI.icon("two-coins", 44)); hd.add_child(UI.shadowed(UI.label(str(Game.gold), 32, UI.TEXT, "bold"))); hd.add_child(UI.gap(10)); hd.add_child(UI.iconbtn("cancel", func(): closed.emit()))
	if mode == "goods": _goods(); return
	root.add_child(Bag.filters(flt, func(f): flt = f; sel = -1; draw_all()))
	var src: Array = Game.towns[t].stock if mode == "buy" else Game.inv
	var g := GridContainer.new(); g.columns = maxi(5, int((get_viewport_rect().size.x - 460)/178)); g.add_theme_constant_override("h_separation", 8); g.add_theme_constant_override("v_separation", 8); var n := 0
	for i in src.size():
		if flt != "" and Db.item(src[i].id).slot != flt: continue
		var c: Button = Bag.card(src[i], func(): sel = i; draw_all(true), sel == i, Game.price_buy(src[i]) if mode == "buy" else Game.price_sell(src[i])); UI.grow(c); g.add_child(c); n += 1
		if n >= 120: break
	if n == 0: g.columns = 1; g.add_child(UI.shadowed(UI.para("Nothing here of that kind.", 26, UI.DIM)))
	var side := UI.v([], 10); var sp := UI.panel(side, 16); sp.custom_minimum_size.x = 350
	if sel >= 0 and sel < src.size():
		var it: Dictionary = src[sel]; side.add_child(UI.scroll(Bag.detail(it)))
		if mode == "buy":
			var p := Game.price_buy(it); var b := UI.button("Buy for %d" % p, func():
				if Game.gold < p: Game.say("Not enough coin.", "two-coins"); return
				Game.gold -= p; src.remove_at(sel); Game.add_item(it); sel = -1; Sfx.ui("coin"); Game.me.train("barter", 2 + p*.02); draw_all(true), "two-coins", true); b.disabled = Game.gold < p; side.add_child(b)
		else:
			var p := Game.price_sell(it); side.add_child(UI.button("Sell for %d" % p, func(): Game.gold += p; src.remove_at(sel); Game.towns[t].stock.append(it); sel = -1; Sfx.ui("coin"); Game.me.train("barter", 1 + p*.02); Game.changed.emit(); draw_all(true), "two-coins", true))
			if it.get("royal", false): var rb: Button = side.get_child(-1); rb.disabled = true; rb.text = "Not for sale"
	else: side.add_child(UI.para("Tap an item to look it over." , 24, UI.DIM)); side.add_child(UI.tall(UI.gap()))
	if mode == "sell" and not Game.inv.is_empty():
		var junk := Game.inv.filter(func(x): return Db.items[x.id].tier <= 1 or x.q == 0); var v := 0
		for x in junk: v += Game.price_sell(x)
		if v > 0: side.add_child(UI.button("Sell worn and basic gear: %d" % v, func(): Game.gold += v; Game.inv = Game.inv.filter(func(x): return not x in junk); sel = -1; Sfx.ui("coin"); Game.changed.emit(); draw_all())); (side.get_child(-1) as Button).add_theme_font_size_override("font_size", 21)
	var s := UI.scroll(g); root.add_child(UI.tall(UI.h([s, sp], 18))); root.set_meta("sc", s)
	if sc:
		await get_tree().process_frame
		if is_instance_valid(s): s.scroll_vertical = sc
func _goods():
	var l := UI.v([], 10); var fp := 17 if Db.TOWNS[t].get("makes","") != "grain" else 12
	l.add_child(UI.panel(UI.h([UI.icon("wheat", 52), UI.grow(UI.v([UI.label("Rations", 27, UI.TEXT, "bold"), UI.label("You carry %d, enough for %.1f days." % [int(Game.food), Game.food/maxf(1, Game.army.size())], 22, UI.DIM)], 0)), UI.button("20 for %d" % fp, _food.bind(1, fp), "", true), UI.button("100 for %d" % (fp*5), _food.bind(5, fp), "", true)], 16), 12, "card"))
	for g in Db.GOODS:
		var d: Array = Db.GOODS[g]; var p := Game.good_price(t, g); var sp := maxi(1, int(p*.9)); var have: int = Game.goods.get(g, 0); var note := "Made here, so cheap. " if Db.TOWNS[t].get("makes","") == g else "Wanted here, so dear. " if Db.TOWNS[t].get("wants","") == g else ""
		var bs := UI.button("Sell %d" % sp, func(): Game.goods[g] -= 1; Game.gold += sp; Game.me.train("barter", 1.5); Sfx.ui("coin"); Game.changed.emit(); draw_all()); bs.disabled = have <= 0
		var bb := UI.button("Buy %d" % p, func(): Game.goods[g] = have + 1; Game.gold -= p; Game.me.train("barter", 1.0); Sfx.ui("coin"); Game.changed.emit(); draw_all()); bb.disabled = Game.gold < p or _load() >= 60
		for b in [bs, bb]: b.custom_minimum_size.x = 150
		l.add_child(UI.panel(UI.h([UI.icon(d[1], 48, UI.DIM), UI.grow(UI.v([UI.label(d[0], 26, UI.TEXT, "bold"), UI.label(note + d[3], 21, UI.GOLD if note != "" else UI.DIM)], 0)), UI.label("Carrying %d" % have, 23, UI.DIM), bs, bb], 16), 12, "card"))
	root.add_child(UI.scroll(l)); root.add_child(UI.shadowed(UI.label("Cart space: %d of 60" % _load(), 24, UI.TEXT, "bold")))
func _load() -> int:
	var n := 0
	for g in Game.goods: n += Game.goods[g]
	return n
func _food(n: int, fp: int):
	if Game.gold < fp*n: Game.say("Not enough coin.", "two-coins"); return
	Game.gold -= fp*n; Game.food += 20*n; Sfx.ui("coin"); Game.changed.emit(); draw_all()
