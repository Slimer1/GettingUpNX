class_name Party
extends RefCounted
## A warband on the world map.
var id := 0; var name := ""; var fac := "bandit"; var pos := Vector2(); var spec := {}   # a warband nobody has met yet: only a rough size, mustered when it comes near
var units: Array = []:
	get:
		if not spec.is_empty(): Game.muster(self)
		return units
var mode := "roam"; var tag := ""; var home := ""; var goal := Vector2(); var path := PackedVector2Array()
var speed := 5.0; var think := 0.0; var cool := 0.0; var quest := -1
func power() -> float:
	var p := 0.0
	for u in units: p += u.power()
	return p
func to_dict() -> Dictionary:
	return {"id":id,"name":name,"fac":fac,"pos":pos,"spec":spec,"units":[] if not spec.is_empty() else units.map(func(u): return u.to_dict()),"mode":mode,"tag":tag,"home":home,"goal":goal,"speed":speed,"quest":quest}
static func from_dict(d: Dictionary) -> Party:
	var p := Party.new()
	for k in d: if k != "units": p.set(k, d[k])
	p.units = d.units.map(func(u): return Hero.from_dict(u))
	return p
