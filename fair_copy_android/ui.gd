class_name Ui extends CanvasLayer
# The game's menus. It describes them as a tree of headings, buttons, lists and drawings; this lays that out for a phone.
var main: Node3D
const PAPER := Color("eef1ec")
const INK := Color("14313a")
const MID := Color("4c676e")
const RULE := Color("a9bcbc")
const MAG := Color("a8246b")
const FIELD := Color("dde4d3")
const GREEN := Color("7dffb0")
var hud := Control.new()
var parts := {}
var sheets := Control.new()
var veil := ColorRect.new()
var veil_box := VBoxContainer.new()
var title := Control.new()
var says := VBoxContainer.new()
var st := Control.new()
var stick_at := Vector2(-1, -1)
var stick_by := Vector2.ZERO
var scroll: ScrollContainer
var body: Control
var crt := false
var in_veil := false
var press_at := Vector2.ZERO
var dragged := false
var was := ""
var wide := false
var dot_on := false
var steps_was := -1
var tw := {}
var tall := false # held upright
var shown: Variant = null

static func box(bg: Color, line := Color.TRANSPARENT, w := 0, pad := Vector4.ZERO, r := 2) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = line
	s.set_border_width_all(w)
	s.set_corner_radius_all(r)
	s.content_margin_left = pad.x
	s.content_margin_top = pad.y
	s.content_margin_right = pad.z
	s.content_margin_bottom = pad.w
	s.anti_aliasing_size = .6
	return s
func _ready() -> void:
	sheets.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	sheets.visible = false
	for c in [hud, title, st, says, sheets, veil]:
		add_child(c)
	for c in [hud, title, st]:
		c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	veil.color = Color("12303a")
	veil.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	veil.modulate.a = 0
	veil.visible = false
	var vs := ScrollContainer.new()
	vs.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	vs.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	veil.add_child(vs)
	var cc := CenterContainer.new()
	cc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cc.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vs.add_child(cc)
	veil_box.custom_minimum_size.x = 540
	veil_box.add_theme_constant_override("separation", 10)
	cc.add_child(veil_box)
	says.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	says.grow_horizontal = Control.GROW_DIRECTION_BOTH
	says.grow_vertical = Control.GROW_DIRECTION_BEGIN
	says.position.y -= 62
	says.mouse_filter = Control.MOUSE_FILTER_IGNORE
	says.alignment = BoxContainer.ALIGNMENT_END
	st.draw.connect(func(): if stick_at.x >= 0: st.draw_circle(stick_at, 56, Color(.08, .19, .23, .18)); st.draw_arc(stick_at, 56, 0, TAU, 48, Color(1, 1, 1, .8), 1.5, true); st.draw_circle(stick_at + stick_by, 22, PAPER))
	hud.draw.connect(func(): var c := hud.size / 2; if hud.visible: hud.draw_circle(c, 6.5 if dot_on else 4.6, Color.WHITE if dot_on else INK); hud.draw_circle(c, 5.6 if dot_on else 3.3, MAG if dot_on else Color.WHITE))
	hud.visible = false
	make_title()
	make_hud()
func safe() -> Vector4: # clear of notches and round corners
	var r := DisplayServer.get_display_safe_area()
	var w := DisplayServer.window_get_size()
	var k := get_viewport().get_visible_rect().size.x / maxf(1, w.x)
	if OS.get_name() != "Android":
		return Vector4(14, 12, 14, 12)
	return Vector4(maxf(14, r.position.x * k), maxf(12, r.position.y * k), maxf(14, (w.x - r.end.x) * k), maxf(12, (w.y - r.end.y) * k))
func pin(c: Control, corner: int) -> void:
	var s := safe()
	c.set_anchors_and_offsets_preset(corner, Control.PRESET_MODE_MINSIZE)
	c.grow_horizontal = Control.GROW_DIRECTION_BEGIN if corner in [Control.PRESET_TOP_RIGHT, Control.PRESET_BOTTOM_RIGHT] else Control.GROW_DIRECTION_END
	c.grow_vertical = Control.GROW_DIRECTION_BEGIN if corner in [Control.PRESET_BOTTOM_LEFT, Control.PRESET_BOTTOM_RIGHT] else Control.GROW_DIRECTION_END
	c.position += Vector2(-s.z if c.grow_horizontal == Control.GROW_DIRECTION_BEGIN else s.x, -s.w if c.grow_vertical == Control.GROW_DIRECTION_BEGIN else s.y)
func turn() -> void: # the screen has changed shape
	var v := get_viewport().get_visible_rect().size
	tall = v.y > v.x
	var s := safe()
	parts.name.add_theme_font_size_override("font_size", 84 if tall else 92)
	parts.titles.custom_minimum_size.x = v.x - 40 if tall else 400.0
	parts.about.custom_minimum_size.x = parts.titles.custom_minimum_size.x - 28
	parts.titles.size.x = parts.titles.custom_minimum_size.x
	rest.call_deferred()
	pin(parts.box, Control.PRESET_TOP_LEFT)
	pin(parts.side, Control.PRESET_TOP_RIGHT)
	parts.tools.add_theme_constant_override("separation", 8 if tall else 6)
	for b in parts.tools.get_children():
		b.custom_minimum_size = Vector2((v.x - 28 - 24) / 4, 46) if tall else Vector2(0, 40)
	parts.tools.reset_size()
	pin(parts.tools, Control.PRESET_BOTTOM_RIGHT)
	says.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	says.position.y -= s.w + (72 if tall else 50)
	for c in says.get_children():
		says.remove_child(c)
		c.queue_free()
	veil_box.custom_minimum_size.x = minf(540, v.x - 44)
	if is_instance_valid(parts.kitbox):
		parts.kitbox.columns = 6 if tall else 14
	hud.queue_redraw()
	if sheets.visible and shown != null:
		sheet(shown)
