class_name UI
extends Object
## Theme and small builders used by every screen.
## Colours come from the game's own props: roof blue, trim gold, timber and parchment.
const INK := Color(.20,.12,.09); const PANEL := Color(.965,.89,.73); const RAISED := Color(.72,.50,.33)
const GOLD := Color(.67,.27,.07); const TEXT := Color(.24,.15,.11); const DIM := Color(.47,.35,.26); const BAD := Color(.76,.15,.11); const GOOD := Color(.20,.48,.12); const LINE := Color(.44,.29,.19,.35)
const CREAM := Color(1,.96,.86); const SUN := Color(1,.80,.32); const BAR := Color(.95,.62,.13)
static var _t: Theme; static var _s := {}
static func serif() -> Font: return load("res://assets/fonts/lilita-one-latin-400-normal.woff2")
static func sans(b := false) -> Font: return load("res://assets/fonts/nunito-latin-%d-normal.woff2" % (900 if b else 700))

static func box(bg: Color, border := Color(0,0,0,0), bw := 1, rad := 8, pad := 16) -> StyleBoxFlat:
	var s := StyleBoxFlat.new(); s.bg_color = bg; s.border_color = border; s.set_border_width_all(bw if border.a > 0 else 0); s.set_corner_radius_all(rad); s.set_content_margin_all(pad); s.anti_aliasing_size = .8; return s
static func style(kind: String, pad := 14) -> StyleBox:
	var k := kind + str(pad)
	if not _s.has(k): _s[k] = ToyBox.make(kind, pad)
	return _s[k]
static func paint(b: Button, face: String, pad := 14):
	for x in [["normal",face],["hover",face],["pressed",face + "_down" if ToyBox.FACES.has(face + "_down") else face],["disabled","off"]]: b.add_theme_stylebox_override(x[0], style(x[1], pad))
static func backdrop() -> ColorRect:
	var r := ColorRect.new(); var m := ShaderMaterial.new(); m.shader = load("res://shaders/planks.gdshader"); r.material = m; r.resized.connect(func(): m.set_shader_parameter("px", r.size)); bleed(r); return r

static func theme() -> Theme:
	if _t: return _t
	var t := Theme.new(); _t = t; t.default_font = sans(); t.default_font_size = 23
	t.set_color("font_color", "Label", TEXT)
	for x in [["normal","blue"],["hover","blue"],["pressed","blue_down"],["disabled","off"]]: t.set_stylebox(x[0], "Button", style(x[1], 14))
	t.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	for c in [["font_color",CREAM],["font_hover_color",CREAM],["font_pressed_color",CREAM],["font_disabled_color",Color(.93,.89,.82)],["font_focus_color",CREAM],["font_outline_color",Color(.20,.12,.09,.9)]]: t.set_color(c[0], "Button", c[1])
	t.set_constant("outline_size", "Button", 6); t.set_font("font", "Button", serif()); t.set_font_size("font_size", "Button", 25); t.set_constant("h_separation", "Button", 10); t.set_constant("icon_max_width", "Button", 38)
	t.set_stylebox("panel", "PanelContainer", style("panel", 20))
	var sb := box(Color(.33,.19,.12,.30), Color(0,0,0,0), 0, 6, 5); var gr := box(Color(.72,.50,.33), Color(.33,.19,.12), 2, 6, 5)
	t.set_stylebox("scroll", "VScrollBar", sb); for g in ["grabber","grabber_highlight","grabber_pressed"]: t.set_stylebox(g, "VScrollBar", gr)
	t.set_stylebox("normal", "LineEdit", style("field", 14)); t.set_stylebox("focus", "LineEdit", style("field", 14)); t.set_font("font", "LineEdit", sans(true)); t.set_font_size("font_size", "LineEdit", 27); t.set_color("font_color", "LineEdit", TEXT); t.set_color("caret_color", "LineEdit", TEXT)
	t.set_stylebox("slider", "HSlider", box(Color(.33,.19,.12), Color(.20,.12,.09), 2, 8, 8)); for g in ["grabber_area","grabber_area_highlight"]: t.set_stylebox(g, "HSlider", box(BAR, Color(.20,.12,.09), 2, 8, 8))
	var kn: Texture2D = load("res://assets/ui3d/knob.png"); for g in ["grabber","grabber_highlight"]: t.set_icon(g, "HSlider", kn)
	t.set_constant("separation", "HBoxContainer", 12); t.set_constant("separation", "VBoxContainer", 10)
	return t

static func label(s: String, size := 25, col := TEXT, kind := "") -> Label:
	size = roundi(size*(1.0 if kind == "serif" else .92)); var l := Label.new(); l.text = s; l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", col); l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if kind == "serif": l.add_theme_font_override("font", serif())
	if kind == "bold": l.add_theme_font_override("font", sans(true))
	return l
