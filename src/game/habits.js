import { kind, uniqueCuts } from "./picks.js";
import { threats } from "./strategy.js";
import { tileName } from "./tiles.js";

// Stable order in the optional v0.9.4 counters. A null check is not an opportunity.
export const themes = [
  {
    title: "リーチに対して押した",
    when: "リーチした全員に通る牌があるときに、ロンされる可能性が残る牌を選んだ回数です。",
    tip: "リーチが来たら、まず相手がすでに捨てた牌を探しましょう。2人以上なら全員に通る牌を探します。",
    question: "守りを優先するなら、リーチした全員に通るのはどの牌でしょう？",
  },
  {
    title: "あと1枚の形を見送った",
    when: "テンパイ（あと1枚であがりの形）にできるのに、先生の候補よりあがりから遠い形を選んだ回数です。",
    tip: "捨てる前に、あと1枚であがれる形を残せるか確認しましょう。待ち牌が何枚見えているかにも注目です。",
    question: "あと1枚であがりの形にできる牌を選んでみましょう。",
  },
  {
    title: "テンパイまで遠い形を選んだ",
    when: "先生の候補よりテンパイまで遠い形を選んだ回数です。すぐテンパイできる場面は別に数えます。",
    tip: "できている3枚組を先に見つけて、どれを捨てるとテンパイに近づくか比べましょう。",
    question: "テンパイまでの段階をできるだけ少なくするには何を切りますか？",
  },
  {
    title: "次に役立つ牌を減らした",
    when: "先生の候補とテンパイまでの段階が同じで、手を進める牌（受け入れ）が最大枚数で4枚以上少ない形を選んだ回数です。",
    tip: "同じ速さなら、次に役立つ牌を数えましょう。例えば4・5を残すと、3と6の両方が使えます。",
    question:
      "テンパイまでの段階を保ち、次に役立つ牌を多く残せるのはどれでしょう？",
  },
  {
    title: "普通の5より先に赤5を切った",
    when: "同じ種類の赤5と普通の5のどちらも切れるときに、片方を切った場面が対象です。",
    tip: "同じ種類の5なら、普通の5を切ると形を変えずに赤ドラを残せます。赤ドラだけではあがれません。",
    question: "手の形を変えずに赤ドラを残すには、どちらの5を切りますか？",
  },
];

export function checkCut(player, ranked, tile) {
  const cuts = uniqueCuts(ranked);
  const best = cuts[0],
    pick = cuts.find((c) => kind(c.p) === kind(tile));
  const checks = themes.map(() => null);
  if (!pick || cuts.length < 2) return checks;
  const safe = cuts.find((c) => c.safe);
  if (safe && cuts.some((c) => !c.safe))
    checks[0] = { hit: !pick.safe, other: safe };
  // Folding can cost a step or outs on purpose. Suppress speed tips under pressure.
  if (threats(player).length || safe || pick.threats) return checks;
  const lower = best.score > pick.score;
  if (
    best.remaining > 0 &&
    cuts.some((c) => c.shanten > best.shanten && c.score < best.score)
  )
    checks[best.shanten === 0 ? 1 : 2] = {
      hit: lower && pick.shanten > best.shanten,
      other: best,
    };
  if (
    best.shanten > 0 &&
    pick.shanten === best.shanten &&
    cuts.some(
      (c) =>
        c.shanten === best.shanten &&
        best.remaining - c.remaining >= 4 &&
        c.score < best.score,
    )
  )
    checks[3] = {
      hit: lower && best.remaining - pick.remaining >= 4,
      other: best,
    };
  if (/^[mps][05]/.test(tile)) {
    const plain = cuts.find((c) => kind(c.p) === tile[0] + "5");
    if (plain && cuts.some((c) => kind(c.p) === tile[0] + "0"))
      checks[4] = { hit: tile[1] === "0", other: plain };
  }
  return checks;
}
export function compareCut(index, pick, other) {
  const a = tileName(pick.p),
    b = tileName(other.p);
  if (index === 0)
    return (
      a +
      "は通ると確認できません。" +
      b +
      "ならリーチした全員に通ります。攻める価値があるか考えましょう。"
    );
  if (index === 4)
    return a + "の代わりに" + b + "を切ると、同じ形で赤ドラを残せます。";
  if (index === 3)
    return (
      "次に役立つ牌は" +
      a +
      "切りで最大" +
      pick.remaining +
      "枚、" +
      b +
      "切りで最大" +
      other.remaining +
      "枚です。"
    );
  return (
    a +
    "を切るとテンパイまであと" +
    pick.shanten +
    "段階。" +
    b +
    "なら" +
    (other.shanten ? "あと" + other.shanten + "段階" : "テンパイ") +
    "です。"
  );
}

export const blankHabits = () => themes.map(() => ({ total: 0, tiles: {} }));
export function countCut(previous, checks, tile) {
  const key = kind(tile);
  return (previous ?? blankHabits()).map((row, i) => {
    const check = checks[i];
    if (!check) return row;
    const tiles = check.hit
      ? { ...row.tiles, [key]: (row.tiles[key] ?? 0) + 1 }
      : row.tiles;
    return { total: row.total + 1, tiles };
  });
}
export function mergeHabits(a, b) {
  return (a ?? blankHabits()).map(({ total, tiles }, i) => {
    const row = b?.[i];
    if (!row) return { total, tiles };
    const combined = { ...tiles };
    for (const [tile, n] of Object.entries(row.tiles))
      combined[tile] = (combined[tile] ?? 0) + n;
    return { total: total + row.total, tiles: combined };
  });
}
const hits = (row) => Object.values(row.tiles).reduce((n, v) => n + v, 0);
export function validHabits(data) {
  return (
    data === undefined ||
    (Array.isArray(data) &&
      data.length === themes.length &&
      data.every(
        (row) =>
          Number.isSafeInteger(row?.total) &&
          row.total >= 0 &&
          row.total <= 1000000 &&
          row.tiles &&
          typeof row.tiles === "object" &&
          !Array.isArray(row.tiles) &&
          Object.entries(row.tiles).every(
            ([tile, n]) =>
              /^(?:[mps]\d|z[1-7])$/.test(tile) &&
              Number.isSafeInteger(n) &&
              n > 0,
          ) &&
          hits(row) <= row.total,
      ))
  );
}

// Input is the tutor archive, newest first. Older versions kept a biased
// shortlist of examples, never use that shortlist to estimate frequencies.
export function reportFor(rows) {
  const games = rows.filter((r) => r.habits?.some((row) => row.total));
  const whole = games.reduce((a, r) => mergeHabits(a, r.habits), blankHabits());
  const half = Math.floor(games.length / 2);
  const entries = whole.map((row, i) => {
    const count = hits(row);
    const matches = games.filter((g) => hits(g.habits[i])).length;
    const period = (list) =>
      list.reduce(
        ([n, d], r) => [n + hits(r.habits[i]), d + r.habits[i].total],
        [0, 0],
      );
    return {
      i,
      count,
      total: row.total,
      matches,
      repeated: matches >= 2 && count >= 3 && row.total >= 5,
      tiles: Object.entries(row.tiles).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      ),
      recent: period(games.slice(0, half)),
      before: period(games.slice(half, 2 * half)),
    };
  });
  entries.sort(
    (a, b) =>
      Number(b.repeated) - Number(a.repeated) ||
      b.matches - a.matches ||
      b.count - a.count ||
      a.i - b.i,
  );
  return { entries, size: games.length, half };
}