func rest() -> void: # the title, once its words know how wide they are
	await get_tree().process_frame
	await get_tree().process_frame
	var s := safe()
	parts.titles.reset_size()
	pin(parts.titles, Control.PRESET_BOTTOM_LEFT)
	parts.titles.position += Vector2(20 - s.x, -20) if tall else Vector2(26, -14)
func label(t: String, size := 16, c := INK, f := "text") -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_override("font", Paint.font(f))
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", c)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l
func fatal(t: String) -> void:
	var l := label(t, 22, Color.WHITE)
	l.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	veil.visible = true
	veil.modulate.a = 1
	veil_box.add_child(l)

func make_title() -> void:
	var v := VBoxContainer.new()
	v.custom_minimum_size.x = 400
	v.add_theme_constant_override("separation", 10)
	title.add_child(v)
	parts.titles = v
	var h := label("Fair Copy", 92, Color("0f2830"), "display")
	h.add_theme_constant_override("line_spacing", -20)
	parts.name = h
	v.add_child(h)
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(Color(PAPER, .88), Color.TRANSPARENT, 0, Vector4(14, 9, 14, 10)))
	var l := label("Carrow House stands alone at the top of a mountain pass, and it’s blank inside until somebody draws it. Draw it, room by room, and find the way up to the room where the drawing gets done.")
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	parts.about = l
	p.add_child(l)
	v.add_child(p)
	var r := HBoxContainer.new()
	r.add_theme_constant_override("separation", 10)
	v.add_child(r)
	parts.go = button("Go up to the house", true)
	parts.go.mouse_filter = Control.MOUSE_FILTER_STOP # (so the touch doesn't reach the house behind it)
	parts.go.pressed.connect(tap.bind("go"))
	r.add_child(parts.go)
	var b := button("How to play")
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	b.pressed.connect(tap.bind("how"))
	r.add_child(b)
	parts.load = label("", 14, Color("0f2830"))
	parts.load.add_theme_color_override("font_outline_color", Color(PAPER, .8))
	parts.load.add_theme_constant_override("outline_size", 5)
	v.add_child(parts.load)
func make_hud() -> void:
	var s := VBoxContainer.new()
	s.add_theme_constant_override("separation", -4)
	var sp := PanelContainer.new()
	sp.add_theme_stylebox_override("panel", box(Color(PAPER, .95), RULE, 1, Vector4(15, 1, 15, 6)))
	sp.add_child(s)
	sp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(sp)
	parts.box = sp
	parts.steps = [label("70", 42, INK, "display"), label("steps left", 14, MID, "italic")]
	for l in parts.steps:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		s.add_child(l)
	var p := VBoxContainer.new()
	p.add_theme_constant_override("separation", 8)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(p)
	parts.side = p
	parts.kitbox = GridContainer.new()
	parts.bag = HBoxContainer.new()
	parts.bag.add_theme_constant_override("separation", 1)
	parts.bag.size_flags_horizontal = Control.SIZE_SHRINK_END
	p.add_child(parts.bag)
	parts.kit = Tap.new()
	parts.kit.mouse_filter = Control.MOUSE_FILTER_STOP
	parts.kit.size_flags_horizontal = Control.SIZE_SHRINK_END
	parts.kit.hit.connect(tap.bind("kit"))
	p.add_child(parts.kit)
	var tools := HBoxContainer.new()
	tools.add_theme_constant_override("separation", 6)
	for q in [["bMap", "Plan"], ["bKit", "Items"], ["bBook", "Notebook"], ["bMenu", "Menu"]]:
		var b := button(q[1])
		b.mouse_filter = Control.MOUSE_FILTER_STOP
		b.add_theme_font_size_override("font_size", 15)
		b.custom_minimum_size.y = 40
		b.pressed.connect(tap.bind(q[0]))
		tools.add_child(b)
	hud.add_child(tools)
	parts.tools = tools
	for q in [["prompt", 30.0], ["where", -128.0]]:
		var c := PanelContainer.new()
		c.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
		c.grow_horizontal = Control.GROW_DIRECTION_BOTH
		c.position.y += q[1]
		c.mouse_filter = Control.MOUSE_FILTER_IGNORE
		c.modulate.a = 0
		c.add_theme_stylebox_override("panel", box(PAPER, Color.TRANSPARENT, 0, Vector4(14, 4, 14, 5) if q[0] == "prompt" else Vector4(22, 5, 22, 8)))
		hud.add_child(c)
		parts[q[0]] = c

