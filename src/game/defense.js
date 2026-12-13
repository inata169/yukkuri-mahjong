import { isSafe, visibleCounts } from "./advice.js";
import { threats, danger } from "./strategy.js";
import { normalize, tileName, WINDS, handTiles, parseTiles } from "./tiles.js";

export function safetyReason(player, seat, p) {
  const river = player.model.he[seat],
    tile = normalize(p);
  if (river.find(tile))
    return "この人が捨てた牌（現物）なので、今はロンされません。";
  if (isSafe(player, seat, tile))
    return "リーチ後に一度通った牌です。この人にはロンされません。";
  if (tile[0] !== "z") {
    const suji = [+tile[1] - 3, +tile[1] + 3]
      .filter((n) => n >= 1 && n <= 9)
      .map((n) => tile[0] + n);
    if (suji.every((t) => river.find(t)))
      return (
        suji.map(tileName).join("と") +
        "を捨てています。両側で待つ形は除けます（スジ）。ほかの待ち方には注意。"
      );
  }
  return "この人に通ると確認できる材料はありません。";
}

export function shapeClue(p, seen) {
  const tile = normalize(p),
    n = +tile[1],
    suit = tile[0];
  const count = seen[tile] || 0;
  if (suit === "z")
    return (
      tileName(p) +
      "は自分の手牌を含めて" +
      count +
      "枚見えます。" +
      (count >= 3
        ? "相手がこの字牌を2枚持つことはできません。1枚待ちや国士無双には注意。"
        : "字牌は数字の並びを作れませんが、同じ牌をそろえる待ちは残ります。")
    );
  const needed = [n - 2, n - 1, n]
    .filter((v) => v >= 1 && v <= 7)
    .flatMap((v) => [v, v + 1, v + 2])
    .filter((v) => v !== n)
    .map((v) => suit + v);
  for (const copies of [4, 3]) {
    const t = needed.find((t) => seen[t] === copies);
    if (t)
      return (
        tileName(t) +
        "が" +
        copies +
        "枚見えます。" +
        (copies === 4
          ? "この牌を使う並びは作れません（壁）。"
          : "この牌を使う並びは残り1枚が頼りです（ワンチャンス）。") +
        "別の待ち方は残ります。"
      );
  }
  return count === 4
    ? "4枚すべて見えています。同じ牌をそろえる待ちは除けますが、並びで待つ形には注意。"
    : "";
}

export function defenseGuide(player, cuts) {
  const m = player.model,
    self = player._menfeng,
    seen = visibleCounts(player);
  const seats = [1, 2, 3].map((i) => (self + i) % 4);
  const ready = seats.filter((i) => m.shoupai[i].lizhi);
  const alerts = threats(player).map((t) => t.seat);
  const points = m.defen[m.player_id[self]];
  const rank = 1 + m.defen.filter((x) => x > points).length;
  const tied = m.defen.filter((x) => x === points).length > 1;
  const scores = m.defen.slice().sort((a, b) => b - a);
  const margin = rank === 1 ? points - scores[1] : scores[rank - 2] - points;
  const left = player.shan.paishu;
  const final = m.zhuangfeng === player._rule.場数 - 1 && m.jushu === 3;
  const rows = cuts.map((c) => {
    const safe = seats.filter((i) => isSafe(player, i, c.p));
    const common = seats.filter((i) => m.he[i].find(normalize(c.p)));
    return { ...c, safe, common, risk: danger(player, c.p, seen) };
  });
  const guarded = rows
    .slice()
    .sort(
      (a, b) =>
        a.risk - b.risk || b.safe.length - a.safe.length || b.score - a.score,
    )[0];
  const tenpai = cuts.some((c) => c.shanten === 0);
  const late = left <= 12;
  let advice;
  if (!alerts.length)
    advice =
      "リーチや3回以上の鳴きはありません。まずはあがりに近づく牌を比べましょう。黙って待つ相手にも注意。";
  else if (final && rank === 4 && tenpai)
    advice =
      "最終局で4位。テンパイを保って逆転を狙うなら、下の「じっくり解析」で「押す・降りる」を比べましょう。";
  else if (
    ready.length >= 2 ||
    (rank === 1 && (late || final || margin >= 8000)) ||
    (!tenpai && late)
  )
    advice =
      "守りを優先。" +
      (rank === 1 && !tied ? "今の首位を守るため、" : "") +
      "あがりを見送ってでも、複数の相手に通る牌から探しましょう（ベタ降り）。";
  else if (tenpai)
    advice =
      "あと1枚であがれる形を残せます。攻める前に、待ち牌の残りとロンされたときの失点を比べましょう。";
  else
    advice =
      "まず守れる牌を確かめましょう。手が進むまで何枚も危ない牌を切るなら、降りる選択もあります。";
  const hint =
    guarded.safe.length === 3
      ? guarded.common.length === 3
        ? "全員が捨てた牌（共通現物）です。"
        : "今は3人全員に通ります。"
      : guarded.safe.length
        ? guarded.safe.map((i) => WINDS[i] + "家").join("・") +
          "には通ります。ほかの相手には注意。"
        : "全員に通ると確認できた牌はありません。スジや壁は目安です。";
  return {
    rows,
    seats,
    ready,
    alerts,
    guarded,
    hint,
    rank,
    tied,
    points,
    margin,
    left,
    advice,
    seen,
  };
}

// Each possible sequence is described by the two tiles an opponent would need.
export function sequenceRoutes(p, seen, river) {
  const tile = normalize(p),
    suit = tile[0],
    n = Number(tile[1]);
  if (suit === "z") return [];
  return [n - 2, n - 1, n]
    .filter((start) => start >= 1 && start <= 7)
    .map((start) => {
      const pair = [start, start + 1, start + 2]
        .filter((v) => v !== n)
        .map((v) => suit + v);
      const other = n === start ? n + 3 : n === start + 2 ? n - 3 : 0;
      const end = other >= 1 && other <= 9 ? suit + other : null;
      return {
        pair,
        end,
        suji: !!(end && river?.find(end)),
        walls: pair.filter((t) => seen[t] === 4),
      };
    });
}

export function wallSources(player, tile) {
  const entries = [];
  function add(label, tiles) {
    const count = tiles.filter((p) => normalize(p) === normalize(tile)).length;
    if (count) entries.push(label + count + "枚");
  }
  add("手牌", handTiles(player.shoupai));
  player.model.he.forEach((river, i) =>
    add(
      WINDS[i] + "家の捨て牌",
      river._pai.filter((p) => !/[+=-]$/.test(p)),
    ),
  );
  player.model.shoupai.forEach((hand, i) =>
    add(WINDS[i] + "家の鳴き・カン", hand._fulou.flatMap(parseTiles)),
  );
  add("ドラ表示牌", player.shan.baopai);
  return entries;
}
