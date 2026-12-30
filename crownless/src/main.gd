extends Node
## Screen flow: title, creation, map, towns, dialogue, battles and reports.
var world: World; var battle: Battle; var layer := CanvasLayer.new(); var root := Control.new()
var hud: Control; var over: Control; var modal: Control; var toasts: VBoxContainer; var H := {}
var fade: ColorRect; var cur_town := ""; var queue: Array = []; var playing := ""

func _ready():
	get_tree().auto_accept_quit = false; get_tree().root.theme = UI.theme()
	add_child(layer); layer.layer = 5; UI.full(root); root.theme = UI.theme(); root.mouse_filter = Control.MOUSE_FILTER_IGNORE; layer.add_child(root); UI.safe(root); get_viewport().size_changed.connect(func(): UI.safe(root))
	hud = UI.full(Control.new()); hud.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(hud)
	over = UI.full(Control.new()); over.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(over)
	modal = UI.full(Control.new()); modal.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(modal)
	toasts = UI.v([], 6); toasts.position = Vector2(30, 112); toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE; toasts.alignment = BoxContainer.ALIGNMENT_BEGIN; root.add_child(toasts)
	fade = ColorRect.new(); fade.color = Color(.02,.02,.03,0); UI.bleed(fade); fade.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(fade)
	Game.toast.connect(_toast); Game.changed.connect(_hud_refresh); Game.story_scene.connect(func(id): _queue_scene(id))
	_quality(); title()

func _quality():
	var q: int = Game.settings.quality; var vp := get_viewport(); vp.scaling_3d_scale = [.62,.85,1.0][q]; vp.msaa_3d = [Viewport.MSAA_DISABLED, Viewport.MSAA_2X, Viewport.MSAA_4X][q]
	if world: world.apply_quality()

func _notification(n):
	if n == NOTIFICATION_WM_GO_BACK_REQUEST: _back()
	elif n == NOTIFICATION_WM_CLOSE_REQUEST: _autosave(); get_tree().quit()
	elif n == NOTIFICATION_APPLICATION_PAUSED: _autosave()
func _autosave(): if Game.active and battle == null and Game.stage != "audience": Game.save_game("auto")
func _input(e): if e.is_action_pressed("ui_cancel"): _back()
func _back():
	if battle or modal.get_child_count() and modal.get_child(-1) is Dialogue: return
	if modal.get_child_count(): UI.clear(modal); _idle(); return
	if over.get_child_count() and Game.active: close_over(); return
	if Game.active: menu()

func transition(cb: Callable):
	fade.mouse_filter = Control.MOUSE_FILTER_STOP; var tw := create_tween(); tw.tween_property(fade, "color:a", 1.0, .35); await tw.finished
	cb.call(); await get_tree().process_frame; await get_tree().process_frame
	var t2 := create_tween(); t2.tween_property(fade, "color:a", 0.0, .5); fade.mouse_filter = Control.MOUSE_FILTER_IGNORE

func _toast(t: String, ic: String):
	if toasts.get_child_count() > 3: toasts.get_child(0).free()
	var l := UI.label(t, 25); l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if t.length() > 60 else TextServer.AUTOWRAP_OFF; if t.length() > 60: l.custom_minimum_size.x = 680
	var p := UI.panel(UI.h([UI.icon(ic, 40), l] if ic != "" else [l], 12), 12, "plate"); p.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN; p.mouse_filter = Control.MOUSE_FILTER_IGNORE; toasts.add_child(p)
	var tw := p.create_tween(); tw.tween_interval(2.6 + t.length()*.03); tw.tween_property(p, "modulate:a", 0.0, .5); tw.tween_callback(p.queue_free)

func _music():
	var m := "title" if not Game.active else "town" if cur_town != "" else "dark" if WorldData.region(Game.pos) == "ash" else "map"
	Sfx.music(m)
func _busy() -> bool: return over.get_child_count() > 0 or modal.get_child_count() > 0 or battle != null or not Game.active
func _idle():
	if world: world.busy = _busy(); hud.visible = Game.active and not world.busy
	if not _busy() and not queue.is_empty(): _scene(queue.pop_front())
func open_over(c: Control): UI.clear(over); over.add_child(c); world.busy = true; hud.visible = false; Sfx.ui("open")
func close_over(): UI.clear(over); cur_town = ""; if world: world.town_view = ""; world.follow = true
	
func dialog_box(c: Control, w := 760):
	var dim := ColorRect.new(); dim.color = Color(.02,.02,.04,.62); UI.bleed(dim); dim.mouse_filter = Control.MOUSE_FILTER_STOP; modal.add_child(dim)
	var cc := CenterContainer.new(); UI.full(cc); dim.add_child(cc); var p := UI.panel(c, 32); p.custom_minimum_size.x = w; cc.add_child(p); if world: world.busy = true; hud.visible = false; Sfx.ui("open")
func close_modal(): Voice.stop(); UI.clear(modal); _idle()

