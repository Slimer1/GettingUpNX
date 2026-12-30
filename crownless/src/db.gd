extends Node
## Static game data: skills, items, factions, settlements, troop generation.

const SLOTS := ["head", "body", "arms", "legs", "cape", "main", "off"]
const SLOT_NAMES := {"head":"Head","body":"Body","arms":"Hands","legs":"Legs","cape":"Cloak","main":"Main hand","off":"Off hand"}

## Every soldier has every one of these, each 1-100, each raised only by use.
const SKILLS := {
	"onehand": ["One-Handed", "Combat", "broadsword", "Swords, axes, maces and daggers. Raised by landing blows with them."],
	"twohand": ["Two-Handed", "Combat", "battle-axe", "Greatswords, greataxes and mauls. Raised by landing heavy blows."],
	"polearm": ["Polearms", "Combat", "spears", "Spears and halberds. Long reach strikes first."],
	"marksman": ["Marksman", "Combat", "crossbow", "Crossbows. Raises accuracy, damage and reload speed."],
	"shield": ["Shield", "Combat", "checked-shield", "Chance to block, and how much a block absorbs. Raised by blocking."],
	"evasion": ["Evasion", "Combat", "dodging", "Chance to slip a blow; heavy armour spoils it. With one hand left free you also strike faster and crit more."],
	"light": ["Light Armour", "Combat", "leather-armor", "Makes cloth, hide and leather turn more damage. Raised by being hit in it."],
	"heavy": ["Heavy Armour", "Combat", "breastplate", "Makes iron and steel turn more damage and weigh less."],
	"strength": ["Strength", "Body", "biceps", "Melee damage, and the armour you can carry without slowing."],
	"toughness": ["Toughness", "Body", "heart-plus", "Health, and the chance of surviving a mortal wound. Raised by taking hits."],
	"agility": ["Agility", "Body", "run", "Movement and attack speed. Raised by closing with the enemy."],
	"fire": ["Fire", "Magic", "fire-ray", "Bolts that burst and burn a whole knot of men."],
	"frost": ["Frost", "Magic", "ice-bolt", "Shards that slow whoever survives them."],
	"storm": ["Storm", "Magic", "lightning-arc", "Lightning that leaps from one enemy to the next and ignores iron."],
	"restoration": ["Restoration", "Magic", "healing", "Mends the wounded mid-battle."],
	"leadership": ["Leadership", "Command", "rally-the-troops", "Raises how many will follow you, and how long they stand."],
	"tactics": ["Tactics", "Command", "chess-knight", "Tighter ranks, steadier shield walls and a harder first clash."],
	"medicine": ["Medicine", "Command", "medical-pack", "The fallen live more often and heal faster."],
	"scouting": ["Scouting", "Command", "spyglass", "See further and march faster on the world map."],
	"barter": ["Barter", "Command", "trade", "Better prices, buying and selling."],
}
const COMBAT_IDS := ["onehand","twohand","polearm","marksman","shield","evasion","light","heavy","strength","toughness","agility","fire","frost","storm","restoration"]

const REALMS := Factions.REALMS
const FACTIONS := Factions.ALL

