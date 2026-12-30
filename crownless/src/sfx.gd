extends Node
## Pooled effects and cross-fading music.
var pool: Array = []; var i := 0; var mus: Array = []; var cur := ""; var which := 0; var cache := {}
func _ready():
	process_mode = Node.PROCESS_MODE_ALWAYS
	for k in 14: var p := AudioStreamPlayer.new(); add_child(p); pool.append(p)
	for k in 2: var p := AudioStreamPlayer.new(); add_child(p); mus.append(p)
func stream(n: String) -> AudioStream:
	if not cache.has(n): cache[n] = load("res://assets/audio/%s.ogg" % n)
	return cache[n]
func play(n: String, v := 1.0, pitch := 0.0):
	var g: float = Game.settings.sfx*v
	if g <= .01: return
	var p: AudioStreamPlayer = pool[i]; i = (i+1) % pool.size(); p.stream = stream(n); p.volume_db = linear_to_db(g); p.pitch_scale = pitch if pitch > 0 else randf_range(.93,1.07); p.play()
func ui(n: String): play(n, .8, 1.0)
func music(n: String):
	if n == cur: return
	cur = n; var old: AudioStreamPlayer = mus[which]; which = 1 - which; var p: AudioStreamPlayer = mus[which]
	create_tween().tween_property(old, "volume_db", -60.0, 1.4)
	if n == "": return
	var s: AudioStreamOggVorbis = stream(n); s.loop = true; p.stream = s; p.volume_db = -40; p.play(); create_tween().tween_property(p, "volume_db", _mdb(), 1.6)
var low := false
func duck(on: bool):   # music steps back while someone speaks
	if on == low: return
	low = on; create_tween().tween_property(mus[which], "volume_db", _mdb(), .35)
func _mdb() -> float: return linear_to_db(maxf(.0001, Game.settings.music*(.4 if low else 1.0)))
func volume(): mus[which].volume_db = _mdb()