# ---------------------------------------------------------------- title and creation
func title():
	Game.active = false; UI.clear(over); UI.clear(modal); UI.clear(hud); queue.clear(); playing = ""; cur_town = ""
	if world: world.queue_free()
	world = World.new(); world.busy = true; add_child(world); world.town_view = "highcrown"; Game.time = 18.2; _music()
	var sh := TextureRect.new(); var g := GradientTexture2D.new(); var gr := Gradient.new(); gr.set_color(0, Color(.1,.06,.05,0)); gr.set_color(1, Color(.1,.06,.05,.45)); gr.set_offset(0, .35); gr.set_offset(1, .85); g.gradient = gr; sh.texture = g; UI.bleed(sh); sh.mouse_filter = Control.MOUSE_FILTER_IGNORE; over.add_child(sh)
	var logo := UI.shadowed(UI.label("Crownless", 124, UI.GOLD, "serif")); logo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; logo.add_theme_constant_override("outline_size", 34)
	var col := UI.v([], 10); var tag := UI.para("A king's child, three soldiers, and a long road to being worth following.", 25); tag.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; col.add_child(tag); col.add_child(UI.gap(0, 4))
	var all := UI.v([logo, UI.panel(col, 22)], 8); all.set_anchors_preset(Control.PRESET_CENTER_RIGHT); all.offset_left = -700; all.offset_right = -70; all.grow_vertical = Control.GROW_DIRECTION_BOTH; over.add_child(all)
	var d := Game.peek("auto"); var m := Game.peek("manual")
	if not d.is_empty(): col.add_child(UI.button("Continue: day %d, %d soldiers" % [int(d.time/24)+1, d.army.size()], func(): transition(func(): _load("auto")), "", true))
	if not m.is_empty(): col.add_child(UI.button("Load saved game: day %d" % (int(m.time/24)+1), func(): transition(func(): _load("manual"))))
	col.add_child(UI.button("New game", func(): create(), "", d.is_empty())); col.add_child(UI.button("Settings", func(): settings())); col.add_child(UI.button("Credits", func(): credits()))

func _load(slot: String):
	if not Game.load_game(slot): Game.say("That save could not be read.", "cancel"); title(); return
	start_world()

func start_world():
	UI.clear(over); UI.clear(modal); if world: world.free()
	world = World.new(); add_child(world); world.arrived.connect(enter_town); world.met.connect(encounter); world.picked_party.connect(_picked)
	build_hud(); _quality(); _music(); _idle(); Game.check_story()
	if Game.flags.has("due"): _queue_scene(Game.flags.due)   # won, but the app closed before it was told

var cr := {}
func create():
	UI.clear(over); var h := Hero.new(); h.name = "Rowan Aldermere"; h.head = "Knight_Head"; h.hair = 1; h.skin = 0; h.fac = "player"; _class_kit(h, "soldier")
	cr = {"h":h,"col":0,"back":"soldier"}; Game.banner = COLS[0]
	var bg := UI.backdrop(); over.add_child(bg)
	var row := UI.h([], 16); UI.full(row); row.offset_left = 36; row.offset_right = -36; row.offset_top = 24; row.offset_bottom = -26; over.add_child(row)
	var left := UI.v([], 4); left.custom_minimum_size.x = 440; row.add_child(left); var form := UI.v([], 9); var fp := UI.panel(form, 14); UI.grow(fp); row.add_child(fp); _create_fig(left); _create_form(form, left)
const COLS := [Color(.16,.36,.78),Color(.72,.13,.17),Color(.11,.50,.33),Color(.86,.60,.14),Color(.42,.22,.62),Color(.12,.14,.19),Color(.80,.78,.72),Color(.10,.55,.62)]
func _class_kit(h: Hero, back: String):
	h.arch = Db.HEIR_CLASS[back]; h.equip = Db.best_kit(h.arch); h.equip.erase("head")   # bare-headed here, so the face shows
func _create_fig(left): UI.clear(left); left.add_child(UI.figure(cr.h, Vector2(440, 720), false, "Idle")); var l := UI.shadowed(UI.label(Db.CLASSES[cr.h.arch].name, 40, UI.GOLD, "serif")); l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; left.add_child(l)
func _sw(cols: Array, sel: int, cb: Callable) -> HBoxContainer:
	var r := UI.h([], 10)
	for i in cols.size():
		var b := Button.new(); b.custom_minimum_size = Vector2(62,52); b.focus_mode = Control.FOCUS_NONE
		for s in ["normal","hover","pressed"]: b.add_theme_stylebox_override(s, UI.box(cols[i], UI.BAR if i == sel else UI.INK, 6 if i == sel else 2, 13, 4))
		b.pressed.connect(func(): Sfx.ui("tap"); cb.call(i)); r.add_child(b)
	return r
func _create_form(f: VBoxContainer, left):
	UI.clear(f); var h: Hero = cr.h; var re := func(): _create_fig(left); _create_form(f, left)
	f.add_child(UI.label("Who are you?", 42, UI.GOLD, "serif"))
	var le := LineEdit.new(); le.text = h.name.get_slice(" ", 0); le.max_length = 14; le.placeholder_text = "First name"; le.custom_minimum_size = Vector2(330, 60); le.text_changed.connect(func(t): h.name = (t.strip_edges() if t.strip_edges() != "" else "Rowan") + " Aldermere")
	var kids := UI.h([], 8)
	for x in [["The king's son", false],["The king's daughter", true]]:
		var pick := func():
			h.female = x[1]
			if x[1] and h.head == "Knight_Head": h.head = "Rogue_Head"
			re.call()
		var b := UI.button(x[0], pick); UI.grow(b); if h.female == x[1]: b.add_theme_stylebox_override("normal", UI.style("tab_sel", 12))
		kids.add_child(b)
	f.add_child(UI.h([le, UI.label("Aldermere", 30, UI.DIM, "serif"), UI.grow(kids)], 14))
	var faces := UI.h([UI.label("Face", 24, UI.DIM)], 8); (faces.get_child(0) as Label).custom_minimum_size.x = 100
	for x in [["Short","Knight_Head"],["Long","Rogue_Head"],["Swept","Mage_Head"],["Bearded","Barbarian_Head"]]:
		var b := UI.button(x[0], func(): h.head = x[1]; re.call()); UI.grow(b); if h.head == x[1]: b.add_theme_stylebox_override("normal", UI.style("tab_sel", 12))
		faces.add_child(b)
	f.add_child(faces)
	for x in [["Skin", Db.SKIN, h.skin, func(i): h.skin = i; re.call()],["Hair", Db.HAIR, h.hair, func(i): h.hair = i; re.call()],["Banner", COLS, cr.col, func(i): cr.col = i; Game.banner = COLS[i]; re.call()]]:
		var l := UI.label(x[0], 24, UI.DIM); l.custom_minimum_size.x = 100; f.add_child(UI.h([l, _sw(x[1], x[2], x[3])], 8))
	f.add_child(UI.label("How did you spend the years behind the walls?", 27, UI.GOLD, "serif"))
	var g := GridContainer.new(); g.columns = 2; g.add_theme_constant_override("h_separation", 10); g.add_theme_constant_override("v_separation", 10)
	for x in [["soldier","In the training yard","One-Handed, Shield, Toughness, Tactics","broadsword"],["hunter","In the deer park","Marksman, Agility, Scouting, Light Armour","crossbow"],["scholar","In the locked library","Fire, Restoration, Medicine, Tactics","fire-ray"],["courtier","At other people's tables","Leadership and Barter, with 120 extra crowns","trade"]]:
		var d := UI.label(Db.CLASSES[Db.HEIR_CLASS[x[0]]].desc + ". Skilled in " + x[2] + ".", 19, UI.DIM); d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		var c := UI.card(UI.h([UI.class_badge(Db.HEIR_CLASS[x[0]], 58), UI.grow(UI.v([UI.label(Db.CLASSES[Db.HEIR_CLASS[x[0]]].name + ": " + x[1].to_lower(), 24, UI.TEXT, "bold"), d], 0))], 12), func(): cr.back = x[0]; _class_kit(h, x[0]); re.call(), cr.back == x[0], 12); UI.grow(c); g.add_child(c)
	f.add_child(g); f.add_child(UI.tall(UI.gap()))
	f.add_child(UI.h([UI.button("Back", func(): title(), "return-arrow"), UI.fill(), UI.button("Go before the king", func(): transition(_begin), "crown", true)], 12))