# ---- the parts
func button(t: String, first := false) -> Button:
	var b := Button.new()
	b.text = t
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_filter = Control.MOUSE_FILTER_PASS
	b.add_theme_font_override("font", Paint.font("mono" if crt else "text"))
	b.add_theme_font_size_override("font_size", 19 if crt else 16)
	b.custom_minimum_size.y = 38 if crt else 44
	var pad := Vector4(16, 6, 16, 7)
	var c := GREEN if crt else Color.WHITE if first else INK
	var bg := Color(0, 0, 0, 0) if crt else MAG if first else PAPER
	var ln := GREEN if crt else MAG if first else INK
	b.add_theme_stylebox_override("normal", box(bg, ln, 1, pad))
	b.add_theme_stylebox_override("hover", box(bg, ln, 1, pad))
	b.add_theme_stylebox_override("pressed", box(GREEN if crt else bg.darkened(.16), ln, 1, pad))
	b.add_theme_stylebox_override("disabled", box(Color(bg, bg.a * .4), Color(ln, .35), 1, pad))
	for k in ["font_color", "font_hover_color", "font_focus_color"]:
		b.add_theme_color_override(k, c)
	b.add_theme_color_override("font_pressed_color", Color("04150c") if crt else c)
	b.add_theme_color_override("font_hover_pressed_color", Color("04150c") if crt else c)
	b.add_theme_color_override("font_disabled_color", Color(c, .45))
	return b
func tap(n: Variant) -> void:
	if dragged: return
	main.js.run("uiClick", [n])
func _input(e: InputEvent) -> void: # a drag that began on a button is a scroll, not a press
	if e is InputEventScreenTouch and e.pressed and e.index == 0:
		press_at = e.position
		dragged = false
	elif e is InputEventScreenDrag and e.index == 0 and e.position.distance_to(press_at) > 12:
		dragged = true
static func cls(n: Dictionary, c: String) -> bool:
	return c in n.get("c", "").split(" ")
static func words(n: Variant) -> String: # the text in something, with its small print and emphasis
	if n is String:
		return n
	var s := ""
	for k in n.get("k", []):
		s += words(k)
	return s
func rich(n: Dictionary, size: int, c: Color, base := "text") -> RichTextLabel:
	var r := RichTextLabel.new()
	r.bbcode_enabled = true
	r.fit_content = true
	r.scroll_active = false
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r.custom_minimum_size.x = 40
	if crt:
		base = "mono"
		size = int(size * 1.22)
	for q in [["normal", base], ["bold", "mono" if crt else "bold"], ["italics", "mono" if crt else "italic"]]:
		r.add_theme_font_override(q[0] + "_font", Paint.font(q[1]))
		r.add_theme_font_size_override(q[0] + "_font_size", size)
	r.add_theme_color_override("default_color", c)
	r.add_theme_constant_override("line_separation", 1 if crt else 3)
	r.text = ""
	var s := ""
	for k in n.get("k", []):
		s += bb(k, size)
	r.text = "[s]" + s + "[/s]" if cls(n, "done") else s
	return r
func bb(k: Variant, size: int) -> String:
	if k is String: return k.replace(" (I)", "").replace(" (M)", "").replace(" (N)", "").replace("[", "[lb]") # (there are no keys to press here)
	if k.t == "br":
		return "\n"
	if k.t == "kbd":
		return ""
	var s := ""
	for q in k.get("k", []):
		s += bb(q, size)
	match k.t: 
		"b":
			return "[b]" + s + "[/b]"
		"i", "em":
			return "[i]" + s + "[/i]"
		"small":
			return "  [font_size=%d][color=#%s][i]%s[/i][/color][/font_size]" % [int(size * .88), (Color("58c488") if crt else MID).to_html(false), s]
		"span":
			return "[color=#%s]%s[/color]" % [MAG.to_html(false), s] if s == "magenta" else s
	return s
static func inline(n: Dictionary) -> bool:
	return n.get("k", []).all(func(k): return k is String or k.t in ["b", "i", "em", "small", "span", "br", "kbd"])
func fillbox(v: Container, kids: Array) -> Container:
	for k in kids:
		var c := make(k)
		if c:
			v.add_child(c)
	return v
func vbox(sep := 6) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return v
func hbox(sep := 10) -> HBoxContainer:
	var v := HBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return v
func flow() -> HFlowContainer:
	var v := HFlowContainer.new()
	v.add_theme_constant_override("h_separation", 10)
	v.add_theme_constant_override("v_separation", 8)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return v
func pad(c: Control, l: int, t: int, r: int, b: int) -> MarginContainer:
	var m := MarginContainer.new()
	for q in [["left", l], ["top", t], ["right", r], ["bottom", b]]:
		m.add_theme_constant_override("margin_" + q[0], q[1])
	m.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	m.mouse_filter = Control.MOUSE_FILTER_IGNORE
	m.add_child(c)
	return m
func ruled(c: Control) -> Control:
	var p := PanelContainer.new()
	var s := box(Color.TRANSPARENT, Color(GREEN, .28) if crt else RULE, 0, Vector4(0, 6, 0, 6), 0)
	s.border_width_top = 1
	p.add_theme_stylebox_override("panel", s)
	p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(c)
	return p