const M_IRON := Color(.60,.62,.66); const M_STEEL := Color(.86,.91,1.0); const M_BLACK := Color(.20,.21,.27); const M_GOLD := Color(1.0,.76,.30); const M_RUST := Color(.52,.38,.30)
## material: [display, part source, armour value, weight, tier, price, metal tint, leather tint]
const MATERIALS := {
	"cloth":   ["Roughspun", "Rogue", 3, 0.0, 1, 8, M_RUST, Color(.62,.52,.42)],
	"leather": ["Leather", "Rogue", 7, .3, 1, 26, M_IRON, Color(.55,.34,.22)],
	"fur":     ["Hillfur", "Barbarian", 9, .4, 2, 44, M_IRON, Color(.50,.36,.27)],
	"studded": ["Studded", "Rogue", 12, .5, 2, 80, M_STEEL, Color(.30,.22,.20)],
	"iron":    ["Iron", "Knight", 17, 1.3, 2, 130, M_IRON, Color(.45,.30,.22)],
	"steel":   ["Steel", "Knight", 25, 1.5, 3, 310, M_STEEL, Color(.38,.24,.18)],
	"black":   ["Blacksteel", "Knight", 33, 1.6, 4, 760, M_BLACK, Color(.22,.16,.15)],
	"gilded":  ["Royal", "Knight", 40, 1.5, 5, 1900, M_GOLD, Color(.45,.16,.16)],
	"robe":    ["Acolyte's", "Mage", 5, 0.0, 2, 70, M_IRON, Color(.42,.28,.22)],
	"arch":    ["Archmage's", "Mage", 14, .1, 4, 620, M_GOLD, Color(.25,.2,.32)],
}
const ARMOUR_NAMES := {
	"cloth": {"head":"Hood","body":"Tunic","arms":"Wraps","legs":"Trousers"},
	"leather": {"head":"Cowl","body":"Jerkin","arms":"Gloves","legs":"Boots"},
	"fur": {"head":"Bearhide","body":"Coat","arms":"Bracers","legs":"Boots"},
	"studded": {"head":"Hood","body":"Brigandine","arms":"Gauntlets","legs":"Greaves"},
	"iron": {"head":"Helm","body":"Cuirass","arms":"Gauntlets","legs":"Greaves"},
	"steel": {"head":"Greathelm","body":"Plate","arms":"Gauntlets","legs":"Sabatons"},
	"black": {"head":"Greathelm","body":"Plate","arms":"Gauntlets","legs":"Sabatons"},
	"gilded": {"head":"Greathelm","body":"Plate","arms":"Gauntlets","legs":"Sabatons"},
	"robe": {"head":"Hat","body":"Robe","arms":"Sleeves","legs":"Shoes"},
	"arch": {"head":"Hat","body":"Robe","arms":"Sleeves","legs":"Shoes"},
}
## Weapons. dmg per blow, spd seconds between blows, reach metres.
const WEAPONS := {
	# one-handed
	"club": {"name":"Cudgel","part":"w_mace","skill":"onehand","dmg":11,"spd":1.35,"reach":1.5,"type":"blunt","tier":1,"price":10,"metal":Color(.36,.27,.2)},
	"dagger": {"name":"Dagger","part":"w_dagger","skill":"onehand","dmg":13,"spd":.85,"reach":1.3,"type":"pierce","tier":1,"price":18,"metal":M_IRON},
	"sword": {"name":"Iron Sword","part":"w_sword_1handed","skill":"onehand","dmg":17,"spd":1.2,"reach":1.7,"type":"cut","tier":1,"price":45,"metal":M_IRON},
	"axe": {"name":"Hand Axe","part":"w_axe_1handed","skill":"onehand","dmg":20,"spd":1.4,"reach":1.6,"type":"cut","tier":1,"price":50,"metal":M_IRON},
	"mace": {"name":"Flanged Mace","part":"w_mace","skill":"onehand","dmg":19,"spd":1.4,"reach":1.5,"type":"blunt","tier":2,"price":95,"metal":M_IRON},
	"cutlass": {"name":"Reaver's Cutlass","part":"w_skeleton_blade","skill":"onehand","dmg":22,"spd":1.2,"reach":1.6,"type":"cut","tier":2,"price":130,"metal":M_STEEL},
	"steelsword": {"name":"Steel Sword","part":"w_sword_1handed","skill":"onehand","dmg":25,"spd":1.15,"reach":1.7,"type":"cut","tier":3,"price":240,"metal":M_STEEL},
	"waraxe": {"name":"Steel War Axe","part":"w_axe_1handed","skill":"onehand","dmg":29,"spd":1.35,"reach":1.6,"type":"cut","tier":3,"price":260,"metal":M_STEEL},
	"blackblade": {"name":"Blacksteel Sword","part":"w_sword_1handed","skill":"onehand","dmg":34,"spd":1.1,"reach":1.7,"type":"cut","tier":4,"price":780,"metal":M_BLACK},
	# two-handed
	"greatsword": {"name":"Greatsword","part":"w_sword_2handed","skill":"twohand","dmg":28,"spd":1.75,"reach":2.2,"type":"cut","tier":2,"price":140,"metal":M_IRON,"hands":2,"sweep":2},
	"greataxe": {"name":"Greataxe","part":"w_axe_2handed","skill":"twohand","dmg":32,"spd":1.95,"reach":2.0,"type":"cut","tier":2,"price":150,"metal":M_IRON,"hands":2,"sweep":2},
	"maul": {"name":"Warden's Maul","part":"w_maul","skill":"twohand","dmg":36,"spd":2.1,"reach":2.0,"type":"blunt","tier":2,"price":165,"metal":M_IRON,"hands":2},
	"woodaxe": {"name":"Woodcutter's Axe","part":"w_axe_2handed","skill":"twohand","dmg":21,"spd":1.95,"reach":1.9,"type":"cut","tier":1,"price":24,"metal":M_RUST,"hands":2},
	"steelgreat": {"name":"Steel Greatsword","part":"w_sword_2handed","skill":"twohand","dmg":40,"spd":1.7,"reach":2.2,"type":"cut","tier":3,"price":420,"metal":M_STEEL,"hands":2,"sweep":2},
	"blackaxe": {"name":"Blacksteel Greataxe","part":"w_axe_2handed","skill":"twohand","dmg":53,"spd":1.85,"reach":2.0,"type":"cut","tier":4,"price":980,"metal":M_BLACK,"hands":2,"sweep":3},
	# polearms
	"spear": {"name":"Levy Spear","part":"w_spear","skill":"polearm","dmg":18,"spd":1.4,"reach":2.7,"type":"pierce","tier":1,"price":30,"metal":M_IRON,"hands":2},
	"pike": {"name":"Steel Pike","part":"w_spear","skill":"polearm","dmg":28,"spd":1.4,"reach":2.8,"type":"pierce","tier":3,"price":230,"metal":M_STEEL,"hands":2},
	"halberd": {"name":"Halberd","part":"w_halberd","skill":"polearm","dmg":33,"spd":1.7,"reach":2.5,"type":"cut","tier":3,"price":310,"metal":M_STEEL,"hands":2,"sweep":2},
	# crossbows
	"xbow_light": {"name":"Hunting Crossbow","part":"w_crossbow_1handed","skill":"marksman","dmg":17,"spd":2.6,"reach":18,"type":"pierce","tier":1,"price":55,"metal":M_IRON,"hands":2,"ranged":true},
	"xbow": {"name":"War Crossbow","part":"w_crossbow_2handed","skill":"marksman","dmg":27,"spd":3.0,"reach":21,"type":"pierce","tier":2,"price":170,"metal":M_IRON,"hands":2,"ranged":true},
	"arbalest": {"name":"Steel Arbalest","part":"w_crossbow_2handed","skill":"marksman","dmg":41,"spd":3.2,"reach":23,"type":"pierce","tier":3,"price":440,"metal":M_STEEL,"hands":2,"ranged":true},
	# wands: fast, short, leave a hand for a shield or tome
	"wand_ember": {"name":"Ember Wand","part":"w_wand","skill":"fire","dmg":12,"spd":1.9,"reach":14,"type":"fire","tier":2,"price":190,"hands":1,"ranged":true,"magic":true,"glow":Color(1,.42,.1),"aoe":1.2,"burn":3},
	"wand_rime": {"name":"Rime Wand","part":"w_wand","skill":"frost","dmg":13,"spd":1.8,"reach":14,"type":"frost","tier":2,"price":190,"hands":1,"ranged":true,"magic":true,"glow":Color(.35,.85,1),"slow":2.5},
	"wand_spark": {"name":"Spark Wand","part":"w_wand","skill":"storm","dmg":11,"spd":1.7,"reach":14,"type":"storm","tier":2,"price":210,"hands":1,"ranged":true,"magic":true,"glow":Color(.75,.6,1),"chain":2},
	"wand_mercy": {"name":"Wand of Mercy","part":"w_wand","skill":"restoration","dmg":14,"spd":2.2,"reach":13,"type":"heal","tier":2,"price":220,"hands":1,"ranged":true,"magic":true,"glow":Color(.5,1,.5)},
	# staves: two hands, battle-shaping
	"staff_ember": {"name":"Staff of Embers","part":"w_staff","skill":"fire","dmg":16,"spd":3.3,"reach":15,"type":"fire","tier":3,"price":620,"hands":2,"ranged":true,"magic":true,"glow":Color(1,.42,.1),"aoe":2.6,"burn":6},
	"staff_winter": {"name":"Staff of Long Winter","part":"w_staff","skill":"frost","dmg":15,"spd":3.2,"reach":15,"type":"frost","tier":3,"price":640,"hands":2,"ranged":true,"magic":true,"glow":Color(.35,.85,1),"aoe":2.2,"slow":4.0},
	"staff_storm": {"name":"Stormcaller's Staff","part":"w_staff","skill":"storm","dmg":14,"spd":3.0,"reach":15,"type":"storm","tier":3,"price":690,"hands":2,"ranged":true,"magic":true,"glow":Color(.75,.6,1),"chain":4},
	"staff_dawn": {"name":"Staff of Dawn","part":"w_staff","skill":"restoration","dmg":26,"spd":2.6,"reach":17,"type":"heal","tier":3,"price":720,"hands":2,"ranged":true,"magic":true,"glow":Color(1,.9,.45),"aoe":3.0},
	"staff_bone": {"name":"Gravecaller's Staff","part":"w_skeleton_staff","skill":"frost","dmg":25,"spd":2.7,"reach":18,"type":"shadow","tier":4,"price":1100,"hands":2,"ranged":true,"magic":true,"glow":Color(.7,.3,1),"aoe":2.0,"drain":.35},
	# enchanted and unique
	"flamebrand": {"name":"Flamebrand","part":"w_sword_1handed","skill":"onehand","dmg":30,"spd":1.15,"reach":1.7,"type":"cut","tier":4,"price":1250,"metal":Color(1,.5,.22),"glow":Color(1,.45,.1),"magic":true,"burn":5},
	"frostfang": {"name":"Frostfang","part":"w_axe_1handed","skill":"onehand","dmg":33,"spd":1.3,"reach":1.6,"type":"cut","tier":4,"price":1250,"metal":Color(.6,.88,1),"glow":Color(.4,.85,1),"magic":true,"slow":2.0},
	"stormpike": {"name":"Stormpike","part":"w_spear","skill":"polearm","dmg":36,"spd":1.35,"reach":2.8,"type":"pierce","tier":4,"price":1400,"metal":Color(.8,.72,1),"glow":Color(.75,.6,1),"magic":true,"chain":1,"hands":2},
	"oathkeeper": {"name":"Oathkeeper","part":"w_sword_2handed_color","skill":"twohand","dmg":72,"spd":1.6,"reach":2.3,"type":"cut","tier":5,"price":3200,"metal":Color(1,.93,.7),"glow":Color(1,.85,.4),"magic":true,"hands":2,"sweep":3},
	"kingsbane": {"name":"Kingsbane","part":"w_skeleton_blade","skill":"onehand","dmg":46,"spd":1.1,"reach":1.7,"type":"cut","tier":5,"price":3000,"metal":Color(.42,.3,.62),"glow":Color(.7,.3,1),"magic":true,"drain":.3},
	# hollow arms
	"bone_blade": {"name":"Pitted Blade","part":"w_skeleton_blade","skill":"onehand","dmg":17,"spd":1.3,"reach":1.6,"type":"cut","tier":1,"price":26,"metal":M_RUST},
	"bone_axe": {"name":"Barrow Axe","part":"w_skeleton_axe","skill":"onehand","dmg":25,"spd":1.45,"reach":1.6,"type":"cut","tier":2,"price":90,"metal":M_RUST},
	"bone_xbow": {"name":"Bone Crossbow","part":"w_skeleton_crossbow","skill":"marksman","dmg":20,"spd":2.8,"reach":19,"type":"pierce","tier":1,"price":60,"metal":M_RUST,"hands":2,"ranged":true},
}
## Shields: block = base chance, soak = share of the blow a block stops.
const SHIELDS := {
	"buckler": {"name":"Buckler","part":"w_shield_round","block":.14,"soak":.7,"armour":2,"tier":1,"price":22,"weight":.1},
	"roundshield": {"name":"Round Shield","part":"w_shield_round_color","block":.2,"soak":.8,"armour":4,"tier":2,"price":70,"weight":.2},
	"heater": {"name":"Knight's Heater","part":"w_shield_badge_color","block":.25,"soak":.85,"armour":6,"tier":3,"price":210,"weight":.3},
	"tower": {"name":"Tower Shield","part":"w_shield_square_color","block":.31,"soak":.9,"armour":8,"tier":3,"price":290,"weight":.6},
	"spiked": {"name":"Blacksteel Spikeshield","part":"w_shield_spikes_color","block":.30,"soak":.92,"armour":11,"tier":4,"price":680,"weight":.45,"metal":M_BLACK},
	"hillshield": {"name":"Hill Shield","part":"w_shield_round_barbarian","block":.19,"soak":.8,"armour":3,"tier":1,"price":44,"weight":.2},
	"barrow": {"name":"Barrow Shield","part":"w_skeleton_shield_large_a","block":.24,"soak":.8,"armour":4,"tier":2,"price":60,"weight":.4},
	"tome": {"name":"Spellwright's Tome","part":"w_spellbook_open","block":0.0,"soak":0.0,"armour":0,"tier":3,"price":380,"weight":0.0,"spell":.22},
}
const CAPES := {
	"cape": {"name":"Travelling Cloak","part":"Rogue_Cape","armour":1,"tier":1,"price":20},
	"warcape": {"name":"Knight's Mantle","part":"Knight_Cape","armour":3,"tier":3,"price":160},
	"furcape": {"name":"Bear Mantle","part":"Barbarian_Cape","armour":2,"tier":2,"price":70},
	"magecape": {"name":"Starwoven Mantle","part":"Mage_Cape","armour":2,"tier":4,"price":520,"spell":.12},
}
const QUALITY := [["Battered",.8,.5],["",1.0,1.0],["Fine",1.12,1.6],["Masterwork",1.27,2.8],["Legendary",1.45,6.0]]
const QUALITY_COL := [Color(.47,.41,.36),Color(.24,.15,.11),Color(.16,.45,.13),Color(.10,.34,.72),Color(.78,.34,.02)]