func _begin():
	Game.new_game(cr.h, COLS[cr.col], cr.back); start_world(); cur_town = "highcrown"; world.town_view = "highcrown"; Game.time = 16.8; _scene("intro")

# ---------------------------------------------------------------- hud
func build_hud():
	UI.clear(hud); H = {}
	var stat := func(ic: String, key: String) -> Control: var l := UI.label("", 26, UI.TEXT, "bold"); H[key] = l; return UI.h([UI.icon(ic, 40), l], 6)
	var bar := UI.panel(UI.h([stat.call("two-coins","gold"), stat.call("wheat","food"), stat.call("rally-the-troops","army"), stat.call("laurels","renown"), stat.call("hearts","morale")], 20), 8, "plate"); bar.position = Vector2(30, 22); hud.add_child(bar)
	H.day = UI.label("", 26, UI.TEXT, "bold"); var dayp := UI.panel(UI.h([UI.icon("hourglass", 40), H.day], 8), 8, "plate"); dayp.set_anchors_preset(Control.PRESET_TOP_RIGHT); dayp.offset_top = 22; dayp.offset_right = -120; dayp.grow_horizontal = Control.GROW_DIRECTION_BEGIN; hud.add_child(dayp)
	var mb := UI.iconbtn("cog", menu, 62); mb.set_anchors_preset(Control.PRESET_TOP_RIGHT); mb.offset_left = -96; mb.offset_right = -30; mb.offset_top = 20; hud.add_child(mb)
	H.qt = UI.label("", 28, UI.GOLD, "serif"); H.qg = UI.para("", 22); var qc := UI.v([H.qt, H.qg], 2); qc.custom_minimum_size.x = 440
	var q := UI.card(qc, _go_quest, false, 20); UI.paint(q, "plate", 0); q.set_anchors_preset(Control.PRESET_BOTTOM_LEFT); q.offset_left = 30; q.offset_bottom = -28; q.grow_vertical = Control.GROW_DIRECTION_BEGIN; hud.add_child(q)
	H.wait = UI.button("Rest", func(): world.halt(); world.waiting = not world.waiting if not world.waiting else false, "campfire"); H.wait.pressed.connect(_hud_refresh)
	H.sp = UI.button("%d×" % int(Game.settings.speed), func(): Game.settings.speed = {1.0:2.0,2.0:4.0,4.0:1.0}.get(Game.settings.speed, 1.0); H.sp.text = "%d×" % int(Game.settings.speed); Game.save_settings(), "fast-forward-button")
	var row := UI.h([UI.iconbtn("position-marker", func(): world.follow = true), UI.button("Map", big_map, "map"), H.wait, H.sp, UI.button("Journal", journal, "scroll-unfurled"), UI.button("Company", company, "rally-the-troops", true)], 12); row.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT); row.offset_right = -30; row.offset_bottom = -28; row.grow_horizontal = Control.GROW_DIRECTION_BEGIN; row.grow_vertical = Control.GROW_DIRECTION_BEGIN; hud.add_child(row)
	_hud_refresh()
func _hud_refresh():
	if not H.has("gold") or not Game.active or not is_instance_valid(H.gold): return
	H.gold.text = str(Game.gold); H.food.text = "%d days" % int(Game.food/maxf(1, Game.army.size())); H.food.add_theme_color_override("font_color", UI.BAD if Game.food < Game.army.size()*2 else UI.TEXT); H.army.text = "%d/%d" % [Game.army.size(), Game.capacity()]; H.renown.text = str(Game.renown); H.morale.text = str(int(Game.morale)); H.morale.add_theme_color_override("font_color", UI.BAD if Game.morale < 35 else UI.TEXT)
	var s := Story.stage(); H.qt.text = s.title; H.qg.text = s.goal + _progress()
