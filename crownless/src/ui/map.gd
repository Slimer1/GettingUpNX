class_name MapScreen
extends Control
## The whole realm on one sheet. Drag to move, pinch or use the buttons to zoom, tap a place to read about it and march there.
signal closed
var world: World; var view: Control; var card: VBoxContainer; var sel := ""
var sheet: Texture2D = load("res://assets/map.png"); var zoom := 3.0; var centre := Vector2(); var eye := Vector2(); var fingers := {}; var moved := 0.0; var span := 0.0; var pinched := false
var marks := {}                # town -> icon, for everything the journal is asking of you
func _ready():
	UI.full(self); theme = UI.theme(); mouse_filter = MOUSE_FILTER_STOP; add_child(UI.backdrop())
	var root := UI.v([], 12); UI.full(root); root.offset_left = 36; root.offset_right = -36; root.offset_top = 22; root.offset_bottom = -22; add_child(root)
	root.add_child(UI.h([UI.shadowed(UI.label("The Realm", 44, UI.GOLD, "serif")), UI.fill(), UI.button("Find me", func(): look(Game.pos), "position-marker"), UI.button("Next task", _task, "scroll-unfurled"), UI.gap(8), UI.iconbtn("cancel", func(): closed.emit())], 12))
	view = Control.new(); view.clip_contents = true; view.mouse_filter = MOUSE_FILTER_STOP; view.draw.connect(_paint); view.gui_input.connect(_touch); view.custom_minimum_size.y = 200
	var vp := UI.panel(view, 0); UI.grow(vp); view.size_flags_vertical = SIZE_EXPAND_FILL
	card = UI.v([], 10); var cp := UI.panel(card, 14); cp.custom_minimum_size.x = 400; root.add_child(UI.tall(UI.h([vp, cp], 16)))
	for q in Game.quests:
		if Jobs.goal(q) != "": marks[Jobs.goal(q)] = Jobs.ICON[q.kind]
		if q.kind == "mystery": for x in q.asks: marks[x] = Jobs.ICON.mystery
	var live := Story.active(); live.reverse()   # the main story marks last, over the rest
	for s in live: if s.at != "" and not s.at.begins_with("#"): marks[s.at] = "crown" if s.get("tale","") == "" else "hearts"
	centre = Game.pos; _card()
func look(p: Vector2): centre = p; view.queue_redraw()
func _task():
	var at: String = Story.stage().at
	if at.begins_with("#"): var p := Game.story_party(at.substr(1)); look(p.pos if p else Game.pos)
	elif at != "": sel = at; look(Db.TOWNS[at].pos); _card()
	else: Game.say(Story.stage().get("hint", Story.stage().goal), "scroll-unfurled")
func scr(p: Vector2) -> Vector2: return (p - eye)*zoom + view.size*.5
func set_zoom(z: float): zoom = clampf(z, .85, 7.0); view.queue_redraw()
func _bound():
	var m := view.size/zoom*.5; var h := float(WorldData.HALF)
	eye = Vector2(clampf(centre.x, minf(0, m.x-h), maxf(0, h-m.x)), clampf(centre.y, minf(0, m.y-h), maxf(0, h-m.y)))

func _text(p: Vector2, s: String, sz: int, col: Color):
	var f := UI.serif(); var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz).x; p.x -= w*.5
	view.draw_string_outline(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz, 8, UI.INK); view.draw_string(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz, col)
func _stone(p: Vector2, r: float, c: Color): view.draw_colored_polygon(PackedVector2Array([p + Vector2(0,-r), p + Vector2(r,0), p + Vector2(0,r), p + Vector2(-r,0)]), c)
func _pin(p: Vector2, ic: String, sz: float): view.draw_texture_rect(UI.tex(ic), Rect2(p - Vector2(sz, sz)*.5, Vector2(sz, sz)), false)
func _paint():
	_bound(); view.draw_rect(Rect2(Vector2(), view.size), Color(.22,.45,.55)); var H := Vector2.ONE*WorldData.HALF
	view.draw_texture_rect(sheet, Rect2(scr(-H), H*2.0*zoom), false)
	if world.path.size() > 1:
		var pl := PackedVector2Array(); for q in world.path: pl.append(scr(q))
		view.draw_polyline(pl, UI.INK, 8.0); view.draw_polyline(pl, UI.SUN, 4.0)
	var labels := []; var frame := Rect2(Vector2(-40,-40), view.size + Vector2(80,80))
	for t in Db.TOWNS:
		var d: Dictionary = Db.TOWNS[t]; var p := scr(d.pos)
		if not frame.has_point(p): continue
		var f: String = Game.towns[t].fac; var c: Color = Game.banner if f == "player" else Db.FACTIONS[f].color; var r: float = 13.0 if d.type == "city" else 8.0
		if f == "player": view.draw_circle(p, r + 9.0, UI.INK, true, -1, true); view.draw_circle(p, r + 7.0, UI.SUN, true, -1, true)
		if zoom < 1.6: r *= .72
		if d.type == "ruin": _stone(p, r + 5.0, UI.INK); _stone(p, r + 1.5, c.lightened(.1))
		else: view.draw_circle(p, r + 3.0, UI.INK, true, -1, true); view.draw_circle(p, r, c.lightened(.1), true, -1, true)
		if d.type == "city": view.draw_circle(p, r*.38, UI.CREAM if c.get_luminance() < .6 else UI.INK, true, -1, true)
		if t == sel: view.draw_arc(p, r + 10.0, 0, TAU, 32, UI.INK, 9.0, true); view.draw_arc(p, r + 10.0, 0, TAU, 32, UI.SUN, 5.0, true)
		if t == sel or marks.has(t): labels.push_front([t, p, r])
		elif d.type == "city" and zoom >= 2.0 or zoom >= 2.9: labels.append([t, p, r])
	# names give way to more important ones instead of overprinting them
	var taken := []
	for l in labels:
		var d: Dictionary = Db.TOWNS[l[0]]; var sz := 22 if d.type == "city" else 18; var w := UI.serif().get_string_size(d.name, HORIZONTAL_ALIGNMENT_LEFT, -1, sz).x; var b := Rect2(l[1] + Vector2(-w*.5, l[2] + 4), Vector2(w, sz + 3))
		if taken.any(func(x): return x.intersects(b)): continue
		taken.append(b); _text(l[1] + Vector2(0, l[2] + 4 + sz), d.name, sz, UI.SUN if l[0] == sel else UI.CREAM)
	for t in marks: _pin(scr(Db.TOWNS[t].pos) - Vector2(0, 34), marks[t], 44)
	for p: Party in Game.parties:
		if p.tag != "" or p.quest >= 0: _pin(scr(p.pos), "crossed-swords", 46); _text(scr(p.pos) + Vector2(0, 40), p.name, 20, Color(1,.62,.50))
	_pin(scr(Game.pos) - Vector2(0, 24), "position-marker", 58)