const GOODS := {
	"grain": ["Grain","wheat",8,"Feeds the company."], "ale": ["Ale","beer-stein",14,"Lifts spirits when the march is long."],
	"iron_ore": ["Iron ore","ore",22,"Wanted by every smith."], "furs": ["Furs","animal-hide",30,"Hill and forest folk trap them."],
	"salt": ["Salt","powder",18,"Sunmere's white gold."], "silk": ["Silk","rolled-cloth",58,"Comes by ship; goes by cart."],
}

## Every settlement, from src/settlements.gd.
var TOWNS: Dictionary = Settlements.all()

const FIRST_M := ["Aldric","Bram","Cedric","Doran","Edric","Finn","Garrick","Hale","Ivo","Jory","Kell","Leofric","Merek","Nils","Osgar","Perrin","Quill","Rolf","Stellan","Tobin","Ulric","Wat","Yorick","Alden","Corbin","Hob","Tam","Wulf","Eamon","Piers"]
const FIRST_F := ["Ada","Brenna","Cerys","Dagny","Elspeth","Freya","Gwen","Hild","Isolde","Jocelyn","Kara","Linnet","Maud","Nessa","Oda","Petra","Rosalind","Sunniva","Thea","Una","Wynn","Ysmay","Alys","Bera","Edda","Greta","Ingrid","Mirren","Runa","Tilda"]
const BY := ["Ashby","Blackwood","Carrow","Dunn","Eastgate","Fell","Greyling","Hawke","Ironside","Marsh","Nettle","Oakes","Pike","Reed","Stone","Thatcher","Underhill","Vane","Ward","Yarrow","Cooper","Fletcher","Holt","Miller","Salter","Tanner","Weaver","Crow","Barrow","Longstride"]
const SKIN := [Color(.98,.80,.67),Color(.93,.71,.56),Color(.80,.57,.42),Color(.62,.42,.30),Color(.46,.30,.21),Color(.33,.21,.15)]
const HAIR := [Color(.86,.66,.36),Color(.52,.27,.15),Color(.24,.15,.11),Color(.10,.09,.11),Color(.72,.28,.12),Color(.72,.72,.72),Color(.93,.92,.88)]
const HEADS := ["Knight_Head","Rogue_Head","Mage_Head","Barbarian_Head"]

