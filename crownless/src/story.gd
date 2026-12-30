class_name Story
extends Object
## The main quest: its stages, its cast, and every scripted conversation.
## Text tokens: {name} {child} {Child} {heir} {sir} {they}-style wording is avoided; the player picks son or daughter.

const CORE := [
	{"id":"audience","title":"The King's Judgement","goal":"Hear what your father has decided.","at":""},
	{"id":"thornwick","title":"The Long Road","goal":"Ride to Thornwick and speak to Captain Maren Holt.","at":"thornwick","hint":"Tap Thornwick on the map to march there, then visit the Keep."},
	{"id":"gear","title":"Blunted Steel","goal":"Equip your soldiers with the arms Maren gave you.","at":"","hint":"Open Company, choose a soldier and tap a slot. Or let Auto-equip do it."},
	{"id":"crows","title":"First Blood","goal":"Destroy the Crow Gang camped near Thornwick.","at":"#crows","hint":"Their marker is on the map. Tap it to give chase."},
	{"id":"crows_done","title":"First Blood","goal":"Bring word of the victory to Captain Holt in Thornwick.","at":"thornwick"},
	{"id":"company","title":"A Company of Your Own","goal":"Lead at least 14 soldiers and earn 40 renown.","at":"","hint":"Recruit in towns and villages. Win battles and take work from notice boards for renown."},
	{"id":"gold","title":"Gold and Promises","goal":"Seek an alliance with Merchant-Prince Ilario Vance in Goldhaven.","at":"goldhaven"},
	{"id":"reavers","title":"Gold and Promises","goal":"Break the Salt Reavers on the southern coast.","at":"#reavers"},
	{"id":"reavers_done","title":"Gold and Promises","goal":"Return to Ilario Vance and collect what was promised.","at":"goldhaven"},
	{"id":"wood","title":"The Oath of the Wood","goal":"Speak to Warden Ysolde in Eldergrove.","at":"eldergrove"},
	{"id":"risen","title":"The Oath of the Wood","goal":"Put down the dead walking near Mosswatch.","at":"#risen"},
	{"id":"risen_done","title":"The Oath of the Wood","goal":"Take the signet ring to Warden Ysolde in Eldergrove.","at":"eldergrove"},
	{"id":"truth","title":"The Truth of the Red Pass","goal":"Lay your brother's ring before the king in Highcrown.","at":"highcrown"},
	{"id":"vashka","title":"The Red Pass","goal":"Defeat Warlord Vashka Dren's host near Ironpass.","at":"#vashka","hint":"She leads veterans. Bring at least 30 of your own, well armoured."},
	{"id":"gather","title":"Winter Gathers","goal":"Lead at least 32 soldiers and earn 260 renown before the dead march south.","at":"","hint":"Renown comes from battles, bounties and taking cities at war with you."},
	{"id":"siege","title":"The Siege of Highcrown","goal":"The Hollow host is at your father's gates. Break it.","at":"#host"},
	{"id":"prince","title":"The Hollow Prince","goal":"Follow your brother north and end it at the Barrow of Kings.","at":"barrow"},
	{"id":"crown","title":"Crownless","goal":"Return to your father in Highcrown.","at":"highcrown"},
	{"id":"done","title":"The Realm Is Yours to Walk","goal":"Your story is told. The realm remains.","at":""},
]

