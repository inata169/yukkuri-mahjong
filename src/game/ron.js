import { M } from "./engine.js";
import { pcg32 } from "./random.js";
import { sample, startRound, unseen, wilson } from "./simulation.js";
import { normalize } from "./tiles.js";

// Test only this discard. Skip full game construction for impossible wins.
// The engine still decides furiten, yaku, double ron, triple draw and payments.
export function immediate(pos, draw, cuts) {
  const waits = new Set();
  for (let seat = 0; seat < 4; seat++) {
    if (seat === pos.seat) continue;
    const hand = new M.Shoupai(draw.hands[seat]);
    hand._fulou = pos.melds[seat].slice();
    if (M.Util.xiangting(hand) === 0)
      for (const p of M.Util.tingpai(hand)) waits.add(p);
  }
  return cuts.map((p) => {
    if (!waits.has(normalize(p))) return null;
    const g = startRound(pos, draw);
    g.dapai(p);
    g.reply_dapai();
    if (g._status !== "hule")
      return g._event.pingju?.name === "三家和" ? { triple: true } : null;
    const winners = [];
    let cost = 0;
    while (true) {
      const win = g._event.hule;
      if (win.baojia !== pos.seat)
        throw Error("ロンの支払いを確認できません。");
      winners.push(win.l);
      cost -= win.fenpei[pos.seat];
      if (!g._hule.length) break;
      g.reply_hule();
    }
    return { winners, cost };
  });
}

export function ronStats(row, n) {
  const rate = (hits) => ({ hits, rate: hits / n, interval: wilson(hits, n) });
  return {
    p: row.p,
    ...rate(row.hits),
    seats: row.seats.map(rate),
    double: rate(row.double),
    triple: row.triple,
    meanLoss: row.hits ? row.total / row.hits : null,
    expectedLoss: row.total / n,
  };
}

// Undeclared hands: stage by 5 discards and number of exposed groups,
// estimated offline with scripts/train-defense.mjs. Pool the sparse early
// three-group bin. These are sampling constraints only, never declarations.
const tenpai = [
  [0, 5, 17, 74, 100],
  [0, 28, 43, 74, 100],
  [0, 54, 60, 75, 100],
  [1, 72, 78, 87, 100],
];

function defenseDraw(pos, pool, random) {
  const ready = pos.ready.map((declared, i) => {
    if (declared || i === pos.seat) return declared;
    const stage = Math.min(3, Math.floor(pos.rivers[i].length / 5));
    const chance = tenpai[stage][pos.melds[i].length];
    return chance > 0 && random() / 2 ** 32 < chance / 100;
  });
  return sample({ ...pos, ready }, pool, random, "inferred");
}

export function* ronBatches({ pos, cuts, count = 1000, seed = 42 }) {
  const random = pcg32(seed),
    pool = unseen(pos);
  const rows = cuts.map((p) => ({
    p,
    hits: 0,
    seats: [0, 0, 0, 0],
    double: 0,
    triple: 0,
    total: 0,
  }));
  for (let n = 1; n <= count; n++) {
    const draw = defenseDraw(pos, pool, random);
    immediate(pos, draw, cuts).forEach((out, i) => {
      if (!out) return;
      const row = rows[i];
      if (out.triple) {
        row.triple++;
        return;
      }
      row.hits++;
      row.total += out.cost;
      if (out.winners.length === 2) row.double++;
      for (const seat of out.winners) row.seats[seat]++;
    });
    if (n % 25 === 0 || n === count)
      yield { done: n, count, seed, rows: rows.map((row) => ronStats(row, n)) };
  }
}
