// Favours people ask of you, and the thread that leads you from one to the next.
import { BP } from './blueprints.js';
import { G, say, gain, has, manor, homeOf, ruins } from './sim.js';
import { PLACES, pos, bearing, spotIn, lost, CRYSTAL } from './places.js';
import { addStray, dropStray, strayAt } from './wild.js';
import { heightAt, WATER } from './world.js';
import { play } from './audio.js';
import { thanks } from './voices.js';
import { lvl } from './skills.js';
import { valueAt } from './nav.js';

const R = Math.random, one = l => l[R() * l.length | 0], MOST = 5;
const THINGS = [['my grandmother’s ring', 'ring', 0xf0c040], ['my lucky mug', 'mug', 0x7aa0c0], ['a bag of seed corn', 'sack', 0xc8a868], ['my book of songs', 'books', 0xa83c34], ['the little blue pot', 'pot', 0x4f80b0], ['my father’s basket', 'basket', 0xc89a58], ['a bottle of plum wine', 'bottle', 0x7a3a5a]];
const PETS = [['lamb', ['Clover', 'Button', 'Dumpling', 'Turnip'], 'lamb'], ['dog', ['Biscuit', 'Bramble', 'Scout', 'Pepper'], 'dog'], ['cat', ['Marmalade', 'Soot', 'Thimble', 'Mrs Paws'], 'cat']];
const WORDS = { news: ['I’m sorry about the soup', 'the answer is yes', 'I still have your spoon', 'you snore, and I don’t mind', 'supper’s at mine tonight', 'I was wrong about the goat'], back: ['Did they, now? Well. Tell them all is forgiven.', 'Ha! I knew it. I knew it!', 'Oh. Oh, that’s lovely. Tell them I’ll be there.', 'Three weeks I’ve waited to hear that.', 'Tell them they’re a fool. A dear fool.'] };
const BUILD = { seat: ['a bench', 'somewhere to sit of an evening'], lamp: ['a street lantern', 'a bit of light after dark'], garden: ['a flower garden', 'a few flowers to look at'], shade: ['a planted tree', 'some shade by the road'], fountain: ['a fountain', 'the sound of water in the square'] };
const far = id => Math.round(Math.hypot(pos[id].x, pos[id].z)), cave = id => PLACES[id].cave, name = id => PLACES[id].name.replace(/^The /, 'the ');
const where = id => `${far(id)} metres to the ${bearing(pos[id].x, pos[id].z)}`, person = id => G.people.find(v => v.id === id);
const built = t => G.buildings.filter(b => b.done && b.type === t).length;

