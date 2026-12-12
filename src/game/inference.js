import M from "@kobalab/majiang-core";
import { bounded } from "./random.js";
import { parseTiles } from "./tiles.js";

// Draw a uniform subset without replacement. The proposals below are alternatives,
// not extra tiles: remove only the selected hand from the shared pool.
function proposal(bag, size, next) {
  const chips = bag.slice();
  for (let i = 0; i < size; i++) {
    const j = i + bounded(next, chips.length - i);
    [chips[i], chips[j]] = [chips[j], chips[i]];
  }
  return chips.slice(0, size);
}
export function affinity(tiles, melds, river) {
  const hand = new M.Shoupai(tiles);
  hand._fulou = melds.slice();
  const stage = Math.min(1, river.length / 12);
  const visible = melds.flatMap(parseTiles);
  const suited = visible.filter((t) => t[0] !== "z");
  const colors = new Set(suited.map((t) => t[0]));
  // A later hand is likelier to be organized. Multiple same-suit calls and
  // early deliberate discards of other suits give a small additional cue.
  const distance = M.Util.xiangting(hand);
  let weight =
    1 + Math.round((stage * 6 + melds.length) * Math.max(0, 4 - distance));
  for (const suit of "mps") {
    const held = tiles.filter((t) => t[0] === suit).length;
    const discarded = river
      .slice(0, 6)
      .filter((t) => !t.includes("_") && t[0] === suit).length;
    weight += Math.max(0, 3 - discarded) * held;
    if (colors.size === 1 && colors.has(suit))
      weight += held * (suited.length >= 6 ? 6 : 2);
  }
  return weight;
}
export function inferredHand(bag, melds, river, next) {
  const size = 13 - 3 * melds.length;
  if (!river.length && !melds.length) return bag.splice(0, size);
  const pool = Array.from({ length: 4 }, () => {
    const tiles = proposal(bag, size, next);
    return { tiles, weight: affinity(tiles, melds, river) };
  });
  let choice = bounded(
    next,
    pool.reduce((sum, h) => sum + h.weight, 0),
  );
  const hand = pool.find((h) => (choice -= h.weight) < 0).tiles;
  for (const t of hand) bag.splice(bag.indexOf(t), 1);
  return hand;
}