func _touch(e: InputEvent):
	if e is InputEventScreenTouch:
		if e.pressed:
			if fingers.is_empty(): moved = 0.0; pinched = false
			fingers[e.index] = e.position; if fingers.size() == 2: pinched = true; span = _span()
		elif fingers.has(e.index):
			fingers.erase(e.index); if fingers.is_empty() and moved < 14.0 and not pinched: _tap(e.position)
	elif e is InputEventScreenDrag and fingers.has(e.index):
		fingers[e.index] = e.position; moved += e.relative.length()
		if fingers.size() == 1 and not pinched and moved > 14.0: _bound(); centre = eye - e.relative/zoom; view.queue_redraw()
		elif fingers.size() == 2: var s := _span(); set_zoom(zoom*s/span); span = s
	elif e is InputEventMouseButton and e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]: set_zoom(zoom*(1.15 if e.button_index == MOUSE_BUTTON_WHEEL_UP else .87))
func _span() -> float: var v := fingers.values(); return maxf(1, v[0].distance_to(v[1]))
func _tap(p: Vector2):
	var best := ""; var bd := 46.0
	for t in Db.TOWNS: var d := scr(Db.TOWNS[t].pos).distance_to(p); if d < bd: bd = d; best = t
	if best != "": Sfx.ui("tap")
	sel = best; _card(); view.queue_redraw()
func _card():
	UI.clear(card)
	if sel == "":
		card.add_child(UI.label("Where to?", 32, UI.GOLD, "serif")); card.add_child(UI.para("Tap a place to read about it and march there. Drag to look around.", 24, UI.DIM)); card.add_child(UI.rule())
		for f in Db.REALMS: card.add_child(_key(f, Db.FACTIONS[f].name + (", at war with you" if f in Game.wars else "")))
		if Game.towns.values().any(func(x): return x.fac == "player"): card.add_child(_key("player", "Held by you"))
		card.add_child(_key("hollow", "Ruins and the dead"))
	else:
		var d: Dictionary = Db.TOWNS[sel]; var f: String = Game.towns[sel].fac; var hrs := _hours()
		card.add_child(UI.label(d.name, 34, UI.GOLD, "serif")); card.add_child(UI.label("%s, %s" % [{"city":"City","village":"Village","ruin":"Ruin"}[d.type], "held by you" if f == "player" else Db.FACTIONS[f].name], 22, UI.TEXT, "bold"))
		var body := UI.v([UI.para(d.desc, 23, UI.DIM)], 10)
		if d.has("makes"): body.add_child(UI.para("Sells %s cheaply. Pays well for %s." % [Db.GOODS[d.makes][0].to_lower(), Db.GOODS[d.wants][0].to_lower()], 22))
		body.add_child(UI.label("No road there from here" if hrs < 0 else "You are here" if hrs < 1 else "About %d hours' march" % hrs if hrs < 30 else "About %.1f days' march" % (hrs/24.0), 23, UI.TEXT, "bold"))
		card.add_child(UI.scroll(body)); var t := sel; var b := UI.button("March there", func(): closed.emit(); world.go_to(Db.TOWNS[t].pos, t), "", true); b.disabled = hrs < 0; card.add_child(b)
	if sel == "": card.add_child(UI.tall(UI.gap()))
	card.add_child(UI.h([UI.grow(UI.button("Closer", func(): set_zoom(zoom*1.4))), UI.grow(UI.button("Further", func(): set_zoom(zoom/1.4)))], 10))
func _key(f: String, s: String) -> Control:
	var dot := PanelContainer.new(); var c: Color = Game.banner if f == "player" else Db.FACTIONS[f].color; dot.add_theme_stylebox_override("panel", UI.box(c.lightened(.1), UI.BAR if f == "player" else UI.INK, 6 if f == "player" else 3, 14, 0)); dot.custom_minimum_size = Vector2(28,28); dot.size_flags_vertical = SIZE_SHRINK_CENTER; return UI.h([dot, UI.label(s, 21)], 10)
func _hours() -> float:
	var r := World.route(Game.pos, World.gate(sel)); if r.size() < 2: return 0.0 if Game.pos.distance_to(Db.TOWNS[sel].pos) < 12.0 else -1.0
	var h := 0.0; for i in r.size()-1: h += r[i].distance_to(r[i+1])/(Game.march_speed()*1.5*world._terrain_k(r[i]))
	return h