func make(n: Variant) -> Control:
	var fg := GREEN if crt else PAPER if in_veil else INK
	var mid := Color("58c488") if crt else Color("a9c4c6") if in_veil else MID
	if n is String:
		return null if n.strip_edges() == "" else rich({"k": [n]}, 16, fg)
	var k: Array = n.get("k", [])
	var c: String = n.get("c", "")
	match n.t:
		"h2":
			var l := rich(n, 58 if in_veil else 32, fg, "display")
			if in_veil:
				l.text = "[center]" + l.text + "[/center]"
			return l
		"h3":
			return pad(rich(n, 16, fg, "bold"), 0, 8, 0, 0)
		"p":
			var l := rich(n, 14 if cls(n, "small") else 17 if in_veil else 15 if cls(n, "from") else 16, Color("d9ffe8") if cls(n, "hi") else mid if cls(n, "small") or cls(n, "from") else fg, "italic" if cls(n, "from") else "text")
			if in_veil:
				l.text = "[center]" + l.text + "[/center]"
			return pad(l, 0, 0, 0, 8) if cls(n, "doc") else l
		"button":
			if cls(n, "card"):
				return card(n)
			if inline(n) and not k.any(func(q): return q is Dictionary and q.t in ["small", "b", "span", "br"]):
				var b := button(words({"k": k.filter(func(q): return q is String or q.t != "kbd")}), cls(n, "main"))
				b.disabled = n.get("disabled", false)
				b.pressed.connect(tap.bind(n.n))
				if cls(n, "on"):
					b.add_theme_stylebox_override("normal", box(GREEN if crt else INK, GREEN if crt else INK, 1, Vector4(12, 5, 12, 6)))
					b.add_theme_color_override("font_color", Color("04150c") if crt else Color.WHITE)
				b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER if in_veil else Control.SIZE_FILL
				b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
				return b
			var t := Tap.new()
			t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			t.add_child(rich(n, 16, fg))
			t.hit.connect(tap.bind(n.n))
			return t
		"ul":
			var v := vbox(0)
			for li in k:
				if li is Dictionary:
					v.add_child(item(li, cls(n, "wares"), cls(n, "reg")))
			return v
		"canvas":
			var p := Paint.new()
			p.put(JSON.parse_string(main.canvases[int(n.cv)]))
			var a := Aspect.new()
			a.ratio = n.h / n.w
			a.most = 330 if cls(n, "map") else 400
			a.add_child(p)
			return a
		"svg":
			var p := Pins.new()
			p.ui = self
			p.put(n)
			var a := Aspect.new()
			a.ratio = p.box.y / p.box.x
			a.most = (360 if tall else 250) if cls(n, "live") else 200
			a.add_child(p)
			a.mouse_filter = Control.MOUSE_FILTER_PASS
			return a
		"img":
			var i := TextureRect.new()
			i.texture = main.icon(n.get("src", ""))
			i.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			i.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			i.custom_minimum_size = Vector2(54, 54)
			i.mouse_filter = Control.MOUSE_FILTER_IGNORE
			return i
		"input":
			return field(n)
		"textarea":
			var e := TextEdit.new()
			e.text = n.v[1]
			e.placeholder_text = n.get("placeholder", "")
			e.custom_minimum_size.y = 58
			e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			e.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
			e.add_theme_font_size_override("font_size", 14)
			e.add_theme_color_override("font_color", INK)
			e.add_theme_color_override("font_placeholder_color", MID)
			e.add_theme_stylebox_override("normal", box(Color.WHITE, INK, 1, Vector4(8, 6, 8, 6)))
			e.add_theme_stylebox_override("focus", box(Color.TRANSPARENT, MAG, 2))
			e.text_changed.connect(func(): main.js.run("uiInput", [n.n, e.text]))
			return e
		"label":
			if cls(n, "line"):
				var h := hbox(8)
				h.add_child(label(">", 23, GREEN, "mono"))
				fillbox(h, k)
				return h
			return rich(n, 14 if not n.has("htmlFor") else 16, mid if not n.has("htmlFor") else fg, "italic" if not n.has("htmlFor") else "text")
		"dl":
			var h := hbox(14 if tall else 26)
			h.alignment = BoxContainer.ALIGNMENT_CENTER
			for d in k:
				var v := vbox(0)
				v.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
				for q in d.k:
					var l := label(words(q), 40 if q.t == "dd" else 15, fg if q.t == "dd" else mid, "display" if q.t == "dd" else "italic")
					l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
					v.add_child(l)
				h.add_child(v)
			return h
		"output":
			var l := label(words(n), 24 if cls(n, "word") else 38, INK, "display")
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			var p := PanelContainer.new()
			p.add_theme_stylebox_override("panel", box(Color.WHITE, RULE, 1))
			p.custom_minimum_size.y = 50
			p.add_child(l)
			return p
		"figcaption":
			var l := label(words(n), 12, MID)
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			return l
	if cls(n, "tube"):
		var p := PanelContainer.new()
		var s := box(Color("081f15"), INK, 2, Vector4(20, 14, 20, 16), 16)
		s.shadow_color = Color(.3, 1, .6, .16)
		s.shadow_size = 8
		p.add_theme_stylebox_override("panel", s)
		p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		p.add_child(fillbox(vbox(4), k))
		return p
	if cls(n, "row") or cls(n, "tabs"):
		return pad(fillbox(flow(), k), 0, 6, 0, 4)
	if cls(n, "dials"):
		var f := flow()
		f.alignment = FlowContainer.ALIGNMENT_CENTER
		return pad(fillbox(f, k), 0, 8, 0, 8)
	if cls(n, "dial"):
		var v := fillbox(vbox(4), k)
		v.custom_minimum_size.x = 112
		v.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		for q in v.get_children():
			if q is RichTextLabel:
				q.text = "[center]" + q.text + "[/center]"
		return v
	if cls(n, "cards"):
		var g: Container = vbox(8) if tall else hbox(10)
		fillbox(g, k)
		return pad(g, 0, 6, 0, 4)
	if cls(n, "draft") and tall: # held upright: the cards one under another, then the plan, and the buttons at the bottom under your thumbs
		var u := vbox(8)
		u.add_child(make(k[0].k[0]))
		var plan := make(k[1].k[0])
		plan.most = clampf(get_viewport().get_visible_rect().size.y - 765, 140, 300)
		u.add_child(plan)
		u.add_child(make(k[0].k[1]))
		return u
	if cls(n, "draft"): # the cards on the left; the plan on the right, with the buttons under it where a thumb is
		var h := hbox(16)
		h.add_child(make(k[0].k[0]))
		var r := vbox(4)
		var map := make(k[1].k[0])
		map.most = 168
		r.add_child(map)
		var row := make(k[0].k[1])
		var q := row.get_child(0) as HFlowContainer
		q.add_theme_constant_override("h_separation", 6)
		q.add_theme_constant_override("v_separation", 6)
		for b in q.get_children(): # small enough that all four are always in reach
			b.add_theme_font_size_override("font_size", 14)
			b.custom_minimum_size.y = 38
			for look in ["normal", "hover", "pressed", "disabled"]:
				var style: StyleBoxFlat = b.get_theme_stylebox(look).duplicate()
				style.content_margin_left = 9
				style.content_margin_right = 9
				b.add_theme_stylebox_override(look, style)
		r.add_child(row)
		h.add_child(r)
		h.get_child(0).size_flags_stretch_ratio = 1.85
		return h
	if cls(n, "draft") or cls(n, "cols") or cls(n, "tracing"):
		if tall:
			return fillbox(vbox(10), k)
		var h := hbox(18)
		fillbox(h, k)
		var r := [2.35, 1.0] if cls(n, "draft") else [1.0, 1.0] if cls(n, "cols") else [1.7, 1.0]
		for i in h.get_child_count():
			h.get_child(i).size_flags_stretch_ratio = r[mini(i, 1)]
		return h
	if cls(n, "sheets"):
		var g := GridContainer.new()
		g.columns = 1 if tall else 2
		g.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		return fillbox(g, k)
	if cls(n, "sheetfig"):
		var v := fillbox(vbox(), k)
		v.custom_minimum_size.x = 300
		v.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		return v
	if cls(n, "holes"):
		return holes(k)
	if cls(n, "spines"):
		return spines(k)
	if cls(n, "set"):
		var g := GridContainer.new()
		g.columns = 2
		g.add_theme_constant_override("h_separation", 18)
		g.add_theme_constant_override("v_separation", 6)
		fillbox(g, k)
		for i in range(0, g.get_child_count(), 2):
			g.get_child(i).size_flags_horizontal = Control.SIZE_FILL
			g.get_child(i).custom_minimum_size.x = 140
		return g
	if inline(n) and not k.is_empty():
		return rich(n, 14 if cls(n, "small") else 16, mid if cls(n, "small") else fg)
	return fillbox(vbox(), k)