static func para(s: String, size := 25, col := TEXT) -> Label:
	var l := label(s, size, col); l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; l.size_flags_horizontal = Control.SIZE_EXPAND_FILL; return l
## Light lettering with a dark rim, for anything not on parchment.
static func shadowed(l: Label) -> Label:
	var c: Color = {TEXT:CREAM,GOLD:SUN,DIM:Color(.93,.87,.76),BAD:Color(1,.52,.42),GOOD:Color(.70,.95,.50)}.get(l.get_theme_color("font_color"), l.get_theme_color("font_color"))
	l.add_theme_color_override("font_color", c); l.add_theme_color_override("font_outline_color", Color(.17,.10,.08)); l.add_theme_constant_override("outline_size", 7 + l.get_theme_font_size("font_size")/7); return l
static func tex(n: String) -> Texture2D:
	var d := "res://assets/ui3d/%s.png" % n
	if ResourceLoader.exists(d): return load(d)
	return flat_tex(n)
static func flat_tex(n: String) -> Texture2D:
	var p := "res://assets/icons/%s.svg" % n
	return load(p) if ResourceLoader.exists(p) else null
static func icon(n: String, size := 32, col := GOLD) -> TextureRect:
	var r := TextureRect.new(); r.texture = tex(n); r.custom_minimum_size = Vector2(size,size); r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED; r.modulate = Color.WHITE if ResourceLoader.exists("res://assets/ui3d/%s.png" % n) else col; r.mouse_filter = Control.MOUSE_FILTER_IGNORE; r.size_flags_vertical = Control.SIZE_SHRINK_CENTER; return r
static func item_icon(id: String, size := 72) -> TextureRect:
	var r := icon("", size, Color.WHITE); r.texture = load("res://assets/items/%s.png" % id); return r
const TILE := [Color(.55,.50,.45),Color(.62,.50,.38),Color(.42,.62,.34),Color(.33,.53,.80),Color(.93,.62,.22)]
## An item on a painted tile coloured by its quality.
static func item_tile(it: Dictionary, size := 84) -> PanelContainer:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", box(TILE[it.q], Color(TILE[it.q]).darkened(.45), 2, 11, 5)); p.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER; p.size_flags_vertical = Control.SIZE_SHRINK_CENTER; p.add_child(item_icon(it.id, size - 10)); return p
static func badge(n: String, size := 40, col := Color(.45,.36,.50)) -> PanelContainer:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", box(col, col.darkened(.5), 2, int(size*.32), int(size*.15))); p.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var r := icon("", int(size*.7), CREAM); r.texture = flat_tex(n); r.modulate = CREAM; p.add_child(r); return p
static func class_badge(arch: String, size := 40) -> PanelContainer: return badge(Db.CLASSES[arch].icon, size, Db.CLASSES[arch].col)
static func button(s: String, cb: Callable, ic := "", primary := false) -> Button:
	var b := Button.new(); b.text = s; b.custom_minimum_size = Vector2(0, 62); b.focus_mode = Control.FOCUS_NONE
	if ic != "": b.icon = tex(ic); b.expand_icon = false
	if primary: paint(b, "gold")
	b.pressed.connect(func(): Sfx.ui("tap"); cb.call()); return b
static func iconbtn(ic: String, cb: Callable, size := 64) -> Button:
	var b := button("", cb, ic); b.custom_minimum_size = Vector2(size,size); b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER; return b
static func v(list := [], sep := 10) -> VBoxContainer:
	var b := VBoxContainer.new(); b.add_theme_constant_override("separation", sep)
	for c in list: b.add_child(c)
	return b
static func h(list := [], sep := 12) -> HBoxContainer:
	var b := HBoxContainer.new(); b.add_theme_constant_override("separation", sep)
	for c in list: b.add_child(c)
	return b
static func grow(c: Control, r := 1.0) -> Control: c.size_flags_horizontal = Control.SIZE_EXPAND_FILL; c.size_flags_stretch_ratio = r; return c
static func tall(c: Control) -> Control: c.size_flags_vertical = Control.SIZE_EXPAND_FILL; return c
static func gap(w := 0, hh := 0) -> Control: var c := Control.new(); c.custom_minimum_size = Vector2(w,hh); c.mouse_filter = Control.MOUSE_FILTER_IGNORE; return c
static func fill() -> Control: return grow(gap())
static func panel(c: Control, pad := 20, kind := "panel") -> PanelContainer:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", style(kind, pad)); p.add_child(c); return p
static func scroll(c: Control) -> ScrollContainer:
	var s := ScrollContainer.new(); s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; s.size_flags_vertical = Control.SIZE_EXPAND_FILL; s.size_flags_horizontal = Control.SIZE_EXPAND_FILL; c.size_flags_horizontal = Control.SIZE_EXPAND_FILL; s.scroll_deadzone = 16; s.add_child(c); _draggable(c); return s
