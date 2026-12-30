class_name Saga
extends Object
## Reads the script files in assets/story: objectives, conversations, companion tales and side jobs.
##   %% <stage> | Title     an act, told before that older stage     %% tale <companion> | Title
##   @id kind args | goal | band or rival     then what is said once it is done
##   name: words     * narration     {flag} or {!flag} or {flag=value} in front: only if so
##   ? choice =a | choice =b     [a] branch     [.] branches meet     ! command
const FILES := ["01_fenwick","02_ledger","03_names","04_redpass","05_tower","06_iron","07_ice","08_tide","09_chancellor","10_north","11_home","20_tales","30_jobs","31_barks"]
static var acts := {}      # older stage -> the stages told before it
static var tales := {}     # companion -> stages
static var talk := {}
static var read := false

static func load_all():
	if read: return
	read = true
	for f in FILES: _file(FileAccess.get_file_as_string("res://assets/story/%s.txt" % f))
	var T := Settlements.all()   # an objective always says where
	for a in acts.values() + tales.values():
		for s in a:
			var at: String = s.get("near", s.at)
			if T.has(at) and s.goal.find(T[at].name) < 0: s.goal += " (%s%s)" % ["near " if s.has("near") else "", T[at].name]

static func _file(text: String):
	var into: Array = []; var title := ""; var tale := ""; var sc: Array = []; var group := 0; var of := {}; var prev := -1
	for raw in text.split("\n"):
		var l := raw.strip_edges()
		if l == "": continue
		if l.begins_with("%%"):
			var a := l.substr(2).split("|"); var k := a[0].strip_edges(); title = a[1].strip_edges() if a.size() > 1 else ""; tale = k.substr(5) if k.begins_with("tale ") else ""
			if tale != "": tales[tale] = []; into = tales[tale]
			elif k != "lines":
				if not acts.has(k): acts[k] = []
				into = acts[k]
			continue
		if l[0] == "@":
			var a := l.substr(1).split("|"); var h := a[0].strip_edges().split(" "); sc = []; talk[h[0]] = sc; group = 0; of = {}; prev = -1
			if h[1] == "scene": continue
			var s := {"id":h[0],"title":title,"goal":a[1].strip_edges(),"kind":h[1],"at":h[2],"band":a[2].strip_edges() if a.size() > 2 else "","tale":tale}
			match h[1]:
				"fight": s.near = h[2]; s.fac = h[3]; s.k = float(h[4]); s.at = "#" + h[0]
				"defend","escort": s.fac = h[3]; s.k = float(h[4])
				"duel": s.arch = h[3]; s.tier = int(h[4])
				"grow": s.at = ""; s.army = int(h[2]); s.renown = int(h[3]); s.hint = "Recruit in towns and villages. Win battles and take work from notice boards for renown."
			into.append(s); continue
		var cond := ""
		if l[0] == "{": var e := l.find("}"); cond = l.substr(1, e-1); l = l.substr(e+1).strip_edges()
		if l.begins_with("* "): sc.append(_if({"w":"","t":l.substr(2)}, cond))
		elif l.begins_with("! "): sc.append(_if({"do":l.substr(2).replace(" ", ":")}, cond))
		elif l.begins_with("? "):
			group += 1; var o := []
			for x in l.substr(2).split(" | "): var e := x.rfind(" ="); var lb := x.substr(e+2); o.append([x.substr(0, e).strip_edges(), lb]); of[lb] = group
			sc.append({"opt":o})
		elif l[0] == "[":
			var lb := l.substr(1, l.length()-2)
			if lb == ".": sc.append({"l":"end%d" % prev}); prev = -1
			else:
				if of[lb] == prev: sc.append({"go":"end%d" % prev})
				prev = of[lb]; sc.append({"l":lb})
		else: var e := l.find(": "); sc.append(_if({"w":l.substr(0, e),"t":l.substr(e+2)}, cond))
static func _if(d: Dictionary, c: String) -> Dictionary:
	if c != "": d["if"] = c
	return d
static func holds(c: String) -> bool:
	if c.begins_with("!"): return not Game.flags.has(c.substr(1))
	if "=" in c: return str(Game.flags.get(c.get_slice("=",0), "")) == c.get_slice("=",1)
	return Game.flags.has(c)
## Every spoken line of a scene without choices, as [speaker, words].
static func lines(id: String) -> Array:
	load_all(); return talk[id].filter(func(e): return e.has("t")).map(func(e): return [e.w, e.t])
