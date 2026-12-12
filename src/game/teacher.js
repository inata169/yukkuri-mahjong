import M from "@kobalab/majiang-core";
import {
  isSafe,
  fixedOutside,
  visibleCounts,
  yakuPaths,
  candidates,
} from "./advice.js";
import { afterCall, threats } from "./strategy.js";
import { normalize, tileName, WINDS } from "./tiles.js";

export function defense(player, p) {
  const seen = visibleCounts(player),
    tile = normalize(p),
    [s, d] = tile,
    n = +d;
  return threats(player).map(({ seat }) => {
    const river = player.model.he[seat];
    const name =
      WINDS[seat] +
      "家" +
      (player.model.shoupai[seat].lizhi ? "（リーチ）" : "（3副露以上）");
    if (river.find(tile)) return name + " ◎ 現物";
    if (isSafe(player, seat, p)) return name + " ◎ リーチ後に通った牌";
    const marks = [];
    if (s === "z") {
      if (seen[tile] >= 2) marks.push("見えている字牌" + seen[tile] + "枚");
    } else {
      if (
        [n - 3, n + 3]
          .filter((v) => v >= 1 && v <= 9)
          .every((v) => river.find(s + v))
      )
        marks.push("スジ");
      if (
        [n - 2, n - 1, n]
          .filter((v) => v >= 1 && v <= 7)
          .some((v) =>
            [v, v + 1, v + 2].some((i) => i !== n && seen[s + i] === 4),
          )
      )
        marks.push("壁あり");
    }
    return (
      name +
      (marks.length
        ? " △ " + marks.join("・") + "（安全の保証なし）"
        : " ！安全の根拠なし")
    );
  });
}
export function explain(ranked, chosen) {
  const best = ranked[0],
    equal = ranked.filter((x) => x.score === best.score);
  const names = [...new Set(equal.map((x) => tileName(x.p)))];
  const other =
    chosen.score === best.score
      ? ranked.find((x) => x.score < best.score)
      : chosen;
  let text =
    names.length > 1
      ? names.join("・") + "は同じ評価です。"
      : names[0] + "が第一候補です。";
  if (!other) return text;
  if (best.value > other.value) text += "役やドラの評価が高くなります。";
  if (best.defense < other.defense && !best.safe)
    text += "見えている牌から、守備面で有利と見ています。";
  const a = tileName(best.p),
    b = tileName(other.p);
  if (best.safe && !other.safe) text += a + "はリーチ者全員に通ります。";
  if (best.shanten < other.shanten) text += b + "よりテンパイに近づきます。";
  else if (best.shanten === other.shanten && best.remaining > other.remaining) {
    const gains = best.improvements
      .filter(
        (x) =>
          x.count &&
          !other.improvements.some((y) => y.tile === x.tile && y.count),
      )
      .slice(0, 3)
      .map((x) => tileName(x.tile));
    text +=
      b +
      "を切る場合より受け入れが最大" +
      (best.remaining - other.remaining) +
      "枚多くなります。";
    if (gains.length) text += gains.join("・") + "も有効です。";
  } else if (best.remaining < other.remaining && best.shanten === other.shanten)
    text +=
      b +
      "切りより受け入れは最大" +
      (other.remaining - best.remaining) +
      "枚少なくなります。";
  return text;
}
function roleNote(h, roles, player) {
  if (roles.length) return roles.join("・") + "確定";
  if (!h.menqian && M.Util.xiangting(h) === 0) {
    const param = M.Util.hule_param({
      menfeng: player._menfeng,
      zhuangfeng: player.model.zhuangfeng,
      rule: player._rule,
    });
    const waits = M.Util.tingpai(h),
      valid = waits.filter(
        (t) => M.Util.hule(h.clone().zimo(t), null, param)?.defen,
      );
    if (!valid.length)
      return "⚠ 通常のツモでは役なし。形を変える必要があります。";
    if (valid.length < waits.length)
      return (
        "通常のツモで役が付く待ちは" + valid.map(tileName).join("・") + "です。"
      );
    return "通常のツモで役が付きます。";
  }
  if (fixedOutside(h))
    return "1・9・字牌を含む組が固定され、タンヤオは不可。役牌など別の役が必要です。";
  return "役牌未確定。タンヤオを狙うなら2〜8だけで完成させます。";
}
export function callChoices(player, actions) {
  return actions
    .filter((x) => x.kind === "pass" || x.kind === "call")
    .map((a) => {
      const h = player.shoupai.clone();
      let view = player,
        cut = "";
      if (a.meld) {
        if (a.meld.match(/\d/g).length === 4)
          return a.label + "：嶺上牌を引いてから打牌します。リーチ不可。";
        h.fulou(a.meld);
        view = afterCall(player, h.clone());
        const next = candidates(view)[0];
        if (!next) return a.label + "：比較できません";
        cut = " → " + tileName(next.p) + "切り";
        h.dapai(next.p);
      }
      const seen = visibleCounts(view);
      const count = M.Util.tingpai(h).reduce(
        (sum, t) => sum + Math.max(0, 4 - (seen[normalize(t)] || 0)),
        0,
      );
      const roles = yakuPaths(h, player._menfeng, player.model.zhuangfeng)
        .filter((x) => x.name.startsWith("役牌") && x.value === 5)
        .map((x) => x.name);
      return (
        a.label +
        cut +
        " ｜ " +
        (M.Util.xiangting(h) || "テンパイ") +
        (M.Util.xiangting(h) ? "シャンテン" : "") +
        "・最大" +
        count +
        "枚。" +
        (h.menqian ? "門前を維持。条件が整えばリーチ可能。" : "リーチ不可。") +
        roleNote(h, roles, player)
      );
    });
}
export function points(player, c) {
  if (c.shanten !== 0) return [];
  const hand = player.shoupai.clone().dapai(c.p);
  const param = M.Util.hule_param({
    menfeng: player._menfeng,
    zhuangfeng: player.model.zhuangfeng,
    baopai: player.shan.baopai,
    rule: player._rule,
  });
  const seen = visibleCounts(player, true);
  return c.improvements
    .filter((x) => x.count)
    .flatMap(({ tile }) =>
      tile[1] === "5" && tile[0] !== "z"
        ? [tile, tile[0] + "0"].filter(
            (t) => (seen[t] || 0) < (t[1] === "0" ? 1 : 3),
          )
        : [tile],
    )
    .map((tile) => {
      const result = M.Util.hule(hand.clone().zimo(tile), null, param);
      return (
        tileName(tile) +
        " " +
        (result?.defen ? result.defen.toLocaleString() + "点" : "役なし")
      );
    });
}
