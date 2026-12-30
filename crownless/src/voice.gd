extends Node
## Recorded speech. tools/voice.py records every line of the script and packs it; lines are found by speaker and exact words.
var index := {}; var player := AudioStreamPlayer.new(); var pack := PackedByteArray(); var pack_id := ""
signal finished
func _ready():
	process_mode = Node.PROCESS_MODE_ALWAYS; add_child(player); player.finished.connect(func(): _duck(false); finished.emit())
	var f := FileAccess.get_file_as_string("res://assets/voice/index.json"); if f != "": index = JSON.parse_string(f)
func find(w: String, words: String) -> AudioStreamOggVorbis:
	var k := (w + "|" + words).md5_text().substr(0, 12)
	if not index.has(k): return null
	var e: Array = index[k]
	if pack_id != e[0]: pack_id = e[0]; pack = FileAccess.get_file_as_bytes("res://assets/voice/%s.bin" % e[0])   # squeezed inside the APK, so opened once and kept
	if pack.size() < int(e[1]) + int(e[2]): return null
	return AudioStreamOggVorbis.load_from_buffer(pack.slice(int(e[1]), int(e[1]) + int(e[2])))
## Speaks a line. Returns its length in seconds, or 0 if it cannot be heard and has to be read.
func say(w: String, words: String) -> float:
	stop()
	if Game.settings.voice <= .01: return 0.0
	var s := find(w, words)
	if s == null: return 0.0
	player.stream = s; player.volume_db = linear_to_db(Game.settings.voice); player.play(); _duck(true); return s.get_length()
func stop():
	if player.playing: player.stop(); _duck(false)
func _duck(on: bool): Sfx.duck(on)
## Text for a spoken line: empty when it was heard and subtitles are off.
func caption(w: String, words: String) -> String: return words if say(w, words) == 0.0 or Game.settings.subs else ""
func any(id: String) -> String:
	var l: Array = Saga.lines(id).pick_random(); return caption(l[0], Story.fill(l[1]))
## A shout over the noise of battle. Never interrupts, and never needs reading.
func bark(id: String):
	if player.playing: return
	var l := Saga.lines(id).filter(func(x): return x[0] == "maren" or (Story.past("fen2") if x[0] == "dace" else Game.flags.has("comp_" + x[0])))
	if not l.is_empty(): var x: Array = l.pick_random(); say(x[0], x[1])