static func scroll_to(s: ScrollContainer, at: int):
	for i in 6:   # a fresh list needs a few frames to reach its full height
		if not is_instance_valid(s) or not s.is_inside_tree(): return
		s.scroll_vertical = at
		if i > 0 and s.scroll_vertical == at and s.get_v_scroll_bar().max_value - s.size.y >= at: return
		await s.get_tree().process_frame
## Lets a drag that starts on a tile or button reach the list around it. Godot cancels the press once scrolling begins.
static func _draggable(n: Node):
	if n is Control and n.mouse_filter == Control.MOUSE_FILTER_STOP: n.mouse_filter = Control.MOUSE_FILTER_PASS
	if not n.child_entered_tree.is_connected(_draggable): n.child_entered_tree.connect(_draggable)
	for c in n.get_children(): _draggable(c)
static func rule() -> ColorRect: var r := ColorRect.new(); r.color = LINE; r.custom_minimum_size = Vector2(0,3); r.mouse_filter = Control.MOUSE_FILTER_IGNORE; return r
static func bar(val: float, col := BAR, hh := 10, w := 0) -> Control:
	var p := ProgressBar.new(); p.show_percentage = false; p.max_value = 1.0; p.step = .001; p.value = val; p.custom_minimum_size = Vector2(w, hh); p.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	p.add_theme_stylebox_override("background", box(Color(.33,.21,.15), Color(.20,.12,.09), 2 if hh > 8 else 1, hh/2, 0)); p.add_theme_stylebox_override("fill", box(col, Color(.20,.12,.09), 2 if hh > 8 else 1, hh/2, 0)); return p
static func full(c: Control) -> Control: c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); return c
## Backgrounds run under the camera cut-out; everything else stays clear of it.
static func bleed(c: Control) -> Control: full(c); c.offset_left = -240; c.offset_right = 240; return c
static func safe(c: Control):
	full(c)
	if not OS.has_feature("mobile"): return
	var a := DisplayServer.get_display_safe_area(); var w := DisplayServer.window_get_size(); var k := c.get_viewport_rect().size.x/maxf(1, w.x)
	c.offset_left = clampf(a.position.x*k, 0, 160); c.offset_right = -clampf((w.x - a.end.x)*k, 0, 160)
static func clear(n: Node):
	for c in n.get_children(): n.remove_child(c); c.queue_free()
## Anything tappable: a flat button wrapping arbitrary content.
static func card(c: Control, cb: Callable, sel := false, pad := 12) -> Button:
	var b := Button.new(); b.focus_mode = Control.FOCUS_NONE; var m := MarginContainer.new(); m.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for s in ["left","right","top","bottom"]: m.add_theme_constant_override("margin_"+s, pad)
	m.add_child(c); full(m); b.add_child(m); _pass(c)
	paint(b, "card_sel" if sel else "card", 0)
	b.pressed.connect(func(): Sfx.ui("tap"); cb.call())
	var fit := func(): b.custom_minimum_size = m.get_combined_minimum_size()
	m.minimum_size_changed.connect(fit); b.ready.connect(fit); return b
static func _pass(n: Node):
	if n is Control and not n is BaseButton: n.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for c in n.get_children(): _pass(c)

## A live 3D figure in a panel.
static func figure(h: Hero, sz: Vector2, bust := false, anim := "") -> Control:
	var c := SubViewportContainer.new(); c.custom_minimum_size = sz; c.stretch = true; c.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.name = "figure"
	var vp := SubViewport.new(); vp.own_world_3d = true; vp.transparent_bg = true; vp.msaa_3d = Viewport.MSAA_4X; c.add_child(vp)
	var a := Actor.new(h); a.name = "actor"; vp.add_child(a); a.play(anim if anim != "" else Actor.idle_for(h))
	var l := DirectionalLight3D.new(); l.rotation_degrees = Vector3(-28,-35,0); l.light_energy = 1.05; l.light_color = Color(1,.92,.78); vp.add_child(l)
	var l2 := DirectionalLight3D.new(); l2.rotation_degrees = Vector3(-10,140,0); l2.light_energy = .8; l2.light_color = Color(.78,.85,1); vp.add_child(l2)
	var e := WorldEnvironment.new(); var en := Environment.new(); en.background_mode = Environment.BG_COLOR; en.background_color = Color(0,0,0,0); en.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; en.ambient_light_color = Color(.55,.60,.75); en.ambient_light_energy = .7; e.environment = en; vp.add_child(e)
	var cam := Camera3D.new(); cam.fov = 26; vp.add_child(cam); cam.position = Vector3(.55,1.85,4.7) if bust else Vector3(.8,1.6,6.5); cam.look_at_from_position(cam.position, Vector3(0,1.52,0) if bust else Vector3(0,1.18,0))
	return c