var items := {}
var lib: PartLib

func _ready():
	lib = load("res://gen/models.res")
	for m in MATERIALS:
		var d: Array = MATERIALS[m]
		var share := {"head":.8,"body":1.6,"arms":.7,"legs":.9}
		for s in share:
			items["%s_%s" % [m, s]] = {"id":"%s_%s" % [m, s],"name":"%s %s" % [d[0], ARMOUR_NAMES[m][s]],"slot":s,"kind":"armour","mat":m,"armour":maxi(1, roundi(d[2]*share[s])),
				"weight":d[3]*share[s],"cls":"heavy" if d[3] >= 1.0 else "light","tier":d[4],"price":roundi(d[5]*share[s]),"metal":d[6],"leather":d[7],"src":d[1],
				"spell":(.03 if m == "robe" else .06 if m == "arch" else 0.0)}
	items["horned_head"] = {"id":"horned_head","name":"Horned Warhelm","slot":"head","kind":"armour","mat":"horned","part":"Skeleton_Warrior_Helmet","armour":21,"weight":1.1,"cls":"heavy","tier":3,"price":260,"metal":M_IRON,"leather":Color(.4,.3,.25),"src":"","spell":0.0}
	items["crown_head"] = items["gilded_head"].duplicate(); items["crown_head"].merge({"id":"crown_head","name":"Helm of the Heir","armour":44,"price":4000}, true)
	for w in WEAPONS:
		var d: Dictionary = {"hands":1,"ranged":false,"magic":false,"sweep":1,"aoe":0.0,"burn":0,"slow":0.0,"chain":0,"drain":0.0,"metal":M_IRON}
		d.merge(WEAPONS[w], true); d.merge({"id":w,"slot":"main","kind":"weapon","weight":.2*d.hands}); items[w] = d
	for w in SHIELDS:
		var d: Dictionary = SHIELDS[w].duplicate(); d.merge({"id":w,"slot":"off","kind":"shield","metal":M_IRON,"spell":0.0}); items[w] = d
	for w in CAPES:
		var d: Dictionary = CAPES[w].duplicate(); d.merge({"id":w,"slot":"cape","kind":"cape","weight":0.0,"spell":0.0}); items[w] = d

