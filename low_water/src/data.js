// Everything the game says, and every room it can deal. No code that touches the screen.
// Doors are written for a room you walk into from the south: 0 north, 1 east, 2 south, 3 west.

export const COLS = 5, ROWS = 7;
export const LAMP = { c: 2, r: 6 }, START = { c: 2, r: 0 };

// Each street in the drowned village painted its doors one colour. The lamp puzzle leans on this.
export const STREETS = {
  quay:   { name: 'Quay Street', door: 0x3f6f96, paint: 'blue' },
  chapel: { name: 'Chapel Row',  door: 0x3d7a55, paint: 'green' },
  net:    { name: 'Net Lane',    door: 0xb4472f, paint: 'red' },
  strand: { name: 'The Strand',  door: 0xe4e4dc, paint: 'white' },
};

// wall: upper wall, dado: lower wall, floor: [kind, colour]
const R = (id, name, doors, ink, weight, street, no, look, blurb, extra = {}) =>
  ({ id, name, doors, ink, weight, street, no, ...look, blurb, copies: 1, minRow: 0, ...extra });
const L = (wall, dado, kind, floor, lamp = 0xffd9a0) => ({ wall, dado, floor: [kind, floor], lamp });

export const ROOMS = Object.fromEntries([
  R('landing', 'Landing', [0, 1, 3], 0, 0, null, 0, L(0xb9c7c4, 0x3e5f66, 'tile', 0x8fa09d), 'Where the boat puts you.'),
  R('lamp', 'Lamp Room', [1, 2, 3], 0, 0, null, 0, L(0xd8d5c4, 0x7a3a2c, 'board', 0x8a6a4a), 'The top of the house.'),

  // passages: how you get anywhere
  R('passage', 'Passage', [0, 2], 0, 9, null, 0, L(0xc6cbbd, 0x6d7f73, 'board', 0x9a7b58), 'Straight through.', { copies: 4 }),
  R('turning', 'Turning', [1, 2], 0, 7, null, 0, L(0xc9c3b4, 0x7c6a5c, 'board', 0x8d6f50), 'Round a corner.', { copies: 3 }),
  R('crossway', 'Crossway', [1, 2, 3], 0, 7, null, 0, L(0xb7c4c6, 0x4f6b78, 'tile', 0x9da7a4), 'Splits left and right.', { copies: 3 }),
  R('stairhead', 'Stairhead', [0, 1, 2, 3], 1, 5, null, 0, L(0xd0c7ab, 0x84553c, 'tile', 0xa99b80), 'A door in every wall.', { copies: 2 }),

  // Quay Street
  R('boathouse', 'Boathouse', [1, 2], 0, 5, 'quay', 1, L(0x9fb3b8, 0x36576a, 'board', 0x7b6a56), 'A skiff, and a flask of lamp oil under the thwart.', { gives: ['oil'] }),
  R('post', 'Post Room', [0, 2], 0, 5, 'quay', 2, L(0xd2c39e, 0x6b4a35, 'board', 0x8c6b48), 'Outgoing mail leaves on the tide.'),
  R('workshop', 'Workshop', [2, 3], 0, 6, 'quay', 3, L(0xb9ad97, 0x59605a, 'board', 0x86694a), 'Two keys on the pegboard.', { gives: ['key', 'key'] }),
  R('kitchen', 'Kitchen', [1, 2, 3], 0, 6, 'quay', 4, L(0xd9d6bd, 0x4d7f86, 'check', 0xb9bfb4), 'The range is still warm.', { gives: ['ink'] }),
  R('nursery', 'Nursery', [1, 2, 3], 0, 6, 'quay', 5, L(0xc8d3cf, 0xb9674f, 'board', 0xa9825b), 'Small chairs. A rhyme painted on the wall.'),
  R('laundry', 'Laundry', [0, 2], 0, 5, 'quay', 6, L(0xcfd8d6, 0x6c8f9b, 'check', 0xaebab8), 'Someone else’s washing.', { gives: ['blot'] }),
  // Chapel Row
  R('chapel', 'Chapel', [0, 2], 1, 4, 'chapel', 1, L(0xd6d5c9, 0x75796d, 'tile', 0x969a90), 'Nine candles and a list of who sat where.', { gives: ['ink', 'ink'] }),
  R('bells', 'Bell Room', [2], 0, 4, 'chapel', 2, L(0xb7a890, 0x5a4636, 'board', 0x7f6040), 'Three bells on one beam.', { gives: ['key'] }),
  R('library', 'Library', [2, 3], 1, 5, 'chapel', 3, L(0x8fa38f, 0x5b3d2c, 'board', 0x6f4e36), 'Notices to Mariners, bound by year.', { gives: ['ink'] }),
  R('study', 'Study', [1, 2], 1, 4, 'chapel', 4, L(0x7d9583, 0x4a3225, 'board', 0x74533a), 'A cabinet with four letter wheels.', { gives: ['ink'] }),
  R('bedroom', 'Keeper’s Bedroom', [2], 0, 5, 'chapel', 5, L(0xc4c9d2, 0x5f6f87, 'board', 0x93714f), 'The keeper’s bed, made. A sampler over it.', { gives: ['ink', 'blot'] }),
  // Net Lane
  R('netloft', 'Net Loft', [0, 2, 3], 1, 5, 'net', 1, L(0xb8ab8f, 0x6f5a41, 'board', 0x8b6c49), 'Nets hung to dry. Pockets worth checking.', { gives: ['key'] }),
  R('oil', 'Oil Store', [2], 0, 6, 'net', 2, L(0xa9a08c, 0x5d3f33, 'tile', 0x7d7a70), 'Lamp oil, by the flask.', { gives: ['oil'] }),
  R('inkstore', 'Ink Store', [2], 0, 5, 'net', 3, L(0xaab4c4, 0x31405e, 'tile', 0x7b828c), 'Three bottles, stoppered.', { gives: ['ink', 'ink', 'ink'] }),
  R('pump', 'Pump Room', [2, 3], 1, 4, 'net', 4, L(0x9db0a6, 0x3d5a50, 'tile', 0x808c86), 'One good pull puts the tide back.'),
  R('darkroom', 'Darkroom', [2], 0, 4, 'net', 5, L(0xa9736a, 0x4a2a2c, 'tile', 0x6a5552, 0xff6a4a), 'A red lamp, with a switch.', { gives: ['blot'] }),
  // The Strand
  R('gallery', 'Gallery', [0, 2], 0, 5, 'strand', 1, L(0xb05a45, 0x5c2f2a, 'board', 0x7d5a3d), 'Four boats, four frames.'),
  R('chart', 'Chart Room', [0, 1, 2], 1, 5, 'strand', 2, L(0xd3cfb6, 0x3c5a72, 'board', 0x80603f), 'Every chart of Carrow ever printed.', { gives: ['ink'] }),
  R('clock', 'Clock Room', [0, 2], 0, 5, 'strand', 3, L(0xbfb49a, 0x6b4434, 'check', 0xa39a86), 'A long-case clock, stopped.'),
  R('conservatory', 'Conservatory', [0, 2, 3], 1, 5, 'strand', 4, L(0xcfe0dc, 0x55836b, 'check', 0xb4bdae), 'Glass, ferns, and a view of the way ahead.', { gives: ['ink'] }),
  R('cistern', 'Cistern', [1, 2], 0, 5, 'strand', 5, L(0x9fb6b9, 0x47717a, 'tile', 0x7f9599), 'A well that goes down to the tide.'),
  R('lookout', 'Lookout', [2], 0, 5, 'strand', 6, L(0xc7d3d4, 0x5b7480, 'board', 0x8a6f50), 'A telescope on the water.', { gives: ['key'], minRow: 2 }),
  R('model', 'Model Room', [1, 2], 1, 4, 'strand', 7, L(0xcac3ae, 0x4b6258, 'board', 0x7c5e42), 'The island at one to two hundred.', { gives: ['key'] }),
].map(r => [r.id, r]));
export const NAMED = Object.values(ROOMS).filter(r => r.street).map(r => r.id);