const CAST := {
	"king": {"name":"King Osric Aldermere","head":"Barbarian_Head","hair":5,"skin":0,"gear":["gilded_body","gilded_arms","gilded_legs","warcape"],"crown":true,"fac":"vale"},
	"maren": {"name":"Captain Maren Holt","head":"Rogue_Head","hair":4,"skin":1,"gear":["steel_body","iron_arms","iron_legs","warcape","steelsword"],"fac":"vale"},
	"ilario": {"name":"Merchant-Prince Ilario Vance","head":"Mage_Head","hair":3,"skin":3,"gear":["robe_body","robe_legs","robe_arms","magecape"],"fac":"sun"},
	"ysolde": {"name":"Warden Ysolde","head":"Rogue_Head","hair":6,"skin":4,"gear":["leather_body","fur_arms","leather_legs","furcape","staff_dawn"],"fac":"sylv"},
	"vashka": {"name":"Warlord Vashka Dren","head":"Rogue_Head","hair":3,"skin":2,"gear":["black_body","black_arms","black_legs","furcape","blackaxe"],"fac":"korr"},
	"sorrel": {"name":"Archmagister Sorrel Vane","head":"Mage_Head","hair":5,"skin":1,"gear":["arch_body","arch_arms","arch_legs","magecape","staff_storm"],"fac":"coll"},
	"hadrak": {"name":"Forge-King Hadrak Mourn","head":"Barbarian_Head","hair":3,"skin":2,"gear":["black_body","black_arms","black_legs","warcape","maul"],"fac":"drak"},
	"sigrun": {"name":"Jarl Sigrun Ice-Reader","head":"Rogue_Head","hair":6,"skin":0,"gear":["fur_body","steel_arms","fur_legs","furcape","pike"],"fac":"isen"},
	"neris": {"name":"Tide-Marshal Neris Arrow","head":"Mage_Head","hair":2,"skin":4,"gear":["studded_body","studded_arms","leather_legs","cape","cutlass"],"fac":"mara"},
	"corvin": {"name":"Corvin, the Hollow Prince","kind":"warrior","gear":["kingsbane","barrow"],"fac":"hollow"},
	"dace": {"name":"Sergeant Dace Miller","head":"Rogue_Head","hair":1,"skin":1,"gear":["iron_body","leather_arms","leather_legs","cape","sword"],"fac":"vale"},
	"pell": {"name":"Quartermaster Pell","head":"Knight_Head","hair":6,"skin":0,"gear":["robe_body","robe_arms","robe_legs"],"fac":"vale"},
	"fenn": {"name":"Chancellor Aldous Fenn","head":"Mage_Head","hair":6,"skin":0,"gear":["robe_body","robe_arms","robe_legs","magecape"],"fac":"sylv"},
	"jory": {"name":"Reeve Jory of Millbrook","head":"Barbarian_Head","hair":6,"skin":1,"gear":["cloth_body","leather_legs"],"fac":"vale"},
	"brisa": {"name":"Contessa Brisa","head":"Rogue_Head","hair":3,"skin":2,"gear":["studded_body","robe_arms","robe_legs","magecape"],"fac":"sun"},
	"nilo": {"name":"Old Nilo, Auditor","head":"Mage_Head","hair":6,"skin":3,"gear":["robe_body","robe_arms","robe_legs"],"fac":"sun"},
	"hesk": {"name":"Captain Hesk","head":"Rogue_Head","hair":4,"skin":3,"gear":["studded_body","leather_arms","leather_legs","cutlass"],"fac":"bandit"},
	"eamon": {"name":"Eamon, Keeper of Names","head":"Mage_Head","hair":1,"skin":0,"gear":["cloth_body","robe_legs","cape"],"fac":"vale"},
	"linnet": {"name":"Linnet Wren","head":"Rogue_Head","hair":4,"skin":1,"gear":["leather_body","leather_arms","leather_legs","cape","xbow_light"],"fac":"sylv"},
	"hob": {"name":"Hob Gately, Gatekeeper","head":"Barbarian_Head","hair":6,"skin":1,"gear":["cloth_body","leather_arms","leather_legs"],"fac":"vale"},
	"pim": {"name":"Pim, Third Year","head":"Mage_Head","hair":4,"skin":1,"gear":["robe_body","robe_arms","robe_legs","wand_ember"],"fac":"coll"},
	"odo": {"name":"Magister Odo","head":"Mage_Head","hair":6,"skin":2,"gear":["arch_body","arch_arms","arch_legs"],"fac":"coll"},
	"berit": {"name":"Berit Mourn","head":"Rogue_Head","hair":3,"skin":2,"gear":["leather_body","iron_arms","leather_legs","mace"],"fac":"drak"},
	"hald": {"name":"Hald the Skald","head":"Barbarian_Head","hair":0,"skin":0,"gear":["fur_body","fur_arms","fur_legs","furcape"],"fac":"isen"},
	"garrow": {"name":"Garrow, the rider","head":"Knight_Head","hair":2,"skin":1,"gear":["leather_body","leather_arms","leather_legs"],"fac":"vale"},
	"lowell": {"name":"Lowell, Harbour Clerk","head":"Mage_Head","hair":2,"skin":1,"gear":["robe_body","leather_legs","cape"],"fac":"mara"},
	"maelis": {"name":"Queen Maelis Aldermere","head":"Rogue_Head","hair":5,"skin":0,"gear":["leather_body","leather_arms","leather_legs","furcape"],"fac":"vale"},
	"amory": {"name":"Captain Amory","head":"Knight_Head","hair":1,"skin":2,"gear":["steel_body","steel_arms","iron_legs","warcape","sword"],"fac":"vale"},
	"tam": {"name":"A king of the Barrow","kind":"warrior","gear":["barrow"],"fac":"hollow"},
	"door": {"name":"The voice behind the door","gear":[],"fac":"hollow","unseen":true},
	"sergeant": {"name":"Watch sergeant","head":"Knight_Head","hair":3,"skin":2,"gear":["iron_body","leather_arms","leather_legs","sword"],"fac":"vale"},
	"widow": {"name":"A villager","head":"Rogue_Head","hair":6,"skin":1,"gear":["cloth_body","robe_legs"],"fac":"vale"},
	"merchant": {"name":"A merchant","head":"Mage_Head","hair":2,"skin":3,"gear":["robe_body","robe_arms","leather_legs","magecape"],"fac":"sun"},
	"priest": {"name":"A priest","head":"Mage_Head","hair":6,"skin":4,"gear":["robe_body","robe_arms","robe_legs"],"fac":"vale"},
	"scholar": {"name":"A scholar","head":"Mage_Head","hair":3,"skin":2,"gear":["robe_body","robe_arms","robe_legs"],"fac":"coll"},
	"reeve": {"name":"The reeve","head":"Rogue_Head","hair":2,"skin":2,"gear":["leather_body","leather_legs"],"fac":"vale"},
	"knight": {"name":"A travelling champion","head":"Knight_Head","hair":3,"skin":1,"gear":["steel_body","steel_arms","steel_legs","warcape","steelsword"],"fac":"sun"},
	"prisoner": {"name":"A freed captive","head":"Knight_Head","hair":4,"skin":1,"gear":["cloth_body"],"fac":"vale"},
	"wounded": {"name":"A dying scout","head":"Knight_Head","hair":2,"skin":1,"gear":["leather_body","leather_legs"],"fac":"vale"},
}

