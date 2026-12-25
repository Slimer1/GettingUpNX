// Nine firms that make guns, and nine ideas of what a gun is for. All invented.
const { floor, random, min, max } = Math;
/** names: carbine, 7.62 rifle, shotgun, sniper, pistol, smg, revolver, bolt-together rifle, launcher. col: list colour. w: how common */
export const MAKERS = {
  calder: { name: 'Calder Arms', col: '#c9c2b4', w: 30, tag: 'The real thing. Steel, walnut and no tricks: tighter groups, honest recoil.', names: null },
  brannigan: { name: 'Brannigan & Sons', col: '#d9a45c', w: 11, tag: 'Boiler pressure, brass and clockwork. Fires as fast as you can pull, with terrible weight behind each shot, and headshots hurt more.', names: ['Stoker', 'Magistrate', 'Firebox', 'Long Goodbye', 'Deputy', 'Governor', 'Hanging Judge', 'Homestead', 'Boilermaker'] },
  rasp: { name: 'Rasp Motorworks', col: '#ffcf3a', w: 11, tag: 'Spins up. The longer you hold the trigger, the faster it fires, from a bigger magazine.', names: ['Howler', 'Redline', 'Threshold', 'Overrun', 'Buzzer', 'Hornet', 'Whirligig', 'Tailpipe', 'Top Fuel'] },
  scrap: { name: 'Scrapheap Collective', col: '#c98a5a', w: 11, tag: 'Twice the magazine, held on with tape. It will hit something.', names: ['Bucketful', 'Clatterbang', 'Letterbox', 'Drainpipe', 'Pocketful', 'Spitter', 'Sixish', 'Bedframe', 'Dustbin'] },
  thumper: { name: 'Thumper Ordnance', col: '#ff6a3a', w: 8, tag: 'Every round bursts. Slow, heavy, and hard on whatever stands beside the target.', names: ['Knock-Knock', 'Quarryman', 'Big Hello', 'Landlord', 'Firecracker', 'Popper', 'Demolition', 'Blaster', 'Eviction'] },
  lumen: { name: 'Lumen Works', col: '#7fe0ff', w: 9, tag: 'Loaded with fire, current or acid, which goes on working after the hit.', names: ['Filament', 'Arclight', 'Prism', 'Zenith', 'Spark', 'Flicker', 'Candela', 'Lamplighter', 'Sunburst'] },
  everyday: { name: 'Everyday Disposables', col: '#ff8fb4', w: 8, tag: 'Do not reload it. Throw it. It goes off like a grenade, worse the more rounds are left, and a fresh one is in your hand.', names: ['Value Rifle', 'Bargain', 'Two For One', 'Economy Scope', 'Handful', 'Refill', 'Family Size', 'Clearance', 'Bulk Buy'] },
  halcyon: { name: 'The Brood', col: '#b58cff', w: 9, tag: 'Nobody makes these. They are found, warm, usually near something dead. Wild at first, then it learns what you want: keep firing and it tightens to a point, with hardly any kick.', names: ['Broodmother', 'Scuttle', 'Maw', 'Proboscis', 'Larva', 'Swarmling', 'Clutch', 'Marrow', 'Spawner'] },
  meridian: { name: 'Meridian Tactical', col: '#a9c08a', w: 9, tag: 'Three quick rounds for each pull when you aim, and light on the shoulder.', names: ['Ranger', 'Bulwark', 'Doorman', 'Overwatch', 'Sidearm', 'Compact', 'Warrant', 'Surplus', 'Mortarman'] } };