// The register, in order. The first line has been scratched out.
export const SURVEYORS = [
  { id: 'marl', name: 'Marl', year: 1898 },
  { id: 'abney', name: 'Ruth Abney', year: 1904, back: 'I taught the bells to the children. They knew them already.' },
  { id: 'pugh', name: 'Dilys Pugh', year: 1909, back: 'The clock was my own mother’s. I had not told anybody that.' },
  { id: 'kadar', name: 'Imre Kadar', year: 1913, back: 'Four boats, and all four crews at the same table.' },
  { id: 'lindqvist', name: 'Astrid Lindqvist', year: 1919, back: 'Whatever goes down here comes up again. Be patient with it.' },
  { id: 'sayre', name: 'Colm Sayre', year: 1922, back: 'I wrote home to say I would not be filing. Then I wrote to her to ask what I could do instead.' },
  { id: 'okafor', name: 'Joseph Okafor', year: 1926, back: 'Buried where the plan has no room of its own. Whatever you draw there will do.' },
  { id: 'vell', name: 'Tomas Vell', year: 1930, back: 'Two rooms, one wall, one door. I put them back the way they stood and I heard them say good evening.' },
];
export const TALLIES = SURVEYORS.slice(1).map(s => s.id);

export const SOL = {
  lamp: { flashes: 4, colour: 'green', period: 15 },
  bells: ['great', 'little', 'middle', 'great'],
  clock: { h: 4, m: 10 },
  cabinet: 'KELP',
  buried: { c: 0, r: 3 },
  neighbours: ['kitchen', 'nursery'],
  first: 'MARL',
};