const COMPANIONS := {
	"amity": {"name":"Sister Amity Rowe","arch":"heal","tier":2,"town":"crossmere","cost":120,"female":true,"head":"Mage_Head","hair":0,"skin":2,"title":"Hedge Saint","bio":"Left the abbey after she healed a man they meant to hang. She has not decided whether she regrets it.","say":"You bury too many. I've counted from the road. Pay for the bandages and I'll make the number smaller."},
	"bjarke": {"name":"Bjarke Half-Ear","arch":"great","tier":3,"town":"mosswatch","cost":220,"female":false,"head":"Barbarian_Head","hair":4,"skin":0,"title":"Bear's Bastard","bio":"Lost the ear to a bear and the bear to a bad temper. Laughs in battle, weeps at weddings.","say":"The dead broke my door. I broke them back, but there's a lot of them and one door. You fighting them? Good. I'm coming."},
	"sefa": {"name":"Sefa Quickhand","arch":"rogue","tier":3,"town":"saltmere","cost":200,"female":true,"head":"Rogue_Head","hair":3,"skin":3,"title":"Duellist","bio":"Eleven duels, eleven wins, nine cities she can no longer enter.","say":"A crownless heir with an army of farmhands. That's either the worst wager in the League or the best. I'm a gambler. Deal me in."},
	"tobias": {"name":"Old Tobias Wren","arch":"xbow","tier":3,"town":"thornwick","cost":150,"female":false,"head":"Knight_Head","hair":6,"skin":1,"title":"Royal Forester","bio":"Taught your brother to shoot. He will not say why he left the king's service, only when: the winter after the Red Pass.","say":"I had a prince in my charge once. Fine shot. I'd like another try at keeping one alive."},
	"ilse": {"name":"Ilse Varr","arch":"storm","tier":3,"town":"goldhaven","cost":320,"female":true,"head":"Rogue_Head","hair":5,"skin":0,"title":"Stormcaller","bio":"Expelled from the collegium for what she calls a demonstration and they call the eighth tower.","say":"They told me lightning was not a serious discipline. I would like to be taken somewhere with a great many armoured men."},
	"dregan": {"name":"Dregan Ashmantle","arch":"fire","tier":3,"town":"dunmarket","cost":300,"female":false,"head":"Mage_Head","hair":3,"skin":4,"title":"Exile of Karrgard","bio":"Korrath's best fire-worker until he refused to burn a village with the people still in it.","say":"I know what my people do in a pass. I can teach yours to survive it. I ask for bread, wages, and no questions about the scars."},
}

