import { M, Session } from "./engine.js";
import { handTiles, normalize, parseTiles } from "./tiles.js";

// Whitelist the public view. Neither Session nor a game snapshot crosses the worker boundary.
export function position(player) {
  const m = player.model;
  return {
    seat: player._menfeng,
    own: player.shoupai.toString(),
    rivers: m.he.map((h) => h._pai.slice()),
    melds: m.shoupai.map((h) => h._fulou.slice()),
    ready: m.shoupai.map((h) => h.lizhi),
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
  const pool = new M.Shan(M.rule())._pai.sort();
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
function shuffle(a, random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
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
  throw Error("リーチ手を生成できませんでした。再度お試しください。");
}
export function sample(pos, pool, random = Math.random) {
  const bag = shuffle(pool.slice(), random),
    hands = [];
  for (const ready of [true, false])
    pos.melds.forEach((melds, i) => {
      if (i === pos.seat || pos.ready[i] !== ready) return;
      hands[i] = ready
        ? readyTiles(bag, melds, random)
        : bag.splice(0, 13 - 3 * melds.length);
    });
  shuffle(bag, random);
  pos.dora
    .slice()
    .reverse()
    .forEach((p, i) => bag.splice(4 + i, 0, p));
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
export function rollout(pos, draw, discard) {
  const session = new Session({ level: 3, length: pos.length });
  const g = session.game,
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
  wall._fubaopai = wall._pai.slice(9, 9 + pos.dora.length);
  g._changbang = pos.changbang;
  g._lizhi = pos.ready.map(Number);
  g._n_gang = pos.melds.map(
    (ms) => ms.filter((x) => x.match(/\d/g).length === 4).length,
  );
  g._diyizimo = pos.rivers.flat().length < 4 && !pos.melds.flat().length;
  g._fengpai =
    g._diyizimo &&
    pos.rivers
      .flat()
      .every(
        (p) =>
          /^z[1-4]/.test(p) && p.slice(0, 2) === pos.rivers[0][0]?.slice(0, 2),
      );
  g._neng_rong = m.shoupai.map(
    (h, i) => i === l || !M.Util.tingpai(h).some((t) => m.he[i].find(t)),
  );
  for (const [seat, id] of ids.entries()) {
    const p = g._players[id];
    p._menfeng = seat;
    install(p.model, seat);
    p.shan.paishu = pos.left;
    p.shan.baopai = pos.dora.slice();
    p._neng_rong = g._neng_rong[seat];
    p._n_gang = g._n_gang.reduce((a, b) => a + b, 0);
    p._diyizimo = g._diyizimo && !pos.rivers[seat].length;
  }
  g.dapai(discard);
  for (let i = 0; i < 400; i++) {
    if (session.roundEnd) {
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
export function estimates(rows) {
  const n = rows.length;
  if (!n) return [];
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / n;
  return rows[0].map((_, i) => {
    const diff = rows.map((row) => row[i].net - row[0].net),
      delta = mean(diff);
    const variance =
      diff.reduce((sum, d) => sum + (d - delta) ** 2, 0) / (n - 1);
    const half =
      n >= 30 && variance > 0 ? 1.96 * Math.sqrt(variance / n) : null;
    return {
      net: mean(rows.map((r) => r[i].net)),
      win: mean(rows.map((r) => +r[i].win)),
      loss: mean(rows.map((r) => +r[i].loss)),
      delta,
      half,
    };
  });
}
