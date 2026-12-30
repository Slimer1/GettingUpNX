// Everything the game says, and every room it can deal. No code that touches the screen. Spoilers throughout.
export const WEST = 0, COLS = 7, ROWS = 7; // columns run from WEST; the front door has always been in column 3, and saves know it by that
export const EAST = WEST + COLS - 1, HX = COLS * 5.5, BACK = 5.5 - ROWS * 11; // the outside walls, in metres: east and west, and north
export const START = { c: 3, r: 0 }, UP = 20, BLOCK = { c0: 1, c1: 5, r0: 1, r1: 5 }, TOWER = { c: 5, r: UP + 4 }; // Upstairs is a smaller plan over the middle of the big one. Its squares are written with UP added to the row, so 3,24 stands on 3,4. There’s one square of ground floor left all the way round it. The garret stands over TOWER; its stair can only be drawn there
export const FL = 7; // how far up the upper floor is
export const rowOf = r => r % UP, isUp = r => r >= UP, under = (c, r) => c >= BLOCK.c0 && c <= BLOCK.c1 && r >= BLOCK.r0 && r <= BLOCK.r1;

// Each street in the lost village painted its doors one colour. 
export const STREETS = {
  market: { name: 'Market Street', door: 0x3f6f96 }, chapel: { name: 'Chapel Row', door: 0x3d7a55 },
  kiln: { name: 'Kiln Lane', door: 0xb4472f }, walk: { name: 'High Walk', door: 0xe4e4dc },
};
export const NEED = { market: 4, chapel: 2, kiln: 3, walk: 3 }; // posts in each row across the north gap, and rooms that send it down
export const TYPES = { hall: 'Passage', bed: 'Bedroom', food: 'Kitchens', work: 'Workroom', study: 'Study', shop: 'Shop', green: 'Garden', light: 'Outer room', fine: 'Reception', grim: 'Cellar' };

