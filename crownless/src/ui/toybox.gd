class_name ToyBox
extends StyleBox
## Chunky painted-wood and parchment boxes, drawn as stacked shapes so they stay crisp at any size.
const DARK := Color(.20,.12,.09)
var kind := "panel"
static var flats := {}
static func flat(c: Color, r: int) -> StyleBoxFlat:
	var k := [c, r]
	if not flats.has(k): var f := StyleBoxFlat.new(); f.bg_color = c; f.set_corner_radius_all(r); f.anti_aliasing_size = .8; flats[k] = f
	return flats[k]
static func make(k: String, pad: int) -> ToyBox:
	var t := ToyBox.new(); t.kind = k; var extra: int = {"panel":14,"plate":5}.get(k, 0)
	t.content_margin_left = pad + extra; t.content_margin_right = pad + extra; t.content_margin_top = pad + extra; t.content_margin_bottom = pad + extra
	if k in FACES: t.content_margin_top = pad - 2 + (5 if k.ends_with("_down") else 0); t.content_margin_bottom = pad + 5 - (5 if k.ends_with("_down") else 0)
	return t
## face colours of the solid blocks
const FACES := {"blue":Color(.18,.47,.80),"blue_down":Color(.15,.40,.70),"gold":Color(.95,.62,.13),"gold_down":Color(.84,.53,.10),"off":Color(.66,.60,.53),
	"tab":Color(.72,.50,.33),"tab_sel":Color(.95,.62,.13),"card":Color(.985,.94,.82),"card_sel":Color(1,.83,.44),"hot":Color(1,.88,.58)}
func _r(ci: RID, r: Rect2, c: Color, rad: int): flat(c, rad).draw(ci, r)
func _draw(ci: RID, r: Rect2):
	if kind in FACES: _block(ci, r); return
	match kind:
		"panel": _panel(ci, r)
		"plate":
			_r(ci, Rect2(r.position + Vector2(0,5), r.size), Color(0,0,0,.28), 16); _r(ci, r, DARK, 16); _r(ci, r.grow(-2.5), Color(.60,.38,.23), 14); _r(ci, r.grow(-6.5), Color(.34,.20,.13), 10); _r(ci, r.grow(-8), Color(.965,.89,.73), 9)
		"field": _r(ci, r, Color(.44,.29,.19), 11); _r(ci, r.grow(-2.5), Color(1,.97,.89), 9)
		"well": _r(ci, r, Color(.44,.29,.19,.22), 12)
func _block(ci: RID, r: Rect2):
	var c: Color = FACES[kind]; var down := kind.ends_with("_down"); var soft := kind.begins_with("card") or kind == "hot"; var lip := 3.0 if soft else 6.0
	var edge := Color(.52,.34,.22) if soft else DARK; var w := 2.0 if soft else 2.5
	_r(ci, r, edge, 14)
	var f := r.grow(-w)
	_r(ci, f, c.darkened(.18 if soft else .36), 12)
	if down: f.position.y += 4; f.size.y -= 5
	else: f.size.y -= lip
	if soft: _r(ci, f, c, 11); return
	_r(ci, f, c.lightened(.30), 11); f.position.y += 3; f.size.y -= 3; _r(ci, f, c, 11)
func _panel(ci: RID, r: Rect2):
	var wood := Color(.62,.39,.23)
	_r(ci, Rect2(r.position + Vector2(0,9), r.size), Color(0,0,0,.30), 24); _r(ci, r, DARK, 24)
	var b := r.grow(-3); _r(ci, b, wood.darkened(.25), 21); b.size.y -= 4; _r(ci, b, wood.lightened(.22), 21); b.position.y += 3; b.size.y -= 3; _r(ci, b, wood, 20)
	# plank joints along the frame
	for k in [.31, .69]:
		var x: float = r.position.x + r.size.x*k; var y: float = r.position.y + r.size.y*k
		for q in [Rect2(x, r.position.y+4, 2.5, 13), Rect2(x, r.end.y-17, 2.5, 13), Rect2(r.position.x+4, y, 13, 2.5), Rect2(r.end.x-17, y, 13, 2.5)]: RenderingServer.canvas_item_add_rect(ci, q, wood.darkened(.42))
	_r(ci, r.grow(-15), Color(.33,.19,.12), 13); _r(ci, r.grow(-17), Color(.88,.77,.58), 12); var p := r.grow(-17); p.position.y += 5; p.size.y -= 5; _r(ci, p, Color(.965,.89,.73), 11)
	# iron corners with a rivet
	for sx in 2: for sy in 2:
		var o := Vector2(r.position.x - 3 if sx == 0 else r.end.x - 33, r.position.y - 3 if sy == 0 else r.end.y - 33); var q := Rect2(o, Vector2(36,36))
		_r(ci, q, DARK, 13); _r(ci, q.grow(-2.5), Color(.50,.55,.63), 11); _r(ci, Rect2(q.position + Vector2(2.5,2.5), Vector2(31,26)), Color(.68,.73,.81), 11)
		_r(ci, Rect2(q.position + Vector2(11,11), Vector2(14,14)), Color(.30,.33,.40), 7); _r(ci, Rect2(q.position + Vector2(12,11), Vector2(12,11)), Color(.90,.93,.98), 6)
