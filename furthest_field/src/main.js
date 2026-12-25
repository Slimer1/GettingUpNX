// Starts the game, runs the loop, moves between worlds and saves.
import * as THREE from 'three';
import * as S from './state.js';
import { GOALS, PLANETS } from './data.js';
import { Earth } from './earth.js';
import { Space } from './space.js';
import { Planet } from './planet.js';
import { ui } from './ui.js';
import { input, initInput, pollInput, endInput, release } from './input.js';
import { runTweens, dispose } from './common.js';
import * as audio from './audio.js';

const KEY = 'furthest-field-save', canvas = document.getElementById('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  document.getElementById('fade').style.opacity = 0; const t = document.getElementById('title'); t.classList.remove('off');
  t.innerHTML = '<h1>Sorry</h1><p>This phone cannot draw the game. Updating Android System WebView in the Play Store may fix it.</p>'; throw e;
}
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const G = { s: null, place: null, cine: 0, skip: false, onSkip: null, onMark: null, quality: 1, playing: false };
let wiped = false;

// Saves go to the Android app when there is one, and to the browser when there is not.
const store = {
  read() { try { return window.Native ? Native.load() : localStorage.getItem(KEY); } catch { return null; } },
  write(t) { try { window.Native ? Native.save(t) : localStorage.setItem(KEY, t); } catch { /* private window: play on without saving */ } },
};
G.save = () => { if (!G.playing || wiped) return; G.s.saved = Date.now(); store.write(S.serialize(G.s)); };
G.changed = () => { if (S.advanceGoal(G.s)) { ui.goalDone(); audio.sfx.learn(); } ui.goal(G.s); ui.badges(G.s); };
G.applySettings = () => audio.setOptions(G.s.settings);
G.cineOn = (skippable) => { G.cine++; release(); input.frozen = true; ui.hud(false); document.body.classList.toggle('canskip', skippable); };
G.cineOff = () => { G.cine = Math.max(0, G.cine - 1); if (!G.cine) { G.skip = false; input.frozen = false; ui.hud(true); document.body.classList.remove('canskip'); } };
document.getElementById('skip').addEventListener('click', () => { G.skip = true; G.onSkip?.(); });
G.reset = () => { G.s = S.newState(); store.write(S.serialize(G.s)); wiped = true; location.reload(); };

G.go = (place, opt = {}) => {
  const old = G.place; old?.exit?.();
  G.place = place === 'earth' ? new Earth(G) : place === 'space' ? new Space(G, opt) : new Planet(G, place);
  if (old) dispose(old.scene);
  resize(); G.place.enter();
  if (opt.landed) { G.place.p.x = 63; G.place.look.set(63, 1.5, 0); ui.fade(0, '#fff', 0.8); }
  G.changed(); G.save();
};

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * G.quality); renderer.setSize(w, h, false);
  if (G.place) { G.place.cam.aspect = w / h; G.place.cam.updateProjectionMatrix(); }
}
addEventListener('resize', resize);

// Slow phone: draw fewer pixels first, then drop shadows.
let slow = 0, n = 0, sum = 0;
function watch(dt) { sum += dt; if (++n < 90) return; const avg = sum / n; n = sum = 0; if (document.hidden || G.fixedQuality) return; slow = avg > 1 / 38 ? slow + 1 : 0; if (slow >= 2) { slow = 0; if (G.quality > 0.55) { G.quality -= 0.15; resize(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; G.place.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } } }

let last = performance.now(), hudT = 0, saveT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.25, (now - last) / 1000), dt = Math.min(0.05, real); last = now;
  G.advance(dt, real); watch(real);
  renderer.render(G.place.scene, G.place.cam);
}
G.advance = (dt, real = dt) => {
  if (ui.isOpen) input.frozen = true; else if (!G.cine) input.frozen = !G.playing;
  pollInput();
  if (G.playing) S.tick(G.s, real);
  runTweens(dt, G.skip); G.place.update(dt); endInput();
  if ((hudT += dt) > 0.4) { hudT = 0; if (G.playing) { G.changed(); ui.tickPanel(); } }
  if ((saveT += dt) > 10) { saveT = 0; if (!G.cine) G.save(); }
};

addEventListener('visibilitychange', () => { audio.pause(document.hidden); if (document.hidden) G.save(); else { last = performance.now(); if (G.playing) away(); } });
addEventListener('pagehide', G.save);
function away() { const r = S.catchUp(G.s); G.s.saved = Date.now(); if (r && Object.keys(r.gain).length && r.secs > 300) { const h = r.secs / 3600; ui.toast(`Away for ${h >= 1 ? h.toFixed(1) + ' hours' : Math.round(r.secs / 60) + ' minutes'}. The farm kept going.`); ui.gained(Object.fromEntries(Object.entries(r.gain).sort((a, b) => b[1] - a[1]).slice(0, 5))); } }
// The Android back button. Returns false when there is nothing left to close.
window.gameBack = () => { if (document.getElementById('dialog').classList.contains('on')) return true; if (ui.isOpen) { ui.closePanel(); return true; } G.save(); return false; };
window.gamePause = (p) => { audio.pause(p); if (p) G.save(); else { last = performance.now(); if (G.playing) away(); } };

function boot() {
  let old = store.read();
  if (old) try { G.s = S.deserialize(old); } catch (e) { console.warn('Save not readable, starting fresh', e); try { localStorage.setItem(KEY + '-broken', old); } catch { /* nowhere to keep it */ } old = null; }
  G.s ||= S.newState();
  initInput(canvas); ui.init(G);
  // Scenes in space are rebuilt from their name; anything else starts at home.
  const at = G.s.place; if (PLANETS[at]) G.go(at); else if (at === 'space') G.go('space', { from: 'earth', galaxy: G.s.galaxy === 'android' ? 'android' : undefined }); else G.go('earth');
  if (at === 'earth') G.place.free = { p: new THREE.Vector3(27.6, 2.6, 13), l: new THREE.Vector3(27.6, 2.9, 0) };
  ui.hud(false); ui.fade(0, '#000', 0.8); document.getElementById('title').classList.remove('off');
  const play = document.getElementById('play'); play.textContent = G.s.introSeen ? 'Carry on' : 'Play';
  play.addEventListener('click', async () => {
    audio.start(); G.applySettings(); audio.sfx.build(); document.getElementById('title').classList.add('off'); G.playing = true; last = performance.now(); G.place.free = null;
    if (!G.s.introSeen) { await ui.fade(1, '#000', 0.5); G.place.intro(); } else { ui.hud(true); away(); } G.changed();
  }, { once: true });
  resize(); requestAnimationFrame(frame);
}
window.G = G; window.GameRules = S; boot();
