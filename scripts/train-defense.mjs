// Offline only. Estimate how often undeclared opponents are ready, using
// information available at the time of a CPU discard. Separate validation seeds.
import { Session, M } from "../src/game/engine.js";
const games = Number(process.argv[2] ?? 200);
const counts = Array.from({ length: 4 }, () =>
  Array.from({ length: 5 }, () => [0, 0]),
);
for (let seed = 1000; seed < 1000 + games; seed++) {
  const s = new Session({ level: 3 }, "normal", { seed });
  while (!s.finished) {
    const g = s.game,
      m = g.model;
    if (g._status === "dapai") {
      for (let i = 0; i < 4; i++) {
        const hand = m.shoupai[i];
        if (i === m.lunban || hand.lizhi) continue;
        const stage = Math.min(3, Math.floor(m.he[i]._pai.length / 5));
        const bin = counts[stage][hand._fulou.length];
        bin[1]++;
        if (M.Util.xiangting(hand) === 0) bin[0]++;
      }
    }
    s.step(null, { record: false });
  }
}
console.log(JSON.stringify(counts));
console.table(
  counts.map((row) => row.map(([hit, n]) => Math.round((100 * hit) / n))),
);