// upper wall, lower wall, [floor kind, floor colour], lamp, accent
const P = {
  oak: [0xc6b594, 0x6b4a35, 'board', 0x8c6b48, 0xffd9a0, 0xa9552f], sage: [0xb4bfa4, 0x5e7260, 'board', 0x93734f, 0xffd9a0, 0xc08a3e], blue: [0xb3c4cc, 0x456579, 'board', 0x8f7250, 0xffdcae, 0xc8a23e],
  rose: [0xd3b3a6, 0x8d4a45, 'board', 0x8d6748, 0xffd6a4, 0x4d7f86], straw: [0xdccb98, 0x8a6a3a, 'board', 0x96754c, 0xffe0a8, 0x3f6f96], slate: [0xa9b3b6, 0x4c5a61, 'tile', 0x7f8b8d, 0xffd9a0, 0xb4472f],
  white: [0xdfe0d6, 0x8c9a94, 'check', 0xb9bfb4, 0xffe8c4, 0x4d7f86], plum: [0x9f7f93, 0x54394e, 'board', 0x6f4e3c, 0xffd09a, 0xc9a24a], moss: [0x8fa07e, 0x46573c, 'board', 0x775a3f, 0xffd9a0, 0xb4472f],
  clay: [0xc98f6e, 0x7a4230, 'tile', 0xa8795c, 0xffd6a0, 0x46675f], green: [0x7d9a83, 0x35503f, 'board', 0x6f4e36, 0xffdca0, 0xc09a4a], ink: [0x8b98b4, 0x31405e, 'tile', 0x737c8c, 0xffd9a0, 0xc8a23e],
  tile: [0xcfd8d2, 0x5d8a86, 'tile', 0xa3aea6, 0xffe4bc, 0xb4472f], brick: [0xb5806a, 0x74463a, 'tile', 0x8d857a, 0xffcf94, 0x3d5a66], barn: [0xb99b73, 0x73553a, 'board', 0x86694a, 0xffd49a, 0x8d3f2e], stone: [0xaeb1a6, 0x73786f, 'tile', 0x8c8f86, 0xffd9a0, 0x7b3a30],
  red: [0xb05a45, 0x5c2f2a, 'board', 0x7d5a3d, 0xffd9a0, 0xc9a24a], garden: [0xa39b87, 0x6d7a5e, 'grass', 0x7f9a62, 0xffe8c4, 0xb4472f], court: [0xb8b3a2, 0x7d8274, 'flag', 0xa5a698, 0xffe8c4, 0xb4472f], dark: [0x6f6a66, 0x3c3a3c, 'tile', 0x5c5a58, 0xffb070, 0x7b3a30],
};
// Doors are written for a room you walk into from the south. After a plus: w window, g glazed wall, x door to the grounds, a an open archway to them;
// a room with any of those can only be drawn where that wall is on the outside of the house.
// Effects: "+thing*n" is lying about in the room; "d:" when drawn; "e:" the first time you walk in; "v:" every time;
// "per:type:thing+n" the first time in, for each room of that type today; "p:" a standing rule, listed in RULES.
export const RULES = {
  again: 'Goes back in the deck once drawn, so you can draw another.', mirror: 'Rooms you’ve already drawn today can be dealt again.', copy: 'The next room you draw goes back in the deck.',
  greenfree: 'Gardens cost no ink today.', studyfree: 'Studies cost no ink today.', nolocks: 'No more locked doors today.', nohall: 'Walking into a passage costs no steps today.', foodup: 'Food is worth 2 more steps today.', oiled: 'Half as many locked doors today.',
  coins2: 'Coins you pick up count double today.', wide: 'You’re always dealt a room with three or more doors.', rare: 'Rarer rooms turn up more often today.', heavy: 'Rooms that cost ink cost 1 more today.', lockup: 'Locked doors are twice as common today.', narrow: 'You’re dealt two rooms, not three, today.',
};
export const SHOPS = {
  general: [['ink', 1, 3], ['key', 1, 4], ['blot', 1, 2], ['matches', 1, 2], ['shears', 1, 4], ['lunchbox', 1, 5], ['string', 1, 3]], food: [['food', 1, 2], ['meal', 1, 5], ['flask', 1, 5]], tools: [['key', 1, 3], ['lantern', 1, 4], ['spade', 1, 4], ['hammer', 1, 5], ['crowbar', 1, 5], ['crank', 1, 4]], ink: [['ink', 1, 2], ['ink', 3, 5], ['sponge', 1, 4], ['tracing', 1, 5]], odd: [['card', 1, 9], ['blot', 2, 3], ['key', 2, 6], ['glass', 1, 5], ['horseshoe', 1, 6], ['picks', 1, 6], ['magnet', 1, 4]], gift: [['fast', 1, 14], ['flask', 1, 5], ['winder', 1, 4], ['shoes', 1, 7]],
};
const LIST = `
#hall
hallway|Hallway|NS|0|1|oak/1|p:again|runner console / landscape portrait|The plain sort. There’s always another.
corridor|Corridor|NS|0|1|sage/5|p:again|runner bench lampstand / map|Long, straight and honest.
turning|Turning|SE|0|1|blue/2|p:again|rug pedestal lowshelf / landscape|Round a corner.
elbow|Elbow|SW|0|1|straw/1|p:again|rug umbrella console / portrait|Round the other one.
crossway|Crossway|SEW|0|1|slate/0|p:again|compass shelf bust bust|Splits left and right.
crossing|Crossing|NSEW|1|1|clay/0||columns rug|A door in every wall.
longgallery|Long Gallery|NS|0|2|red/6|+coin*2|runner bench bench bust / landscape portrait landscape|Forty ancestors, none of them anybody’s.
cloister|Cloister|SEW|0|2|stone/4||columns bench lantern|Cool, and a little echoing.
servants|Servants’ Passage|NS|1|2|white/5|p:nohall|bellboard coats broom|Quick feet, no carpets.
backstairs|Back Stairs|SE|0|1|barn/5||crates lantern|Steep, plain and quick. They go up.
sidestair|Side Stair|NSW|0|1|white/5||bench coats|It keeps to the wall and hopes you won’t mind it.
turnstair|Turning Stair|SE|0|1|oak/1||pedestal bench|Up, round the corner, and up again.
greatstair|Great Stair|SEW|1|2|red/6||bust bust|Wide enough for two people to have an argument on.
vestibule|Vestibule|NSEW|1|2|tile/2|+coin|compass coats umbrella mirror|You wipe your feet out of habit.
arcade|Arcade|NSE|0|2|clay/4||columns bench palm palm|Three arches and a draught.
lowpassage|Low Passage|NS|0|2|dark/4|+coin*2|crates barrels lantern|Mind your head.
portraits|Portrait Hall|NSW|0|2|plum/6||runner bench / portrait portrait portrait portrait|They were all asked to look surprised.
antlers|Antler Hall|SEW|0|2|green/5|+food|rug bench armour / antlers antlers antlers|Somebody liked deer less than they said.
lanterns|Lantern Hall|NSW|1|2|ink/0|p:wide|lantern lantern lantern lantern runner|Enough light to see all your choices.
mirrorhall|Hall of Mirrors|NS|1|3|white/2|+blot|mirror mirror mirror mirror runner|You, a great many times, all slightly late.
colonnade|Colonnade|NSEW|2|3|stone/0|+coin*2,+ink|columns bust bust statue|Built to impress the post.
redcarpet|Red Carpet|NS|1|3|red/6|+coin*4|runner vase vase / portrait portrait|Someone was expected.
#bed
bedroom|Bedroom|SE|0|1|blue/3|e:steps+3|bed dresser rug / landscape|Clean sheets. Nobody will mind.
guestroom|Guest Room|S|0|1|sage/3|e:steps+4|bed wardrobe armchair rug / portrait|Towels folded into a swan.
smallroom|Box Room|S|0|1|straw/1|+key,+coin|trunk suitcases cot|Three trunks and a camp bed.
nurse|Nurse’s Room|S|0|2|white/0|e:steps+3|bed medicine washstand / chart|Everything in its place, including you.
bunkroom|Bunk Room|SW|0|2|barn/5|e:steps+3|bunk bunk trunk rug|Six beds, no two lengths.
keeper|Keeper’s Bedroom|S|0|2|ink/3|+ink,+blot,e:steps+2|keeperbed logdesk wardrobe chair rug|The keeper’s bed, made. A sampler over it.|chapel 5
master|Master Bedroom|SE|2|3|plum/6|e:steps+7|fourposter wardrobe dresser armchair rug / portrait|A bed you need a run-up for.
bridal|Bridal Suite|S|1|3|rose/3|per:bed:steps+1,+coin*2|fourposter vase vase sofa rug|Confetti in the floorboards.
sickroom|Sick Room|S|0|2|white/1|e:steps+10,d:coin-2|bed medicine chair / chart|Rest is compulsory. So is the bill.
attic|Attic Bedroom|SE|0|2|barn/5|e:steps+3,+coin|cot trunk rockinghorse lantern|You can hear the roof thinking.
boudoir|Boudoir|S|1|2|rose/6|+coin*3,e:steps+2|dresser sofa mirror screen rug / portrait|French for a sulk.
napping|Napping Room|NS|0|2|moss/3|e:steps+4|sofa armchair armchair rug fireplace|The clock’s been asked to keep it down.
nursery|Nursery|SEW|0|1|tile/3|+winder|rhyme toytable rockinghorse blocks rug|Small chairs. A rhyme painted on the wall.|market 5
#food
kitchen|Kitchen|SEW|0|1|tile/0|+ink,+food|stove counter kitchentable|The range is still warm.|market 4
pantry|Pantry|S|0|1|white/5|+food,+coin|tins tins sacks barrels|Jam, mostly.
larder|Larder|S|0|2|white/4|+meal|tins hams cheese|Cold shelf, warm welcome.
bakery|Bakery|SW|0|2|straw/4|+food|oven kitchentable sacks|Up since four.
dining|Dining Room|NSE|1|2|red/6|+meal|longtable sideboard fireplace / portrait landscape|Laid for twelve, all the same handwriting on the cards.
breakfast|Breakfast Room|SE+wn|0|2|straw/3|+food|roundtable sideboard palm / landscape|Morning, whatever time it is.
dairy|Dairy|SE|0|2|tile/4|+food,+coin|cheese churn counter|Butter pats with a sheep on them.|walk 5
winecellar|Wine Cellar|S|0|2|brick/4|+coin*3,v:steps-1|winerack winerack barrels|Worth the stairs down, if there were stairs.
stillroom|Still Room|SW|1|2|moss/5|p:foodup|labbench tins herbs|Cordials, syrups and a cure for hiccups.
smokehouse|Smokehouse|S|0|2|brick/4|+meal,d:steps-3|hams stove barrels|You’ll smell of it till Sunday.
tearoom|Tea Room|SEW|1|2|sage/3|shop:food|teatables counter1 cakes / landscape|Scones extra.
sweets|Sweet Shop|S|0|3|rose/1|shop:food|sweetjars counter1 / poster|A quarter of anything.
banquet|Banqueting Hall|NSEW|3|4|red/6|+meal,+coin*2|longtable armour armour sideboard fireplace|Somebody’s carved the seating plan into the table.
herbroom|Herb Room|SE|0|1|moss/5|+food,+blot|herbs plantbench tins|Hung up by the ankles, all of them.
#work
workshop|Workshop|SW|0|1|barn/5|+key,+hammer|workbench sawhorse crates|A place for everything, and most of it on the floor.|market 3
laundry|Laundry|NS|0|1|tile/5|+blot|washlines ironing basket|Someone else’s washing.|market 6
sewing|Sewing Room|SE|0|1|rose/3|+coin*2|sewing dummy bolts / sampler0|Half a wedding dress. The other half’s on the chair.
loom|Weaving Room|SW|0|2|straw/5|+blot,+coin|loom spinning bolts|Forty threads to the inch.
smithy|Smithy|S|0|2|brick/4|+crowbar,+key,d:steps-2|forge anvil pegboard|Everything in here started out as something else.
coachhouse|Coach House|SE|0|2|barn/5|+key,+crank|cart saddles lantern hay|A cart, and whatever’s been left under the seat.|market 1
woolloft|Wool Loft|SEN|1|2|barn/5|+key,+coin|fleeces hay scales|Fleeces stacked to the beams.|kiln 1
kilnroom|Kiln Room|SW|0|2|brick/4|+ink,+coin*2|kiln pots crates|Still ticking as it cools.|kiln 4
potting|Potting Shed|SE|0|1|barn/5|+spade|plantbench pots tools|Compost, string, and nobody watching the borders.
carpenter|Carpenter’s Shop|SEW|1|2|oak/5|+key,p:wide|workbench sawhorse planks|He measured twice. You can tell.
printing|Print Room|SE|1|3|slate/5|+ink*2,+blot|press typecase poster0 / poster poster|Set solid, in ten point, backwards.
boiler|Boiler Room|S|1|3|brick/4|+matches,p:nohall,d:steps-3|boiler coal pipes|It heats every passage in the house.
cobbler|Cobbler’s|S|0|2|oak/5|e:steps+7|shoes workbench stool / poster|New heels while you wait.
oil|Oil Store|S|0|1|clay/4|p:oiled|oildrums tins lamps|Enough to do every hinge and keyhole in the house. So somebody has.|kiln 2
darkroom|Darkroom|S|0|2|dark/0|+blot|glowwall photobench|A red lamp, with a switch.|kiln 5
#study
study|Study|SE|1|1|green/6|+ink|cabinet carddesk shelf rug / landscape|A cabinet with four letter wheels.|chapel 4
library|Library|SW|1|1|green/0|+ink|shelfwide shelfwide shelf noticebook armchair rug|Bound gazetteers, shelved by year.|chapel 3
inkstore|Ink Store|S|0|1|ink/5|+ink*3|inkshelf inkshelf table|Three bottles, stoppered.|kiln 3
maproom|Map Room|NSE|1|1|blue/0|+ink|charttable plandrawers globe / map map|Every map of Carrow ever printed.|walk 2
model|Model Room|SE|1|2|sage/5|+key|model shelf globe|The valley at one to two hundred.|walk 7
clock|Clock Room|NS|0|1|clay/5||clockcase clockwall runner|A long-case clock, stopped.|walk 3
post|Post Room|NS|0|1|oak/5||postdesk pigeonholes bench|Outgoing mail leaves at dusk.|market 2
telegraph|Telegraph Office|SE|0|1|oak/5|term,+coin|terminal desk switchboard / map|A computer, already on.
laboratory|Laboratory|SW|1|2|white/4|term,+card|terminal labbench labbench skeleton / chart|Results so far: inconclusive, purple.
records|Records Office|S|1|2|slate/5|term,+card|terminal filing filing desk|Filed under F, for filed.
exchange|Telephone Exchange|NS|1|3|blue/5|term,+key|switchboard switchboard terminal stool|“Trying to connect you.”
drafting|Drawing Office|NSW|1|2|white/5|+ink*2,p:studyfree|tracingdesk drafting plandrawers / map chart|Eight stools. Eight sets of initials.
schoolroom|Schoolroom|SEW|0|1|sage/5|+blot,+glass|schooldesks slateboard globe|Long division, abandoned.
observatory|Observatory|S+gn|2|3|ink/0|+card,p:rare|bigscope orrery stackedbooks|The roof opens, on the nights it’s in the mood.
orrery|Orrery Room|SW|1|3|plum/2|p:rare|orrery armchair shelf|Nine planets, and one she added.
archive|Archive|S|0|2|stone/5|+card,+coin|filing filing ladder boxes|Somebody has filed themselves in here before.
readingroom|Reading Room|NSE|1|2|green/3|+ink,e:steps+2|towerbook armchair armchair shelf shelf rug|Whisper.
writing|Writing Room|SE|0|1|blue/3|+blot,+ink|desk desk stackedbooks / portrait|Dear nobody in particular.
museum|Museum|SEW|1|3|stone/6|+coin*3,+card|vitrine vitrine bust armour / map|Please touch.
copying|Copying Room|NS|1|2|white/5|p:copy|press drafting stackedbooks|In triplicate, in triplicate.
mirror|Mirror Room|SW|2|3|plum/2|p:mirror|mirrorwall mirrorwall mirror rug|Two of everything, given time.
surveyor|Surveyor’s Office|SE|1|2|blue/5|+ink,+key|eighthats desk plandrawers / map|Eight pegs. Eight hats.
bank|Counting House|S|1|2|green/5|+coin*5|safe countdesk scales|All accounted for, twice.
vault|Vault|S|3|4|slate/4|+coin*9,+card|safe safe safe goldbars|You could hear a pin drop. You could buy the pin.
#shop
commissary|General Store|SE|0|1|barn/5|shop:general|counter1 tins sacks crates / poster|Everything twice, and string.
ironmonger|Ironmonger|S|0|1|slate/5|shop:tools|counter1 toolrack pegboard paintpots|If it’s iron, he’s got it. If it isn’t, he’ll say so.
stationer|Stationer|SW|0|2|ink/5|shop:ink|counter1 inkshelf stackedbooks|Nibs by the gross.
pawnbroker|Pawnbroker|S|0|2|plum/5|shop:odd|counter1 vitrine clock1 trunk / portrait|No questions, one eyebrow.
draper|Draper|SE|0|2|rose/3|shop:general,+blot|counter1 bolts dummy hats|Cut on the bias, sold on credit.
antiques|Antique Shop|S|1|3|oak/3|shop:gift|counter1 armour vase clock1 gramophone / portrait|All of it older than the house. The house is a day old.
barber|Barber|S|0|2|white/2|e:steps+3,d:coin-1|barberchair mirror mirror bottles / poster|Something for the walk?
kiosk|Kiosk|NS|0|2|straw/1|shop:food,+coin|counter1 poster0 bench|Papers, boiled sweets, opinions.
#green
courtyard|Courtyard|NSEW|1|1|court|+coin,open|fountainless bench bench gardenpots|Open to the sky, with the whole house looking down on it.
herbgarden|Herb Garden|SE|1|1|garden|+food,open|beds beds bench|Thyme, mostly. You’ve plenty of that.
rosegarden|Rose Garden|NSW|1|2|garden|+ink,per:green:ink+1,open|roses roses arch bench|Named after aunts.
orchardcourt|Walled Orchard|SEW|1|2|garden|+food,open|trees bench basket|Windfalls. Help yourself.
topiary|Topiary Court|NS|1|2|garden|+key,open|topiary topiary bench|A peacock, a teapot, something that gave up.
beeyard|Bee Yard|SE|0|2|garden|+food,open|hives hives|They know you’re here.
sculpture|Sculpture Court|SEW|1|2|court|+coin*2,open|statuebook statue statue bench|One of them has been looking at you.
vegetable|Kitchen Garden|SW|0|1|garden|+food,+shears,open|beds beds scarecrow tools|Rows as straight as handwriting.
cloistergarth|Cloister Garth|NSEW|2|3|court|p:greenfree,open|tree4 bench bench gardenpots|One tree. Very quiet about it.
aviary|Aviary|SE|1|2|garden|+coin,open|birdcages dovebook bench|Doves, and a book about doves.
wintergarden|Winter Garden|NSE|1|2|tile/0|+ink,+food|palm palm palm plantbench ironbench|Warm enough to take your coat off.
fernery|Fernery|SW|0|1|moss/4|+ink|ferns ferns plantbench|Older than flowers, and they’ll tell you so.
sundial|Sundial Court|SEW|1|2|court|e:steps+3,open|sundialmid bench gardenpots|It’s always the same time in here. It’s nice.
swing|Swing Garden|S|0|2|garden|e:steps+4,open|swing bench|Go on, then.
croquet|Croquet Lawn|SEW|0|1|garden|+coin,open|croquet croquetstand bench|Somebody’s ball is in the hedge. It’s always somebody’s.
henyard|Hen Yard|SE|0|1|garden|+food,open|hens henhouse bench|Hens, and their opinions.
archery|Archery Lawn|NS|0|1|garden|+coin,open|targets targets bench|Two targets. Only one of them has ever been hit.
pumpkins|Pumpkin Patch|SW|0|1|garden|+food,open|pumpkins pumpkins scarecrow|One of these is going to win something.
rockery|Rock Garden|SEW|0|1|garden|+key,open|rocks rocks bench|Every flower in it is smaller than your thumbnail.
bonfire|Bonfire Yard|SEW|0|1|court|+blot,open|bonfire stumps logs|Built in the autumn and never lit. Nobody can bear to.
#light
conservatory|Conservatory|SW+gn|1|1|tile/0|+ink|ferns palm plantbench ironbench|Glass, ferns, and a view of the grounds.|walk 4
lookout|Lookout|S+gn|0|2|blue/5|+key,+coin|scope table chair|A telescope on the valley.|walk 6
bayroom|Bay Room|SE+wn|0|1|sage/3|e:steps+2,+coin|sofa armchair rug / landscape|A window seat with someone’s place still marked.
sunroom|Sun Room|SW+gn|0|1|straw/0|e:steps+3|ironbench palm palm rug|You only meant to sit for a minute.
gardenroom|Garden Room|SE+gn|0|1|sage/5|+coin|gardenpots boots ironbench|There was a door here once. Somebody preferred the view.
bootroom|Boot Room|SW+xn|0|1|slate/5|+spade|boots coats bench|A row of boots, and the way out.
veranda|Veranda|SEW+gn|1|1|tile/5|+food|ironbench rocking rocking gardenpots|Two rocking chairs, one still going.
terrace|Terrace|S+an|0|2|court|+coin*2,open|teatables gardenpots gardenpots|Steps down to the grass.
porch|Side Porch|NS+ae|0|1|white/5||coats bench umbrella|In one side and out the other.
stable|Stable|S+an|0|2|barn/5|+key,+food|stalls hay saddles|The horse has views on you.
studio|Painting Studio|S+gn|1|2|white/0|+ink*2|easel easel paintpots statue|North light. It’s always north here.
morning|Morning Room|SE+wn|0|1|straw/3|e:steps+2,+ink|desk sofa rug palm / landscape|Letters answered before ten.
corner|Corner Room|S+wn+we|0|1|blue/1|+coin*2|armchair globe rug lowshelf|Two windows, two weathers.
turret|Turret Room|S+gn+ge|1|3|ink/2|+card,e:steps+3|armchair bigscope rug|You could hold out in here for weeks.
musicterrace|Bandstand|S+an|1|3|court|e:steps+3,+coin*2,open|bandstand ironbench ironbench|The band’s on a break. It has been for some time.
gatehouse|Gatehouse|S+xn|0|2|stone/4|+key*2|keyrack desk lantern|Keys to gates nobody’s built.
solarium|Solarium|S+gn+ge|1|2|white/0|e:steps+9|ironbench palm palm palm|Everything in it has turned to face the glass. So have you.
potager|Glasshouse|SW+gn+gw|1|2|tile/0|+food,+ink|plantbench plantbench ferns|Tomatoes in February.
#fine
parlour|Parlour|SEW|0|1|rose/3|+coin*2|sofa armchair rug / portrait|The good chairs.
drawingroom|Drawing Room|NSE|1|1|sage/6|+ink,+coin|sofa sofa piano rug / landscape portrait|Where people withdraw to.
gallery|Gallery|NS|0|1|red/0||hills bench2 runner|Four hills, four frames.|walk 1
ballroom|Ballroom|NSEW|2|3|straw/6|per:fine:steps+1,+coin*2|grand columns vase vase mirror|Sprung floor. Spring back.
billiard|Billiard Room|SE|0|2|green/5|+coin*3|billiard cues armchair / antlers|Someone’s left you a nice angle on the red.
chapel|Chapel|NS|1|2|stone/0|+ink*2|pews altar candles9|Nine candles and a list of who sat where.|chapel 1
bells|Bell Room|S|0|2|barn/5|+key|bells bench crates|Three bells on one beam.|chapel 2
music|Music Room|SE|0|1|blue/6|+coin*2|grand harp gramophone rug / portrait|Played daily, by whom isn’t clear.
theatre|Little Theatre|SW|1|3|red/6|+coin*4|stage chairs|Tonight: you.
chessroom|Chess Room|SEW|0|2|white/2|+key|chess2 armchair shelf|White to move. It’s been white to move for years.
cardroom|Card Room|SW|0|2|green/6|+card|cardtable sideboard armchair / portrait|A hand face down, and a card that isn’t from this deck.
tapestry|Tapestry Room|NSE|0|2|clay/0|+blot|sofa rug bust / tapestry tapestry|Six feet of unicorn.
trophy|Trophy Room|S|1|2|oak/5|+coin*4|vitrine cups armour / antlers|Second place, mostly.
harlequin|Costume Room|SE|0|2|rose/1|+coin,+blot|dummy dummy hats trunk mirror|You could be anyone.
throne|Throne Room|S|3|4|red/6|per:fine:coin+2,+card|throne columns runner armour armour|It’s only a chair. Sit up straight.
gym|Gymnasium|SEW|0|2|barn/5|e:steps+5,d:food+0|weights punchbag hoops|Ten more. And ten more.
toyroom|Toy Room|SE|0|1|straw/3|+coin*2|toybox rockinghorse blocks dollhouse rug|The doll’s house has the wrong number of rooms.
#grim
cellar|Cellar|SE|0|1|brick/4|+coin*3,p:heavy|barrels coal crates lantern|Down, somehow, without any stairs.
crypt|Crypt|S|0|2|stone/4|+card,d:steps-5|coffin candles statue|Quiet neighbours.
dungeon|Lock-up|S|0|2|dark/4|+key*3,p:lockup|cage bench|Someone has been in here counting days.
lumber|Lumber Room|SW|0|1|barn/5|+coin,+key,p:narrow|boxes suitcases planks ladder|You can hardly get the door open.
damp|Cobweb Room|SEW|0|1|dark/3|+ink,v:steps-1|cobwebs trunk sheeted|They’ve been at it for years.
furnace|Furnace|S|0|2|brick/4|+coin*5,d:ink-1|boiler coal pipes|It’ll burn anything. Mind your papers.
dead|Dead End|S|0|1|stone/4|+coin|crates|Well, it says so on the door.
bailiff|Bailiff’s Office|SW|0|2|slate/5|+ink*2,d:coin-4|desk filing safe|He’s kept a chair for you.
`;
// what may stand on the plot in the grounds, one a day, once you can get in
const LODGE = `
#light
lodgekeeper|Keeper’s Lodge|S|0|1|oak/5|e:steps+8|bed stove armchair table|Her other kettle.
lodgeforge|Outlying Forge|S|0|1|brick/4|+key*3,+hammer|forge anvil toolrack|Three keys, still warm, and a hammer that’s warmer.
lodgetrade|Pedlar’s Caravan|S|0|1|plum/3|+coin*4,shop:odd|counter1 bolts lamps trunk|He’s been everywhere. He says it’s much the same.
lodgeshrine|Shrine|S|0|1|stone/0|p:rare,+ink|altar candles statue|Leave something, or don’t.
lodgeshed|Tool Shed|S|0|1|barn/5|+spade,+blot,+key|tools workbench hay|Whatever you need, it’s behind something else.
lodgeink|Ink Works|S|0|1|ink/5|+ink*4|inkshelf press barrels|Oak gall and iron, stirred since Monday.
lodgelab|Field Station|S|0|1|white/5|term,+card|terminal labbench desk|An outpost of an office of a department.
lodgetomb|Cairn House|S|0|1|dark/4|p:nolocks,+coin*2|coffin candles bench|Eight small cairns, one for each. One has been kicked over and put back.
`;
// What's behind the rooms that go on further than they should. Find the way in and that room has the extra space every time it's drawn, for good.
const ANNEX = `
#food
xkitchen|The Scullery|S|0|1|tile/5|+food,+ink|platerack counter tins kitchentable washstand|Cool, and stocked by somebody.
xwinecellar|The Long Cellar|S|0|1|brick/4|+coin*5|winerack winerack winerack barrels barrels|The good bottles were at the far end.
#bed
xbunkroom|The Far Dormitory|S|0|1|barn/5|+meal|bunk bunk bunk trunk rug|Six more beds, and supper kept warm.
#study
xstudy|The Private Office|S|0|1|green/6|+ink*3|desk safe filing filing stackedbooks lampstand rug / portrait|Everything he didn’t file.
xlibrary|The Closed Stacks|S|0|1|green/0|+ink*2,+blot|shelfwide shelfwide shelf shelf ladder stackbook|Everything the catalogue says was lost.
#fine
xparlour|The Snug|S|0|1|plum/6|+meal,+coin*2|armchair armchair sofa lowshelf rug / landscape|Smaller chairs, and better.
xdrawingroom|The Winter Room|S|0|1|slate/6|+meal,+ink|sofa grand harp armchair rug / landscape|Kept warm for somebody.
xtoyroom|Inside the Doll’s House|S|0|1|rose/3|+coin*4,+key|dollhouse toytable rockinghorse blocks toybox rug|There’s a doll’s house in here, too.
xmuseum|The Closed Wing|S|0|1|stone/6|+coin*3,+key|vitrine vitrine statue armour bust columns / tapestry map|The exhibits they didn’t want explained.
xtheatre|Backstage|S|0|1|dark/6|+key*2,+coin*2|dummy dummy hats mirror trunk screen crates|All the scenery for a play about this house.
#hall
xportraits|The Unhung Gallery|S|0|1|plum/6|+coin*4,+blot|bust bust pedestal bench runner / portrait portrait portrait portrait|The ones who didn’t look surprised enough.
#light
xwintergarden|The Hothouse|S|0|1|tile/0|+food,+ink|palm palm palm palm ferns ferns plantbench|Warm as breath, and still growing.
`;
// how you get in: which wall, what's in front of it, and the thing you need, if you need one
const WAYS = { kitchen: [0, 'brick', 'hammer'], museum: [0, 'brick', 'hammer'], bunkroom: [0, 'boards', 'crowbar'], wintergarden: [3, 'vines', 'shears'], theatre: [0, 'cloth', 'crank'], drawingroom: [3, 'cold', 'matches'], toyroom: [0, 'doll', 'winder'], study: [3, 'worn', 'glass'],
  library: [0, 'case'], winecellar: [0, 'tun'], parlour: [0, 'fire'], portraits: [1, 'toll', null, 6] };
