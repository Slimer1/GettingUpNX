class_name PartLib
extends Resource
## Everything baked out of the source art by tools/bake_models.gd.
## parts: name -> {v,n,uv,b,w,c,i} arrays in skeleton space (c = tint class per vertex)
@export var parts := {}
@export var props := {}
@export var bones := []      # [name, parent, rest]
