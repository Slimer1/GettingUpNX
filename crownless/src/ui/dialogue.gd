class_name Dialogue
extends Control
## Plays one scene from Story.TALK.
signal command(cmd: String)
signal ended
var S: Array; var i := 0; var name_l: Label; var text_l: Label; var opts: HBoxContainer; var fig: Control; var who := ""; var tw: Tween; var wait_opt := false; var hint: Label; var stage3d: Control
func start(lines: Array):
	S = lines; UI.full(self); theme = UI.theme(); mouse_filter = MOUSE_FILTER_STOP
	var sh := TextureRect.new(); var g := GradientTexture2D.new(); var gr := Gradient.new(); gr.set_color(0, Color(.10,.06,.05,.0)); gr.set_color(1, Color(.10,.06,.05,.70)); gr.set_offset(0, .25); gr.set_offset(1, .8); g.gradient = gr; g.fill_from = Vector2(0,0); g.fill_to = Vector2(0,1); sh.texture = g; sh.mouse_filter = MOUSE_FILTER_IGNORE; UI.bleed(sh); add_child(sh)
	stage3d = Control.new(); stage3d.set_anchors_preset(PRESET_BOTTOM_LEFT); stage3d.offset_left = 20; stage3d.offset_top = -760; stage3d.offset_right = 560; stage3d.offset_bottom = 0; stage3d.mouse_filter = MOUSE_FILTER_IGNORE; add_child(stage3d)
	name_l = UI.label("", 36, UI.GOLD, "serif"); text_l = UI.para("", 30); text_l.add_theme_constant_override("line_spacing", 5); hint = UI.label("Tap to continue", 21, UI.DIM); opts = UI.h([], 14)
	var col := UI.panel(UI.v([name_l, text_l, UI.tall(UI.gap(0,2)), opts, hint], 8), 16); col.grow_vertical = GROW_DIRECTION_BEGIN; col.set_anchors_preset(PRESET_BOTTOM_WIDE); col.offset_left = 610; col.offset_right = -70; col.offset_top = -330; col.offset_bottom = -26; col.mouse_filter = MOUSE_FILTER_IGNORE; col.name = "col"; add_child(col)
	step()
func step():
	while i < S.size():
		var e: Dictionary = S[i]; i += 1
		if e.has("t"): _line(e); return
		elif e.has("opt"): _options(e.opt); return
		elif e.has("do"): command.emit(e.do)
		elif e.has("go"): _jump(e.go)
	ended.emit()
func _jump(l: String):
	for k in S.size(): if S[k].get("l","") == l: i = k + 1; return
func _line(e: Dictionary):
	UI.clear(opts); hint.visible = true; wait_opt = false
	if e.w != who or fig == null:
		who = e.w; UI.clear(stage3d); fig = null
		if who != "":
			fig = UI.figure(Story.cast_hero(who), Vector2(540,760), true, "Idle"); stage3d.add_child(fig); fig.modulate.a = 0; fig.create_tween().tween_property(fig, "modulate:a", 1.0, .25)
	var c: Control = get_node("col"); name_l.visible = who != ""; c.offset_left = 570 if who != "" else 240; c.offset_right = -40 if who != "" else -240
	name_l.text = Story.CAST[who].name if who != "" else ""; text_l.text = Story.fill(e.t); text_l.add_theme_color_override("font_color", UI.TEXT)
	text_l.visible_ratio = 0; if tw: tw.kill()
	tw = create_tween(); tw.tween_property(text_l, "visible_ratio", 1.0, minf(2.6, text_l.text.length()*.013))
	if i < S.size() and S[i].has("opt"): tw.tween_callback(step)
func _options(o: Array):
	wait_opt = true; hint.visible = false; UI.clear(opts)
	for x in o:
		var b := UI.button(x[0], func(): var l: String = x[1]; wait_opt = false; _jump(l); step()); b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; b.custom_minimum_size = Vector2(200, 92); UI.grow(b); opts.add_child(b)
func _gui_input(e: InputEvent):
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
		if tw and tw.is_running():
			tw.kill(); text_l.visible_ratio = 1.0
			if i < S.size() and S[i].has("opt"): step()
			return
		if not wait_opt: Sfx.ui("tap"); step()
