class_name UI
extends Object
## Theme and small builders used by every screen.
const INK := Color(.065,.072,.098); const PANEL := Color(.085,.095,.128,.96); const RAISED := Color(.135,.15,.195)
const GOLD := Color(.90,.73,.41); const TEXT := Color(.93,.90,.83); const DIM := Color(.66,.65,.64); const BAD := Color(.92,.42,.36); const GOOD := Color(.55,.80,.50); const LINE := Color(.90,.73,.41,.30)
static var _t: Theme
static func serif() -> Font: return load("res://assets/fonts/cinzel-latin-700-normal.woff2")
static func sans(b := false) -> Font: return load("res://assets/fonts/alegreya-sans-latin-%d-normal.woff2" % (700 if b else 500))

static func box(bg: Color, border := Color(0,0,0,0), bw := 1, rad := 8, pad := 16) -> StyleBoxFlat:
	var s := StyleBoxFlat.new(); s.bg_color = bg; s.border_color = border; s.set_border_width_all(bw if border.a > 0 else 0); s.set_corner_radius_all(rad); s.set_content_margin_all(pad); s.anti_aliasing_size = .8; return s

static func theme() -> Theme:
	if _t: return _t
	var t := Theme.new(); _t = t; t.default_font = sans(); t.default_font_size = 25
	t.set_color("font_color", "Label", TEXT)
	for st in [["normal", RAISED, LINE],["hover", RAISED.lightened(.06), Color(GOLD,.6)],["pressed", Color(.24,.21,.16), GOLD],["disabled", Color(.10,.11,.14), Color(1,1,1,.06)]]:
		var b := box(st[1], st[2], 1, 8, 12); b.content_margin_left = 20; b.content_margin_right = 20; b.border_width_bottom = 3
		t.set_stylebox(st[0], "Button", b)
	t.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	for c in [["font_color",TEXT],["font_hover_color",Color.WHITE],["font_pressed_color",GOLD],["font_disabled_color",Color(.45,.45,.47)],["font_focus_color",TEXT]]: t.set_color(c[0], "Button", c[1])
	t.set_font("font", "Button", sans(true)); t.set_font_size("font_size", "Button", 25); t.set_constant("h_separation", "Button", 12); t.set_constant("icon_max_width", "Button", 34)
	t.set_stylebox("panel", "PanelContainer", box(PANEL, LINE, 1, 10, 20))
	var sb := box(Color(1,1,1,.05), Color(0,0,0,0), 0, 4, 3); var gr := box(Color(GOLD,.45), Color(0,0,0,0), 0, 4, 3)
	t.set_stylebox("scroll", "VScrollBar", sb); for g in ["grabber","grabber_highlight","grabber_pressed"]: t.set_stylebox(g, "VScrollBar", gr)
	t.set_stylebox("normal", "LineEdit", box(INK, LINE, 1, 8, 14)); t.set_stylebox("focus", "LineEdit", box(INK, GOLD, 1, 8, 14)); t.set_font_size("font_size", "LineEdit", 28); t.set_color("font_color", "LineEdit", TEXT)
	t.set_stylebox("slider", "HSlider", box(Color(1,1,1,.12), Color(0,0,0,0), 0, 5, 5)); t.set_stylebox("grabber_area", "HSlider", box(Color(GOLD,.7), Color(0,0,0,0), 0, 5, 5)); t.set_stylebox("grabber_area_highlight", "HSlider", box(GOLD, Color(0,0,0,0), 0, 5, 5))
	t.set_constant("separation", "HBoxContainer", 12); t.set_constant("separation", "VBoxContainer", 10)
	return t

static func label(s: String, size := 25, col := TEXT, kind := "") -> Label:
	var l := Label.new(); l.text = s; l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", col); l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if kind == "serif": l.add_theme_font_override("font", serif())
	if kind == "bold": l.add_theme_font_override("font", sans(true))
	return l
static func para(s: String, size := 25, col := TEXT) -> Label:
	var l := label(s, size, col); l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; l.size_flags_horizontal = Control.SIZE_EXPAND_FILL; return l
static func shadowed(l: Label) -> Label:
	l.add_theme_color_override("font_shadow_color", Color(0,0,0,.8)); l.add_theme_constant_override("shadow_offset_y", 2); l.add_theme_constant_override("shadow_outline_size", 8); return l
static func tex(n: String) -> Texture2D:
	var p := "res://assets/icons/%s.svg" % n
	return load(p) if ResourceLoader.exists(p) else null
static func icon(n: String, size := 32, col := GOLD) -> TextureRect:
	var r := TextureRect.new(); r.texture = tex(n); r.custom_minimum_size = Vector2(size,size); r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED; r.modulate = col; r.mouse_filter = Control.MOUSE_FILTER_IGNORE; r.size_flags_vertical = Control.SIZE_SHRINK_CENTER; return r
static func item_icon(id: String, size := 72) -> TextureRect:
	var r := icon("", size, Color.WHITE); r.texture = load("res://assets/items/%s.png" % id); return r
static func button(s: String, cb: Callable, ic := "", primary := false) -> Button:
	var b := Button.new(); b.text = s; b.custom_minimum_size = Vector2(0, 62); b.focus_mode = Control.FOCUS_NONE
	if ic != "": b.icon = tex(ic); b.expand_icon = false
	if primary:
		for st in [["normal", Color(.62,.44,.17), Color(1,.86,.55,.8)],["hover", Color(.68,.49,.20), Color(1,.9,.6)],["pressed", Color(.48,.34,.13), GOLD]]:
			var x := box(st[1], st[2], 1, 8, 12); x.content_margin_left = 26; x.content_margin_right = 26; x.border_width_bottom = 3; b.add_theme_stylebox_override(st[0], x)
		b.add_theme_color_override("font_color", Color(1,.97,.9))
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
static func panel(c: Control, pad := 20, bg := PANEL, border := LINE) -> PanelContainer:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", box(bg, border, 1, 10, pad)); p.add_child(c); return p
static func scroll(c: Control) -> ScrollContainer:
	var s := ScrollContainer.new(); s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; s.size_flags_vertical = Control.SIZE_EXPAND_FILL; s.size_flags_horizontal = Control.SIZE_EXPAND_FILL; c.size_flags_horizontal = Control.SIZE_EXPAND_FILL; s.scroll_deadzone = 12; s.add_child(c); return s
static func rule() -> ColorRect: var r := ColorRect.new(); r.color = LINE; r.custom_minimum_size = Vector2(0,1); r.mouse_filter = Control.MOUSE_FILTER_IGNORE; return r
static func bar(val: float, col := GOLD, hh := 10, w := 0) -> Control:
	var p := ProgressBar.new(); p.show_percentage = false; p.max_value = 1.0; p.step = .001; p.value = val; p.custom_minimum_size = Vector2(w, hh); p.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	p.add_theme_stylebox_override("background", box(Color(0,0,0,.45), Color(0,0,0,0), 0, hh/2, 0)); p.add_theme_stylebox_override("fill", box(col, Color(0,0,0,0), 0, hh/2, 0)); return p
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
	b.add_theme_stylebox_override("normal", box(Color(.22,.19,.13) if sel else Color(.115,.128,.168), GOLD if sel else Color(1,1,1,.05), 1, 8, 0))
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