func item(n: Dictionary, wares: bool, reg: bool) -> Control:
	var k: Array = n.get("k", [])
	if inline(n) and not wares and not reg:
		return ruled(pad(rich(n, 16, MID if cls(n, "done") else INK), 0, 3, 0, 3))
	if reg:
		var h := hbox()
		h.add_child(label(words(k[0]), 18, MAG if cls(n, "in") else INK, "italic"))
		var g := label(words(k[1]), 15, MID, "italic")
		g.size_flags_horizontal = Control.SIZE_EXPAND | Control.SIZE_SHRINK_END
		h.add_child(g)
		return ruled(h)
	var h := hbox(12)
	for q in k:
		if q is Dictionary and q.t == "div":
			var v := vbox(0)
			for x in q.k:
				v.add_child(rich({"k": [words(x)]}, 16 if x.t == "b" else 14, (GREEN if crt else INK) if x.t == "b" else Color("58c488") if crt else MID, "bold" if x.t == "b" else "italic"))
			v.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			h.add_child(v)
		elif q is Dictionary and q.t in ["i", "span"]:
			var l := label(words(q), 20 if crt else 14, Color("58c488") if crt else MID, "mono" if crt else "text")
			h.add_child(l)
		else:
			var c := make(q)
			if c:
				h.add_child(c)
	return ruled(h)

func card(n: Dictionary) -> Control: # a room you could draw
	var t := Tap.new()
	var on := cls(n, "on")
	t.add_theme_stylebox_override("panel", box(Color.WHITE, MAG if on else RULE, 3 if on else 1, Vector4(9, 9, 9, 9) if on else Vector4(11, 11, 11, 11), 4))
	t.hit.connect(tap.bind(n.n))
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	t.size_flags_vertical = Control.SIZE_FILL
	if cls(n, "poor"):
		t.modulate.a = .6
	var v := vbox(2)
	var side := hbox(12)
	if tall:
		side.add_child(v)
		t.add_child(side)
	else:
		t.add_child(v)
	for q in n.k:
		if q.t == "canvas":
			var c := make(q)
			c.most = 122
			if tall: # the drawing beside the words
				c.size_flags_horizontal = Control.SIZE_FILL
				c.custom_minimum_size.x = 112
				side.add_child(c)
				side.move_child(c, 0)
				v.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			else:
				v.add_child(c)
		else:
			v.add_child(rich({"k": [words(q)]}, {"b": 21, "i": 13, "span": 13, "em": 14}[q.t], {"b": INK, "i": MID, "span": INK if cls(q, "more") else MID, "em": MAG}[q.t], {"b": "display", "i": "italic", "span": "text", "em": "italic"}[q.t]))
	return t