func item(id: String) -> Dictionary: return items[id]

func item_name(it: Dictionary) -> String:
	var q: String = QUALITY[it.q][0]
	return (q + " " if q != "" else "") + items[it.id].name

func item_price(it: Dictionary) -> int: return maxi(1, roundi(items[it.id].price * QUALITY[it.q][2]))
## Better smithing weighs less.
func item_weight(it: Dictionary) -> float: return items[it.id].weight * [1.1,1.0,.95,.75,.5][it.q]
func item_mult(it: Dictionary) -> float: return QUALITY[it.q][1]

## One number for "is this better", used by auto-equip.
func item_score(it: Dictionary) -> float:
	var d: Dictionary = items[it.id]
	match d.kind:
		"weapon":
			var s: float = d.dmg / d.spd * (1.0 + .18*(d.sweep-1)) * (1.0 + .05*d.reach if not d.ranged else 1.35)
			s *= 1.0 + d.aoe*.22 + d.chain*.2 + d.burn*.03 + d.slow*.05 + d.drain
			return s * item_mult(it)
		"shield": return (d.block*60.0 + d.armour + d.spell*60.0) * item_mult(it)
	return (d.armour + d.spell*80.0) * item_mult(it)

func item_lines(it: Dictionary) -> Array:
	var d: Dictionary = items[it.id]; var m := item_mult(it); var o := []
	match d.kind:
		"weapon":
			o.append("%s %d" % ["Healing" if d.type == "heal" else "Damage", roundi(d.dmg*m)])
			o.append("Every %.1f s" % d.spd)
			o.append(("Range %d m" % int(d.reach)) if d.ranged else ("Reach %.1f m" % d.reach))
			o.append("Trains " + SKILLS[d.skill][0])
			o.append("Two hands" if d.hands == 2 else "One hand")
			if d.sweep > 1: o.append("Cleaves %d" % d.sweep)
			if d.aoe > 0: o.append("Bursts %.1f m" % d.aoe)
			if d.burn: o.append("Burns %d/s" % d.burn)
			if d.slow > 0: o.append("Chills %.1f s" % d.slow)
			if d.chain: o.append("Leaps to %d more" % d.chain)
			if d.drain > 0: o.append("Drains %d%% as health" % int(d.drain*100))
		"shield":
			if d.block > 0: o.append("Block %d%%" % int(d.block*100)); o.append("Armour %d" % roundi(d.armour*m))
			if d.spell > 0: o.append("Spell power +%d%%" % int(d.spell*100))
		_:
			o.append("Armour %d" % roundi(d.armour*m))
			if d.has("cls"): o.append(("Heavy" if d.cls == "heavy" else "Light") + " armour")
			if d.get("spell",0.0) > 0: o.append("Spell power +%d%%" % roundi(d.spell*100))
	if it.q >= 3 and d.weight > 0: o.append("Light for its kind")
	return o

