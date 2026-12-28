// Plays the game with a simple bot and prints how long each world takes. node tests/pace.js [worlds] [taps per second]
const C = require('../app/src/main/assets/js/core.js');
function play(worlds, tps) {
  const s = C.newGame(0), out = [];
  const order = ['old', 'kilns', 'lungs', 'packet', 'roots', 'hands', 'pitch'];
  let acc = 0;
  while (s.planet < worlds) {
    s.tool = C.heatPct(s) <= C.oxyPct(s) ? 'heat' : 'oxy';
    for (acc += tps * .5; acc >= 1; acc--) C.tap(s);
    C.tick(s, .5);
    for (let k = 0; k < 4; k++) { const b = C.bestBuy(s); if (!b || !C.buy(s, b.kind, b.i, 1)) break; }
    if (s.done) {
      const own = Object.values(s.own).map(a => a.join('/')).join('  ');
      out.push([C.planetAt(s.planet).name, s.times.at(-1), own]);
      C.travel(s);
      for (let go = true; go;) { go = false; for (const id of order) if (C.buyPerk(s, id)) go = true; }
    }
    if (s.worldTime > 36000) { out.push([C.planetAt(s.planet).name, Infinity, 'stuck h=' + C.heatPct(s).toFixed(2) + ' o=' + C.oxyPct(s).toFixed(2)]); break; }
  }
  return out;
}
module.exports = play;
if (require.main === module) for (const tps of process.argv[3] ? [+process.argv[3]] : [4, 1]) {
  console.log('\n' + tps + ' taps/s');
  for (const [n, t, own] of play(+process.argv[2] || 10, tps)) console.log(n.padEnd(12), t === Infinity ? 'STUCK' : C.fmtTime(t).padEnd(9), own);
}
