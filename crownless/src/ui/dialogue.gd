class_name Dialogue
extends Control
## Plays one scene from Story.TALK, spoken aloud where there is a recording.
signal command(cmd: String)
signal ended
var S: Array; var i := 0; var name_l: Label; var text_l: Label; var opts: HBoxContainer; var fig: Control; var who := ""; var tw: Tween; var wait_opt := false; var hint: Label; var stage3d: Control
var line := ""; var heard := false; var left := 0.0; var wave := Control.new(); var subs: Button
func start(lines: Array):
	S = lines; UI.full(self); theme = UI.theme(); mouse_filter = MOUSE_FILTER_STOP
	var sh := TextureRect.new(); var g := GradientTexture2D.new(); var gr := Gradient.new(); gr.set_color(0, Color(.10,.06,.05,.0)); gr.set_color(1, Color(.10,.06,.05,.70)); gr.set_offset(0, .25); gr.set_offset(1, .8); g.gradient = gr; g.fill_from = Vector2(0,0); g.fill_to = Vector2(0,1); sh.texture = g; sh.mouse_filter = MOUSE_FILTER_IGNORE; UI.bleed(sh); add_child(sh)
	stage3d = Control.new(); stage3d.set_anchors_preset(PRESET_BOTTOM_LEFT); stage3d.offset_left = 20; stage3d.offset_top = -760; stage3d.offset_right = 560; stage3d.offset_bottom = 0; stage3d.mouse_filter = MOUSE_FILTER_IGNORE; add_child(stage3d)
	name_l = UI.label("", 36, UI.GOLD, "serif"); text_l = UI.para("", 30); text_l.add_theme_constant_override("line_spacing", 5); hint = UI.label("Tap to continue", 21, UI.DIM); opts = UI.h([], 14)
	wave.custom_minimum_size = Vector2(120, 40); wave.size_flags_vertical = SIZE_SHRINK_CENTER; wave.mouse_filter = MOUSE_FILTER_IGNORE; wave.draw.connect(_wave)
	subs = UI.button("", func(): Game.settings.subs = not Game.settings.subs; Game.save_settings(); _lay()); subs.add_theme_font_size_override("font_size", 20); hint.size_flags_vertical = SIZE_SHRINK_CENTER
	var col := UI.panel(UI.v([UI.h([name_l, wave, UI.fill(), hint, subs], 16), text_l, UI.tall(UI.gap(0,2)), opts], 8), 16); col.grow_vertical = GROW_DIRECTION_BEGIN; col.set_anchors_preset(PRESET_BOTTOM_WIDE); col.offset_left = 610; col.offset_right = -70; col.offset_top = -330; col.offset_bottom = -26; col.mouse_filter = MOUSE_FILTER_IGNORE; col.name = "col"; add_child(col)
	step()
func step():
	while i < S.size():
		var e: Dictionary = S[i]; i += 1
		if e.has("if") and not Saga.holds(e["if"]): continue
		if e.has("t"): _line(e); return
		elif e.has("opt"): _options(e.opt); return
		elif e.has("do"): command.emit(e.do)
		elif e.has("go"): _jump(e.go)
	ended.emit()
func _jump(l: String):
	for k in S.size(): if S[k].get("l","") == l: i = k + 1; return
func _line(e: Dictionary):
	UI.clear(opts); wait_opt = false; var unseen: bool = e.w != "" and Story.CAST.get(e.w, {}).get("unseen", false)
	if e.w != who or (fig == null and e.w != "" and not unseen):
		who = e.w; UI.clear(stage3d); fig = null
		if who != "" and not unseen:
			fig = UI.figure(Story.cast_hero(who), Vector2(540,760), true, "Idle"); stage3d.add_child(fig); fig.modulate.a = 0; fig.create_tween().tween_property(fig, "modulate:a", 1.0, .25)
	line = Story.fill(e.t); left = Voice.say(who, line); heard = left > 0.0; left += .35; name_l.text = Story.cast_name(who) if who != "" else ""; _lay()
	if tw: tw.kill()
	if heard: return
	text_l.visible_ratio = 0; tw = create_tween(); tw.tween_property(text_l, "visible_ratio", 1.0, minf(2.6, line.length()*.013))
	if _asks(): tw.tween_callback(step)
func _asks() -> bool: return i < S.size() and S[i].has("opt")
## Heard lines need no words on screen unless subtitles are on; anything unheard is always written.
func _lay():
	var c: Control = get_node("col"); var read: bool = not heard or Game.settings.subs; var fig_side := fig != null
	name_l.visible = who != ""; text_l.visible = read; text_l.text = line; if heard: text_l.visible_ratio = 1.0
	wave.visible = heard; hint.text = "Tap to skip ahead" if heard else "Tap to continue"; hint.visible = not wait_opt
	c.offset_left = 570 if fig_side else 240; c.offset_right = -40 if fig_side else -240; c.offset_top = -330 if read else -170
	subs.text = "Subtitles: on" if Game.settings.subs else "Subtitles: off"
func _process(d: float):
	if heard and left > 0:
		left -= d; wave.queue_redraw()
		if left <= 0 and not wait_opt: step()
func _wave():
	var t := Time.get_ticks_msec()*.001; var live := left > .35 and not wait_opt
	for k in 9:
		var h := 5.0 + (24.0*absf(sin(t*(5.1 + k*.7) + k*1.9))*(.45 + .55*sin((k+1)*PI/10.0)) if live else 0.0); wave.draw_rect(Rect2(k*13, 20 - h*.5, 8, h), UI.GOLD)
func _options(o: Array):
	wait_opt = true; hint.visible = false; UI.clear(opts)
	for x in o:
		var b := UI.button(x[0], func(): var l: String = x[1]; wait_opt = false; _jump(l); step()); b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; b.custom_minimum_size = Vector2(200, 92); UI.grow(b); opts.add_child(b)
func _exit_tree(): Voice.stop()
func _gui_input(e: InputEvent):
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
		if tw and tw.is_running():
			tw.kill(); text_l.visible_ratio = 1.0
			if _asks(): step()
			return
		if not wait_opt: Sfx.ui("tap"); Voice.stop(); step()