const CORE_TALK := {
"intro": [
	{"w":"","t":"Highcrown, first day of autumn. The great hall is empty but for your father, the fire, and the space beside the throne where your brother used to stand."},
	{"w":"king","t":"Six years. Six years since the Red Pass took Corvin from us. Every one of them you have spent behind these walls, being called {title} by people who have never seen you do a thing."},
	{"w":"king","t":"A crown is not left to a {child}. It is left to someone men will follow into bad weather. I do not know whether that is you. Neither, I think, do you."},
	{"opt":[["I'll prove it. Name the task.","a"],["You mean to be rid of me.","b"],["I never asked for the crown.","c"]]},
	{"l":"a"},{"w":"king","t":"Good. Eager is a fault the road will cure. Better that than the other thing."},{"do":"flag:tone:eager"},{"go":"on"},
	{"l":"b"},{"w":"king","t":"If I meant that I would send you somewhere warm. I mean to find out what you are while I am still here to see it."},{"do":"flag:tone:bitter"},{"go":"on"},
	{"l":"c"},{"w":"king","t":"No. The ones who ask are the ones to worry about. Corvin never asked either."},{"do":"flag:tone:humble"},{"go":"on"},
	{"l":"on"},
	{"w":"king","t":"Ride to Thornwick, on the eastern road. Find Captain Maren Holt before you do anything else. She taught me how battles are won, and I was a worse student than you."},
	{"w":"king","t":"You will have three soldiers, two hundred crowns, and no letter with my name on it. Come back when you have a name of your own."},
	{"w":"","t":"He turns to the fire before you reach the door. On the way out you pass Corvin's shield, still hung where he left it."},
	{"do":"stage:thornwick"}],
"maren1": [
	{"w":"maren","t":"So you're what Osric sent me. Stand straight. No, that's worse. Stand however you were."},
	{"w":"maren","t":"First lesson, and it's the one princes choke on: once the lines meet, you don't command anything. Nobody hears you. A battle is won before it starts, by who you brought, what's in their hands and what they've lived through."},
	{"w":"maren","t":"So you'll watch. Swords and shields go to the front. Spears hit first because they reach furthest. Crossbows and mages hang back and do murder until something gets to them. Keep something in the way."},
	{"opt":[["And how do they get better?","a"],["What about armour?","b"]]},
	{"l":"a"},{"w":"maren","t":"By doing the thing. Swing a sword, you learn swords. Get hit, you learn to be hit. There's no other school. A farmhand who lives through five fights is worth three who haven't seen one."},{"go":"on"},
	{"l":"b"},{"w":"maren","t":"Iron turns blades and slows feet. Leather's the other way about. Maces don't care about plate, and lightning likes it. Look at what you're facing and dress for it."},{"go":"on"},
	{"l":"on"},
	{"w":"maren","t":"Enough talk. There's a yard, some blunted steel, and five of my lads who haven't had a prince to hit before. Watch your people, not the noise."},
	{"do":"practice"}],
"maren2": [
	{"w":"maren","t":"There. Did you see it? The ones who were hit most learned most. Check their skills when you've a moment, every one of them has their own."},
	{"w":"maren","t":"Four of my recruits want out of garrison duty. They're yours. So is what's left in the old armoury. It isn't pretty, but neither is dying in a shirt."},
	{"do":"give_recruits"},
	{"w":"maren","t":"Get them dressed. Open your company, pick a soldier, fill the empty hands. Then we'll talk about crows."},
	{"do":"stage:gear"}],
"crows": [
	{"w":"maren","t":"That's better. They almost look like soldiers."},
	{"w":"maren","t":"The Crow Gang has been stripping carts on the Fenwick road. Eight or so, badly armed, and they've stopped being afraid of us. Go and remind them."},
	{"w":"maren","t":"If you're outnumbered, walk away. Hurt soldiers mend if you give them days. Dead ones are only a lesson."},
	{"do":"stage:crows"}],
"maren3": [
	{"w":"maren","t":"I heard. A carter came in singing about you. Badly."},
	{"w":"maren","t":"How was it? Honestly."},
	{"opt":[["I couldn't do anything but watch.","a"],["We won. That's what matters.","b"]]},
	{"l":"a"},{"w":"maren","t":"Good. Remember that feeling the next time someone tells you a battle is glorious. Your work is everything that comes before."},{"go":"on"},
	{"l":"b"},{"w":"maren","t":"It matters today. Tomorrow what matters is who's still limping. Learn their names. It costs nothing and they fight harder for it."},{"go":"on"},
	{"l":"on"},{"do":"gold:180"},{"do":"renown:15"},
	{"w":"maren","t":"Here's the bounty. Now build a company. Recruit in every town and village, take work off the boards, spend what you earn on steel. When there are fourteen of you and people have started to say your name, the south will open its doors."},
	{"do":"stage:company"}],
"letter": [
	{"w":"","t":"A rider finds your camp at dusk with a letter in Maren Holt's square hand."},
	{"w":"maren","t":"\"You have a company and a name. Now find out what they're worth. Korrath is arming again, and Valemark cannot hold the passes alone. Your father is too proud to ask the League for help. You aren't your father. Ilario Vance, in Goldhaven. Count your fingers after you shake his hand. M.H.\""},
	{"do":"stage:gold"}],
"ilario1": [
	{"w":"ilario","t":"The crownless heir! Sit. The wine is good and the chair is expensive. You want ships, coin and spears against Korrath. I want a coast on which my ships are not on fire."},
	{"w":"ilario","t":"The Salt Reavers. Captain Hesk and her crew. I have paid three companies to deal with them. She has paid two of the same companies more."},
	{"opt":[["I can't be bought. Consider them gone.","a"],["What do I get beyond an alliance?","b"]]},
	{"l":"a"},{"w":"ilario","t":"Everyone can be bought, my dear. You are simply being paid in something I do not stock. Go, before I grow sentimental."},{"do":"flag:ilario:honour"},{"go":"on"},
	{"l":"b"},{"w":"ilario","t":"Ha! At last, an Aldermere who can count. Four hundred crowns, and a stave from my own vault that my insurers beg me to part with."},{"do":"flag:ilario:coin"},{"go":"on"},
	{"l":"on"},{"do":"stage:reavers"}],
"ilario2": [
	{"w":"ilario","t":"Hesk's flag, in my own hall. It smells dreadful. I shall have it framed."},
	{"w":"ilario","t":"The League stands with you. Not with your father, note: with you. When you call, there will be Sunmere crossbows on the road. And here, as agreed."},
	{"do":"item:staff_ember:2"},{"do":"gold:400"},{"do":"renown:30"},{"do":"rel:sun:40"},{"do":"flag:ally_sun:1"},
	{"w":"ilario","t":"One thing more, and this one is free, so you will know I am frightened. My traders in the north say that the lights have gone out past Mosswatch. The wood-folk will not speak of it to me. They may to you."},
	{"do":"stage:wood"}],
"ysolde1": [
	{"w":"ysolde","t":"You have his way of standing. Your brother's. He came here once, the summer before the pass. He asked before he cut wood. I remembered that."},
	{"w":"ysolde","t":"The dead are walking. Not old dead. They wear Vale blue under the rot. Every night there are more, and they do not wander. They drill."},
	{"opt":[["Soldiers of the Red Pass.","a"],["Who commands them?","b"]]},
	{"l":"a"},{"w":"ysolde","t":"Four thousand went into that pass. We heard the gate close behind them, even here. Sound carries, in winter."},{"go":"on"},
	{"l":"b"},{"w":"ysolde","t":"Something that remembers how. That is what I would like you to find out, since none of mine who went to look came home."},{"go":"on"},
	{"l":"on"},
	{"w":"ysolde","t":"There is a company of them near Mosswatch. Put them back in the ground and the Wood will stand beside you. Bring fire, if you have it. Bring maces if you do not."},
	{"do":"stage:risen"}],
"ring": [
	{"w":"","t":"The last of the dead folds up like a dropped coat. On its hand is a signet ring, cleaned and polished by someone who still cared about it: a white hart on blue. There were only ever two made. You are wearing the other."},
	{"do":"stage:risen_done"}],
"ysolde2": [
	{"w":"ysolde","t":"Ah. I had hoped I was wrong."},
	{"w":"ysolde","t":"Your brother did not die in the pass, or he did and it was not permitted to matter. The barrow of your first kings lies up there. Someone went to it to beg for an army, with four thousand dead men behind him and a gate shut in his face."},
	{"opt":[["Shut by whom?","a"],["My father told me he fell in the charge.","a"]]},
	{"l":"a"},{"w":"ysolde","t":"Ask the one who tells the story that way. The Wood will come when you call. We keep our oaths. Take this. It was carried against the dark before."},
	{"do":"item:staff_dawn:2"},{"do":"renown:35"},{"do":"rel:sylv:40"},{"do":"flag:ally_sylv:1"},{"do":"stage:truth"}],
"king2": [
	{"w":"king","t":"They tell me you have a company. They tell me the League drinks your health. I have been trying to work out how to say..."},
	{"w":"","t":"You put the ring on the table. He looks at it for a long time."},
	{"w":"king","t":"Where."},
	{"opt":[["On a dead man's hand, in Vale blue. You closed the gate.","a"],["Tell me what happened at the Red Pass. All of it.","b"]]},
	{"l":"a"},{"w":"king","t":"Yes."},{"do":"flag:king:hard"},{"go":"on"},
	{"l":"b"},{"w":"king","t":"You ask that more gently than I have ever asked it."},{"do":"flag:king:soft"},{"go":"on"},
	{"l":"on"},
	{"w":"king","t":"Vashka had turned the flank. If the gate stood open she would have been in Highcrown in a week. Corvin was still in the pass with the rearguard. I gave the order. I have given it every night since."},
	{"w":"king","t":"And Korrath is back in the pass, under the same warlord, because she knows what I did there and thinks I will not dare come again. She is right. I cannot. My captains would follow me and I could not look at them."},
	{"w":"king","t":"They might look at you."},
	{"do":"war:korr"},{"do":"gold:500"},{"do":"stage:vashka"}],
"vashka_won": [
	{"w":"vashka","t":"Enough. Enough! We are beaten. I have been beaten by an Aldermere who stayed on the field. I did not think I would live to see one."},
	{"w":"vashka","t":"You came through the gate, and not round it. I saw that. I would sooner have talked. But something comes out of the north at night, and takes my miners from their beds, and I had nowhere left to stand."},
	{"opt":[["Then fight beside me. Your holds stay yours.","peace"],["You'll answer for the Red Pass with your head.","kill"]]},
	{"l":"peace"},{"w":"vashka","t":"Hah. A Vale banner I would march under. My grandmother will claw out of her grave, if she has not already. Done. Korrath will come, with axes."},
	{"do":"flag:ally_korr:1"},{"do":"peace:korr"},{"do":"rel:korr:60"},{"do":"renown:50"},{"go":"on"},
	{"l":"kill"},{"w":"vashka","t":"So. You are his {child} after all."},{"w":"","t":"It is quick. Her axe is a fine one. Nobody cheers."},
	{"do":"flag:vashka_dead:1"},{"do":"item:blackaxe:3"},{"do":"renown:75"},{"do":"gold:600"},{"go":"on"},
	{"l":"on"},{"do":"stage:gather"}],
"siege_news": [
	{"w":"wounded","t":"My {lord}. Highcrown. They came out of the snow, thousands of... no. Hundreds. It felt like thousands. They walk under the hart banner. Our banner."},
	{"w":"wounded","t":"There's one at the front in a prince's harness. He called up to the wall, and the king came down from it, and the queen with him, and they stood behind the gate, and wouldn't open it, and wouldn't leave."},
	{"w":"","t":"Whoever you have sworn to you will march now. Look to your company, then go home."},
	{"do":"stage:siege"}],
"corvin1": [
	{"w":"","t":"The host breaks. In the churned snow before your father's gate one figure does not run. It has your brother's walk."},
	{"w":"corvin","t":"Little {sib}. You got tall."},
	{"w":"corvin","t":"I waited in the dark and I listened to that gate. You would think there'd be more to it, dying. It was mostly the gate. The old kings asked what I wanted and I said: open it."},
	{"opt":[["Come home, Corvin.","a"],["Those are your own men. Let them rest.","b"]]},
	{"l":"a"},{"w":"corvin","t":"I've been trying to. That's what all this is."},{"go":"on"},
	{"l":"b"},{"w":"corvin","t":"They asked me the same. I don't know how to put them down. I only know how to give orders."},{"go":"on"},
	{"l":"on"},{"w":"corvin","t":"Come north, then. The Barrow of Kings. Bring everyone. I'll try to stop, and when I can't, you'll have to."},
	{"do":"item:oathkeeper:2"},{"w":"","t":"He leaves a sword standing in the snow: Oathkeeper, that was to be his at the crowning. It is still warm."},
	{"do":"stage:prince"}],
"corvin_won": [
	{"w":"","t":"The barrow is quiet. Four thousand men have stopped standing to attention. Your brother sits with his back against the oldest stone, sword across his knees, as if waiting for a horse to be brought."},
	{"w":"corvin","t":"That was well done. Your left was slow to close. Maren would say so."},
	{"w":"corvin","t":"I can hear it still. The gate."},
	{"opt":[["It's open now. Go through.","rest"],["Give me the barrow's crown, and I'll finish it.","take"],["Father is sorry. I'm not here to forgive him for you.","truth"]]},
	{"l":"rest"},{"w":"corvin","t":"Is it? Oh. So it is."},{"do":"flag:corvin:rest"},{"go":"on"},
	{"l":"take"},{"w":"corvin","t":"No. That's the one thing I'll still refuse you. It's how it starts."},{"do":"flag:corvin:take"},{"go":"on"},
	{"l":"truth"},{"w":"corvin","t":"Good. Someone in this family ought to tell the truth. Tell him I heard him on the other side of it, weeping. Tell him it helped."},{"do":"flag:corvin:truth"},{"go":"on"},
	{"l":"on"},{"w":"","t":"When the sun comes over the ridge there is only a harness, folded, and a ring to match your own."},
	{"do":"renown:150"},{"do":"stage:crown"}],
"crown": [
	{"w":"","t":"The great hall again. Someone has opened the shutters. Your father is standing in the space beside the throne, not in front of it."},
	{"w":"king","if":"ally_korr","t":"I watched you from the wall. I watched them follow you, Vale and League and wood-folk, even Korrath. Nobody had told them to."},
	{"w":"king","if":"!ally_korr","t":"I watched you from the wall. I watched them follow you, Vale and League and wood-folk, with half the realm behind them. Nobody had told them to."},
	{"w":"king","t":"I sent you away to learn whether you could be a king's {child}. I had it backwards. I have been wondering whether I could be your father."},
	{"w":"king","t":"This is heavy, and it does not come off when you sleep. It is yours, if you will have it."},
	{"opt":[["Kneel, and take the crown.","take"],["Put it back on his head. \"Not while you're standing.\"","refuse"],["Set it on Corvin's shield.","corvin"]]},
	{"l":"take"},{"w":"","t":"It is heavier than it looks. Outside, Captain Holt is telling a yard full of recruits that the new monarch once couldn't stand up straight."},
	{"do":"item:crown_head:3"},{"do":"flag:ending:crowned"},{"go":"on"},
	{"l":"refuse"},{"w":"king","t":"Then we will have to talk to one another. I am told that is harder."},{"w":"","t":"You keep your company, your road and your name, which is the one you made."},
	{"do":"flag:ending:crownless"},{"go":"on"},
	{"l":"corvin"},{"w":"","t":"The two of you stand there until the fire burns down. In the spring the gate at the Red Pass is taken off its hinges, and nobody ever hangs another."},
	{"do":"flag:ending:brother"},{"go":"on"},
	{"l":"on"},{"do":"gold:2000"},{"do":"stage:done"},{"do":"credits"}],
}

