// Backtest on seeded CPU games, recording a prediction before resolving each discard.
// The simulated hands never see the real wall or concealed opponent tiles.
import { Session } from "../src/game/engine.js";
import { position } from "../src/game/simulation.js";
import { ronBatches } from "../src/game/ron.js";
const games = Number(process.argv[2] ?? 20);
const count = Number(process.argv[3] ?? 100);
const first = Number(process.argv[4] ?? 0);
const groups = new Map();
for (let seed = first; seed < first + games; seed++) {
  const s = new Session({ level: 3 }, "normal", { seed });
  while (!s.finished) {
    const g = s.game;
    const choices = s.actions().filter((a) => a.kind === "discard");
    const picked = g._reply[0]?.dapai?.replace(/\*$/, "");
    if (choices.length < 2 || !choices.some((c) => c.tile === picked)) {
      s.step(null, { record: false });
      continue;
    }
    const pos = position(s.me);
    const ready = pos.ready.filter(Boolean).length;
    // One eligible position per group of ten unthreatened discards.
    if (!ready && pos.rivers[pos.seat].length % 10 !== 9) {
      s.step(null, { record: false });
      continue;
    }
    const group = groups.get(ready) ?? {
      riichi: ready,
      n: 0,
      expected: 0,
      observed: 0,
      brier: 0,
    };
    groups.set(ready, group);
    let result;
    for (const batch of ronBatches({
      pos,
      cuts: [picked],
      seed: 42 + seed * 10000 + group.n,
      count,
    }))
      result = batch.rows[0];
    s.step(null, { record: false });
    if (g._status !== "dapai" || g._dapai.replace(/\*$/, "") !== picked)
      throw Error("打牌が異なります");
    s.step(null, { record: false });
    const hit = Number(g._event.hule?.baojia === pos.seat);
    group.n++;
    group.expected += result.rate;
    group.observed += hit;
    group.brier += (result.rate - hit) ** 2;
  }
}
for (const group of groups.values()) {
  const { riichi, n, expected, observed, brier } = group;
  console.log({
    riichi,
    n,
    predicted: expected / n,
    observed: observed / n,
    hits: observed,
    brier: brier / n,
  });
}