// Things there's only one of. You can carry one of each, till the end of the day. [name, with its article, what it does]
export const ITEMS = {
  hammer: ['Sledgehammer', 'a sledgehammer', 'Goes through a bad bit of brickwork.'], spade: ['Shovel', 'a shovel', 'Digs up the soft ground outside.'], crowbar: ['Crowbar', 'a crowbar', 'Has nails out of old boards.'], shears: ['Garden shears', 'garden shears', 'Cuts through anything that’s been let grow.'],
  crank: ['Crank handle', 'a crank handle', 'Fits a winch that’s lost its own.'], winder: ['Winding key', 'a winding key', 'For clockwork, and rather large clockwork.'], matches: ['Box of matches', 'a box of matches', 'Lights a fire that’s gone cold.'], glass: ['Magnifying glass', 'a magnifying glass', 'Shows you what’s too small to see, including 1 more coin whenever you pick some up.'],
  shoes: ['Walking boots', 'walking boots', 'Every fifth doorway costs no step.'], horseshoe: ['Horseshoe', 'a horseshoe', 'Rooms you draw are likelier to have something extra in them.'], lunchbox: ['Lunch tin', 'a lunch tin', 'Food is worth 2 more steps.'], tag: ['Price tag', 'a price tag', 'You fill it in yourself: things in shops cost 1 less.'],
  flask: ['Flask of tea', 'a flask of tea', 'When your last step goes, it’s good for 8 more. Once.'], string: ['Ball of string', 'a ball of string', 'Use it to follow it straight back to the Entrance Hall. Once.'], lantern: ['Lantern', 'a lantern', 'Passages and cellars you draw always have something in them.'], gloves: ['Gardening gloves', 'gardening gloves', '1 ink for each garden or outer room you draw.'],
  stamp: ['Rubber stamp', 'a rubber stamp', '2 coins for each room you draw with only one door.'], sponge: ['Sponge', 'a sponge', 'Every other time you blot out rooms, it costs nothing.'], magnet: ['Magnet', 'a magnet', 'Coins in a room come to you as you walk in.'], tracing: ['Tracing paper', 'tracing paper', 'One more room to choose from behind the next five doors.'],
  tape: ['Tape measure', 'a tape measure', '2 steps the first time you reach each new row.'], picks: ['Lock picks', 'lock picks', 'Every other locked door opens without a key.'], nib: ['Gold nib', 'a gold nib', 'Rooms that cost ink cost 1 less.'],
};
const PARSE = (src, lodge) => { let type, out = []; for (const line of src.trim().split('\n')) { if (line[0] === '#') { type = line.slice(1); continue; }
  const [id, name, doors, ink, rar, pal, fx, stuff, blurb, home] = line.split('|'), [d, ...ext] = doors.split('+'), [pn, pat] = pal.split('/'), D = 'NESW', p = P[pn], f = fx ? fx.split(',') : [];
  const r = { id, name, type, doors: [...d].map(x => D.indexOf(x)), out: ext.map(x => ({ k: { w: 'window', g: 'glass', x: 'exit', a: 'arch' }[x[0]], d: 'nesw'.indexOf(x[1]) })), ink: +ink, rar: +rar, wall: p[0], dado: p[1], floor: [p[2], p[3]], lamp: p[4], acc: p[5], pat: +(pat || 0),
    items: [], fx: [], flags: [], stuff: stuff.split('/')[0].trim().split(/\s+/), art: (stuff.split('/')[1] || '').trim().split(/\s+/).filter(Boolean), blurb, lodge };
  for (const x of f) { let m; if (x === 'open') r.open = 1; else if (x === 'term') r.term = 1; else if (x.startsWith('shop:')) r.shop = x.slice(5); else if (x.startsWith('p:')) r.flags.push(x.slice(2));
    else if ((m = /^\+(\w+)(?:\*(\d+))?$/.exec(x))) { const n = +(m[2] || 1); if (m[1] === 'coin') r.items.push({ t: 'coin', n }); else for (let i = 0; i < n; i++) r.items.push({ t: m[1], n: 1 }); }
    else if ((m = /^([dev]):(\w+)([+-]\d+)$/.exec(x))) { if (+m[3]) r.fx.push({ on: m[1], t: m[2], n: +m[3] }); } else if ((m = /^per:(\w+):(\w+)([+-]\d+)$/.exec(x))) r.fx.push({ on: 'e', per: m[1], t: m[2], n: +m[3] }); else throw Error('effect ' + x + ' in ' + id); }
  if (home) { const [s, n] = home.split(' '); r.street = s; r.no = +n; } out.push(r); } return out; };
