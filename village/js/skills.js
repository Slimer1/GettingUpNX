// Getting better by doing. You and every villager have the same skills, from 1 to 100.
export const SKILLS = {
  strength: { name: 'Strength', how: 'Carry things. Heavy, full loads teach most. Pumping water helps too.', gives: l => `Carry ${Math.round(carryScale(l) * 100 - 100)}% more` },
  athletics: { name: 'Athletics', how: 'Run. Walking helps a little.', gives: l => `Move ${Math.round(paceScale(l) * 100 - 100)}% faster` },
  woodcutting: { name: 'Woodcutting', how: 'Fell trees and split firewood.', gives: l => `Each swing bites ${Math.round((l - 1) * 2)}% deeper` },
  sawing: { name: 'Sawing', how: 'Saw planks at the workbench.', gives: l => `Saw ${Math.round((l - 1) * 1.5)}% faster, ${l - 1}% chance of a fifth plank` },
  building: { name: 'Building', how: 'Place pieces and nail them down.', gives: l => l < 40 ? `Hammer ${l - 1}% faster. At 40, one blow is enough` : `Hammer ${l - 1}% faster, one blow a piece` },
  mining: { name: 'Mining', how: 'Break boulders and work the quarry.', gives: l => `Each blow counts for ${Math.round((l - 1) * 2)}% more` },
  farming: { name: 'Growing', how: 'Pick berries, hoe the farm and look after hens.', gives: l => `${3 + Math.floor(l / 12)} food from each bush` },
  craft: { name: 'Crafts', how: 'Work the forge, fire bricks, bake or weave.', gives: l => `Earn ${l - 1}% more at the forge, kiln, oven and loom` },
  trading: { name: 'Trading', how: 'Pour ale, mind a stall, run errands.', gives: l => `Earn ${l - 1}% more serving and from errands` },
  teaching: { name: 'Teaching', how: 'Take a class at the schoolhouse.', gives: l => `Earn ${l - 1}% more from each class` },
  fishing: { name: 'Fishing', how: 'Fish from the jetty on the lake.', gives: l => `Land ${l - 1}% more fish` },
};
// Each level needs a little more practice than the last.
export const levelAt = xp => Math.min(100, -2.5 + Math.sqrt(12.25 + 2 * (xp || 0)));
export const xpFor = l => ((l + 2.5) ** 2 - 12.25) / 2;
export const lvl = (who, k) => Math.floor(levelAt(who.xp[k]) + 1e-6);
export const carryScale = l => 1 + (l - 1) * 0.02;
export const paceScale = l => 1 + (l - 1) * 0.005;
export const rank = l => l < 10 ? 'Novice' : l < 25 ? 'Apprentice' : l < 50 ? 'Skilled' : l < 75 ? 'Expert' : 'Master';
export const JOB_SKILL = { woodcutter: 'woodcutting', sawyer: 'sawing', builder: 'building', forager: 'farming', farmer: 'farming', mason: 'mining', brickmaker: 'craft', trader: 'trading', innkeeper: 'trading', fisher: 'fishing', watercarrier: 'strength', henkeeper: 'farming', weaver: 'craft', baker: 'craft', teacher: 'teaching', potter: 'craft', healer: 'craft', haulier: 'strength' };
export const JOB_LIST = Object.keys(SKILLS);

// Paid work you can do yourself: stop the marker in the yellow. A run of good ones pays more.
export const GIGS = {
  block: { name: 'Split firewood', skill: 'woodcutting', tool: 'axe', sound: 'chop', uses: { log: 1 }, coins: 0.8, act: 'Swing' },
  smith: { name: 'Work the forge', skill: 'craft', tool: 'hammer', sound: 'clink', coins: 1.4, act: 'Strike' },
  tavern: { name: 'Pour ale', skill: 'trading', sound: 'pour', coins: 1.1, fill: 1, act: 'Stop pouring' },
  market: { name: 'Mind a stall', skill: 'trading', sound: 'coin', coins: 1, act: 'Make the sale' },
  farm: { name: 'Hoe the rows', skill: 'farming', tool: 'pick', sound: 'rustle', gives: 'food', n: 1.5, act: 'Hoe' },
  orchard: { name: 'Pick apples', skill: 'farming', sound: 'rustle', gives: 'food', kind: 'fruit', n: 1.5, act: 'Pick' },
  pottery: { name: 'Throw a pot', skill: 'craft', sound: 'put', coins: 1.3, act: 'Shape the clay' },
  apothecary: { name: 'Mix medicine', skill: 'craft', sound: 'pour', coins: 1.2, fill: 1, act: 'Stop pouring' },
  quarry: { name: 'Cut stone', skill: 'mining', tool: 'pick', sound: 'clink', gives: 'stone', n: 1.5, act: 'Strike' },
  kiln: { name: 'Fire bricks', skill: 'craft', sound: 'fire', uses: { stone: 1, log: 1 }, gives: 'brick', n: 4, fill: 1, act: 'Open the kiln' },
  pump: { name: 'Work the pump', skill: 'strength', sound: 'pour', gives: 'water', n: 2.5, act: 'Push down' },
  coop: { name: 'Collect eggs', skill: 'farming', sound: 'rustle', gives: 'food', kind: 'egg', n: 1.4, act: 'Reach in' },
  loom: { name: 'Work the loom', skill: 'craft', sound: 'thud', coins: 1.1, act: 'Throw the shuttle' },
  bakery: { name: 'Bake bread', skill: 'craft', sound: 'fire', uses: { food: 1 }, gives: 'food', kind: 'bread', n: 3, fill: 1, act: 'Take out the loaves' },
  school: { name: 'Take a class', skill: 'teaching', sound: 'coin', coins: 1.3, act: 'Answer' },
  fish: { name: 'Fish', kind: 'fish', skill: 'fishing', sound: 'splash', gives: 'food', n: 1.8, act: 'Pull' },
};
export const RENTS = [{ name: 'Free', k: 0, mood: 20 }, { name: 'Low', k: 0.5, mood: 10 }, { name: 'Fair', k: 1, mood: 0 }, { name: 'High', k: 1.5, mood: -28 }];
export const moodWord = m => m < 20 ? 'Miserable' : m < 40 ? 'Unhappy' : m < 60 ? 'Content' : m < 80 ? 'Happy' : 'Delighted';