static var STAGES: Array = _stages()
static var TALK: Dictionary = _talk()
static func _stages() -> Array:
	Saga.load_all(); var o := []
	for s in CORE: o.append_array(Saga.acts.get(s.id, [])); o.append(s)
	return o
static func _talk() -> Dictionary:
	Saga.load_all(); var d := Saga.talk.duplicate(); d.merge(CORE_TALK)
	for a in Saga.acts.values() + Saga.tales.values(): for s in a: d[s.id].append({"do":"next:" + s.id})
	for k in d: if k.begins_with("j_"): d[k].append({"do":"judged"})
	return d
## An older scene that leads on to `id` first leads into any act told before it.
static func way_to(id: String, from: String) -> String:
	var i := idx(id); var a: Array = Saga.acts.get(id, [])
	return a[0].id if not a.is_empty() and idx(from) < i - a.size() else id
static func find(id: String) -> Dictionary:
	for s in STAGES: if s.id == id: return s
	for t in Saga.tales: for s in Saga.tales[t]: if s.id == id: return s
	return {}
## What is being pursued now: the main story, and the tales of those who ride with you.
static func active() -> Array:
	var o := [stage()]
	for t in Game.tales: o.append(Saga.tales[t][Game.tales[t]])
	return o
static func idx(id: String) -> int:
	for i in STAGES.size():
		if STAGES[i].id == id: return i
	return 0
