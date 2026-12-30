class_name WorldData
extends Resource
## Baked by tools/bake_world.gd
const HALF := 423
const K := 3.675               # regions are laid out at 1/K of the real size
const CELLS := 18              # scenery is stored and drawn in 47-unit squares
const N := 847                 # samples per side, one per world unit
@export var h := PackedFloat32Array()
@export var walk := PackedByteArray()   # 0 blocked, 1 road, 2 open, 3 forest, 4 hill/snow
@export var cells := []        # per square: "mesh|material" -> PackedFloat32Array of x,y,z,rot,scale
@export var bridges := []      # [Vector3 a, Vector3 b]
@export var road_lines := []   # [PackedVector2Array]
@export var chunks := []       # ArrayMesh
@export var height_tex: ImageTexture

func height(x: float, z: float) -> float:
	var fx := clampf(x + HALF, 0, N - 1.001); var fz := clampf(z + HALF, 0, N - 1.001)
	var i := int(fx); var j := int(fz); fx -= i; fz -= j
	var k := j*N + i
	return lerpf(lerpf(h[k], h[k+1], fx), lerpf(h[k+N], h[k+N+1], fx), fz)
func walk_at(x: float, z: float) -> int:
	return walk[clampi(roundi(z)+HALF, 0, N-1)*N + clampi(roundi(x)+HALF, 0, N-1)]
static func cell(p: Vector2) -> int: return clampi(int((p.y+HALF)/47.0), 0, CELLS-1)*CELLS + clampi(int((p.x+HALF)/47.0), 0, CELLS-1)
## The nine lands: eight realms of equal area and the dead north. name, centre at 1/K size, reach.
const LANDS := [["vale",Vector2(-15,12),0.0],["wood",Vector2(-75,-10),378.0],["snow",Vector2(-52,-72),1179.0],["ash",Vector2(6,-88),423.0],["slate",Vector2(65,-76),2242.0],["red",Vector2(60,-26),1655.0],["sand",Vector2(76,28),2034.0],["moor",Vector2(48,74),1574.0],["fen",Vector2(-52,68),-730.0]]
static func wobble(at: Vector2) -> Vector2: return at/K + Vector2(2.6*sin(at.x*.021 + at.y*.034) + 1.6*sin(at.y*.083), 2.6*sin(at.x*.031 - at.y*.019) + 1.6*sin(at.x*.079))
## [this land, the next nearest, distance to the border between them at 1/K size]
static func lands(at: Vector2) -> Array:
	var p := wobble(at); var a := 0; var b := 0; var da := 1e9; var db := 1e9
	for i in 9:
		var d: float = p.distance_squared_to(LANDS[i][1]) - LANDS[i][2]
		if d < da: db = da; b = a; da = d; a = i
		elif d < db: db = d; b = i
	return [LANDS[a][0], LANDS[b][0], (db - da)*.5/LANDS[a][1].distance_to(LANDS[b][1])]
## Which land is this? Drives battlefield looks and who roams here.
static func region(at: Vector2) -> String:
	var p := wobble(at); var a := 0; var da := 1e9
	for i in 9:
		var d: float = p.distance_squared_to(LANDS[i][1]) - LANDS[i][2]
		if d < da: da = d; a = i
	return LANDS[a][0]
static func cold(r: String) -> bool: return r == "snow" or r == "ash"
