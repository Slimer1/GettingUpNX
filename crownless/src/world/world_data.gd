class_name WorldData
extends Resource
## Baked by tools/bake_world.gd
const HALF := 282
const K := 2.45                # regions are laid out at 1/K of the real size
const CELLS := 12              # scenery is stored and drawn in 47-unit squares
const N := 565                 # samples per side, one per world unit
@export var h := PackedFloat32Array()
@export var walk := PackedByteArray()   # 0 blocked, 1 road, 2 open, 3 forest, 4 hill/snow
@export var cells := []        # per square: mesh name -> PackedFloat32Array of x,y,z,rot,scale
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
## Which land is this? Drives battlefield looks and who roams here.
static func region(at: Vector2) -> String:
	var p := at/K + Vector2(2.6*sin(at.x*.021 + at.y*.034) + 1.6*sin(at.y*.083), 2.6*sin(at.x*.031 - at.y*.019) + 1.6*sin(at.x*.079))
	if p.y < -62 + 6.0*sin(p.x*.08): return "ash"
	if p.x > 36 and p.y > 4: return "sand"
	if p.x > 14 and p.y < 0: return "red"
	if p.x < -24 and p.y < 12: return "wood"
	return "vale"