func holes(k: Array) -> Control:
	var g := GridContainer.new()
	g.columns = 7
	g.add_theme_constant_override("h_separation", 6)
	g.add_theme_constant_override("v_separation", 6)
	for q in k:
		var b := button("")
		b.custom_minimum_size = Vector2(38, 38)
		for s in ["normal", "hover"]:
			b.add_theme_stylebox_override(s, box(Color("26343a"), Color("9c8a6c"), 3, Vector4.ZERO, 19))
		b.add_theme_stylebox_override("pressed", box(MID, Color("9c8a6c"), 3, Vector4.ZERO, 19))
		b.pressed.connect(tap.bind(q.n))
		g.add_child(b)
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(Color("e4dfce"), RULE, 1, Vector4(12, 12, 12, 12)))
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.add_child(g)
	return p
func spines(k: Array) -> Control:
	var h := hbox(5)
	for i in k.size():
		var t := Tap.new()
		t.custom_minimum_size.y = 196 if i % 2 else 210
		t.size_flags_vertical = Control.SIZE_SHRINK_END
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		t.add_theme_stylebox_override("panel", box(Color(["35566b", "4d6b4a", "7b3a30"][i % 3]), INK, 1, Vector4.ZERO, 3))
		t.hit.connect(tap.bind(k[i].n))
		var s := Spine.new()
		s.a = words(k[i].k[0])
		s.b = words(k[i].k[1])
		s.mouse_filter = Control.MOUSE_FILTER_IGNORE
		t.add_child(s)
		h.add_child(t)
	return h
func field(n: Dictionary) -> Control:
	if n.get("type", "") == "range":
		var s := HSlider.new()
		s.min_value = float(n.get("min", 0))
		s.max_value = float(n.get("max", 1))
		s.step = float(n.get("step", .01))
		s.value = float(n.v[1])
		s.custom_minimum_size.y = 34
		s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		s.value_changed.connect(func(v): main.js.run("uiInput", [n.n, v]))
		s.add_theme_stylebox_override("slider", box(RULE, RULE, 0, Vector4(0, 3, 0, 3), 3))
		s.add_theme_stylebox_override("grabber_area", box(MAG, MAG, 0, Vector4(0, 3, 0, 3), 3))
		s.add_theme_stylebox_override("grabber_area_highlight", box(MAG, MAG, 0, Vector4(0, 3, 0, 3), 3))
		return s
	if n.get("type", "") == "checkbox":
		var c := CheckButton.new()
		c.button_pressed = n.get("checked", false)
		c.focus_mode = Control.FOCUS_NONE
		c.toggled.connect(func(v): main.js.run("uiInput", [n.n, v]))
		for s in ["normal", "hover", "pressed", "hover_pressed"]:
			c.add_theme_stylebox_override(s, box(Color(INK, .75), INK, 0, Vector4(4, 2, 4, 2), 14))
		c.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		return c
	var e := LineEdit.new()
	e.text = n.v[1]
	e.placeholder_text = n.get("placeholder", "")
	e.max_length = int(n.get("maxLength", 0))
	e.custom_minimum_size = Vector2(180, 42)
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.caret_blink = true
	e.add_theme_font_override("font", Paint.font("mono" if crt else "text"))
	e.add_theme_font_size_override("font_size", 22 if crt else 16)
	e.add_theme_color_override("font_color", GREEN if crt else INK)
	e.add_theme_color_override("caret_color", GREEN if crt else MAG)
	e.add_theme_color_override("font_placeholder_color", MID)
	e.add_theme_stylebox_override("normal", box(Color(0, 0, 0, .25) if crt else Color.WHITE, Color(GREEN, .3) if crt else INK, 1, Vector4(10, 4, 10, 4)))
	e.add_theme_stylebox_override("focus", box(Color.TRANSPARENT, GREEN if crt else MAG, 1))
	if crt:
		e.caret_force_displayed = true
		e.placeholder_text = "tap to type"
		e.add_theme_color_override("font_placeholder_color", Color(GREEN, .35))
	e.text_changed.connect(func(v): main.js.run("uiInput", [n.n, v]))
	e.text_submitted.connect(func(_v): main.js.run("uiKey", [n.n, "Enter"]))
	return e

