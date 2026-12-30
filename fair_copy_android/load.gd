class_name Load extends CanvasLayer
# What's shown while the house is being put together. The game builds in one long go, so this is drawn from inside the building, a little further along each time.
const TIPS := ["Anything with a magenta ribbon on it can be read.", "Every doorway takes a step. Looking round is free.", "Rooms with windows only fit along the outside walls.", "Most rooms can only be drawn once a day.", "Blotters swap the rooms you’re dealt.", "Puzzle answers never change, so write things down.", "Walls that sound hollow usually are.", "You keep your notebook when the day ends. Tools stay behind.", "Hold the phone whichever way up you like.", "A bed or a bite to eat gives a few steps back.", "Stairs don’t cost anything.", "Turn a room before you draw it, and the doors turn with it."]
const TITLES := {"boot": "Fair Copy", "go": "Going up to the house", "day": "A new day", "again": "Drawing it out again"}
var main: Node3D
var page := ColorRect.new()
var ink := ShaderMaterial.new()
var heads := {}
var tip: Label
var kind := ""
var made := 0
var due := {"boot": 490, "go": 565, "day": 565, "again": 600}
var last := 0
var clearing := false
var fade: Tween

func _ready() -> void:
	layer = 20
	ink.shader = load("res://shaders/plan.gdshader")
	page.material = ink
	page.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(page)
	for k in TITLES:
		heads[k] = main.ui.label(TITLES[k], 40, Ui.INK, "display")
		page.add_child(heads[k])
	tip = main.ui.label(TIPS.pick_random(), 17, Ui.MID, "italic")
	page.add_child(tip)
	for l in heads.values() + [tip]:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	fit()
	hush()
func fit() -> void:
	var v := get_viewport().get_visible_rect().size
	var tall := v.y > v.x
	ink.set_shader_parameter("size", v)
	var r := Rect2(24, v.y * .62, v.x - 48, 0) if tall else Rect2(v.x * .52, v.y * .3, v.x * .42, 0)
	for l in heads.values() + [tip]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER if tall else HORIZONTAL_ALIGNMENT_LEFT
		l.add_theme_font_size_override("font_size", 17 if l == tip else 44)
		l.position = r.position + Vector2(0, 128 if l == tip else 0)
		l.size = Vector2(r.size.x, 120)
		l.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM if l != tip else VERTICAL_ALIGNMENT_TOP
func hush() -> void: # everything stays laid out, ready to be shown at once, because once building starts nothing new can be
	page.modulate.a = 0
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	kind = ""

func start(k: String) -> void:
	if fade:
		fade.kill()
	kind = k
	made = 0
	clearing = false
	for q in heads:
		heads[q].self_modulate.a = 1.0 if q == k else 0.0
	page.modulate.a = 1
	page.mouse_filter = Control.MOUSE_FILTER_STOP
	ink.set_shader_parameter("seed", randf() * 9)
	ink.set_shader_parameter("done", 0.0)
	get_viewport().disable_3d = true
	last = 0
	draw()
func step() -> void: # one more thing built
	if kind == "" or clearing:
		return
	made += 1
	draw()
func draw() -> void:
	var now := Time.get_ticks_msec()
	if now - last < 55 or DisplayServer.get_name() == "headless" or (main.test and not main.test.has_meta("load")):
		return
	last = now
	ink.set_shader_parameter("done", minf(.97, made / float(due[kind])))
	RenderingServer.force_draw(true, .05)
	last = Time.get_ticks_msec()
func finish() -> void: # it's all there. Give the phone a few pictures' grace to get its colours mixed before anyone sees it
	if kind == "" or clearing:
		return
	clearing = true
	due[kind] = maxi(40, made)
	ink.set_shader_parameter("done", 1.0)
	get_viewport().disable_3d = false
	var t := Time.get_ticks_msec()
	var n := 0
	while n < 6 or (not main.painting.is_empty() and Time.get_ticks_msec() - t < 2500):
		n += 1
		await get_tree().process_frame
	if not clearing:
		return
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	fade = create_tween()
	fade.tween_property(page, "modulate:a", 0.0, .45)
	fade.tween_callback(func(): hush(); tip.text = TIPS.pick_random())
