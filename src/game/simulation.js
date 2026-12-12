import { inferredHand } from "./inference.js";
import { M, simulationGame } from "./engine.js";
import { pcg32, shuffle, freshSeed } from "./random.js";
import { fullSet, handTiles, normalize, parseTiles } from "./tiles.js";

// Whitelist the public view. Neither Session nor a game snapshot crosses the worker boundary.
export function position(player) {
  const m = player.model;
  return {
    seat: player._menfeng,
    own: player.shoupai.toString(),
    rivers: m.he.map((h) => h._pai.slice()),
    melds: m.shoupai.map((h) => h._fulou.slice()),
    ready: m.shoupai.map((h) => !!h.lizhi),
    declarations: m.shoupai.map((h, i) => {
      if (!h.lizhi) return null;
      const r = player.riichiInfo?.[i];
      return {
        double: !!r?.double,
        ippatsu: !!r?.ippatsu,
        passed: r?.passed.slice() ?? [],
      };
    }),
    dora: player.shan.baopai.slice(),
    left: player.shan.paishu,
    defen: m.defen.slice(),
    changbang: m.changbang,
    lizhibang: m.lizhibang,
    zhuangfeng: m.zhuangfeng,
    jushu: m.jushu,
    length: player._rule.場数,
  };
}
export function unseen(pos) {
  const pool = fullSet();
  const visible = [
    ...handTiles(M.Shoupai.fromString(pos.own)),
    ...pos.rivers.flat().filter((p) => !/[+=-]$/.test(p)),
    ...pos.melds.flat().flatMap(parseTiles),
    ...pos.dora,
  ];
  for (const p of visible) {
    const index = pool.indexOf(p.slice(0, 2));
    if (index < 0) throw Error("公開牌の枚数が合いません");
    pool.splice(index, 1);
  }
  return pool;
}
// Approximate riichi by constructing complete groups and sampling a tenpai remainder.
function readyTiles(pool, melds, random) {
  const size = 13 - 3 * melds.length;
  for (let retry = 0; retry < 80; retry++) {
    const rest = shuffle(pool.slice(), random),
      groups = [];
    while (groups.length < size - 4) {
      let found = false;
      for (const p of rest) {
        const t = normalize(p),
          s = t[0],
          n = +t[1];
        const options = [[t, t, t]];
        if (s !== "z" && n <= 7) options.push([t, s + (n + 1), s + (n + 2)]);
        for (const group of shuffle(options, random)) {
          const ids = [];
          for (const x of group) {
            const idx = rest.findIndex(
              (v, i) => !ids.includes(i) && normalize(v) === x,
            );
            if (idx < 0) break;
            ids.push(idx);
          }
          if (ids.length !== 3) continue;
          for (const idx of ids.sort((a, b) => b - a))
            groups.push(rest.splice(idx, 1)[0]);
          found = true;
          break;
        }
        if (found) break;
      }
      if (!found) break;
    }
    if (groups.length < Math.max(0, size - 4)) continue;
    for (let j = 0; j < 60; j++) {
      const tiles = groups.concat(
        shuffle(rest, random).slice(0, size - groups.length),
      );
      const h = new M.Shoupai(tiles);
      h._fulou = melds.slice();
      if (M.Util.xiangting(h) === 0 && M.Util.tingpai(h).length) {
        for (const p of tiles) pool.splice(pool.indexOf(p), 1);
        return tiles;
      }
    }
  }
  return null;
}
function kanCounts(pos) {
  return pos.melds.map(
    (ms) => ms.filter((x) => x.match(/\d/g).length === 4).length,
  );
}
export function sample(
  pos,
  pool,
  random = pcg32(freshSeed()),
  model = "uniform",
) {
  // A tenpai hand for one opponent may leave no possible tenpai for
  // the next. Redraw the entire assignment from the original pool,
  // continuing the same PCG stream. Never count a failed proposal.
  for (let i = 0; i < 16; i++) {
    const draw = assignHands(pos, pool, random, model);
    if (draw) return draw;
  }
  throw Error(
    "リーチ手の組み合わせを作れませんでした。別のシードをお試しください。",
  );
}
function assignHands(pos, pool, random, model) {
  const bag = shuffle(pool.slice(), random),
    hands = [];
  const seats = shuffle(
    [0, 1, 2, 3].filter((i) => i !== pos.seat),
    random,
  );
  for (const i of seats.sort(
    (a, b) => Number(pos.ready[b]) - Number(pos.ready[a]),
  )) {
    const melds = pos.melds[i],
      ready = pos.ready[i];
    hands[i] = ready
      ? readyTiles(bag, melds, random)
      : model === "inferred"
        ? inferredHand(bag, melds, pos.rivers[i], random)
        : bag.splice(0, 13 - 3 * melds.length);
    if (!hands[i]) return null;
  }
  shuffle(bag, random);
  // Shan.gangzimo() shifts one tile off the FRONT for each kan. The
  // original indicator is now at 4 - kans, then later indicators follow it.
  const kans = kanCounts(pos).reduce((a, b) => a + b, 0);
  pos.dora.forEach((p, i) => bag.splice(4 - kans + i, 0, p));
  if (bag.length !== pos.left + 14) throw Error("山の残り枚数が合いません");
  return { hands, wall: bag };
}
function river(tiles) {
  const h = new M.He();
  for (const tile of tiles) {
    h.dapai(tile.slice(0, 2));
    h._pai[h._pai.length - 1] = tile;
  }
  return h;
}
// Build a synthetic round. Core and each CPU get independent boards, as in live play.
export function startRound(pos, draw) {
  const g = simulationGame(pos.length),
    m = g.model,
    l = pos.seat;
  const ids = pos.rivers.map((_, i) => (i + 4 - l) % 4);
  const fields = {
    player_id: ids,
    jushu: pos.jushu,
    zhuangfeng: pos.zhuangfeng,
    changbang: pos.changbang,
    lizhibang: pos.lizhibang,
    lunban: l,
  };
  function install(board, seat) {
    Object.assign(board, fields, {
      defen: pos.defen.slice(),
      he: pos.rivers.map(river),
    });
    board.shoupai = pos.melds.map((melds, i) => {
      const own =
        i === l ? M.Shoupai.fromString(pos.own) : new M.Shoupai(draw.hands[i]);
      own._fulou = melds.slice();
      own._lizhi = pos.ready[i];
      if (seat === undefined || i === seat) return own;
      const hidden = new M.Shoupai(Array(handTiles(own).length).fill("_"));
      hidden._fulou = melds.slice();
      hidden._lizhi = pos.ready[i];
      if (i === l) hidden._zimo = own._zimo?.length > 2 ? own._zimo : "_";
      return hidden;
    });
  }
  install(m);
  const wall = m.shan;
  wall._pai = draw.wall.slice();
  wall._baopai = pos.dora.slice();

  g._changbang = pos.changbang;
  g._lizhi = pos.ready.map((ready, i) =>
    ready ? (pos.declarations[i]?.double ? 2 : 1) : 0,
  );
  g._yifa = pos.declarations.map((r) => Number(!!r?.ippatsu));
  g._n_gang = kanCounts(pos);
  // After an open kan the last indicator may still be pending until discard.
  const kans = g._n_gang.reduce((a, b) => a + b, 0);
  if (kans === pos.dora.length) {
    wall._weikaigang = true;
    g._gang = pos.melds[l].find((x) => x.match(/\d/g).length === 4);
  }
  wall._fubaopai = wall._pai.slice(9 - kans, 9 - kans + pos.dora.length);
  g._diyizimo = pos.rivers.flat().length < 4 && !pos.melds.flat().length;
  g._fengpai =
    g._diyizimo &&
    pos.rivers
      .flat()
      .every(
        (p) =>
          /^z[1-4]/.test(p) && p.slice(0, 2) === pos.rivers[0][0]?.slice(0, 2),
      );
  g._dapai = pos.rivers[l - 1]?.at(-1) ?? null;
  g._neng_rong = m.shoupai.map(
    (h, i) =>
      i === l ||
      M.Util.xiangting(h) !== 0 ||
      !M.Util.tingpai(h).some(
        (t) => m.he[i].find(t) || pos.declarations[i]?.passed.includes(t),
      ),
  );
  for (const [seat, id] of ids.entries()) {
    const p = g._players[id];
    p._menfeng = seat;
    p.riichiInfo = pos.declarations.map((r) =>
      r ? { ...r, passed: r.passed.slice() } : null,
    );
    install(p.model, seat);
    p.shan.paishu = pos.left;
    p.shan.baopai = pos.dora.slice();
    p._neng_rong = g._neng_rong[seat];
    p._n_gang = g._n_gang.reduce((a, b) => a + b, 0);
    p._diyizimo = g._diyizimo && !pos.rivers[seat].length;
  }
  return g;
}
export function rollout(pos, draw, discard, policy = "standard") {
  const g = startRound(pos, draw),
    m = g.model,
    l = pos.seat;
  g._players[0].policy = policy;
  if (policy === "riichi" && !g.allow_lizhi(discard))
    throw Error("この牌ではリーチできません");
  g.dapai(discard + (policy === "riichi" ? "*" : ""));
  for (let i = 0; i < 400; i++) {
    if (g._status === "pingju" || g._status === "hule") {
      const event = g._event.hule;
      if (event && g._hule.length) {
        g.reply_hule();
        continue;
      }
      const wins = g._paipu.log
        .at(-1)
        .filter((x) => x.hule)
        .map((x) => x.hule);
      return {
        net: m.defen[0] - pos.defen[0] + g._fenpei[l],
        win: wins.some((x) => x.l === l),
        loss: wins.some((x) => x.baojia === l),
      };
    }
    g["reply_" + (g._status === "gangzimo" ? "zimo" : g._status)]();
  }
  throw Error("局の進行が上限に達しました");
}
// Wilson score interval for each Bernoulli outcome, including zero events.
export function wilson(hits, n) {
  const z = 1.959963984540054,
    p = hits / n,
    z2 = z * z;
  const center = (hits + z2 / 2) / (n + z2),
    half = (z * Math.sqrt(hits * (1 - p) + z2 / 4)) / (n + z2);
  return [
    hits === 0 ? 0 : Math.max(0, center - half),
    hits === n ? 1 : Math.min(1, center + half),
  ];
}
function meanEstimate(xs) {
  const n = xs.length,
    avg = xs.reduce((a, b) => a + b, 0) / n;
  const ss = xs.reduce((sum, x) => sum + (x - avg) ** 2, 0);
  const se = n < 2 ? null : Math.sqrt(ss / (n * (n - 1)));
  return { avg, se, half: n >= 30 && se > 0 ? 1.96 * se : null };
}
export function estimates(rows) {
  const n = rows.length;
  if (!n) return [];
  return rows[0].map((_, i) => {
    const outcomes = rows.map((r) => r[i]);
    const wins = outcomes.filter((x) => x.win).length,
      losses = outcomes.filter((x) => x.loss).length;
    const profit = meanEstimate(outcomes.map((x) => x.net));
    const paired = meanEstimate(rows.map((row) => row[i].net - row[0].net));
    return {
      win: wins / n,
      loss: losses / n,
      win95: wilson(wins, n),
      loss95: wilson(losses, n),
      net: profit.avg,
      se: profit.se,
      netHalf: profit.half,
      delta: paired.avg,
      pairedSE: paired.se,
      half: paired.half,
    };
  });
}
export const legacyVersion = "pcg32-xsh-rr-crn-v1";
export const analysisVersion = "pcg32-xsh-rr-crn-v2";
export function* simulations(
  { pos, choices, seed, count, model = "uniform", mode = "discard" },
  resume = {},
) {
  const policies =
    mode === "riichi"
      ? ["dama", "riichi"]
      : mode === "defense"
        ? ["push", "fold"]
        : [];
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 1000 ||
    !Array.isArray(choices) ||
    choices.length < 1 ||
    choices.length > 3 ||
    !["uniform", "inferred"].includes(model) ||
    !["discard", "riichi", "defense", "review"].includes(mode) ||
    (mode === "review" &&
      (choices.length !== 2 ||
        choices.some(
          (p) => typeof p !== "string" || !/^[mpsz]\d_?\*?$/.test(p),
        ))) ||
    (policies.length && choices.length !== 2) ||
    (mode === "riichi" && choices[0] !== choices[1])
  )
    throw Error("解析条件が不正です");
  const next = pcg32(seed, 54, resume.state),
    pool = unseen(pos);
  for (let i = resume.done ?? 0; i < count; i++) {
    const draw = sample(pos, pool, next, model);
    const row = choices.map((p, j) => {
      // Compare the two actual first moves, including a declaration on
      // either side. Later moves use the same standard policy.
      if (mode === "review" && p.endsWith("*"))
        return rollout(pos, draw, p.slice(0, -1), "riichi");
      return rollout(pos, draw, p, policies[j]);
    });
    resume.state = next.checkpoint();
    resume.done = i + 1;
    yield row;
  }
}