export const DOCS = {
  letter: { title: 'Letter of instruction', where: 'Landing', body:
`Office of Tides and Soundings
9 March 1931

To the Surveyor,

The light at Carrow House went out five nights ago. You are there to light it.

You will find the house blank past the first door. This is usual. It is whatever its surveyor draws, so draw it: open a door, choose what lies behind, and walk in. You carry ink for the finer rooms and a key for the stiffer locks.

The tide comes up a little each time you cross a threshold. When it reaches your chest, stop. High water washes the ink out and you may start again in the morning.

The Lamp Room does not move. It is at the top of the house on the centre line, seven rows up from the boat. It will want oil. It will also want its proper character, that is, how many flashes, what colour and how long. We have mislaid the particulars.

Light the lamp. That is the whole of the job.

H. Marl` },
  seven: { title: 'Pencil, inside the Landing door', where: 'Landing', body:
`Ruth, Dilys, Imre, Astrid, Colm, Joseph, Tomas.

He told all of us it was the whole of the job, too.` },
  chartnote: { title: 'Chart 1188, Carrow Stack', where: 'Chart Room', body:
`The newest of thirty charts. No two agree on the plan of the house. Beside the tower, in magenta:

      Carrow Lt.   Fl( ▒ ) ▒▒▒   15s   31m

A thumb, or the sea, has taken out the middle.

The key in the corner: “Fl(2) R 10s. Two flashes, red, the whole pattern repeating every ten seconds. W white, R red, G green, B blue.”` },
  sampler: { title: 'Sampler over the bed', where: 'Keeper’s Bedroom', body:
`ONE FOR THE QUAY
ONE FOR THE ROW
ONE FOR THE LANE
ONE FOR THE STRAND
THEN DARK, AND ROUND AGAIN

E. Prowse, aged 9. The stitching underneath is newer: “Still four. Still counting.”` },
  notices: { title: 'Notices to Mariners, 1899', where: 'Library', body:
`No. 212. CARROW STACK. The white light is discontinued. The keeper, Miss Prowse, has glazed the lamp to match the doors in Chapel Row, and declines to say why.

No. 213. Mariners are advised there is no Chapel Row at Carrow Stack.` },
  rhyme: { title: 'Rhyme on the nursery wall', where: 'Nursery', body:
`Great bell for the boats gone out,
Little bell for the rain,
Middle bell for the minister’s shout,
Great bell, home again.

Pencil marks up the door frame, with names and dates. The last is June 1897. Eleven children.` },
  telegram: { title: 'Telegram, never delivered', where: 'Post Room', body:
`TO OFFICE TIDES SOUNDINGS
CARROW LIGHT OUT TEN PAST FOUR THIS MORNING STOP NO WRECK NO STORM STOP KEEPER PUT IT OUT HERSELF STOP CLOCK STOPPED WITH IT STOP SEND NOBODY STOP` },
  clocknote: { title: 'Engraving on the clock', where: 'Clock Room', body:
`I STOP WHEN SHE DOES.

The hands have been knocked round to half past nine. They turn freely.` },
  cabinetnote: { title: 'Card on the cabinet', where: 'Study', body:
`Four wheels, four letters. The card says, in a neat foreign hand:

“Read the boats from low water to high. I. K.”` },
  laundry: { title: 'Note pinned to a sheet', where: 'Laundry', body:
`Mrs Pell,

These are yours, they came over with ours again. No need to go round by the street, just knock and come through. I do like having that door. When they built numbers four and five I don’t suppose they thought we’d want one.

A. at number five

(Under it, in a surveyor’s hand: “Every room has a brass plate. Look at the plates. T. V.”)` },
  glow: { title: 'Writing that shows in the dark', where: 'Darkroom', body:
`With the lamp off, the wall glows. Someone has drawn the house as a grid, five across and seven up, with the Landing marked at the bottom.

There is a cross in the fourth row up, against the left-hand edge.

“Under the floor. Any floor. J. O.”` },
  wellnote: { title: 'Cut into the well kerb', where: 'Cistern', body:
`WHAT YOU CANNOT REACH, WAIT FOR.

Far down, something green is bobbing.` },
  modelnote: { title: 'The model', where: 'Model Room', body:
`Carrow Stack in limewood. The house stands on top, alone, as in the photographs.

Below it, someone has poured blue varnish over the whole table. Look along the surface and you can make out roofs under it. Four streets of them. A chapel. A quay.

The brass label says: “As surveyed 1898. H. M.” Under that, scratched with a pin: “as surveyed.”` },
  pews: { title: 'Pew list', where: 'Chapel', body:
`Four columns: Quay Street, Chapel Row, Net Lane, The Strand. Twenty-three households and the keeper.

Someone has gone down the list in pencil, writing a room beside each. Pell, kitchen. Rudd, workshop. Tregear, laundry. At the foot: “All in now. I think that is all of them in. E. P.”` },
  keeperlog: { title: 'Keeper’s log', where: 'Keeper’s Bedroom', body:
`3 March 1931. Oil enough till summer. That’s not it.

The Office will only come if the lamp’s out. They have never once come because it was lit.

I’m seventy-nine. I have drawn every room from memory every morning for thirty-three years, and one day soon I’ll forget somebody’s curtains. Better a surveyor learns them while I can still correct the work.

Out tomorrow, then. Early.` },
  scope: { title: 'Through the telescope', where: 'Lookout', body:
`Open water to the horizon. You try the harbour side. Open water.

Then the swell drops, and for a moment there’s a straight line down there, with a second beside it. The sea doesn’t do straight lines.` },
  scope2: { title: 'Through the telescope, lamp lit', where: 'Lookout', body:
`The water is going out past the edge of every chart. Chimneys first. Then ridge tiles, and a weathercock with weed on it.

Smoke from one of them.` },
  // replies by post
  re_office: { title: 'Reply from the Office', where: 'Post', body:
`Surveyor,

You ask about the 1898 survey. It was my own. I was twenty-four, and it was the first chart to show Carrow as it now is: one house, on one rock. The Office wanted a deep harbour there and I drew them one. The sea is very obliging about charts.

I filed it. That is what a surveyor does. The seven after me lost their nerve.

Light the lamp.

H. Marl` },
  re_pell: { title: 'Reply from 4 Quay Street', where: 'Post', body:
`Dear Surveyor,

Lovely to get a letter, it’s mostly fish. We’re all well. It gets dark about the time you go to bed, and then it’s morning and somebody’s hung my kitchen on a different side of the house. You get used to it.

If you see my neighbour do put us together. We had a door.

M. Pell` },
  re_dunmore: { title: 'Returned to sender', where: 'Post', body:
`S.S. DUNMORE. Your letter, unopened. Stamped across it:

NO SUCH VESSEL LOST. SEE CHART.` },
  re_keeper: { title: 'Reply from the keeper', where: 'Post', body:
`You’re the first to write to me since Colm. He asked what he could do instead of filing, and I told him: put your name down with ours. He left his tally with me for whoever asked next. Here it is.

Every one of them has a tally in the house somewhere. Light the lamp and you’ll see what they’re for.

Mind the third stair.

E. Prowse` },
  register: { title: 'The register', where: 'Under the Landing', body:
`A ruled book on a stone shelf, and a door behind it as big as a boat.

“We who were sent to draw Carrow and did not file. When all of us are down, the door will know who is asking.”

Eight lines. A hook beside each for a brass tally. The first name has been scratched out, hard, with a knife. Beside it: “1898. He did file. It still counts. Put him down.”` },
  board: { title: 'A drawing board in the road', where: 'Carrow', body:
`Your own chart is pinned to it. Every room you’ve drawn, in your own hand, and none of them washed out.

It wants one more line. You can close the outline, so it reads as one house on one rock, and send it to the Office. Or you can letter in the streets.` },
  prowse: { title: 'Edda Prowse, at home', where: 'Carrow', body:
`She’s smaller than the stitching led you to expect. The kettle’s on.

“You got the curtains right,” she says. “All twenty-three. I went round this morning and checked.”

She takes a pencil off the shelf, worn to about an inch, and puts it in your hand.

“I don’t need them drawn every day. Just now and then, by somebody who’s been in all the rooms. That’s the only thing that ever kept the water off. The lamp’s so people can find their way home.”

Outside somebody is ringing the bells. Great, little, middle, great.` },
};