# ---- what's on show
func show_part(id: String, v: Variant) -> void:
	match id:
		"title":
			title.visible = v
		"hud":
			hud.visible = v
		"load":
			parts.load.text = words(v)
		"go":
			parts.go.text = words(v)
		"steps":
			if not v or not v.has("k"):
				return
			var n := int(words(v.k[0]))
			parts.steps[0].text = str(n)
			parts.steps[1].text = words(v.k[1])
			parts.steps[0].add_theme_color_override("font_color", MAG if "low" in v.get("c", "") else INK)
			if steps_was >= 0 and n > steps_was:
				parts.steps[0].pivot_offset = parts.steps[0].size / 2
				fade("steps", parts.steps[0], "scale", Vector2.ONE * 1.3, .15)
				tw.steps.tween_property(parts.steps[0], "scale", Vector2.ONE, .4)
			steps_was = n
		"bag":
			for c in parts.bag.get_children():
				c.queue_free()
			for q in (v.get("k", []) if v else []):
				var p := PanelContainer.new()
				p.mouse_filter = Control.MOUSE_FILTER_IGNORE
				p.add_theme_stylebox_override("panel", box(Color(PAPER, .95), RULE, 1, Vector4(8, 3, 9, 3), 0))
				var b := vbox(-1)
				var l := label(words(q.k[0]), 13, MID, "italic")
				l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
				b.add_child(l)
				var h := hbox(1)
				h.alignment = BoxContainer.ALIGNMENT_CENTER
				for x in q.k[1].k:
					if x is Dictionary:
						var i := make(x)
						i.custom_minimum_size = Vector2(24, 24)
						h.add_child(i)
					else:
						h.add_child(label(x, 19))
				b.add_child(h)
				p.add_child(b)
				parts.bag.add_child(p)
				if cls(q, "hit"):
					p.modulate = Color(1, .6, .8)
					create_tween().tween_property(p, "modulate", Color.WHITE, .8)
		"kit":
			for c in parts.kit.get_children():
				c.queue_free()
			parts.kit.visible = v != null
			if v:
				var h := GridContainer.new()
				h.columns = 6 if tall else 14
				h.mouse_filter = Control.MOUSE_FILTER_IGNORE
				h.add_theme_constant_override("h_separation", 1)
				h.add_theme_constant_override("v_separation", 1)
				parts.kitbox = h
				for q in v.get("k", []):
					var i := make(q)
					i.custom_minimum_size = Vector2(38, 38)
					h.add_child(i)
				parts.kit.add_theme_stylebox_override("panel", box(Color(PAPER, .92), RULE, 1, Vector4(5, 3, 5, 3)))
				parts.kit.add_child(h)
		"dot":
			dot_on = "on" in v.get("c", "")
			hud.queue_redraw()
		"prompt", "where":
			var p: PanelContainer = parts[id]
			var on: bool = "on" in v.get("c", "")
			if on:
				for c in p.get_children():
					p.remove_child(c)
					c.queue_free()
				var b := vbox(0)
				b.alignment = BoxContainer.ALIGNMENT_CENTER
				if id == "prompt":
					var t := ""
					for q in v.k:
						if q is String:
							t += q
					if id == "prompt":
						var l := label(t)
						l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
						if Paint.font("text").get_string_size(t, 0, -1, 16).x > get_viewport().get_visible_rect().size.x - 60:
							l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
							l.custom_minimum_size.x = get_viewport().get_visible_rect().size.x - 60
						b.add_child(l)
				else:
					for q in v.k:
						var l := label(words(q), (30 if tall else 34) if q is String else 14, INK if q is String else MID, "display" if q is String else "italic")
						l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
						var most := get_viewport().get_visible_rect().size.x - 70
						if Paint.font("display" if q is String else "italic").get_string_size(words(q), 0, -1, 30 if q is String else 14).x > most:
							l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
							l.custom_minimum_size.x = most
						if words(q) != "":
							b.add_child(l)
				p.add_child(b)
				p.reset_size()
				p.set_anchors_and_offsets_preset(Control.PRESET_CENTER, Control.PRESET_MODE_MINSIZE)
				p.grow_horizontal = Control.GROW_DIRECTION_BOTH
				p.position.y += 40 if id == "prompt" else -105
			fade(id, p, "modulate:a", 1.0 if on else 0.0, .08 if id == "prompt" else .45)
		"says":
			var have := says.get_children().map(func(c): return c.get_meta("t"))
			var want: Array = v.get("k", []).map(func(q): return words(q))
			for c in says.get_children():
				if c.get_meta("t") not in want:
					says.remove_child(c)
					c.queue_free()
			for w in want:
				if w in have:
					continue
				var p := PanelContainer.new()
				p.set_meta("t", w)
				p.mouse_filter = Control.MOUSE_FILTER_IGNORE
				p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
				p.add_theme_stylebox_override("panel", box(Color(INK, .94), INK, 0, Vector4(16, 7, 16, 8)))
				var l := label(w, 16, Color("f3f6f1"))
				l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
				var most := minf(560, get_viewport().get_visible_rect().size.x - 64)
				if Paint.font("text").get_string_size(w, 0, -1, 16).x > most:
					l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
					l.custom_minimum_size.x = most
				p.add_child(l)
				p.modulate.a = 0
				says.add_child(p)
				create_tween().tween_property(p, "modulate:a", 1.0, .25)
		"veil":
			if v.on:
				veil.visible = true
				veil.mouse_filter = Control.MOUSE_FILTER_STOP
				fade("veil", veil, "modulate:a", 1.0, .55)
			else:
				veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
				fade("veil", veil, "modulate:a", 0.0, .55)
				tw.veil.tween_callback(func(): veil.visible = false)
			in_veil = true
			for c in veil_box.get_children():
				veil_box.remove_child(c)
				c.queue_free()
			fillbox(veil_box, v.k)
			in_veil = false
		"layer":
			sheet(v)
func fade(k: String, o: Object, prop: String, to: Variant, secs: float) -> void:
	if tw.has(k) and tw[k].is_valid():
		tw[k].kill()
	tw[k] = create_tween()
	tw[k].tween_property(o, prop, to, secs)
func stick(a: Vector2, b: Vector2) -> void:
	stick_at = a
	stick_by = b
	st.queue_redraw()