const special = (id, name, doors, pal, blurb, extra) => { const p = P[pal]; return { id, name, type: 'fine', doors, out: [], ink: 0, rar: 0, wall: p[0], dado: p[1], floor: [p[2], p[3]], lamp: p[4], acc: p[5], pat: 0, items: [], fx: [], flags: [], stuff: [], art: [], blurb, ...extra }; };
// Cut from the deck, but still built if an older save has one on its plan.
export const RETIRED = new Set('arcade lowpassage colonnade redcarpet smallroom sickroom napping larder smokehouse herbroom cobbler carpenter writing archive records draper kiosk gym trophy harlequin lumber bailiff'.split(' '));
const EVERY = PARSE(LIST);
// What's lying about in a room is luck, except where the room is about the thing. A room that used to be sure of something is likelier to have something.
const SURE = new Set('inkstore vault bank gatehouse dungeon pantry bakery orchardcourt lodgeink lodgetrade'.split(' '));
export const LOOT = { any: { coin: 30, ink: 17, key: 15, blot: 9, food: 3, thing: 24 }, food: { food: 26, coin: 18, ink: 8, key: 8, blot: 4, thing: 18 }, work: { thing: 48, key: 16, coin: 14, ink: 8, blot: 8 }, study: { ink: 34, blot: 16, coin: 14, key: 12, thing: 20 }, fine: { coin: 44, ink: 14, key: 12, blot: 6, thing: 20 } };
export const TOOLS = ['hammer', 'spade', 'crowbar', 'shears', 'crank', 'winder', 'matches', 'glass'];
for (const r of EVERY) { r.sure = SURE.has(r.id); if (r.sure) continue; const n = r.items.filter(i => i.t !== 'card').length; r.items = r.items.filter(i => i.t === 'card'); r.loot = n ? Math.min(.9, .3 + .16 * n) : .14; }
// Rooms with a staircase, which stand under the upper floor and come up into a landing on it; and which floor some of the others keep to
export const STAIRS = { backstairs: [0, 1, 2], sidestair: [0, 2, 3], turnstair: [1, 2, 3], greatstair: [0, 1, 2, 3] }; // the landing's doors
const LOW = new Set('winecellar boiler smithy coachhouse kilnroom'.split(' '));
for (const r of EVERY) { r.well = STAIRS[r.id] ? r.id : undefined; r.low = !!(r.well || r.open || r.out.some(o => /exit|arch/.test(o.k)) || /shop|grim/.test(r.type) || LOW.has(r.id)); r.high = r.id === 'attic'; if (r.well) r.tall = 6.78; }
// no two gardens are laid out alike: what's underfoot, and what the walls round it are made of
const GROUND = { courtyard: ['flag', 0xa5a798, 0xb8b38a], herbgarden: ['brick', 0xb06a4c, 0xa8705a], rosegarden: ['gravel', 0xd8c79a, 0xc99a86], orchardcourt: ['grass', 0x7f9a52, 0xa8705a], topiary: ['check', 0xd9d4c2, 0x8fa07c], beeyard: ['grass', 0x93a85c, 0xcdbb8c], sculpture: ['marble', 0xdedbd0, 0xc4c8c4], vegetable: ['dirt', 0x8d6a48, 0xb58a5e], cloistergarth: ['flag', 0xb4ae98, 0xc9c2a8], aviary: ['gravel', 0xcfc4a4, 0x7f9c94], sundial: ['gravel', 0xdccfa8, 0xd0b27a], swing: ['grass', 0x7fae5a, 0xd9cfae], croquet: ['mown', 0x7fb055, 0xe2d8b8], henyard: ['dirt', 0xb39a68, 0x9a6a50], archery: ['mown', 0x8aa858, 0x8a8f80], pumpkins: ['dirt', 0x7d5c40, 0xa5734e], rockery: ['gravel', 0xc3c2b4, 0x94988c], bonfire: ['dirt', 0x9a8c70, 0x868377], terrace: ['brick', 0xc08a62, 0xe0d3ac], musicterrace: ['check', 0xe4dcc4, 0xc7a58c] };
for (const r of EVERY) if (GROUND[r.id]) { const [k, f, w] = GROUND[r.id]; r.floor = [k, f]; r.wall = w; }
for (const r of EVERY) r.leads = r.out.some(o => /exit|arch/.test(o.k)); // the few that let you out
for (const r of EVERY) r.nook = /^(corner|solarium|turret)$/.test(r.id); // rooms for the corners of the house, with a door through into the turret there
export const cornerOf = (c, r) => [[WEST, 0], [EAST, 0], [EAST, ROWS - 1], [WEST, ROWS - 1]].findIndex(p => p[0] === c && p[1] === r); // which turret stands on this square, if any
export const DECK = EVERY.filter(r => !RETIRED.has(r.id)), LODGES = PARSE(LODGE, true);
export const ROOMS = Object.fromEntries([...EVERY, ...LODGES, ...PARSE(ANNEX),
  special('hall', 'Entrance Hall', [0, 1, 3], 'straw', 'Where you come in.', { out: [{ k: 'exit', d: 2 }], tall: 5.8, pat: 6, wall: 0xd9cba6, dado: 0x5b3b2a, floor: ['marble', 0xd8d5c8] }),
  special('stair', 'Winding Stair', [2], 'stone', 'It goes up. And up.', { pat: 4, tall: 4.6 }),
  ...Object.entries(STAIRS).map(([id, doors]) => { const r = EVERY.find(x => x.id === id); return { ...r, id: 'up_' + id, name: 'Landing', blurb: 'The upper floor.', doors, ink: 0, rar: 0, items: [], loot: 0, flags: [], fx: [], stuff: id === 'greatstair' ? ['vase', 'vase'] : ['pedestal'], art: ['landscape'], landing: id, well: undefined, tall: undefined, low: false }; }),
].map(r => [r.id, r]));
for (const id in WAYS) { const [grow, way, need, toll] = WAYS[id]; Object.assign(ROOMS[id], { grow, annex: 'x' + id, way, need, toll }); ROOMS['x' + id].way = way; }
export const ANNEXED = Object.keys(WAYS);
export const NAMED = DECK.filter(r => r.street).map(r => r.id);
export const THING = { ink: ['ink', 'inks'], key: ['key', 'keys'], coin: ['coin', 'coins'], blot: ['blotter', 'blotters'], food: ['bite to eat', 'bites to eat'], meal: ['good meal', 'good meals'], card: ['punch card', 'punch cards'],  fast: ['phial of fast ink', 'phials of fast ink'], steps: ['step', 'steps'] };
export const amt = (t, n) => ITEMS[t] ? ITEMS[t][1] : t === 'ink' ? `${n} ink` : `${n} ${THING[t][n === 1 ? 0 : 1]}`;
export function effectText(r) { // written from the same data the rules use, so a card can't lie
  const o = [], c = {}; for (const i of r.items) c[i.t] = (c[i.t] || 0) + i.n; const has = Object.entries(c).map(([t, n]) => amt(t, n)); if (r.sure && has.length) o.push(`Holds ${has.join(', ')}.`);
  for (const f of r.fx) { const g = `${f.n > 0 ? 'gain' : 'lose'} ${amt(f.t, Math.abs(f.n))}`; o.push(f.per ? `First visit: ${g} for each ${TYPES[f.per].toLowerCase()} room today.` : f.on === 'd' ? `When drawn, ${g}.` : f.on === 'e' ? `First visit: ${g}.` : `Every visit: ${g}.`); }
  for (const p of r.flags) o.push(RULES[p]); if (r.shop) o.push('Something for sale.'); if (r.term) o.push('Has a terminal.'); if (r.out.some(x => /exit|arch/.test(x.k))) o.push('Opens on the grounds.'); if (r.nook) o.push('A door into the turret.'); if (r.id === 'stair') o.push('Leads to the garret.'); if (r.well) o.push('Goes up to the second floor.'); return o.join(' '); }

