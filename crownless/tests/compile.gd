extends Node
## Loads every script so parse errors surface at once.
func walk(d: String):
	for f in DirAccess.get_files_at(d): if f.ends_with(".gd"): load(d + "/" + f)
	for s in DirAccess.get_directories_at(d): walk(d + "/" + s)
func _ready(): walk("res://src"); walk("res://tests"); walk("res://tools"); get_tree().quit()