func _progress() -> String:
	if Game.stage == "company": return "  (%d of 14, %d of 40)" % [Game.army.size(), Game.renown]
	var s := Story.stage()
	if s.get("kind","") == "grow": return "  (%d of %d, %d of %d)" % [Game.army.size(), s.army, Game.renown, s.renown]
	if Game.stage == "gather": return "  (%d of 32, %d of 260)" % [Game.army.size(), Game.renown]
	return ""
func _process(_d):
	if not Game.active or world == null or battle: return
	if H.has("day") and is_instance_valid(H.day):
		var h := Game.hour(); H.day.text = "Day %d, %02d:00" % [Game.day(), int(h)]; H.food.text = "%d days" % int(Game.food/maxf(1, Game.army.size())); H.wait.text = "Stop" if world.waiting else "Rest"
	if Engine.get_process_frames() % 90 == 0: _music()
func _go_quest():
	var at: String = Story.stage().at
	if Game.stage == "gear" and Game.flags.has("equipped"): at = "thornwick"
	if at == "" and Game.stage == "gear": company(); return
	if at == "": Game.say(Story.stage().get("hint", Story.stage().goal), "scroll-unfurled"); return
	_ride(at, Game.story_party(at.substr(1)) if at.begins_with("#") else null)
func _ride(at: String, p: Party):
	if p: world.follow = false; world.focus = world.ground(p.pos); _picked(p)
	elif Db.TOWNS.has(at): world.go_to(Db.TOWNS[at].pos, at)

# ---------------------------------------------------------------- towns and screens
func enter_town(t: String):
	var foe := Game.waylaid(t)
	if foe: world.halt(); foe.pos = Game.pos; _party_box(foe, true); return
	Game.freshen(t); Game.flags.here = t
	cur_town = t; world.town_view = t; world.halt(); _autosave(); _music()
	chain = Jobs.arrive(t)
	for s in Story.active(): if s.get("kind","") in ["go","escort"] and s.at == t: chain.append(s.id)
	_next(t)
var chain: Array = []          # scenes to play one after another before the town opens
func _next(t: String):
	if chain.is_empty(): _town_screen(t)
	else: UI.clear(over); _scene(chain.pop_front())
func _town_screen(t: String):
	var s := TownScreen.new(); s.t = t; cur_town = t; world.town_view = t
	s.closed.connect(func(): close_over(); _music(); _idle()); s.talk.connect(func(id): UI.clear(over); _scene(id)); s.assault.connect(_assault); s.market.connect(func(x): _market(x)); s.duty.connect(_duty); open_over(s)
	s.scenes.connect(func(a: Array): chain = a; _next(t))
func _market(t: String): var m := MarketScreen.new(); m.t = t; m.closed.connect(func(): _town_screen(t)); open_over(m)
func big_map(): var k := MapScreen.new(); k.world = world; k.closed.connect(func(): close_over(); _idle()); open_over(k)
func company(): var c := CompanyScreen.new(); c.closed.connect(func(): close_over(); world.refresh(); _idle()); open_over(c)
func _queue_scene(id: String):
	if id in queue or id == playing: return
	queue.append(id); _idle.call_deferred()
func _scene(id: String):
	playing = id; var d := Dialogue.new(); world.busy = true; hud.visible = false; UI.clear(modal); modal.add_child(d); if id in ["ring","corvin1","corvin_won","siege_news"]: Sfx.music("dark")
	d.command.connect(func(c): _do(c, d)); d.ended.connect(func(): if is_instance_valid(d) and d.get_parent() == modal: UI.clear(modal); _after_scene()); d.start(Story.TALK[id])
func _do(c: String, d: Dialogue):
	match c:
		"practice": playing = ""; UI.clear(modal); _practice.call_deferred()
		"credits": queue.append("__end")
		_: Game.run_do(c)
func _after_scene():
	playing = ""
	world.refresh()
	if queue.has("__end"): queue.erase("__end"); _ending(); return
	if cur_town != "" and Game.stage != "thornwick":
		if chain.is_empty(): for s in Story.active(): if s.get("kind","") == "go" and s.at == cur_town: chain.append(s.id)   # the next part happens right here
		_next(cur_town)
	else: cur_town = ""; world.town_view = ""; Game.pos = World.gate("highcrown") if Game.stage == "thornwick" and Game.time < 24 else Game.pos; world.refresh(); _idle(); _music()
	_autosave()

func encounter(p: Party): _party_box(p, true)
func _picked(p: Party):
	if p.pos.distance_to(Game.pos) < 1.6: _party_box(p, true)
	else: _party_box(p, false)
func _odds(p: Party) -> Array:
	var r := Game.army_power()/maxf(.1, p.power())
	return ["You should walk through them", UI.GOOD] if r > 2.0 else ["The odds favour you", UI.GOOD] if r > 1.25 else ["An even fight", UI.GOLD] if r > .85 else ["They have the better of you", Color(.80,.36,.05)] if r > .55 else ["This would be a slaughter, and not theirs", UI.BAD]
