class_name Paint extends Control
# Draws a remembered canvas: polygons, strokes and words. Used on its own in the menus, and in a small off-screen window for pictures that hang in the house.
static var fonts := {}
var ops: Array = []
var size0 := Vector2.ONE
var tris := []
static func font(k: String) -> Font:
	if not fonts.has(k):
		fonts[k] = load("res://fonts/%s.woff2" % k)
	return fonts[k]
static func col(a: Array) -> Color:
	return Color(a[0], a[1], a[2], a[3])
func put(d: Array) -> Paint:
	size0 = Vector2(d[0], d[1])
	ops = []
	tris = []
	mouse_filter = MOUSE_FILTER_IGNORE
	for o in d[2]:
		if o[0] in ["p", "g"]:
			var f: Array = o[2] if o[0] == "p" else o[1]
			var p := PackedVector2Array()
			for i in range(0, f.size(), 2):
				var v := Vector2(f[i], f[i + 1])
				if p.is_empty() or (p[-1].distance_to(v) > .01 and (i < f.size() - 2 or p[0].distance_to(v) > .01)):
					p.append(v)
			if p.size() < 3:
				continue
			var t := Geometry2D.triangulate_polygon(p)
			if t.is_empty():
				p = Geometry2D.convex_hull(p)
				if p.size() > 3:
					p.remove_at(p.size() - 1)
				t = Geometry2D.triangulate_polygon(p)
			if t.is_empty():
				continue
			var c := PackedColorArray()
			if o[0] == "p":
				c.append(col(o[1]))
			else:
				for i in p.size():
					var j := mini(i * 4, o[2].size() - 4)
					c.append(Color(o[2][j], o[2][j + 1], o[2][j + 2], o[2][j + 3]))
			ops.append(["p", t, p, c])
		elif o[0] == "l":
			var p := PackedVector2Array()
			for i in range(0, o[3].size(), 2):
				p.append(Vector2(o[3][i], o[3][i + 1]))
			ops.append(["l", p, col(o[1]), o[2], o[4], o[5]])
		else:
			ops.append(o)
	queue_redraw()
	return self
func _draw() -> void:
	var k := size / size0
	draw_set_transform(Vector2.ZERO, 0, k)
	var id := get_canvas_item()
	for o in ops:
		match o[0]:
			"p":
				RenderingServer.canvas_item_add_triangle_array(id, o[1], o[2], o[3])
			"l":
				if o[4] > 0:
					for i in o[1].size() - 1:
						draw_dashed_line(o[1][i], o[1][i + 1], o[2], o[3], o[4])
				else:
					draw_polyline(o[1], o[2], o[3], true)
					if o[5]:
						draw_circle(o[1][0], o[3] / 2, o[2])
						draw_circle(o[1][-1], o[3] / 2, o[2])
			"t": # str x y size colour align baseline italic weight turn max
				var f := font("hand" if o[9] == 3 else "bold" if o[9] == 1 else "mono" if o[9] == 2 else "italic" if o[8] else "text")
				var z := 64
				var s: float = o[4] / z
				var w := f.get_string_size(o[1], HORIZONTAL_ALIGNMENT_LEFT, -1, z).x
				var sx: float = o[11] / w if o[11] > 0 and w * s > o[11] else s
				var y := (f.get_ascent(z) - f.get_descent(z)) / 2 if o[7] == 0 else 0.0
				draw_set_transform_matrix(Transform2D(0, k, 0, Vector2.ZERO) * Transform2D(o[10], Vector2(sx, s), 0, Vector2(o[2], o[3])))
				draw_string(f, Vector2(-w * (.5 if o[6] == 0 else 0.0 if o[6] < 0 else 1.0), y), o[1], HORIZONTAL_ALIGNMENT_LEFT, -1, z, col(o[5]))
				draw_set_transform(Vector2.ZERO, 0, k)