// Permanent improvements, bought at a terminal with punch cards. [id, name, what it does, cost per level]
export const UPGRADES = [
  ['boots', 'Better boots', '6 more steps every day', [1, 2, 3]], ['well', 'Deeper inkwell', '1 more ink every day', [2, 3]], ['ring', 'Key ring', '1 more key every day', [2, 3]], ['purse', 'Petty cash', '3 more coins every day', [1, 2]],
  ['pad', 'Blotting pad', '1 more blotter every day', [1, 2]], ['beds', 'Better mattresses', 'Bedrooms with rest in them give 3 more steps', [2]], ['lunch', 'Packed lunch', 'Food is worth 1 more step', [1, 2]], ['locks', 'Oiled locks', 'Half as many locked doors', [3]],
  ['sheet', 'A fourth sheet', 'Four rooms to choose from behind every door', [5]], ['box', 'Strongbox', 'Keep up to 6 coins overnight', [2]], ['phial', 'Phial of fast ink', 'One room that never washes out', [2, 3, 4, 5, 6]],
];
export const TRIGGERS = [['bed', 'you draw a bedroom'], ['hall', 'you draw a passage'], ['green', 'you draw a garden'], ['light', 'you draw an outer room'], ['food', 'you draw a kitchen'], ['work', 'you draw a workroom'], ['study', 'you draw a study'], ['unlock', 'you unlock a door'], ['coin', 'you pick up coins'], ['out', 'you go outside'], ['fine', 'you draw a reception room']];
export const RESULTS = [['ink', 1], ['key', 1], ['coin', 2], ['steps', 4], ['blot', 1]];