export const MAIL = [
  ['office', 'H. Marl, at the Office', 'Ask about the first survey'],
  ['pell', 'M. Pell, 4 Quay Street', 'Ask whether there is a 4 Quay Street'],
  ['dunmore', 'The master, S.S. Dunmore', 'Ask about the wreck'],
  ['keeper', 'The keeper, Carrow House', 'Ask what the other seven did'],
];

// Open questions. `when` and `done` read the save, so the notebook never knows more than the player does.
export const LOOSE = [
  { when: s => s.docs.letter && !s.lit, done: s => s.lit, text: 'Light the lamp. It needs oil, and its character: flashes, colour, period.' },
  { when: s => s.docs.chartnote, done: s => s.lit, text: 'The chart has lost two of the lamp’s three particulars.' },
  { when: s => s.docs.notices, done: s => s.lit, text: 'The lamp was glazed to match some doors. Which doors?' },
  { when: s => s.docs.rhyme, done: s => s.tallies.abney, text: 'A rhyme about three bells.' },
  { when: s => s.docs.clocknote, done: s => s.tallies.pugh, text: 'The clock stopped when “she” did. When was that?' },
  { when: s => s.docs.cabinetnote, done: s => s.tallies.kadar, text: 'A cabinet that wants the boats read from low water to high.' },
  { when: s => s.docs.wellnote, done: s => s.tallies.lindqvist, text: 'Something is floating at the bottom of the Cistern.' },
  { when: s => s.docs.telegram, done: s => s.tallies.sayre, text: 'The Post Room still sends letters. Who would answer?' },
  { when: s => s.docs.glow, done: s => s.tallies.okafor, text: 'A cross on the plan: fourth row up, left-hand edge.' },
  { when: s => s.docs.laundry, done: s => s.tallies.vell, text: 'Numbers four and five had a door between them.' },
  { when: s => s.docs.register, done: s => s.sea, text: 'Eight lines in the register. Seven tallies, and one name nobody left.' },
  { when: s => s.sea, done: s => s.home, text: 'Some windows in Carrow are lit and some are dark.' },
];

export const ENDINGS = {
  lamp: ['The lamp is lit', 'Four green flashes, then dark, and round again. Down on the Landing the water stops against the third stair, and turns.', 'That was the whole of the job.'],
  file: ['Filed', 'You close the outline. One house, one rock. The Office writes back by return of post, delighted, and offers you a desk. When you look up from the letter there is no road under the drawing board, and the water is at your knees.', 'It was only ink. In the morning the board will still be there.'],
  letter: ['Carrow, as it stands', 'You write the names in small, the way you’d letter any town. Quay Street. Chapel Row. Net Lane. The Strand. Doors open all the way down the road.', 'You send no copy to the Office. You put your own name in the register, on the ninth line.'],
};