func _party_box(p: Party, near: bool):
	if p.units.is_empty(): return
	var top: Hero = p.units[0]
	for u in p.units: if u.level() > top.level() + 3: top = u
	var foe := Game.foe(p); var od := _odds(p); var tot := Game.army_power() + p.power(); var b: ProgressBar = UI.bar(Game.army_power()/maxf(.1, tot), Game.banner.lightened(.15), 18); b.add_theme_stylebox_override("background", UI.box(Db.FACTIONS[p.fac].color.lightened(.1), Color(0,0,0,0), 0, 9, 0))
	var lv := 0.0; for u in p.units: lv += u.level()
	var txt := UI.v([UI.label(p.name, 36, UI.GOLD, "serif"), UI.label("%d soldiers, about level %d" % [p.units.size(), int(lv/p.units.size())], 25), UI.para(Db.FACTIONS[p.fac].desc, 22, UI.DIM), UI.gap(0,6), UI.label(od[0] if foe or near else "", 26, od[1], "bold"), b, UI.h([UI.label("You: %d fit" % Game.fit().size(), 21, UI.DIM), UI.fill(), UI.label("Them: %d" % p.units.size(), 21, UI.DIM)])], 6); UI.grow(txt)
	var bt := UI.v([], 10); var box := UI.v([UI.h([UI.figure(top, Vector2(300, 330)), txt], 20), bt], 14)
	if not near:
		bt.add_child(UI.h([UI.grow(UI.button("Give chase" if foe else "Ride to meet them", func(): close_modal(); world.go_to(p.pos, "", p), "run", true)), UI.grow(UI.button("Leave them", close_modal))]))
	elif foe:
		bt.add_child(UI.h([UI.grow(UI.button("Fight, and watch", func(): fight(p, false), "crossed-swords", true)), UI.grow(UI.button("Fight, and skip to the end", func(): fight(p, true), "hourglass"))]))
		var row := UI.h([]); bt.add_child(row); var toll := 15 + p.units.size()*6
		if p.fac == "bandit":
			var say := Voice.any("p_foe"); if say != "": bt.add_child(UI.para("\"%s\"" % say, 25)); bt.move_child(bt.get_child(-1), 0)
		if p.tag == "" and p.fac != "hollow" and p.mode != "hunt": var tb := UI.button("Pay them off: %d" % toll, func(): Game.gold -= toll; p.cool = 30.0; p.mode = "roam" if p.quest < 0 else "camp"; p.path.clear(); Game.changed.emit(); close_modal(), "two-coins"); tb.disabled = Game.gold < toll; row.add_child(UI.grow(tb))
		row.add_child(UI.grow(UI.button("Withdraw", func(): _withdraw(p), "return-arrow")))
	else:
		var say := Voice.any("p_meet"); if say != "": bt.add_child(UI.para("\"%s\"" % say, 25))
		bt.add_child(UI.h([UI.grow(UI.button("Attack them, and mean war", func(): Game.declare_war(p.fac); fight(p, false), "crossed-swords")), UI.grow(UI.button("Ride on", func(): p.cool = 3; close_modal(), "", true))]))
	UI.clear(modal); dialog_box(box, 900)
func _withdraw(p: Party):
	p.cool = 9.0; Game.morale = maxf(0, Game.morale - 4)
	if randf() < clampf(.55 + (Game.march_speed() - p.speed)*.2 + Game.best("scouting")*.004, .3, .95): Game.say("You slip away.", "run")
	else: var l := mini(int(Game.food*.35), 30); Game.food -= l; Game.say("You get clear, but leave %d rations on the road." % l, "run")
	var dir := (Game.pos - p.pos).normalized(); var sp := World.route(Game.pos, Game.pos + dir*6.0); if sp.size() > 2: Game.pos = sp[-1]
	world.refresh(); Game.changed.emit(); close_modal()

# ---------------------------------------------------------------- battles
func _start_battle(o: Dictionary, skip: bool, done: Callable):
	UI.clear(modal); UI.clear(over); hud.visible = false; o.region = o.get("region", WorldData.region(Game.pos)); o.hour = o.get("hour", clampf(Game.hour(), 6.4, 18.8)); o.cols = [Game.banner, o.ecol]
	fade.mouse_filter = Control.MOUSE_FILTER_STOP; var tw := create_tween(); tw.tween_property(fade, "color:a", 1.0, .3); await tw.finished
	remove_child(world); battle = Battle.new(); add_child(battle); battle.setup(o); battle.finished.connect(func(r): _battle_over(r, done))
	if skip: battle._skip()
	await get_tree().process_frame; create_tween().tween_property(fade, "color:a", 0.0, .5); fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
func _battle_over(r: Dictionary, done: Callable):
	await get_tree().create_timer(.5).timeout; var tw := create_tween(); tw.tween_property(fade, "color:a", 1.0, .4); await tw.finished
	battle.queue_free(); battle = null; add_child(world); world.sky.we.environment = world.sky.env; done.call(r); create_tween().tween_property(fade, "color:a", 0.0, .5)
func fight(p: Party, skip: bool):
	if Game.fit().is_empty(): Game.say("No one can stand. Withdraw.", "hearts"); return
	var ctx := {"party":p}; var o := {"ours":Game.fit(),"allies":Game.allies_for(p.tag),"theirs":p.units,"names":["Your company", p.name],"ecol":Db.FACTIONS[p.fac].color}
	if p.tag == "host": o.kind = "home"; o.region = "ash"
	if p.tag == "prince": o.kind = "barrow"; o.region = "ash"; o.hour = 17.4
	_start_battle(o, skip, func(r): _report(r, p, ctx))