// The register, in order. The first line has been scratched out.
export const SURVEYORS = [
  { id: 'marl', name: 'Marl', year: 1898 },
  { id: 'abney', name: 'Ruth Abney', year: 1904, back: 'I taught the bells to the children. They knew them already.' },
  { id: 'pugh', name: 'Dilys Pugh', year: 1909, back: 'The clock was my own mother’s. I had not told anybody that.' },
  { id: 'kadar', name: 'Imre Kadar', year: 1913, back: 'Four hills, and all four families at the same table.' },
  { id: 'lindqvist', name: 'Astrid Lindqvist', year: 1919, back: 'The doves know the plan of the house. They always go home to the right hole.' },
  { id: 'sayre', name: 'Colm Sayre', year: 1922, back: 'I wrote home to say I would not be filing. Then I wrote to her to ask what I could do instead.' },
  { id: 'okafor', name: 'Joseph Okafor', year: 1926, back: 'Buried where the plan has no room of its own. Whatever you draw there will do.' },
  { id: 'vell', name: 'Tomas Vell', year: 1930, back: 'Two rooms, one wall, one door. I put them back the way they stood and I heard them say good evening.' },
];
export const TALLIES = SURVEYORS.slice(1).map(s => s.id);
export const GROUNDS = { chimneys: 6, stones: 7, yews: 8, benches: 5 }; // the grounds are built from these, and the lodge gate asks for them
export const SOL = {
  bells: ['great', 'little', 'middle', 'great'], clock: { h: 4, m: 10 }, cabinet: 'WREN',
  buried: { c: 1, r: 6 }, neighbours: ['kitchen', 'nursery'], first: 'MARL', dove: { c: TOWER.c, r: TOWER.r - UP }, gate: [6, 7, 8, 5],
};
// The house in one line, on a sheet of pins seven across and six up. Four drawings of it are about the place, a part of it on each.
export const PINS = [7, 6], FIGURE = {
  ground: [[0, 0, 2, 0], [2, 0, 4, 0], [4, 0, 6, 0], [2, 0, 4, 2], [4, 0, 2, 2]], walls: [[0, 0, 0, 2], [2, 0, 2, 2], [4, 0, 4, 2], [6, 0, 6, 2], [0, 2, 2, 2], [4, 2, 6, 2]],
  roofs: [[0, 2, 1, 3], [1, 3, 2, 2], [4, 2, 5, 3], [5, 3, 6, 2]], upper: [[2, 2, 4, 2], [2, 2, 2, 4], [4, 2, 4, 4], [2, 4, 3, 5], [3, 5, 4, 4]] };