func roll_quality(luck := 0.0) -> int:
	var r := randf() + luck
	return 0 if r < .22 else 1 if r < .80 else 2 if r < .945 else 3 if r < .994 else 4

func make_item(id: String, q := -1) -> Dictionary: return {"id":id, "q":roll_quality() if q < 0 else q}

## A random market/loot item around a tier.
func random_item(tier: int, luck := 0.0) -> Dictionary:
	var pool := []
	for id in items:
		var d: Dictionary = items[id]
		if d.tier <= tier and d.tier >= tier - 1 and not id in STORY_ITEMS and id != "staff_bone": pool.append(id)
	return {"id":pool.pick_random(), "q":roll_quality(luck)}

func rand_name(female: bool) -> String: return (FIRST_F if female else FIRST_M).pick_random() + " " + BY.pick_random()

const ARCH := {
	"sword": {"skills":["onehand","shield"],"title":["Recruit","Man-at-Arms","Shieldbearer","Knight","Champion"]},
	"great": {"skills":["twohand","strength"],"title":["Bruiser","Axeman","Greatsword","Ravager","Champion"]},
	"spear": {"skills":["polearm","evasion"],"title":["Levy","Spearman","Pikeman","Halberdier","Champion"]},
	"xbow": {"skills":["marksman","agility"],"title":["Poacher","Crossbowman","Marksman","Sharpshooter","Deadeye"]},
	"rogue": {"skills":["onehand","evasion"],"title":["Cutpurse","Skirmisher","Duelist","Bladedancer","Shadow"]},
	"mage": {"skills":["fire","frost","storm","restoration"],"title":["Hedge Mage","Adept","Battlemage","Magister","Archmage"]},
}
## A mage can learn every one of these. The wand or staff in hand decides which is cast, and only casting it teaches it.
## Any of these ids can be asked of make_unit in place of "mage", for one who starts in that element.
const ELEM := {
	"fire": {"name":"fire","skill":"fire","title":["Hedge Mage","Ember Adept","Battlemage","Pyromancer","Archmage"]},
	"frost": {"name":"frost","skill":"frost","title":["Hedge Mage","Rime Adept","Battlemage","Cryomancer","Archmage"]},
	"storm": {"name":"storm","skill":"storm","title":["Hedge Mage","Storm Adept","Battlemage","Stormcaller","Archmage"]},
	"heal": {"name":"healing","skill":"restoration","title":["Acolyte","Mender","Chaplain","Lifebinder","Saint"]},
}
## What each class may wear. Weapons go by skill, armour by weight: robe, light or heavy.
const CLASSES := {
	"sword": {"name":"Knight","icon":"broadsword","col":Color(.20,.45,.80),"wpn":"onehand","armour":["light","heavy"],"desc":"One-handed weapons, shields, any mail or plate"},
	"great": {"name":"Reaver","icon":"battle-axe","col":Color(.76,.24,.18),"wpn":"twohand","armour":["light","heavy"],"desc":"Two-handed weapons, any mail or plate"},
	"spear": {"name":"Lancer","icon":"spears","col":Color(.20,.56,.52),"wpn":"polearm","armour":["light","heavy"],"desc":"Spears and halberds, any mail or plate"},
	"xbow": {"name":"Ranger","icon":"crossbow","col":Color(.26,.55,.24),"wpn":"marksman","armour":["light"],"desc":"Crossbows and light armour"},
	"rogue": {"name":"Duelist","icon":"daggers","col":Color(.45,.36,.50),"wpn":"onehand","armour":["light"],"desc":"Swords and daggers, light armour, no shield"},
	"mage": {"name":"Mage","icon":"wizard","col":Color(.52,.36,.78),"wpn":"","armour":["robe"],"desc":"Any wand or staff, tomes and robes. Learns whichever element the weapon casts"},
}
const HEIR_CLASS := {"soldier":"sword","hunter":"xbow","scholar":"mage","courtier":"rogue"}
const STORY_ITEMS := ["oathkeeper","kingsbane","crown_head"]