func _assault(t: String):
	if Db.TOWNS[t].type == "ruin" and t != "barrow":
		if Game.fit().is_empty(): Game.say("No one can stand.", "hearts"); return
		var g0 := Game.ruin_guard(t)
		if g0: UI.clear(over); cur_town = ""; world.town_view = ""; _party_box(g0, true)
		return
	if t == "barrow":
		var p := Game.story_party("prince")
		if p == null:
			p = Party.new(); p.id = Game.next_id; Game.next_id += 1; p.name = "The Hollow Prince"; p.fac = "hollow"; p.tag = "prince"; p.pos = Db.TOWNS.barrow.pos; p.mode = "camp"; var n := clampi(int(Game.army.size()*.9), 46, 70); p.units = Db.make_band("hollow", n, Game.band_tier("hollow", n, 1.05, 3.1))
			var c := Story.cast_hero("corvin"); for s in Db.COMBAT_IDS: c.skills[s] = 62.0
			c.title = "The Hollow Prince"; c.natural = 60; c.special = "corvin"; c.skills.toughness = 100.0; c.hp = c.max_hp(); p.units.push_front(c); Game.parties.append(p)
		UI.clear(over); _party_box(p, true); return
	if Game.fit().is_empty(): Game.say("No one can stand.", "hearts"); return
	var g := Game.garrison(t); Game.set_meta("siege_town", t); var f: String = Game.towns[t].fac
	var od := Game.army_power(); var gp := 0.0; for h in g: gp += h.power()
	var o := {"ours":Game.fit(),"theirs":g,"names":["Your company", Db.TOWNS[t].name],"ecol":Db.FACTIONS[f].color,"kind":"siege","region":WorldData.region(Db.TOWNS[t].pos)}
	var go := func(sk): _start_battle(o, sk, func(r): _report(r, null, {"siege":t}))
	dialog_box(UI.v([UI.label("Storm %s?" % Db.TOWNS[t].name, 38, UI.GOLD, "serif"), UI.para("%d defenders against your %d. %s" % [g.size(), Game.fit().size(), "Your people like the look of it." if od > gp*1.3 else "It will be close." if od > gp*.8 else "Your veterans are saying their goodbyes."], 26), UI.h([UI.grow(UI.button("Storm it, and watch", go.bind(false), "crossed-swords", true)), UI.grow(UI.button("Skip to the end", go.bind(true), "hourglass"))]), UI.button("Not today", close_modal)], 16))
## Things a settlement asks of you: stand with it, meet a champion, clear the dead.
func _duty(kind: String, s: Dictionary, q: Dictionary):
	if Game.fit().is_empty(): Game.say("No one can stand.", "hearts"); return
	if kind == "duel": _duel(s, q); return
	if kind == "ruin": UI.clear(over); var g := Game.ruin_guard(s.at, true); cur_town = ""; world.town_view = ""; _party_box(g, true); return
	var t: String = s.at if q.is_empty() else q.from; var fac: String = s.get("fac", "bandit"); var n: int = Game.band_size(s.k) if q.is_empty() else q.n
	var foes := Db.make_band(fac, n, Game.band_tier(fac, n, s.get("k", .95))); var home: String = Db.TOWNS[t].fac; var folk := Db.make_band(home, clampi(int(n*.25), 4, 10), 1.3)
	var nm: String = s.band if q.is_empty() else "The raiders"; var ctx := {"stage":s.id} if q.is_empty() else {"job":q}
	var o := {"ours":Game.fit(),"allies":folk,"theirs":foes,"names":["Your company", nm],"ecol":Db.FACTIONS[fac].color,"region":WorldData.region(Db.TOWNS[t].pos)}
	var go := func(sk): _start_battle(o, sk, func(r): _report(r, null, ctx))
	dialog_box(UI.v([UI.label("Stand with %s" % Db.TOWNS[t].name, 38, UI.GOLD, "serif"), UI.para("%s are coming: about %d of them. %d of the people here will fight beside you." % [nm, n, folk.size()], 26), UI.h([UI.grow(UI.button("Fight, and watch", go.bind(false), "crossed-swords", true)), UI.grow(UI.button("Skip to the end", go.bind(true), "hourglass"))]), UI.button("Not yet", close_modal)], 16))
## Single combat with blunted steel. The champion is always a little below the heir, whatever the heir has become.
func champion(arch: String, nm: String, fac: String, edge: float) -> Hero:
	var c := Db.make_unit(fac, arch, 5)
	while c.power() > Game.me.power()*edge and c.sk("toughness") > 3:
		for k in c.skills: c.skills[k] *= .94
		if c.level() < 30 and c.equip.size() > 1 and c.power() > Game.me.power()*edge*1.5: for x in ["head","arms","legs","body"]: if c.equip.has(x): c.equip.erase(x); break
	c.name = nm; c.hp = c.max_hp(); return c
func _duel(s: Dictionary, q: Dictionary):
	var t: String = s.at if q.is_empty() else q.from; var c := champion(s.arch, s.band, Db.TOWNS[t].fac, .86) if q.is_empty() else champion(q.arch, q.name, Db.TOWNS[t].fac, randf_range(.7, .95))
	var o := {"ours":[Game.me],"theirs":[c],"names":[Game.me.name, c.name],"ecol":Color(.70,.18,.15),"kind":"yard","region":WorldData.region(Db.TOWNS[t].pos),"practice":true}
	var go := func(sk): _start_battle(o, sk, func(r):
		Game.me.gains = {}; cur_town = t; world.town_view = t
		if r.won and q.is_empty(): Game.flags.due = s.id; Game.add_renown(12); _scene(s.id)
		elif r.won: Game.finish_quest(q); _scene("d_duel")
		else:
			Game.say("%s has the better of it. You may ask again." % c.name, "hearts"); Game.morale = maxf(0, Game.morale - 3)
			if q.is_empty(): _town_screen(t)
			else: _scene("d_duel_lost"))
	dialog_box(UI.v([UI.label("%s and %s" % [Game.me.name.get_slice(" ",0), c.name], 38, UI.GOLD, "serif"), UI.h([UI.figure(Game.me, Vector2(300, 320)), UI.fill(), UI.figure(c, Vector2(300, 320))]), UI.para("Single combat, first to yield. You go in alone with the arms you are carrying, and at full strength.", 25), UI.h([UI.grow(UI.button("Fight, and watch", go.bind(false), "crossed-swords", true)), UI.grow(UI.button("Skip to the end", go.bind(true), "hourglass"))]), UI.button("Not yet", close_modal)], 14))
func _practice():
	var foes := []; for a in ["sword","sword","spear","xbow","great"]: var h := Db.make_unit("vale", a, 1); foes.append(h)
	_start_battle({"ours":Game.army,"theirs":foes,"names":["Your company","Captain Holt's lads"],"ecol":Color(.55,.50,.42),"kind":"yard","region":"vale","practice":true,"hour":10.0}, false, func(r):
		for h in Game.army: h.gains = {}
		Game.say("Bruises only. Everyone learned something.", "strong"); cur_town = "thornwick"; world.town_view = "thornwick"; _scene("maren2"))