func sheet(v: Variant) -> void:
	shown = v
	var y := scroll.scroll_vertical if scroll and is_instance_valid(scroll) else 0
	for c in sheets.get_children():
		sheets.remove_child(c)
		c.queue_free()
	sheets.visible = v != null
	scroll = null
	body = null
	if v == null or v.is_empty():
		was = ""
		return
	var n: Dictionary = v[0]
	crt = cls(n, "crt")
	wide = cls(n, "wide")
	var name := words(n.k[0]).left(30)
	var dim := ColorRect.new()
	dim.color = Color(.06, .16, .19, .5)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	sheets.add_child(dim)
	var cc := CenterContainer.new()
	cc.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	cc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sheets.add_child(cc)
	var p := PanelContainer.new()
	var s := box(Color("d3ccb4") if crt else PAPER, INK, 1, Vector4(12, 12, 12, 12) if crt else Vector4(16, 14, 6, 14) if tall else Vector4(24, 16, 14, 14), 16 if crt else 2)
	s.shadow_color = Color(0, 0, 0, .35)
	s.shadow_size = 14
	p.add_theme_stylebox_override("panel", s)
	cc.add_child(p)
	scroll = ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.scroll_deadzone = 10
	p.add_child(scroll)
	body = fillbox(vbox(6), n.k)
	scroll.add_child(pad(body, 0, 0, 10, 0))
	fit()
	crt = false
	if name == was:
		await get_tree().process_frame
		if is_instance_valid(scroll) and scroll:
			scroll.scroll_vertical = y
	was = name
func fit() -> void: # as big as what's on it, and never bigger than the screen
	if not scroll or not is_instance_valid(scroll) or not is_instance_valid(body):
		return
	var v := get_viewport().get_visible_rect().size
	var s := safe()
	var w := v.x - 42 if tall else minf(v.x - s.x - s.z - 44, 1080.0 if wide else 600.0)
	scroll.custom_minimum_size = Vector2(w, minf(v.y - (s.y + s.w + 44 if tall else 52.0), body.get_combined_minimum_size().y + 2))
func _process(_d: float) -> void:
	if sheets.visible:
		fit()

class Tap extends PanelContainer: # anything you can press that isn't a plain button
	signal hit
	var at := Vector2.ZERO
	var down := false
	func _init() -> void:
		mouse_filter = MOUSE_FILTER_PASS
		add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	func _gui_input(e: InputEvent) -> void:
		if not (e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT):
			return
		if e.pressed:
			at = e.global_position
			down = true
		elif down:
			down = false
			if at.distance_to(e.global_position) < 12:
				hit.emit()
class Aspect extends Container: # keeps a drawing's shape, whatever width it's given
	var ratio := 1.0
	var most := 400.0
	func _init() -> void:
		size_flags_horizontal = SIZE_EXPAND_FILL
		mouse_filter = MOUSE_FILTER_IGNORE
	func _get_minimum_size() -> Vector2:
		return Vector2(40, minf(most, maxf(40, size.x) * ratio))
	func _notification(w: int) -> void:
		if w != NOTIFICATION_SORT_CHILDREN and w != NOTIFICATION_RESIZED:
			return
		var h := minf(most, size.x * ratio)
		var q := Vector2(h / ratio, h)
		for c in get_children():
			fit_child_in_rect(c, Rect2((size.x - q.x) / 2, 0, q.x, q.y))
		if w == NOTIFICATION_RESIZED:
			update_minimum_size()
class Spine extends Control:
	var a := ""
	var b := ""
	func _draw() -> void:
		draw_set_transform(Vector2(size.x / 2 - 6, 12), PI / 2)
		draw_string(Paint.font("bold"), Vector2.ZERO, a, 0, -1, 16, Color("f3efe0"))
		var w := Paint.font("italic").get_string_size(b, 0, -1, 13).x
		draw_string(Paint.font("italic"), Vector2(size.y - 24 - w, 0), b, 0, -1, 13, Color("f3efe0"))
class Pins extends Control: # a board of pins, and the line between them
	var ui: Node
	var segs := []
	var dots := []
	var hits := []
	var live := false
	var box := Vector2(360, 310)
	func put(n: Dictionary) -> void:
		live = "live" in n.get("c", "")
		var vb: PackedStringArray = n.at.viewBox.split(" ")
		box = Vector2(float(vb[2]), float(vb[3]))
		mouse_filter = MOUSE_FILTER_STOP if live else MOUSE_FILTER_IGNORE
		for k in n.k:
			var c: String = k.get("c", "")
			if k.t == "line":
				segs.append([Vector2(float(k.at.x1), float(k.at.y1)), Vector2(float(k.at.x2), float(k.at.y2))])
			elif "hit" in c:
				hits.append([Vector2(float(k.at.cx), float(k.at.cy)), k.n])
			else:
				dots.append([Vector2(float(k.at.cx), float(k.at.cy)), c])
	func _draw() -> void:
		var k := size.x / box.x
		draw_rect(Rect2(Vector2.ZERO, size), Color("f7f5ea"))
		draw_rect(Rect2(Vector2.ZERO, size), RULE, false, 1)
		draw_set_transform(Vector2.ZERO, 0, Vector2(k, k))
		var c := Color("2f7a4a") if live else MAG
		for s in segs:
			draw_line(s[0], s[1], c, 5, true)
			draw_circle(s[0], 2.5, c)
			draw_circle(s[1], 2.5, c)
		for d in dots:
			draw_circle(d[0], 8.0 if "now" in d[1] else 7.0 if "first" in d[1] else 3.4, MAG if "now" in d[1] else Color("2f7a4a") if "first" in d[1] else Color("8a7a55"), true, -1, true)
	func _gui_input(e: InputEvent) -> void:
		if not (live and e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT):
			return
		var q: Vector2 = e.position * box.x / size.x
		for h in hits:
			if h[0].distance_to(q) < 25:
				accept_event()
				ui.main.js.run("uiClick", [h[1]])
				return
