extends Node
# Plays a list of steps for checking the game off a phone: --test=<file.json>. Each step is one of
#  {"js": code}  {"wait": seconds}  {"shot": file}  {"tap": [x, y]}  {"press": button text}  {"print": code}
var main: Node3D
var path := ""

func say(code: String) -> Variant:
	return main.js.run("eval", [code])

func _ready() -> void:
	var list: Array = JSON.parse_string(FileAccess.get_file_as_string(path))
	await wait(.6)
	for s in list:
		RenderingServer.render_loop_enabled = s.has("shot") or s.has("cost") # nothing's drawn until it's needed for a picture: there's no graphics chip where this runs
		if s.has("cost"): # how much there is to draw
			var v := get_viewport().get_viewport_rid()
			RenderingServer.viewport_set_measure_render_time(v, true)
			for i in 4: await RenderingServer.frame_post_draw
			var t0 := Time.get_ticks_usec()
			for i in 60: main.js.run("tick", [])
			var tick := (Time.get_ticks_usec() - t0) / 60
			print(s.cost, ": calls ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), " objects ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_OBJECTS_IN_FRAME), " triangles ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME), " picture ", int(RenderingServer.viewport_get_measured_render_time_gpu(v)), " ms here, setup ", snappedf(RenderingServer.viewport_get_measured_render_time_cpu(v), .1), " ms, game ", tick, " us, picture memory ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / 1048576, " MB")
		if s.has("js"): say(s.js)
		if s.has("print"): print(s.get("as", s.print.left(40)), " = ", say(s.print))
		if s.has("gd"): # look inside the engine's side
			var x := Expression.new()
			x.parse(s.gd, ["main"])
			print(s.gd, " = ", x.execute([main]))
		if s.has("say"): print(s.say, " > ", text(main.ui.sheets if main.ui.sheets.visible else main.ui.veil if main.ui.veil.visible else main.ui.says).replace("\n", " ").left(s.get("n", 150)))
		if s.has("type"): # into the first box on the page
			var f := box(main.ui.sheets)
			if f:
				f.text = s.type
				f.text_changed.emit(s.type)
				if s.has("enter"): f.text_submitted.emit(s.type)
			else: print("NOTHING TO TYPE IN")
		if s.has("gdpin"): # a pin on the tracing board
			var b := board(main.ui.sheets)
			main.ui.scroll.ensure_control_visible(b)
			await wait(.03)
			b = board(main.ui.sheets)
			await tap(b.get_global_transform() * (b.hits[int(s.gdpin[1]) * 7 + int(s.gdpin[0])][0] * b.size.x / b.box.x))
		if s.has("tap"): await tap(Vector2(s.tap[0], s.tap[1]))
		if s.has("press"): await press(s.press)
		if s.has("wait"): await wait(s.wait)
		if s.has("shot"):
			for i in 60:
				if main.painting.is_empty(): break
				await get_tree().process_frame
			for i in s.get("frames", 4): await RenderingServer.frame_post_draw
			var im := get_viewport().get_texture().get_image()
			if s.has("half"): im.resize(im.get_width() / 2, im.get_height() / 2, Image.INTERPOLATE_LANCZOS)
			im.save_png(s.shot)
	get_tree().quit()

func wait(secs: float) -> void:
	var t := Time.get_ticks_msec()
	await get_tree().process_frame
	while Time.get_ticks_msec() - t < secs * 1000: await get_tree().process_frame

func tap(p: Vector2) -> void: # a real touch, through the same door a finger comes in by
	var q := get_viewport().get_final_transform() * p
	for down in [true, false]:
		var m := InputEventMouseButton.new() # which the engine passes on as a finger too
		m.position = q
		m.global_position = q
		m.button_index = MOUSE_BUTTON_LEFT
		m.pressed = down
		Input.parse_input_event(m)
		Input.flush_buffered_events()
		var t := Time.get_ticks_msec()
		while Time.get_ticks_msec() - t < 90: await get_tree().process_frame

func find(n: Node, t: String) -> Control:
	if n is Control and not n.is_visible_in_tree(): return null
	if n is Button and n.text.begins_with(t): return n
	if n is Ui.Tap and t in text(n): return n
	for c in n.get_children():
		var f := find(c, t)
		if f: return f
	return null
func box(n: Node) -> LineEdit:
	if n is LineEdit: return n
	for c in n.get_children():
		var f := box(c)
		if f: return f
	return null
func board(n: Node) -> Ui.Pins:
	if n is Ui.Pins and n.live: return n
	for c in n.get_children():
		var f := board(c)
		if f: return f
	return null
func text(n: Node) -> String:
	var s := ""
	if n is Label: s = n.text
	elif n is RichTextLabel: s = n.get_parsed_text()
	for c in n.get_children(): s += " " + text(c)
	return s
func press(t: String) -> void:
	await wait(.1)
	var c := find(main.ui.sheets if main.ui.sheets.visible else main.ui, t)
	if c == null and main.ui.veil.visible: c = find(main.ui.veil, t)
	if c == null:
		print("NO BUTTON: ", t)
		return
	if main.ui.scroll and is_instance_valid(main.ui.scroll) and main.ui.sheets.visible:
		main.ui.scroll.ensure_control_visible(c)
		await wait(.05)
	await tap(c.get_global_rect().get_center())