func _report(r: Dictionary, p: Party, ctx: Dictionary):
	var rep := Game.settle(r, p, ctx); world.town_view = ""; cur_town = ""; world.follow = true; world.refresh(); world.focus = world.ground(Game.pos); world.busy = true
	var col := UI.v([], 14); var h := UI.label("Victory" if rep.won else "Defeat", 60, UI.GOLD if rep.won else UI.BAD, "serif"); col.add_child(h)
	if rep.won: col.add_child(UI.h([UI.icon("two-coins", 44), UI.label("+%d" % rep.gold, 28, UI.TEXT, "bold"), UI.gap(12), UI.icon("laurels", 44), UI.label("+%d renown" % rep.renown, 28, UI.TEXT, "bold"), UI.gap(12), UI.icon("death-skull", 44), UI.label("%d of %d slain" % [r.dead_enemy.size(), r.enemy.size()], 28, UI.TEXT, "bold")], 8))
	else: col.add_child(UI.para("You wake on a cart%s, with %d crowns fewer and a great deal to think about." % [" outside " + Db.TOWNS[rep.town].name if rep.has("town") else "", -rep.gold], 26))
	var L := UI.v([], 6); var R := UI.v([], 6); UI.grow(L); UI.grow(R)
	if r.top: L.add_child(UI.label("Finest on the field", 23, UI.GOLD, "serif")); L.add_child(UI.label("%s: %d felled, %d damage" % [r.top[0].name, r.top[1], r.top[2]], 23))
	L.add_child(UI.label("Lost", 23, UI.GOLD, "serif")); L.add_child(UI.para(", ".join(rep.dead.map(func(x): return x.name)) if rep.dead else "No one died.", 23, UI.BAD if rep.dead else UI.GOOD))
	if rep.hurt: L.add_child(UI.label("Wounded", 23, UI.GOLD, "serif")); L.add_child(UI.para(", ".join(rep.hurt.map(func(x): return x.name)), 22, UI.DIM))
	R.add_child(UI.label("What they learned", 23, UI.GOLD, "serif"))
	for g in rep.gains:
		var o := []; for k in g[1]: o.append("%s +%d" % [Db.SKILLS[k][0], g[1][k]])
		R.add_child(UI.para("%s: %s" % [g[0].name, ", ".join(o)], 20, UI.TEXT if g[0].special != "" else UI.DIM))
	var ls := UI.scroll(L); var rs := UI.scroll(R); for s in [ls, rs]: s.custom_minimum_size.y = 260
	col.add_child(UI.h([ls, rs], 28))
	if rep.loot:
		col.add_child(UI.label("Spoils", 23, UI.GOLD, "serif")); var lg := UI.h([], 8); rep.loot.sort_custom(func(a, b): return Db.item_price(a) > Db.item_price(b))
		for it in rep.loot.slice(0, 7): var c: Button = Bag.card(it, func(): pass, false, -1, 134); UI.grow(c); lg.add_child(c)
		col.add_child(lg); if rep.loot.size() > 7: col.add_child(UI.label("and %d more pieces, already on the cart" % (rep.loot.size()-7), 21, UI.DIM))
	if rep.has("joined"): col.add_child(UI.label("%d of the freed captives join your company" % rep.joined, 24, UI.GOOD, "bold"))
	col.add_child(UI.button("Continue", func():
		if rep.has("scene"): UI.clear(modal); _scene(rep.scene)
		else: _autosave(); close_modal()
		_music(), "", true)); UI.clear(modal); dialog_box(col, 1080)

# ---------------------------------------------------------------- journal, menus
func journal():
	var tabs := UI.v([], 12); tabs.custom_minimum_size.y = 640; _journal(tabs, "Quests"); dialog_box(tabs, 1100)
