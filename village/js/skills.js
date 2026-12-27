// Getting better by doing. You and every villager have the same skills, from 1 to 100.
export const SKILLS = {
  strength: { name: 'Strength', how: 'Carry things. Heavy, full loads teach most.', gives: l => `Carry ${Math.round(carryScale(l) * 100 - 100)}% more` },
  athletics: { name: 'Athletics', how: 'Run. Walking helps a little.', gives: l => `Move ${Math.round(paceScale(l) * 100 - 100)}% faster` },
  woodcutting: { name: 'Woodcutting', how: 'Fell trees and split firewood.', gives: l => `Each swing bites ${Math.round((l - 1) * 2)}% deeper` },
  sawing: { name: 'Sawing', how: 'Saw planks at the workbench.', gives: l => `Saw ${Math.round((l - 1) * 1.5)}% faster, ${l - 1}% chance of a fifth plank` },
  building: { name: 'Building', how: 'Place pieces and nail them down.', gives: l => l < 40 ? `Hammer ${l - 1}% faster. At 40, one blow is enough` : `Hammer ${l - 1}% faster, one blow a piece` },
  mining: { name: 'Mining', how: 'Break boulders and work the quarry.', gives: l => `Each blow counts for ${Math.round((l - 1) * 2)}% more` },
  farming: { name: 'Growing', how: 'Pick berries and hoe the farm.', gives: l => `${3 + Math.floor(l / 12)} food from each bush` },
  craft: { name: 'Forge and kiln', how: 'Work the forge or fire bricks.', gives: l => `Earn ${l - 1}% more at the forge and kiln` },
  trading: { name: 'Trading', how: 'Pour ale, mind a stall, run errands.', gives: l => `Earn ${l - 1}% more serving and from errands` },
  fishing: { name: 'Fishing', how: 'Fish from the jetty on the lake.', gives: l => `Land ${l - 1}% more fish` },
};
// Each level needs a little more practice than the last.
export const levelAt = xp => Math.min(100, -2.5 + Math.sqrt(12.25 + 2 * (xp || 0)));
export const xpFor = l => ((l + 2.5) ** 2 - 12.25) / 2;
export const lvl = (who, k) => Math.floor(levelAt(who.xp[k]) + 1e-6);
export const carryScale = l => 1 + (l - 1) * 0.02;
export const paceScale = l => 1 + (l - 1) * 0.005;
export const rank = l => l < 10 ? 'Novice' : l < 25 ? 'Apprentice' : l < 50 ? 'Skilled' : l < 75 ? 'Expert' : 'Master';
export const JOB_SKILL = { woodcutter: 'woodcutting', sawyer: 'sawing', builder: 'building', forager: 'farming', farmer: 'farming', mason: 'mining', brickmaker: 'craft', trader: 'trading', innkeeper: 'trading', fisher: 'fishing' };
export const JOB_LIST = Object.keys(SKILLS);

// Paid work you can do yourself: stop the marker in the yellow. A run of good ones pays more.
export const GIGS = {
  block: { name: 'Split firewood', skill: 'woodcutting', tool: 'axe', sound: 'chop', uses: { log: 1 }, coins: 0.8, act: 'Swing' },
  smith: { name: 'Work the forge', skill: 'craft', tool: 'hammer', sound: 'clink', coins: 1.4, act: 'Strike' },
  tavern: { name: 'Pour ale', skill: 'trading', sound: 'pour', coins: 1.1, fill: 1, act: 'Stop pouring' },
  market: { name: 'Mind a stall', skill: 'trading', sound: 'coin', coins: 1, act: 'Make the sale' },
  farm: { name: 'Hoe the rows', skill: 'farming', tool: 'pick', sound: 'rustle', gives: 'food', n: 1.5, act: 'Hoe' },
  quarry: { name: 'Cut stone', skill: 'mining', tool: 'pick', sound: 'clink', gives: 'stone', n: 1.5, act: 'Strike' },
  kiln: { name: 'Fire bricks', skill: 'craft', sound: 'fire', uses: { stone: 1, log: 1 }, gives: 'brick', n: 4, fill: 1, act: 'Open the kiln' },
  fish: { name: 'Fish', skill: 'fishing', sound: 'splash', gives: 'food', n: 1.8, act: 'Pull' },
};
export const RENTS = [{ name: 'Free', k: 0, mood: 20 }, { name: 'Low', k: 0.5, mood: 10 }, { name: 'Fair', k: 1, mood: 0 }, { name: 'High', k: 1.5, mood: -28 }];
export const FURNISH = [{ name: 'a table and stools', cost: { plank: 8 }, coins: 0 }, { name: 'a rug and shelves', cost: { plank: 10 }, coins: 15 }, { name: 'flower tubs by the door', cost: { plank: 6 }, coins: 40 }];
export const moodWord = m => m < 20 ? 'Miserable' : m < 40 ? 'Unhappy' : m < 60 ? 'Content' : m < 80 ? 'Happy' : 'Delighted';