export const SKETCHES = { maproom: 'chartnote', library: 'notices', schoolroom: 'slate', drafting: 'tracing', keeper: 'sampler' }; // where they are
export const DOCS = {
  letter: { title: 'Letter of instruction', where: 'Entrance Hall', body:
`Office of the General Survey
9 March 1931

To the Surveyor,

The pen at Carrow House stopped five nights ago. It’s a drawing engine, a great brass one, and it keeps the map of the whole pass. You’re there to start it again.

You’ll find the house blank past the first doors. This is usual. The outer walls are fixed, seven rooms across and seven deep, with a smaller floor on top in the middle, but what’s inside them is whatever its surveyor draws. So draw it: open a door, choose what lies behind, and walk in. You carry ink for the finer rooms and a key for the stiffer locks.

It’s tiring work. You’ve about eighty rooms’ walking in you before you must stop. Ink doesn’t hold overnight in this valley, and by morning the sheet will be white again.

It’s kept in the garret. You’ll have seen that from the road, standing up out of the roof. We have no record of a stair to it. There must be one. The pen has to be shown the house before it will draw it: the whole front, in one line. There were four drawings made to work from. We’ve mislaid all four.

Start the pen. That is the whole of the job.

H. Marl` },
  seven: { title: 'Pencil, inside the front door', where: 'Entrance Hall', body:
`Ruth, Dilys, Imre, Astrid, Colm, Joseph, Tomas.

He told all of us it was the whole of the job, too.` },
  chartnote: { title: 'Sheet 118, Carrow Pass', where: 'Map Room', fig: 'walls', body:
`The newest of thirty maps. No two agree on the plan of the house. In the margin, in magenta, somebody has drawn part of its front on a grid of pins:

“The walls, as far as the eaves. One sheet of four. The others are where I taught, where I read, and where I drew.   E. P.”` },
  sampler: { title: 'Sampler over the bed', where: 'Keeper’s Bedroom', body:
`BEGIN BENEATH THE WESTERN EAVES
NEVER LIFT
NEVER TWICE ALONG ONE LINE
END BENEATH THE EASTERN
AND SO TO BED

E. Prowse, aged 9. The stitching underneath is newer: “Every morning. It wakes the pen.”` },
  notices: { title: 'Gazetteer, 1899', where: 'Library', fig: 'roofs', body:
`CARROW PASS. The house may be known by its two gables. Inside the cover, in magenta, somebody has drawn them on a grid of pins:

“The two gables. One sheet of four. Lay it over the others and mind the pins line up.   E. P.”` },
  slate: { title: 'Chalked on the blackboard', where: 'Schoolroom', fig: 'ground', body:
`24 − 1 = 23
23 + 1 = home

Next to the sums there’s part of a house, on a grid of pins. It has been gone over so many times that it won’t rub out:

“The ground, and the two great braces. One sheet of four.”` },
  tracing: { title: 'A tracing, pinned to the desk', where: 'Drawing Office', fig: 'upper', body:
`Part of a house, traced on a grid of pins.

“The upper floor and the garret over it. One sheet of four. None of them is any use by itself. That was the idea.   E. P.”` },
  rhyme: { title: 'Rhyme on the nursery wall', where: 'Nursery', body:
`Great bell for the road gone out,
Little bell for the snow,
Middle bell for the minister’s shout,
Great bell, home we go.

Pencil marks up the door frame, with names and dates. The last is June 1897. Eleven children.` },
  telegram: { title: 'Telegram, never delivered', where: 'Post Room', body:
`TO OFFICE GENERAL SURVEY
CARROW PEN STOPPED TEN PAST FOUR THIS MORNING STOP NO FROST NO FAULT STOP KEEPER STOPPED IT HERSELF STOP CLOCK STOPPED WITH IT STOP SEND NOBODY STOP` },
  clocknote: { title: 'Engraving on the clock', where: 'Clock Room', body:
`I STOP WHEN SHE DOES.

The hands have been knocked round to half past nine. They turn freely.` },
  cabinetnote: { title: 'Card on the desk', where: 'Study', body:
`For the cabinet. Four wheels, four letters. The card says, in a neat foreign hand:

“Read the hills from low to high. I. K.”` },
  laundry: { title: 'Note pinned to a sheet', where: 'Laundry', body:
`Mrs Pell,

These are yours, they came over with ours again. No need to go round by the street, just knock and come through. I do like having that door. When they built numbers four and five I don’t suppose they thought we’d want one.

A. at number five

(Under it, in a surveyor’s hand: “Some rooms have a brass plate by the door. Look at the plates. T. V.”)` },
  glow: { title: 'Writing that shows in the dark', where: 'Darkroom', body:
`With the lamp off, the wall glows. Someone has drawn the house as a grid, seven across and seven up, with the Entrance Hall marked at the bottom.

There’s a cross in the top row, second from the left.

“Under the floor. Any floor. J. O.”` },
  modelnote: { title: 'The model', where: 'Model Room', body:
`Carrow in limewood. The house stands alone in its valley, as in the photographs.

The green baize round it has been glued down in a hurry. You can feel roofs under it. Four streets of them. A chapel. A market cross.

The brass label says: “As surveyed 1898. H. M.” Under that, scratched with a pin: “as surveyed.”` },
  pews: { title: 'Pew list', where: 'Chapel', body:
`Four columns: Market Street, Chapel Row, Kiln Lane, High Walk. Twenty-three households and the keeper.

Someone has gone down the list in pencil, writing a room beside each. Pell, kitchen. Rudd, workshop. Tregear, laundry. At the foot: “All in now. I think that is all of them in. E. P.”` },
  keeperlog: { title: 'Keeper’s log', where: 'Keeper’s Bedroom', body:
`3 March 1931. The pen is in good order. That’s not it.

The Office will only come if the pen stops. They have never once come because it was running.

I’m seventy-nine. I have sat up there and drawn every room from memory every morning for thirty-three years, and one day soon I’ll forget somebody’s curtains. Better a surveyor learns them while I can still correct the work.

I’ll stop it tomorrow, then. Early.` },
  scope: { title: 'Through the telescope', where: 'Lookout', body:
`Empty valley. Grass, wall, mountain. You try lower down the pass. Grass.

Then the light shifts, and for a moment there’s a straight line down there, with a second beside it. Grass doesn’t do straight lines.` },
  scope2: { title: 'Through the telescope, pen running', where: 'Lookout', body:
`There are chimneys at the bottom of the valley. Ridge tiles. A weathercock.

Smoke from one of them.` },
  towernote: { title: '“On Finding One’s Way Up”', where: 'Reading Room', body:
`A surveyor’s field book, shelved as if it were a novel.

“The garret stands on the roof, so there’s a room underneath it, so there’s a stair in that room. The house won’t offer you the stair anywhere else.

“There are two floors, and it’s the upper one. The big staircases only go up as far as that.

“Which room? Count. From the front court you can see which of the seven bays below it stands over. From the side you can see which of the seven. Two sums and a walk. I was here three weeks before I thought of going outside. D. P.”` },
  dovenote: { title: '“The Dovecote at Carrow”', where: 'Aviary', body:
`“Forty-nine holes, seven across and seven up, the same as the house, and laid out the same way. Bottom middle is the front hall.

“Every bird has a room. I’ve left my own tally with the pair that nest under the garret. Put your hand in gently. A. L.”` },
  statuenote: { title: 'A page about the statues', where: 'Sculpture Court', body:
`“There are four more in the grounds, one on each side of the house. They were set up to watch the garret window. They turned their backs the morning the pen stopped.

“They’ll turn again if you put your shoulder to them.”` },
  plinthnote: { title: 'In the drawer of the plinth', where: 'The grounds', body:
`There, that’s better. I never liked them sulking.

Since you’re out of doors: try the east garden. Go past the dovecote to the far north end and follow the wall until you find a gap in it, all grown over. There are four rows of stone posts across. Blue, green, red and white, like our front doors.

They were put up to keep strangers out. They’ll go down for neighbours. Count the posts in a row, get that many doors of its colour standing in the house on the same day, and the row will drop. Once it’s down it stays down.

You’ll hear it go.

E. P.` },
  cross: { title: 'Cut into the step of the cross', where: 'Behind the north wall', body:
`CARROW MARKET CROSS
MOVED HERE BY NIGHT, 8 JUNE 1898
BY ALL OF US, WITH ROPES

He had drawn every street but not this hollow, so it wasn’t on his map, so it couldn’t be rubbed out. We got the cross in and we got the posts up. Then it was morning and there was nowhere to go home to.

Turn it to the street you want and the house will listen.` },
  sevenwalls: { title: 'A builder’s day-book', where: 'The Closed Stacks', body:
`Twelve walls, by order of Mr Marl.

He draws a room and it is the size he drew it. Then he comes back in the morning and it has gone on without him. A kitchen has got itself a scullery. The bunk room wants more bunks. He says a room has no business wanting anything.

I bricked up the cooks and the glass cases, and then I was out of brick. The sleepers I boarded. The gardeners’ I left, and it saw to itself.

After that he wanted them clever. A backdrop for the players, and I have lost the handle. A doll’s house front, clockwork. Two bookcases. Two hearths, one that wants lighting and one that wants manners. The great cask, with one tap that isn’t for show. And a man in a frame who takes money.

I have told him nobody will find the half of them. He says that is not the same as nobody looking.` },
  flagnote: { title: 'Card in a turret', where: 'The turrets', body:
`TO CLOSE A SURVEY

One flag at each corner of the work, so that whoever is standing at the far end of the valley can see that all four corners hold.

Raise them in any order. They stay up.

Under that, in seven different hands:

Not yet.
Not yet.
Not this year.
No.
I went up and looked at it for a while.
Not by me.
It’s such a good flag, too.` },
  gatenote: { title: 'Plate on the lodge gate', where: 'The grounds', body:
`FOUR NUMBERS, IN THIS ORDER.

I count the place each night before I lock it. The chimneys on the roof. The standing stones. The clipped yews in the front court. The benches in the grounds.

If the count’s right, nobody’s missing.   E. P.` },
  manual: { title: 'Card taped to the terminal', where: 'Terminal', body:
`EXPERIMENTS. Choose one a day. It watches for a thing, and pays you when it happens. Every sixth result, on any day, prints a PUNCH CARD.

IMPROVEMENTS. Feed it punch cards. What you buy is permanent. It’ll be there tomorrow, and the day after, whatever the ink does.

It’s connected to every other terminal. We don’t know what else it’s connected to.` },
  fieldnote: { title: 'Left under a stone', where: 'The grounds', body:
`Imre,

She’s let me have the use of the plot by the west wall. You can put up one room a day there and it needn’t match anything in the house. Best thing in the valley. The gate wants four numbers. I’m not going to tell you, you’d only stop looking at things.

Dilys` },
  re_office: { title: 'Reply from the Office', where: 'Post', body:
`Surveyor,

You ask about the 1898 survey. It was my own. I was twenty-four, and it was the first map to show Carrow as it now is: one house in an empty valley. The Office wanted a clear pass there and I drew them one. The land is very obliging about maps.

I filed it. That is what a surveyor does. The seven after me lost their nerve.

Start the pen.

H. Marl` },
  re_pell: { title: 'Reply from 4 Market Street', where: 'Post', body:
`Dear Surveyor,

Lovely to get a letter. We’re all well. It gets dark about the time you go to bed, and then it’s morning and somebody’s hung my kitchen on a different side of the house. You get used to it.

If you see my neighbour do put us together. We had a door.

M. Pell` },
  re_coach: { title: 'Returned to sender', where: 'Post', body:
`THE CARROW COACH. Your letter, unopened. Stamped across it:

NO SUCH ROUTE. SEE MAP.` },
  re_keeper: { title: 'Reply from the keeper', where: 'Post', body:
`You’re the first to write to me since Colm. He asked what he could do instead of filing, and I told him: put your name down with ours. He left his tally with me for whoever asked next. Here it is.

Every one of them has a tally about the place somewhere, in or out. Start the pen and you’ll see what they’re for.

Mind the third stair.

E. Prowse` },
  register: { title: 'The register', where: 'Undercroft', body:
`A ruled book on a stone shelf, and a door behind it as big as a barn’s.

“We who were sent to draw Carrow and did not file. When all of us are down, the door will know who is asking.”

Eight lines. A hook beside each for a brass tally. The first name has been scratched out, hard, with a knife. Beside it: “1898. He did file. It still counts. Put him down.”` },
  board: { title: 'A drawing board in the road', where: 'Carrow', body:
`Your own plan is pinned to it. Every room you’ve drawn, in your own hand, and none of them washed out.

It wants one more line. You can close the outline, so it reads as one house in an empty valley, and send it to the Office. Or you can letter in the streets.` },
  prowse: { title: 'Edda Prowse, at home', where: 'Carrow', body:
`She’s smaller than the stitching led you to expect. The kettle’s on.

“You got the curtains right,” she says. “All twenty-three. I went round this morning and checked.”

She takes a pencil off the shelf, worn to about an inch, and puts it in your hand.

“I don’t need them drawn every day. Just now and then, by somebody who’s been in all the rooms. That’s the only thing that ever kept them here. The pen only holds the page still while you look.”

Outside somebody is ringing the bells. Great, little, middle, great.` },
};
export const MAIL = [
  ['office', 'H. Marl, at the Office', 'Ask about the first survey'], ['pell', 'M. Pell, 4 Market Street', 'Ask whether there is a 4 Market Street'],
  ['coach', 'The driver, the Carrow Coach', 'Ask when it runs'], ['keeper', 'The keeper, Carrow House', 'Ask what the other seven did'],
];
// Open questions. `when` and `done` read the save, so the notebook never knows more than the player does.
export const LOOSE = [
  { when: s => s.sawWeak || Object.keys(s.grown || {}).length, done: s => Object.keys(s.grown || {}).length === ANNEXED.length, text: 'Twelve rooms go on further than they should: behind brick, boards, books, and worse. Some want the right tool and some only want working out. What’s opened stays open.' },
  { when: s => s.docs.letter, done: s => s.pen, text: 'Start the pen. It wants to be shown the front of the house, in one line.' },
  { when: s => s.docs.letter, done: s => s.stair, text: 'There’s a garret up on the roof and no record of a stair to it. Where exactly does it stand?' },
  { when: s => ['chartnote', 'notices', 'slate', 'tracing'].some(k => s.docs[k]), done: s => s.pen || ['chartnote', 'notices', 'slate', 'tracing'].every(k => s.docs[k]), text: 'Four sheets, each with part of the house on it. One where she taught, one where she read, one where she drew, and one on a map.' },
  { when: s => s.docs.sampler, done: s => s.pen, text: 'Begin beneath the western eaves, end beneath the eastern, and never lift.' },
  { when: s => s.docs.rhyme, done: s => s.tallies.abney, text: 'A rhyme about three bells.' },
  { when: s => s.docs.clocknote, done: s => s.tallies.pugh, text: 'The clock stopped when “she” did. When was that?' },
  { when: s => s.docs.cabinetnote, done: s => s.tallies.kadar, text: 'A cabinet that wants the hills read from low to high.' },
  { when: s => s.docs.dovenote, done: s => s.tallies.lindqvist, text: 'Something is in the dovecote, with the pair that nest under the garret.' },
  { when: s => s.docs.telegram, done: s => s.tallies.sayre, text: 'The Post Room still sends letters. Who would answer?' },
  { when: s => s.docs.glow, done: s => s.tallies.okafor, text: 'A cross on the plan: top row, second from the left.' },
  { when: s => s.docs.laundry, done: s => s.tallies.vell, text: 'Numbers four and five had a door between them.' },
  { when: s => s.docs.statuenote || s.statueSeen, done: s => s.statues, text: 'Four statues in the grounds with their backs to the house.' },
  { when: s => s.statues && !s.docs.plinthnote, done: () => false, text: 'A drawer has come out of the plinth of a statue. What’s in it?' },
  { when: s => s.docs.plinthnote || s.sawPosts || Object.keys(s.posts || {}).length, done: s => Object.keys(s.posts).length === 4, text: 'Rows of coloured stone posts in a gap in the north wall of the east garden. As many doors of that colour in the house, on one day, sends a row down.' },
  { when: s => Object.keys(s.posts || {}).length === 4, done: s => s.crossed, text: 'All the stone posts are down. What were they keeping people out of?' },
  { when: s => s.docs.flagnote || Object.keys(s.flags || {}).length, done: s => Object.keys(s.flags || {}).length === 4, text: 'Four turrets, and a flag rolled up in each. Which corner rooms have a door into them?' },
  { when: s => s.docs.gatenote, done: s => s.lodge, text: 'The lodge gate wants four numbers: chimneys, stones, yews, benches.' },
  { when: s => s.docs.register, done: s => s.great, text: 'Eight lines in the register. Seven tallies, and one name nobody left.' },
  { when: s => s.great, done: s => s.home, text: 'Some windows in Carrow are lit and some are dark.' },
];
export const ENDINGS = {
  pen: ['The pen is running', 'It goes over your line once, slowly, and then it carries on by itself. The walls you drew this morning stop fading. The house is on the map.', 'That was the whole of the job.'],
  file: ['Filed', 'You close the outline. One house, one valley. The Office writes back by return of post, delighted, and offers you a desk. When you look up from the letter there’s no road under the drawing board. Only grass.', 'It was only ink. In the morning the board will still be there.'],
  letter: ['Carrow, as it stands', 'You write the names in small, the way you’d letter any town. Market Street. Chapel Row. Kiln Lane. High Walk. Doors open all the way down the road.', 'You send no copy to the Office. You put your own name in the register, on the ninth line.'],
};