const BASES = ['m4', 'ak', 'shotgun', 'sniper', 'pistol', 'smg', 'revolver', 'scrap', 'launcher'];
export const ELEM = { fire: { name: 'Fire', col: [6, 2.2, .5], css: '#ff8a3a', txt: 'Sets fire to flesh. Half as much again against the hollow ones' }, shock: { name: 'Shock', col: [1.2, 3, 7], css: '#6cb8ff', txt: 'Jumps to anyone close by. Half as much again against the Company' }, acid: { name: 'Acid', col: [1.4, 6, .7], css: '#9be04a', txt: 'Eats armour: everything else hurts them more. Half as much again against raiders' } };
export const pickMaker = (base, R = random) => { let t = 0; const l = Object.entries(MAKERS); for (const [, m] of l) t += m.w; t *= R(); for (const [k, m] of l) if ((t -= m.w) <= 0) return k; return 'calder'; };
export const model = (base, mk) => MAKERS[mk || 'calder'].names?.[BASES.indexOf(base)];
/** turn plain numbers into this maker's numbers */
export function tune(g, base, mk) {
  if (g.rocket) g.rocket = { ...g.rocket };
  if (!mk || mk === 'calder') { g.spread *= .88; g.dmg *= 1.05; return g; } const sg = !!g.pellets, one = !g.auto;
  if (mk === 'brannigan') { g.auto = 0; g.semi = 1; g.dmg *= one ? 1.45 : 1.85; g.rpm = one ? g.rpm * 1.15 : min(g.rpm, 420); g.mag = max(sg ? 4 : 5, Math.round(g.mag * (one ? .8 : .55))); g.head *= 1.3; g.spread *= .8; g.kick = g.kick.map(v => v * 1.5); }
  if (mk === 'rasp') { g.spin = 1; if (base !== 'sniper') { g.auto = 1; g.semi = 0; } g.dmg *= .84; g.mag = Math.round(g.mag * 1.4); g.spread *= 1.2; g.kick = g.kick.map(v => v * .85); }
  if (mk === 'scrap') { g.mag = Math.round(g.mag * 2.1); g.spread *= 1.45; g.reload *= 1.28; g.dmg *= 1.04; g.kick = g.kick.map(v => v * 1.15); }
  if (mk === 'thumper' && g.rocket) { g.rocket.rad *= 1.4; g.dmg *= 1.15; g.kick = g.kick.map(v => v * 1.4); return g; } if (mk === 'halcyon' && g.rocket) g.rocket = { ...g.rocket, seek: 1, v: 26, g: 0 };
  if (mk === 'thumper') { g.boom = 2.3; g.rpm *= .62; g.dmg *= sg ? .62 : .8; g.splash = g.dmg * (sg ? 1.5 : .85); g.mag = max(3, Math.round(g.mag * .7)); g.kick = g.kick.map(v => v * 1.5); g.spread *= 1.1; }
  if (mk === 'lumen') { g.dmg *= .86; g.kick = g.kick.map(v => v * .8); }
  if (mk === 'everyday') { g.toss = 1; g.dmg *= .92; g.mag = max(4, Math.round(g.mag * .85)); g.reload = g.shell ? 1.5 : g.reload * .62; g.shell = 0; }
  if (mk === 'halcyon') { g.steady = 1; g.kick = g.kick.map(v => v * .5); g.mag = Math.round(g.mag * 1.1); }
  if (mk === 'meridian') { if (one && !['pistol', 'revolver', 'scrap'].includes(base)) g.rpm *= 1.3; else g.burst = 3; g.kick = g.kick.map(v => v * .72); g.spread *= .92; } return g;
}
/** finish: what each stock colour of the plain gun becomes. pat: 1 stripes, 2 checks, 3 camouflage, 4 grime, 5 engraving, 6 speckle */
const c = (r, g, b, w = .1) => [[r, g, b], w];
export const FINISH = {
  calder: null,
  // brass, copper, mahogany and soot
  brannigan: { t: { blk: c(.055, .045, .040, .5), recv: c(.60, .37, .10, .35), poly: c(.20, .07, .03), park: c(.52, .20, .075, .35), tan: c(.30, .15, .065), wood: c(.33, .165, .13, .12), dark: c(.03, .022, .018), rub: c(.13, .06, .03), brass: c(.82, .52, .14, .25), cop: c(.62, .235, .10, .3), steel: c(.34, .32, .30, .4), ver: c(.13, .34, .27, .3), red: c(.42, .03, .02) }, wood: 1, pat: 5, a: [.62, .42, .17], b: [.12, .06, .03], glowc: [1.9, .62, .08] },
  rasp: { t: { blk: c(.05, .05, .055, .5), recv: c(.72, .43, .03, .22), poly: c(.06, .06, .065), park: c(.70, .42, .03, .25), tan: c(.72, .43, .03), wood: c(.12, .12, .12) }, pat: 1, a: [.72, .43, .03], b: [.02, .02, .02], wide: 1.12 },
  // whatever was lying about: road signs, car doors, pipe
  scrap: { t: { blk: c(.17, .10, .065, .5), recv: c(.26, .17, .11, .6), poly: c(.24, .17, .11, .3), park: c(.24, .13, .08, .5), tan: c(.33, .27, .19), wood: c(.42, .44, .42) }, wood: 1, pat: 9, a: [.06, .25, .25], b: [.52, .33, .04] },
  thumper: { t: { blk: c(.07, .07, .075, .35), recv: c(.42, .07, .03, .25), poly: c(.055, .05, .05), park: c(.40, .065, .03, .25), tan: c(.42, .07, .03), wood: c(.42, .34, .28) }, wood: 1, pat: 2, a: [.72, .68, .58], b: [.05, .045, .045], wide: 1.42 },
  // white plates over a black frame, light in every gap
  lumen: { t: { blk: c(.022, .027, .042, .2), recv: c(.56, .60, .67, .03), poly: c(.030, .036, .052, .08), park: c(.56, .60, .67, .03), tan: c(.50, .54, .61, .03), wood: c(.040, .044, .055), dark: c(.015, .017, .022), steel: c(.36, .40, .47, .3), chk: c(.030, .037, .055, .05), rub: c(.03, .033, .04) }, pat: 7, a: [0, 0, 0], b: [0, 0, 0], mat: { poly: { roughness: .55 } } },
  // toy-shop plastic with the price still on
  everyday: { t: { blk: c(.05, .24, .42, .05), recv: c(.80, .15, .33, .03), poly: c(.70, .67, .58, .03), park: c(.80, .15, .33, .03), tan: c(.70, .67, .58), wood: c(.70, .67, .58), rub: c(.05, .42, .62, .03), steel: c(.60, .60, .62) }, pat: 11, a: [.90, .34, .50], b: [0, 0, 0], wide: 1.22 },
  // nobody makes these. purple shell, wet flesh, bone and a cold light
  halcyon: { t: { blk: c(.10, .045, .16, .2), recv: c(.15, .055, .25, .12), poly: c(.24, .05, .10, .1), park: c(.15, .055, .25, .12), tan: c(.30, .085, .13, .1), wood: c(.62, .56, .42, .1), dark: c(.018, .010, .024), steel: c(.62, .57, .44, .15), bright: c(.74, .70, .56, .1), brass: c(.62, .57, .44, .15), rub: c(.20, .05, .11), bone: c(.66, .60, .45, .12), flesh: c(.27, .045, .095, .1), red: c(.62, .57, .44, .1) }, pat: 8, a: [.05, .34, .34], b: [.62, .10, .42], glowc: [.10, 1.7, .72], mat: { poly: { roughness: .42 }, metal: { metalness: .35, roughness: .4 }, steel: { metalness: .1, roughness: .55 } } },
  meridian: { t: { blk: c(.07, .075, .065, .2), recv: c(.17, .19, .12, .12), poly: c(.19, .18, .12), park: c(.17, .19, .12, .12), tan: c(.26, .23, .15), wood: c(.26, .28, .2) }, pat: 10, a: [.30, .27, .17], b: [.055, .075, .045], wide: 1.12 } };