func _journal(v: VBoxContainer, tab: String):
	UI.clear(v); var hd := UI.h([], 8); v.add_child(hd)
	for t in ["Quests","Realm","Chronicle"]:
		var b := UI.button(t, func(): _journal(v, t)); if t == tab: b.add_theme_stylebox_override("normal", UI.style("tab_sel", 14))
		UI.grow(b); hd.add_child(b)
	hd.add_child(UI.iconbtn("cancel", close_modal)); var l := UI.v([], 12)
	match tab:
		"Quests":
			var s := Story.stage(); l.add_child(UI.label(s.title, 32, UI.GOLD, "serif")); l.add_child(UI.para(s.goal + _progress(), 27)); if s.has("hint"): l.add_child(UI.para(s.hint, 23, UI.DIM))
			var done := []; for i in Story.idx(Game.stage): if not Story.STAGES[i].title in done and Story.STAGES[i].title != s.title: done.append(Story.STAGES[i].title)
			if done: l.add_child(UI.label("Behind you: " + ", ".join(done), 21, UI.DIM)); (l.get_child(-1) as Label).autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			for x in Game.tales: var ts: Dictionary = Saga.tales[x][Game.tales[x]]; l.add_child(UI.rule()); l.add_child(UI.h([UI.grow(UI.v([UI.label(ts.title, 27, UI.GOLD, "serif"), UI.para("%s: %s" % [Story.COMPANIONS[x].name, ts.goal], 23)], 0)), _go_btn(ts.at, Game.story_party(ts.id))], 12))
			l.add_child(UI.rule()); l.add_child(UI.label("Work taken", 26, UI.GOLD, "serif"))
			if Game.quests.is_empty(): l.add_child(UI.para("None. Notice boards in towns and villages pay in coin and renown.", 24, UI.DIM))
			for q in Game.quests:
				var band: Party = null
				for p: Party in Game.parties: if p.quest == q.id: band = p
				l.add_child(UI.h([UI.icon(Jobs.ICON[q.kind], 46), UI.grow(UI.v([UI.label(q.title, 25, UI.TEXT, "bold"), UI.para(q.text + ("  Due by day %d." % q.due if q.get("due", 0) > 0 else ""), 22, UI.DIM)], 0)), _go_btn(Jobs.goal(q), band)], 12))
		"Realm":
			for f in Game.rel:
				var war: bool = f in Game.wars; var n := 0; for t in Game.towns: if Game.towns[t].fac == f and Db.TOWNS[t].type == "city": n += 1
				var c := 200 + Game.renown*2; var row := UI.h([UI.grow(UI.v([UI.label(Db.FACTIONS[f].name, 27, UI.TEXT, "bold"), UI.para(Db.FACTIONS[f].desc, 21, UI.DIM)], 0)), UI.label("%d cities   " % n + ("At war" if war else "Standing %+d" % Game.rel[f]), 23, UI.BAD if war else UI.TEXT)], 14)
				if war and Game.stage != "vashka": row.add_child(UI.button("Sue for peace: %d" % c, func():
					if Game.gold < c: Game.say("Not enough coin.", "two-coins"); return
					Game.gold -= c; Game.wars.erase(f); Game.rel[f] = -10; Game.changed.emit(); _journal(v, tab)))
				l.add_child(UI.panel(row, 14, "card"))
			l.add_child(UI.label("Battles won %d, lost %d. Enemies slain %d. Your own dead: %d." % [Game.stats.won, Game.stats.lost, Game.stats.slain, Game.stats.fallen], 24, UI.DIM))
		_: for e in Game.journal: l.add_child(UI.h([UI.label("Day %d" % e[0], 22, UI.GOLD), UI.para(e[1], 23)], 14))
	v.add_child(UI.scroll(l))
func _go_btn(at: String, p: Party) -> Button: return UI.button("Ride", func(): close_modal(); _ride(at, p), "run")
func menu():
	dialog_box(UI.v([UI.label("Paused", 40, UI.GOLD, "serif"), UI.button("Return to the road", close_modal, "", true), UI.button("Save game", func(): Game.say("Saved." if Game.save_game("manual") else "Could not save.", "save"); close_modal()), UI.button("Settings", func(): UI.clear(modal); settings()), UI.button("Save and quit to title", func(): _autosave(); UI.clear(modal); transition(title))], 14), 560)
func settings():
	var v := UI.v([UI.label("Settings", 40, UI.GOLD, "serif")], 16)
	for x in [["Music","music"],["Sounds","sfx"],["Voices","voice"]]:
		var s := HSlider.new(); s.max_value = 1; s.step = .05; s.value = Game.settings[x[1]]; s.custom_minimum_size = Vector2(380, 50); UI.grow(s); s.value_changed.connect(func(k): Game.settings[x[1]] = k; Sfx.volume()); var l := UI.label(x[0], 26); l.custom_minimum_size.x = 150; v.add_child(UI.h([l, s]))
	var l := UI.label("Graphics", 26); l.custom_minimum_size.x = 150; var r := UI.h([l], 8); v.add_child(r)
	for i in 3: var b := UI.button(["Battery saver","Balanced","Beautiful"][i], func(): Game.settings.quality = i; _quality(); Game.save_settings(); UI.clear(modal); settings()); UI.grow(b); r.add_child(b); if Game.settings.quality == i: b.add_theme_stylebox_override("normal", UI.style("tab_sel", 12))
	var sl := UI.label("Subtitles", 26); sl.custom_minimum_size.x = 150; var sr := UI.h([sl], 8); v.add_child(sr)
	for on in [false, true]: var b := UI.button("On" if on else "Off", func(): Game.settings.subs = on; Game.save_settings(); UI.clear(modal); settings()); UI.grow(b); sr.add_child(b); if Game.settings.subs == on: b.add_theme_stylebox_override("normal", UI.style("tab_sel", 12))
	v.add_child(UI.button("Done", func(): Game.save_settings(); UI.clear(modal); _idle(), "", true)); dialog_box(v, 820)
func credits():
	dialog_box(UI.v([UI.label("Credits", 40, UI.GOLD, "serif"), UI.para("Characters, weapons and buildings: KayKit packs by Kay Lousberg (kaylousberg.com), CC0.\nIcons: game-icons.net by Lorc, Delapouite and contributors, CC BY 3.0.\nType: Lilita One and Nunito, SIL Open Font License.\nEngine: Godot, MIT licence.\nVoices: synthetic, recorded with Kokoro by hexgrad, Apache 2.0.\nMusic, sound, world, story and code made for Crownless.", 25), UI.button("Close", close_modal, "", true)], 16), 900)
func _ending():
	var e: String = Game.flags.get("ending","crownless"); var t: String = {"crowned":"%s Aldermere wore the crown for thirty-one years and complained about the weight of it for every one.","crownless":"%s Aldermere never sat on the throne. On cold nights the old king would leave a lamp in the north window anyway.","brother":"They called %s Aldermere many things afterwards. Nobody in the Red Pass ever called for a gate to be shut again."}[e] % Game.me.name.get_slice(" ",0)
	cur_town = ""; world.town_view = "highcrown"
	dialog_box(UI.v([UI.label("Crownless", 70, UI.GOLD, "serif"), UI.para(t, 30), UI.para("Day %d. Battles won: %d. Your own dead: %d. Korrath %s." % [Game.day(), Game.stats.won, Game.stats.fallen, "marches beside you" if Game.flags.has("ally_korr") else "remembers"], 25, UI.DIM), UI.button("The road goes on", func(): world.town_view = ""; close_modal(), "", true)], 20), 960)