func can_use(arch: String, id: String) -> bool:
	var d: Dictionary = items[id]; var c: Dictionary = CLASSES[arch]; var caster: bool = "robe" in c.armour
	match d.kind:
		"weapon":
			if arch == "rogue": return d.skill == "onehand" and d.part in ["w_dagger","w_sword_1handed","w_skeleton_blade"]
			return d.type in ["fire","frost","storm","heal","shadow"] and d.ranged if caster else d.skill == c.wpn
		"shield": return caster if id == "tome" else arch == "sword"
		"cape":
			if id == "magecape": return caster
			return "heavy" in c.armour if id == "warcape" else true
	return ("robe" if d.mat in ["robe","arch"] else d.cls) in c.armour or (caster and d.mat == "cloth")
func users(id: String) -> Array: return CLASSES.keys().filter(func(a): return can_use(a, id))
func users_text(id: String) -> String:
	var u := users(id)
	return "Any class" if u.size() == CLASSES.size() else ", ".join(u.map(func(a): return CLASSES[a].name))

## The finest things made for a class, all Legendary. Story relics are not for sale or issue.
func best_kit(arch: String, el := "fire") -> Dictionary:
	var o := {}
	for id in items:
		var d: Dictionary = items[id]; var it := {"id":id,"q":4,"royal":true}
		if id in STORY_ITEMS or not can_use(arch, id) or (arch == "mage" and d.kind == "weapon" and d.skill != ELEM[el].skill): continue
		if not o.has(d.slot) or d.tier*1e5 + d.price > items[o[d.slot].id].tier*1e5 + items[o[d.slot].id].price: o[d.slot] = it
	if items[o.main.id].hands == 2: o.erase("off")
	return o
const ARCH_WPN := {
	"sword": [["club","sword","axe"],["sword","axe","mace"],["steelsword","waraxe","cutlass"],["steelsword","blackblade"],["blackblade","flamebrand","frostfang"]],
	"great": [["woodaxe"],["greatsword","greataxe","maul"],["steelgreat","greataxe","maul"],["steelgreat","blackaxe"],["blackaxe"]],
	"spear": [["spear"],["spear"],["pike","halberd"],["pike","halberd"],["stormpike"]],
	"xbow": [["xbow_light"],["xbow_light","xbow"],["xbow","arbalest"],["arbalest"],["arbalest"]],
	"rogue": [["dagger"],["dagger","sword"],["cutlass"],["steelsword"],["blackblade"]],
	"fire": [["wand_ember"],["wand_ember"],["staff_ember"],["staff_ember"],["staff_ember"]],
	"frost": [["wand_rime"],["wand_rime"],["staff_winter"],["staff_winter"],["staff_winter"]],
	"storm": [["wand_spark"],["wand_spark"],["staff_storm"],["staff_storm"],["staff_storm"]],
	"heal": [["wand_mercy"],["wand_mercy"],["staff_dawn"],["staff_dawn"],["staff_dawn"]],
}
## The element a mage is casting, or knows best when empty-handed.
func element(h: Hero) -> String:
	var b := "fire"
	for e in ELEM:
		if h.equip.has("main") and items[h.equip.main.id].skill == ELEM[e].skill: return e
		if h.sk(ELEM[e].skill) > h.sk(ELEM[b].skill): b = e
	return b
## The skills a soldier leans on, best first.
func main_skills(h: Hero) -> Array: return [ELEM[element(h)].skill] if h.arch == "mage" else ARCH[h.arch].skills
func class_text(h: Hero) -> String: return "Mage of %s" % ELEM[element(h)].name if h.arch == "mage" else CLASSES[h.arch].name
func first_arms(h: Hero) -> String: return ARCH_WPN[element(h) if h.arch == "mage" else h.arch][0][0]
const ARCH_OFF := {"sword":["buckler","roundshield","heater","tower","spiked"]}

