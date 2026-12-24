// Nine firms that make guns, and nine ideas of what a gun is for. All invented.
const { floor, random, min, max } = Math;
/** names: carbine, 7.62 rifle, shotgun, sniper, pistol, smg, revolver, bolt-together rifle. col: list colour. w: how common */
export const MAKERS = {
  calder: { name: 'Calder Arms', col: '#c9c2b4', w: 30, tag: 'The real thing. Steel, walnut and no tricks: tighter groups, honest recoil.', names: null },
  brannigan: { name: 'Brannigan & Sons', col: '#d9a45c', w: 11, tag: 'Fires as fast as you can pull. Few rounds, terrible weight behind each one, and headshots hurt more.', names: ['Gentleman', 'Magistrate', 'Undertaker', 'Long Goodbye', 'Deputy', 'Tipstaff', 'Hanging Judge', 'Homestead'] },
  rasp: { name: 'Rasp Motorworks', col: '#ffcf3a', w: 11, tag: 'Spins up. The longer you hold the trigger, the faster it fires, from a bigger magazine.', names: ['Howler', 'Redline', 'Threshold', 'Overrun', 'Buzzer', 'Hornet', 'Whirligig', 'Tailpipe'] },
  scrap: { name: 'Scrapheap Collective', col: '#c98a5a', w: 11, tag: 'Twice the magazine, held on with tape. It will hit something.', names: ['Bucketful', 'Clatterbang', 'Letterbox', 'Drainpipe', 'Pocketful', 'Spitter', 'Sixish', 'Bedframe'] },
  thumper: { name: 'Thumper Ordnance', col: '#ff6a3a', w: 8, tag: 'Every round bursts. Slow, heavy, and hard on whatever stands beside the target.', names: ['Knock-Knock', 'Quarryman', 'Big Hello', 'Landlord', 'Firecracker', 'Popper', 'Demolition', 'Blaster'] },
  lumen: { name: 'Lumen Works', col: '#7fe0ff', w: 9, tag: 'Loaded with fire, current or acid, which goes on working after the hit.', names: ['Filament', 'Arclight', 'Prism', 'Meridian Ray', 'Spark', 'Flicker', 'Candela', 'Lamplighter'] },
  everyday: { name: 'Everyday Disposables', col: '#8fe07a', w: 8, tag: 'Do not reload it. Throw it. It goes off like a grenade, worse the more rounds are left, and a fresh one is in your hand.', names: ['Value Rifle', 'Bargain', 'Two For One', 'Economy Scope', 'Handful', 'Refill', 'Family Size', 'Clearance'] },
  halcyon: { name: 'Halcyon Dynamics', col: '#ffe9a8', w: 9, tag: 'Wild at first, then it settles. Keep firing and it tightens to a point, with hardly any kick.', names: ['Composure', 'Even Keel', 'Assurance', 'Clarity', 'Poise', 'Calm', 'Certainty', 'Patience'] },
  meridian: { name: 'Meridian Tactical', col: '#a9c08a', w: 9, tag: 'Three quick rounds for each pull when you aim, and light on the shoulder.', names: ['Ranger', 'Bulwark', 'Doorman', 'Overwatch', 'Sidearm', 'Compact', 'Warrant', 'Surplus'] } };
