class_name Actor
extends Node3D
## A visible, animated person.
var skel: Skeleton3D; var mi: MeshInstance3D; var ap: AnimationPlayer
var hero: Hero
var cur := ""

func _init(h: Hero = null):
	skel = Look.skeleton(); add_child(skel)
	mi = MeshInstance3D.new(); skel.add_child(mi)
	ap = AnimationPlayer.new(); skel.add_child(ap)
	if Look.anims == null: Look.anims = load("res://gen/anims.res")
	ap.add_animation_library("", Look.anims)
	ap.playback_default_blend_time = .15
	if h: dress(h)

func dress(h: Hero):
	hero = h; mi.mesh = Look.mesh(h); mi.skin = Look.skin_res; mi.skeleton = NodePath("..")
	ap.root_node = NodePath("../../" + String(skel.name)) if false else NodePath("..")

func play(a: String, speed := 1.0, restart := false):
	if a == cur and ap.is_playing() and not restart: ap.speed_scale = speed; return
	cur = a; ap.speed_scale = speed
	if restart: ap.stop(true)
	ap.play(a)

func shade(on: bool): mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if on else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

static func idle_for(h: Hero) -> String:
	var w := h.weapon()
	if w.hands == 2 and not w.ranged: return "2H_Melee_Idle"
	if w.skill == "marksman": return "Idle"
	return "Idle"