## Build a soldier. tier 1..5.
func make_unit(fac: String, arch: String, tier: int) -> Hero:
	var h := Hero.new(); var el := arch
	if arch == "mage": el = ELEM.keys().pick_random()
	elif ELEM.has(arch): arch = "mage"
	h.fac = fac; h.arch = arch
	h.female = randf() < .45
	h.name = rand_name(h.female)
	h.head = (["Rogue_Head","Mage_Head"] if h.female else ["Knight_Head","Barbarian_Head","Knight_Head","Mage_Head"]).pick_random()
	h.skin = randi() % SKIN.size(); h.hair = randi() % HAIR.size()
	h.title = (ELEM[el] if arch == "mage" else ARCH[arch]).title[tier-1]
	var base := 4.0 + (tier-1) * 14.0
	for s in COMBAT_IDS: h.skills[s] = maxf(1.0, base*.38 + randf_range(-2, 3))
	for s in ["strength","toughness","agility","evasion","light","heavy"]: h.skills[s] = maxf(1.0, base*.75 + randf_range(-3, 4))
	for s in ([ELEM[el].skill] if arch == "mage" else ARCH[arch].skills): h.skills[s] = maxf(3.0, base + randf_range(0, 9))
	for s in ["leadership","tactics","medicine","scouting","barter"]: h.skills[s] = randf_range(1, 6)
	if fac == "hollow": _dress_hollow(h, arch, tier)
	else: _dress(h, fac, arch, tier, el)
	h.hp = h.max_hp()
	return h

func _q(tier: int) -> int: return 0 if randf() < .35 - tier*.05 else 1

func _dress(h: Hero, fac: String, arch: String, tier: int, el: String):
	h.equip["main"] = {"id":ARCH_WPN[el][tier-1].pick_random(),"q":_q(tier)}
	if ARCH_OFF.has(arch) and randf() < .55 + tier*.12 and item(h.equip.main.id).hands == 1:
		h.equip["off"] = {"id":ARCH_OFF[arch][tier-1] if not fac in ["korr","isen"] or tier > 2 else "hillshield","q":_q(tier)}
	var caster := arch == "mage"
	var mats: Array = [["cloth"],["leather"],["studded","iron"],["steel"],["black"]][tier-1]
	if caster: mats = ["robe"] if tier < 4 else ["arch"]
	elif arch in ["xbow","rogue"]: mats = [["cloth"],["leather"],["studded"],["studded"],["studded"]][tier-1]
	elif fac in ["korr","isen"] and tier <= 2: mats = ["fur"]
	elif fac == "drak" and tier == 2: mats = ["iron"]
	elif fac == "sylv" and tier == 2: mats = ["leather","fur"]
	elif tier == 2 and FACTIONS[fac].style.has("iron") and arch == "sword": mats = ["leather","iron"]
	var full := .35 + tier*.16
	h.equip["body"] = {"id":mats.pick_random()+"_body","q":_q(tier)}
	for s in ["legs","arms","head"]:
		if randf() < full: h.equip[s] = {"id":mats.pick_random()+"_"+s,"q":_q(tier)}
	if fac == "korr" and tier >= 3 and arch == "great": h.equip["head"] = {"id":"horned_head","q":1}
	if tier >= 3 and randf() < .5: h.equip["cape"] = {"id":"magecape" if caster and tier >= 4 else "furcape" if fac in ["korr","isen"] else "warcape" if arch in ["sword","great","spear"] else "cape","q":1}

func _dress_hollow(h: Hero, arch: String, tier: int):
	h.kind = ["minion","rogue","warrior","warrior","warrior"][tier-1] if arch != "mage" else "mage"
	h.name = ["Risen","Hollow","Barrow","Gravebound"].pick_random() + " " + {"minion":"Thrall","rogue":"Stalker","warrior":"Guard","mage":"Caller"}[h.kind]
	h.title = h.name; h.female = false
	if h.kind == "mage": h.equip["main"] = {"id":"staff_bone" if tier >= 4 else "wand_rime","q":1}
	elif arch == "xbow": h.equip["main"] = {"id":"bone_xbow","q":mini(tier,3)}
	else:
		h.equip["main"] = {"id":"bone_axe" if tier >= 2 and randf() < .6 else "bone_blade","q":mini(tier-1,3)}
		if randf() < .5: h.equip["off"] = {"id":"barrow","q":1}
	h.natural = 6 + tier*11; h.skills.toughness += 6 + tier*4

## Compose a warband: roughly `n` soldiers whose tiers centre on `tier`.
func make_band(fac: String, n: int, tier: float) -> Array:
	var mix: Array = FACTIONS[fac].band; var every: int = FACTIONS[fac].get("mages", 3)
	var o := []
	for i in n:
		var t := clampi(roundi(tier + randfn(0, .55)), 1, 5)
		var a: String = mix[(i + randi()%2) % mix.size()]
		if (a == "mage" or ELEM.has(a)) and i % every: a = mix[0]
		o.append(make_unit(fac, a, t))
	return o