const BASES = ['m4', 'ak', 'shotgun', 'sniper', 'pistol', 'smg', 'revolver', 'scrap'];
export const ELEM = { fire: { name: 'Fire', col: [6, 2.2, .5], css: '#ff8a3a', txt: 'Sets fire to flesh. Half as much again against the hollow ones' }, shock: { name: 'Shock', col: [1.2, 3, 7], css: '#6cb8ff', txt: 'Jumps to anyone close by. Half as much again against the Company' }, acid: { name: 'Acid', col: [1.4, 6, .7], css: '#9be04a', txt: 'Eats armour: everything else hurts them more. Half as much again against raiders' } };
export const pickMaker = (base, R = random) => { let t = 0; const l = Object.entries(MAKERS); for (const [, m] of l) t += m.w; t *= R(); for (const [k, m] of l) if ((t -= m.w) <= 0) return k; return 'calder'; };
export const model = (base, mk) => MAKERS[mk || 'calder'].names?.[BASES.indexOf(base)];
/** turn plain numbers into this maker's numbers */
export function tune(g, base, mk) {
  if (!mk || mk === 'calder') { g.spread *= .88; g.dmg *= 1.05; return g; } const sg = !!g.pellets, one = !g.auto;
  if (mk === 'brannigan') { g.auto = 0; g.semi = 1; g.dmg *= one ? 1.45 : 1.85; g.rpm = one ? g.rpm * 1.15 : min(g.rpm, 420); g.mag = max(sg ? 4 : 5, Math.round(g.mag * (one ? .8 : .55))); g.head *= 1.3; g.spread *= .8; g.kick = g.kick.map(v => v * 1.5); }
  if (mk === 'rasp') { g.spin = 1; if (base !== 'sniper') { g.auto = 1; g.semi = 0; } g.dmg *= .84; g.mag = Math.round(g.mag * 1.4); g.spread *= 1.2; g.kick = g.kick.map(v => v * .85); }
  if (mk === 'scrap') { g.mag = Math.round(g.mag * 2.1); g.spread *= 1.45; g.reload *= 1.28; g.dmg *= 1.04; g.kick = g.kick.map(v => v * 1.15); }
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
  brannigan: { t: { blk: c(.16, .115, .07, .25), recv: c(.50, .34, .15, .3), poly: c(.20, .085, .035), park: c(.44, .30, .13, .3), tan: c(.20, .085, .035), wood: c(.60, .40, .30, .12), dark: c(.04, .03, .02), rub: c(.10, .045, .02) }, wood: 1, pat: 5, a: [.62, .42, .17], b: [.12, .06, .03] },
  rasp: { t: { blk: c(.05, .05, .055, .5), recv: c(.72, .43, .03, .22), poly: c(.06, .06, .065), park: c(.70, .42, .03, .25), tan: c(.72, .43, .03), wood: c(.12, .12, .12) }, pat: 1, a: [.72, .43, .03], b: [.02, .02, .02] },
  scrap: { t: { blk: c(.19, .12, .08, .5), recv: c(.24, .25, .22, .6), poly: c(.28, .20, .13, .3), park: c(.30, .14, .07, .5), tan: c(.33, .27, .19), wood: c(.60, .56, .48) }, wood: 1, pat: 4, a: [.32, .13, .05], b: [.12, .13, .12] },
  thumper: { t: { blk: c(.07, .07, .075, .35), recv: c(.42, .07, .03, .25), poly: c(.055, .05, .05), park: c(.40, .065, .03, .25), tan: c(.42, .07, .03), wood: c(.42, .34, .28) }, wood: 1, pat: 2, a: [.72, .68, .58], b: [.05, .045, .045] },
  lumen: { t: { blk: c(.17, .20, .25, .08), recv: c(.50, .54, .58, .04), poly: c(.13, .15, .17), park: c(.70, .73, .75, .05), tan: c(.74, .76, .77), wood: c(.7, .72, .74), dark: c(.03, .04, .05) }, pat: 0, glow: 1 },
  everyday: { t: { blk: c(.12, .13, .14), recv: c(.10, .40, .11, .03), poly: c(.42, .41, .34, .03), park: c(.16, .44, .16, .03), tan: c(.66, .67, .62), wood: c(.62, .64, .6), rub: c(.80, .28, .03) }, pat: 6, a: [.44, .43, .36], b: [.05, .10, .05] },
  halcyon: { t: { blk: c(.10, .10, .105, .1), recv: c(.56, .44, .24, .04), poly: c(.09, .09, .10), park: c(.66, .59, .40, .04), tan: c(.72, .64, .44), wood: c(.11, .11, .12), dark: c(.03, .03, .03) }, pat: 0 },
  meridian: { t: { blk: c(.07, .075, .065, .2), recv: c(.17, .19, .12, .12), poly: c(.19, .18, .12), park: c(.17, .19, .12, .12), tan: c(.26, .23, .15), wood: c(.26, .28, .2) }, pat: 3, a: [.23, .20, .12], b: [.055, .07, .04] } };