static func stage() -> Dictionary: return STAGES[idx(Game.stage)]
static func past(id: String) -> bool: return idx(Game.stage) >= idx(id)

static func fill(t: String) -> String:
	var f: bool = Game.me.female
	return t.format({"name":Game.me.name.get_slice(" ",0),"child":"daughter" if f else "son","title":"princess" if f else "prince","sib":"sister" if f else "brother","lord":"lady" if f else "lord"})

## Which story scene, if any, waits in this settlement's keep.
static func scene_at(town: String) -> String:
	for s in active(): if s.get("kind","") == "talk" and s.at == town: return s.id
	match [Game.stage, town]:
		["thornwick","thornwick"]: return "maren1"
		["gear","thornwick"]: return "crows" if Game.flags.has("equipped") else ""
		["crows_done","thornwick"]: return "maren3"
		["gold","goldhaven"]: return "ilario1"
		["reavers_done","goldhaven"]: return "ilario2"
		["wood","eldergrove"]: return "ysolde1"
		["risen_done","eldergrove"]: return "ysolde2"
		["truth","highcrown"]: return "king2"
		["crown","highcrown"]: return "crown"
	return ""


static func cast_name(id: String) -> String: return COMPANIONS[id].name if COMPANIONS.has(id) else CAST[id].name
static func cast_hero(id: String) -> Hero:
	if COMPANIONS.has(id): return TownScreen.companion_hero(id)
	var h := Hero.new(); var c: Dictionary = CAST[id]
	h.name = c.name; h.fac = c.fac; h.kind = c.get("kind","human"); h.head = c.get("head","Knight_Head"); h.hair = c.get("hair",0); h.skin = c.get("skin",0)
	for g in c.gear: h.put({"id":g,"q":3})
	if c.has("crown"): h.special = "king"
	return h
