class_name Hero
extends RefCounted
## One person: the heir, a companion, a soldier or an enemy. Everyone uses the same rules.

var name := ""; var title := ""; var fac := "vale"; var arch := "sword"
var kind := "human"            # human, or minion/rogue/warrior/mage for the Hollow
var female := false; var head := "Knight_Head"; var skin := 0; var hair := 0
var skills := {}               # id -> float; the fraction is progress to the next level
var equip := {}                # slot -> {id, q}
var hp := 60.0
var kills := 0; var battles := 0
var natural := 0               # innate armour of the Hollow
var special := ""              # "heir" or a companion id
var gains := {}                # levels gained in the last battle, for the report

func sk(id: String) -> float: return floorf(skills.get(id, 1.0))

## Learning slows as mastery nears, as in Kenshi: a bad fighter learns fast by surviving.
func train(id: String, amount: float, mult := 1.0):
	var v: float = skills.get(id, 1.0)
	if v >= 100.0: return
	var g := amount * mult * pow(1.0 - v/104.0, 2.0) * .34
	var before := floorf(v)
	skills[id] = minf(100.0, v + g)
	var up := int(floorf(skills[id]) - before)
	if up > 0: gains[id] = gains.get(id, 0) + up

func max_hp() -> float: return 55.0 + sk("toughness")*1.25 + sk("strength")*.35

func level() -> int:
	var v := []
	for s in Db.COMBAT_IDS: v.append(sk(s))
	v.sort(); v.reverse()
	return maxi(1, int((v[0]*1.3 + v[1] + v[2]*.8 + v[3]*.6 + v[4]*.5) / 4.2))

func weapon() -> Dictionary:
	if equip.has("main"): return Db.item(equip.main.id)
	return {"id":"","name":"Fists","skill":"onehand","dmg":6,"spd":1.1,"reach":1.2,"type":"blunt","hands":1,"ranged":false,"magic":false,"sweep":1,"aoe":0.0,"burn":0,"slow":0.0,"chain":0,"drain":0.0,"tier":0}
func weapon_mult() -> float: return Db.item_mult(equip.main) if equip.has("main") else 1.0

func weight() -> float:
	var w := 0.0
	for s in equip: w += Db.item_weight(equip[s])
	return w * (1.0 - sk("heavy")*.004)

func armour_split() -> Array:   # [light, heavy] raw armour
	var l := float(natural); var hv := 0.0
	for s in equip:
		var d := Db.item(equip[s].id)
		if d.kind == "weapon": continue
		if d.get("cls","light") == "heavy": hv += d.armour*Db.item_mult(equip[s])
		else: l += d.armour*Db.item_mult(equip[s])
	return [l, hv]

func armour() -> float:
	var a := armour_split()
	return a[0]*(1.0 + sk("light")*.008) + a[1]*(1.0 + sk("heavy")*.006)

func spell_power() -> float:
	var p := 1.0
	for s in equip: p += Db.item(equip[s].id).get("spell", 0.0)
	return p

func damage() -> float:
	var w := weapon(); var s := sk(w.skill)
	if w.magic and w.ranged: return w.dmg*weapon_mult()*(.46 + s*.0105)*spell_power()
	if w.ranged: return w.dmg*weapon_mult()*(.72 + s*.011)
	return w.dmg*weapon_mult()*(.65 + s*.008 + sk("strength")*.006)

func interval() -> float:
	var w := weapon()
	return w.spd * (.72 if w.get("hands",1) == 1 and not w.ranged and not equip.has("off") else 1.0) * (1.12 - sk(w.skill)*.0032 - sk("agility")*.0016)

func speed() -> float:
	var over := maxf(0.0, weight() - 1.0 - sk("strength")*.05)
	return clampf(3.3 + sk("agility")*.018 - over*.28, 2.1, 5.4)

func block_chance() -> float:
	if not equip.has("off"): return 0.0
	var d := Db.item(equip.off.id)
	return 0.0 if d.block <= 0 else clampf(d.block + sk("shield")*.0036, 0, .68)
func dodge_chance() -> float: return clampf(.04 + sk("evasion")*.0072 - weight()*.028, .0, .5)

func power() -> float:
	var w := weapon()
	var dps: float = damage()/interval() * (1.0 + .15*(w.sweep-1)) * (1.0 + w.aoe*.3 + w.chain*.25) * (2.4 if w.magic and w.ranged else 1.25 if w.ranged else 1.0)
	var ehp: float = max_hp()*(1.0 + armour()/70.0)*(1.0 + block_chance()*.8 + dodge_chance())
	return sqrt(dps*ehp) * .1

func wage() -> int: return 0 if special != "" else maxi(1, int(level()*.18) + 1)
func hire_cost() -> int: return 12 + int(pow(level(), 1.35)*1.6)

func put(it: Dictionary) -> Array:   # equip; returns the items displaced
	var d := Db.item(it.id); var back := []
	if equip.has(d.slot): back.append(equip[d.slot])
	equip[d.slot] = it
	if d.slot == "main" and d.hands == 2 and equip.has("off"): back.append(equip.off); equip.erase("off")
	if d.slot == "off" and equip.has("main") and Db.item(equip.main.id).hands == 2: back.append(equip.main); equip.erase("main")
	hp = minf(hp, max_hp())
	return back

func tint_fac() -> String: return "player" if fac == "player" else fac

func to_dict() -> Dictionary:
	return {"name":name,"title":title,"fac":fac,"arch":arch,"kind":kind,"female":female,"head":head,"skin":skin,"hair":hair,"skills":skills,"equip":equip,"hp":hp,"kills":kills,"battles":battles,"natural":natural,"special":special}
static func from_dict(d: Dictionary) -> Hero:
	var h := Hero.new()
	for k in d: h.set(k, d[k])
	if Db.ELEM.has(h.arch): h.arch = "mage"   # saves from when each element was its own class
	return h
func copy() -> Hero: return Hero.from_dict(to_dict().duplicate(true))
