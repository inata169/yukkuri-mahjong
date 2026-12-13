import M from "@kobalab/majiang-core";
import { visibleCounts } from "./advice.js";
import { normalize, parseTiles } from "./tiles.js";

export const waitOptions = {
  coach: ["待ち方アシスタント", true],
  waitAuto: ["待ち方を自動解説", true],
  warnDiscard: ["フリテンの事前警告", true],
  waitArt: ["牌の絵で説明", true],
  waitVoice: ["解説の読み上げボタン（端末の音声）", false],
  waitOnce: ["一度開いた待ち方の説明を省略", false],
};

export const explanations = {
  両面: "リャンメン。続いた2枚の左か右に1枚足すと、3枚の並びになります。",
  三面: "サンメン。3種類で完成します。同じ手牌でも、来た牌によって3枚組の分け方が変わります。",
  嵌張: "カンチャン。間の1枚が入ると、3枚の並びになります。",
  辺張: "ペンチャン。1・2には3、8・9には7が必要です。",
  双碰: "シャンポン。同じ牌が2枚ずつあるので、片方を3枚にし、もう片方を頭にします。",
  単騎: "タンキ。もう1枚同じ牌を引くと、頭（同じ牌2枚）ができます。",
  ノベタン: "続いた4枚のどちらかの端を重ねて頭にし、残る3枚で並びを作ります。",
  七対子: "チートイツ。同じ牌2枚の組を7種類そろえます。",
  国士無双:
    "コクシムソウ。3種類の数牌の1と9、字牌7種類をそろえ、どれか1種類を2枚にします。",
  多面: "いくつもの形が重なっています。来る牌ごとに、どの組が完成するかを見比べてみましょう。",
};

function example(parts) {
  const at = parts.findIndex((m) => m.includes("!"));
  const groups = parts.map((part) => parseTiles(part.replace("!", "")));
  const group = groups[at];
  const index = parseTiles(parts[at].split("!")[0]).length - 1;
  const kind =
    parts.length === 13
      ? "国士無双"
      : parts.length === 7
        ? "七対子"
        : group.length === 2
          ? "単騎"
          : group[0] === group[1]
            ? "双碰"
            : index === 1
              ? "嵌張"
              : (index === 2 && group[0][1] === "1") ||
                  (index === 0 && group[2][1] === "9")
                ? "辺張"
                : "両面";
  return { kind, groups, at, index };
}

function label(rows) {
  const types = new Set(rows.flatMap((r) => r.examples.map((e) => e.kind)));
  if (types.size === 1 && types.has("国士無双")) return "国士無双";
  if (rows.length === 3) return "三面";
  if (rows.length > 3 || types.size !== 1) return "多面";
  if (rows.length === 2 && types.has("単騎")) {
    const [a, b] = rows.map((r) => r.p);
    if (
      a[0] === b[0] &&
      a[0] !== "z" &&
      +b[1] - +a[1] === 3 &&
      rows[0].examples.some((e) =>
        e.groups.some(
          (g, i) =>
            !e.fixed[i] &&
            g.join("") === [1, 2, 3].map((n) => a[0] + (+a[1] + n)).join(""),
        ),
      )
    )
      return "ノベタン";
    return "多面";
  }
  return [...types][0];
}

// Work on a copy. The proposed discard is already counted in visibleCounts.
export function waitReport(player, cut) {
  const hand = player.shoupai.clone();
  if (cut) hand.dapai(cut);
  if (hand._zimo || M.Util.xiangting(hand) !== 0) return null;
  const seen = visibleCounts(player);
  const rows = M.Util.tingpai(hand)
    .map((p) => ({
      p,
      count: Math.max(0, 4 - (seen[p] || 0)),
      discarded: !!player.he.find(p) || normalize(cut) === p,
      // Nine gates also has ordinary four-set decompositions.
      examples: M.Util.hule_mianzi(hand, p + "+")
        .filter((parts) => parts.length > 1)
        .map((parts) => ({
          ...example(parts),
          fixed: parts.map((m) => /[+=-](?!!)/.test(m)),
        })),
    }))
    .filter((r) => r.examples.length);
  if (!rows.length) return null;
  const discarded = rows.filter((r) => r.discarded).map((r) => r.p);
  const passed =
    !discarded.length && player._neng_rong === false && (!cut || hand.lizhi);
  return {
    cut,
    rows,
    kind: label(rows),
    discarded,
    passed,
    riichi: hand.lizhi,
    total: rows.reduce((sum, r) => sum + r.count, 0),
  };
}