// what someone could ask for today; `ask` is said out loud, `task` goes in the journal
const KINDS = {
  visit() { const l = Object.keys(pos).filter(k => !G.found[k]); if (!l.length) return; const id = l.sort((a, b) => far(a) - far(b))[R() * Math.min(4, l.length) | 0]; return { to: id, pay: 12 + far(id) / 9 | 0, ask: `${PLACES[id].rumour} It would be ${where(id)}. Would you go and look for me?`, task: `Look for ${name(id)}, ${where(id)}.`, head: `Find ${name(id)}` }; },
  lost() { const l = Object.keys(pos).filter(k => (G.found[k] || far(k) < 170) && (!cave(k) || G.found[k])); if (!l.length) return; const id = one(l), t = THINGS[R() * THINGS.length | 0]; return { to: id, thing: t, pay: 18 + far(id) / 7 | 0, ask: `I’ve lost ${t[0]}. I was poking about at ${name(id)}, and I must have put it down. Could you fetch it?`, task: `Find ${t[0].replace(/^my /, 'their ')} at ${name(id)}, ${where(id)}.`, head: `Look for ${t[0].replace(/^my /, 'the ')}` }; },
  gem() { if (!['glimmer', 'mine', 'hollow'].some(k => G.found[k])) return; const n = 2 + (R() * 3 | 0); return { n, pay: n * (CRYSTAL + 7), ask: `You’ve been in the caves, haven’t you? Bring me ${n} crystals. I’ve a mind to hang them in the window.`, task: `Bring ${n} crystals from the caves. Break them off the walls with your pick.`, head: `Bring ${n} crystals` }; },
  stray() { const [sort, names, word] = one(PETS), n = one(names); let x = 0, z = 0; for (let t = 0; t < 60; t++) { const a = R() * 6.283, d = 75 + R() * 75; x = Math.sin(a) * d; z = Math.cos(a) * d; if (heightAt(x, z) > WATER + 1 && !(valueAt(x, z) > 1)) break; } return { sort, pet: n, x: Math.round(x), z: Math.round(z), pay: 30, ask: `Have you seen ${n}? My ${word}. The gate was open, and off they went, somewhere to the ${bearing(x, z)}. Please, would you bring ${n} home?`, task: `Find ${n} the ${word}, somewhere to the ${bearing(x, z)}, and lead them home.`, head: `Find ${n}` }; },
  word(v) { const l = G.people.filter(o => o !== v); if (!l.length) return; const o = one(l), w = one(WORDS.news); return { who: o.id, other: o.name, news: w, pay: 8, ask: `Would you find ${o.name} and say that ${w}? I can’t do it myself. I’d go red.`, task: `Tell ${o.name} that ${w.replace(/\bI’m\b/g, `${v.name} is`).replace(/\bI was\b/g, `${v.name} was`).replace(/\bI still have\b/, `${v.name} still has`).replace(/\bI don’t mind\b/, `${v.name} doesn’t mind`).replace(/\bmine\b/, `${v.name}’s`)}.`, head: `Speak to ${o.name}` }; },
  build() { const l = Object.keys(BUILD).filter(t => BP[t] && BP[t].tier <= G.tier); if (!l.length) return; const t = one(l); return { t, from: built(t), pay: 14 + (BP[t].coins || 0) + BP[t].charm * 5 | 0, ask: `You know what this place wants? ${BUILD[t][1][0].toUpperCase() + BUILD[t][1].slice(1)}. Would you put up ${BUILD[t][0]}?`, task: `Build ${BUILD[t][0]} anywhere in the village.`, head: `Build ${BUILD[t][0]}` }; },
  mend() { const l = ruins.filter(b => G.found[b.type] && G.tier >= ({ beacon: 1, abbey: 2, castle: 3 })[b.type]).map(b => b.type); if (!l.length) return; const t = one(l); return { t, pay: { beacon: 60, abbey: 90, castle: 200 }[t], ask: `I went and saw ${name(t)}. It breaks my heart, a thing like that left to the crows. Do you think you could ever put it back up?`, task: `Restore ${name(t)}. Read the sign in front of it to start.`, head: `Restore ${name(t)}` }; },
  tune() { if (G.opened.tune || !pos.circle || !G.found.circle) return; return { pay: 40, ask: 'Those standing stones. My gran swore they’d sing back to you, if you sang to them right. Will you try?', task: 'Listen to the low stone in the middle of the ring, then touch the stones in the same order.', head: 'Make the stones sing' }; },
};
export function offers() { // a few people have something to ask each day
  for (const v of G.people) if (v.offer && G.day - v.offer.day > 2) v.offer = null; const busy = v => v.offer || G.quests.some(q => q.by === v.id), most = Math.min(4, 1 + (G.people.length / 5 | 0)); let n = G.people.filter(v => v.offer).length;
  for (const v of [...G.people].sort(() => R() - 0.5)) { if (n >= most) break; if (busy(v)) continue; const recent = new Set([...G.quests.map(q => q.k), ...G.people.map(o => o.offer?.k)]), ks = Object.keys(KINDS).filter(k => !recent.has(k)).sort(() => R() - 0.5); for (const k of ks) { const q = KINDS[k](v); if (!q) continue; v.offer = { ...q, k, day: G.day }; n++; break; } }
}
export function accept(v) {
  const o = v.offer; if (!o) return false; if (G.quests.length >= MOST) { say('You have five favours to do already'); play('no'); return false; } const q = { ...o, id: G.nextId++, by: v.id, name: v.name, got: 0, ready: false }; v.offer = null; if (q.k === 'word' && !person(q.who)) return false;
  if (q.k === 'lost') { const s = spotIn(q.to); if (!s) return false; q.at = [+s.x.toFixed(1), +s.z.toFixed(1), s.y === undefined ? null : +s.y.toFixed(2)]; } if (q.k === 'build') q.from = built(q.t); G.quests.push(q); G.track = { q: q.id }; begin(q); play('quest'); return true;
}
function begin(q) { if (q.k === 'lost' && !q.got && !lost.some(l => l.q === q.id)) lost.push({ q: q.id, x: q.at[0], z: q.at[1], y: q.at[2] ?? undefined, name: q.thing[0].replace(/^my /, 'the '), shape: q.thing[1], c: q.thing[2] }); if (q.k === 'stray' && !q.ready) addStray(q); }
function end(q) { const i = lost.findIndex(l => l.q === q.id); if (i >= 0) lost.splice(i, 1); if (q.k === 'stray') dropStray(q.id); G.quests = G.quests.filter(o => o !== q); if (G.track?.q === q.id) G.track = null; }
export function giveUp(q) { end(q); say(`You let ${q.name} down gently`); }
export const pickUp = l => { const q = G.quests.find(q => q.id === l.q); lost.splice(lost.indexOf(l), 1); if (q) { q.got = 1; ready(q); } };
export function meetStray(o) { const q = G.quests.find(q => q.id === o.stray); o.tame = true; if (q) { q.tame = true; say(`${q.pet} will follow you now. Lead them to ${q.name}.`); G.track = { q: q.id }; } }
function ready(q) { if (q.ready) return; q.ready = true; play('quest'); say(`Go and tell ${q.name}`); }
export function finish(v) { // called as you start talking; gives back what they say, if you had done something for them
  const word = G.quests.find(q => q.k === 'word' && q.who === v.id && !q.ready); if (word) { word.ready = true; play('quest'); say(`Now go back to ${word.name}`); return one(WORDS.back); }
  const q = G.quests.find(q => q.by === v.id && (q.ready || q.k === 'gem' && G.bag.crystal >= q.n)); if (!q) return ''; if (q.k === 'gem') G.bag.crystal -= q.n; const pay = Math.round(q.pay * (1 + (lvl(G.me, 'trading') - 1) * 0.01)); G.coins += pay; v.mood = Math.min(100, v.mood + 20); v.bond = (v.bond || 0) + 1; G.stats.favours = (G.stats.favours || 0) + 1; end(q); gain('trading', 8); play('done'); say(`${v.name} gives you ${pay} coins`, true); return thanks(v);
}
export const target = q => { // where to go for it now
  const v = person(q.by), on = p => p && { x: p.x, z: p.z, y: heightAt(p.x, p.z) + 1.7 }; if (q.ready || q.k === 'gem' && G.bag.crystal >= q.n) return v && !v.hidden ? on(v) : v && on(homeOf(v) || manor() || v); if (q.k === 'visit' || q.k === 'tune') return on(pos[q.to || 'circle']); if (q.k === 'lost') return cave(q.to) ? on(pos[q.to]) : { x: q.at[0], z: q.at[1], y: heightAt(q.at[0], q.at[1]) + 1 }; if (q.k === 'stray') { const s = strayAt(q.id); return s?.tame ? v && on(v) : on(s || q); }
  if (q.k === 'word') { const o = person(q.who); return o && !o.hidden ? on(o) : null; } if (q.k === 'mend') return on(pos[q.t]); if (q.k === 'gem') { const id = ['glimmer', 'mine', 'hollow'].filter(k => G.found[k]).sort((a, b) => Math.hypot(pos[a].x - G.player.x, pos[a].z - G.player.z) - Math.hypot(pos[b].x - G.player.x, pos[b].z - G.player.z))[0]; return on(pos[id]); } return null;
};
export const progress = q => q.ready ? `Done. Go and tell ${q.name}.` : q.k === 'gem' ? G.bag.crystal >= q.n ? `You have them. Take them to ${q.name}.` : `${q.task} You have ${G.bag.crystal}.` : q.k === 'stray' && q.tame ? `Lead ${q.pet} back to ${q.name}.` : q.task;
export function tracked() { // what the goal box should show while you follow something
  const t = G.track; if (!t) return null; if (t.q) { const q = G.quests.find(q => q.id === t.q); return q ? { head: q.head, text: progress(q), at: target(q) } : null; } if (t.place && pos[t.place]) { const p = pos[t.place], found = G.found[t.place]; return { head: found ? PLACES[t.place].name : `Look for ${name(t.place)}`, text: found ? PLACES[t.place].text : `${where(t.place)[0].toUpperCase()}${where(t.place).slice(1)} of camp.`, at: { x: p.x, z: p.z, y: heightAt(p.x, p.z) + 2 } }; } return null;
}
export function initQuests() { for (const q of G.quests) begin(q); if (G.people.length && !G.people.some(v => v.offer) && !G.quests.length) offers(); day = G.day; }
let day = 0, t = 0;
export function stepQuests(dt, me) {
  if (G.day !== day) { day = G.day; offers(); } if ((t += dt) < 0.4) return; t = 0; if (G.people.length && !G.quests.length && !G.stats.firstOffer && G.stats.hired) { offers(); G.stats.firstOffer = 1; }
  if (G.track?.place && G.found[G.track.place] && Math.hypot(pos[G.track.place].x - me.x, pos[G.track.place].z - me.z) < 14) G.track = null;
  for (const q of [...G.quests]) {
    const v = person(q.by); if (!v) { end(q); say(`${q.name} has left, so that favour is off`); continue; } if (q.ready) continue; if (q.k === 'visit' && G.found[q.to] || q.k === 'build' && built(q.t) > q.from || q.k === 'mend' && has(q.t) || q.k === 'tune' && G.opened.tune) ready(q);
    if (q.k === 'word' && !person(q.who)) { end(q); say(`${q.other} has left, so that message is off`); } if (q.k === 'stray') { const s = strayAt(q.id); if (!s) addStray(q); else if (s.tame) { const h = homeOf(v); if (Math.hypot(s.x - v.x, s.z - v.z) < 9 || h && Math.hypot(s.x - h.x, s.z - h.z) < 11) ready(q); } }
  }
  for (const v of G.people) v.done = G.quests.some(q => q.by === v.id && (q.ready || q.k === 'gem' && G.bag.crystal >= q.n) || q.k === 'word' && q.who === v.id && !q.ready);
}
