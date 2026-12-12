import {
  blankHabits,
  checkCut,
  countCut,
  mergeHabits,
  validHabits,
} from "./habits.js";
import { uniqueCuts } from "./picks.js";
import { cutLabel, WINDS } from "./tiles.js";

export const archiveLimit = 10;
export const archiveKey = "yukkuri-tutor-v1";
export const topics = [
  [
    "牌効率",
    "先生の候補よりシャンテン数が多いか、同じ段階で受け入れが4枚以上少ない",
  ],
  ["守備", "リーチ者全員に通る牌を持ちながら、別の牌で押した"],
  ["鳴き", "鳴くか見送るかが対局時の自動打牌と異なる"],
  ["リーチ", "宣言できる牌を切り、リーチの有無が自動打牌と異なる"],
];
function blank() {
  return { habits: blankHabits(), cards: [], stats: topics.map(() => [0, 0]) };
}
export function newTutor() {
  return { past: blank(), round: blank() };
}
function top(cards) {
  // Prefer different lessons over three decisions of the same kind.
  const chosen = [],
    extra = [],
    seen = new Set();
  for (const card of cards.sort((a, b) => b.priority - a.priority)) {
    const topic =
      card.priority >= 40 && card.priority < 70 ? 40 : card.priority;
    (seen.has(topic) ? extra : chosen).push(card);
    seen.add(topic);
  }
  return [...chosen, ...extra].slice(0, 3);
}
export function combine(a, b) {
  return {
    habits: mergeHabits(a.habits, b.habits),
    cards: top([...a.cards, ...b.cards]),
    stats: a.stats.map(([n, total], i) => [
      n + b.stats[i][0],
      total + b.stats[i][1],
    ]),
  };
}
export function summaryOf({ past, round }) {
  return combine(past, round);
}
export function nextRound(tutor) {
  return { past: summaryOf(tutor), round: blank() };
}
// Never mutate a previous turn's cards or counters. Undo shares these objects.
export function observe(tutor, player, legal, action, auto, ranked, snapshot) {
  if (legal.some((a) => a.kind === "win")) return tutor;
  const round = {
    ...tutor.round,
    stats: tutor.round.stats.map((pair) => pair.slice()),
  };
  const add = (i, flag) => {
    round.stats[i][1]++;
    if (flag) round.stats[i][0]++;
  };
  const updated = { ...tutor, round };
  if (
    ["pass", "call"].includes(action.kind) &&
    legal.some((a) => a.kind === "call")
  ) {
    add(2, (action.kind === "call") !== !!auto?.fulou);
    return updated;
  }
  if (!ranked) return tutor;
  const cuts = uniqueCuts(ranked),
    best = cuts[0],
    pick = ranked.find((c) => c.p === action.tile);
  if (!pick || cuts.length < 2) return tutor;
  const checks = checkCut(player, ranked, pick.p);
  round.habits = countCut(round.habits, checks, pick.p);
  const declared = action.kind === "riichi";
  const canDeclare = legal.some(
    (a) => a.kind === "riichi" && a.tile === pick.p,
  );
  const delayed = best.score > pick.score && pick.shanten > best.shanten;
  const gap =
    best.score > pick.score && pick.shanten === best.shanten
      ? best.remaining - pick.remaining
      : 0;
  const safe = cuts.some((c) => c.safe);
  add(0, delayed || gap >= 4);
  if (safe) add(1, !pick.safe);
  if (canDeclare && auto?.dapai) add(3, declared !== auto.dapai.endsWith("*"));
  let reason = "受け入れと打点のバランスを比べましょう。",
    priority = 1;
  if (safe && !pick.safe) {
    reason = "リーチに対し、通る牌を残して押した場面です。";
    priority = 90;
  } else if (checks[4]?.hit) {
    reason = "普通の5と赤5のどちらを残すか考えましょう。";
    priority = 88;
  } else if (checks[1]?.hit) {
    reason = "あと1枚であがりの形を作れます。";
    priority = 85;
  } else if (delayed) {
    reason = "テンパイまでの段階を減らせる候補があります。";
    priority = 80;
  } else if (canDeclare) {
    reason = "リーチとダマテンを選べた場面です。";
    priority = 70;
  } else if (gap >= 4) {
    reason = "同じ段階で受け入れに最大" + gap + "枚の差があります。";
    priority = 40 + Math.min(25, gap);
  } else if (player.shoupai._zimo?.length > 2) {
    reason = "鳴いた直後の手作りと役を考えましょう。";
    priority = 35;
  } else if (cuts[1].score === best.score) {
    reason = "先生の評価が同点です。何を優先しますか？";
    priority = 20;
  }
  const m = player.model;
  const card = {
    priority,
    reason,
    round: WINDS[m.zhuangfeng] + (m.jushu + 1) + "局 " + m.changbang + "本場",
    turn: player.he._pai.length + 1,
    pick: pick.p,
    declared,
  };
  round.cards = top([...round.cards, card]);
  if (round.cards.includes(card)) card.game = snapshot();
  return updated;
}
function checkGroup(group, checkCard) {
  if (
    !validHabits(group?.habits) ||
    !Array.isArray(group?.stats) ||
    group.stats.length !== topics.length ||
    !group.stats.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 1000000) &&
        p[0] <= p[1],
    ) ||
    !Array.isArray(group.cards) ||
    group.cards.length > 3 ||
    !group.cards.every(
      (c) =>
        c &&
        Number.isInteger(c.priority) &&
        c.priority >= 1 &&
        c.priority <= 90 &&
        typeof c.reason === "string" &&
        c.reason.length <= 100 &&
        typeof c.round === "string" &&
        c.round.length <= 40 &&
        Number.isInteger(c.turn) &&
        c.turn >= 1 &&
        c.turn <= 136 &&
        typeof c.declared === "boolean" &&
        typeof c.pick === "string" &&
        /^[mpsz]\d_?$/.test(c.pick) &&
        c.game?.$type === "TrainingGame" &&
        (!checkCard || checkCard(c)),
    )
  )
    throw Error("復習データを読み込めません。");
}
export function validateTutor(tutor, checkCard) {
  checkGroup(tutor.past, checkCard);
  checkGroup(tutor.round, checkCard);
}
export function readLessons(storage) {
  const rows = JSON.parse(storage.getItem(archiveKey) || "[]");
  if (!Array.isArray(rows) || rows.length > archiveLimit)
    throw Error("復習履歴が不正です。");
  for (const row of rows) {
    if (
      typeof row?.id !== "string" ||
      typeof row.date !== "string" ||
      !Number.isFinite(Date.parse(row.date))
    )
      throw Error("復習履歴が不正です。");
    checkGroup(row);
  }
  return rows;
}
export function archiveLesson(storage, session, finishedAt) {
  if (!session.finished || session.practice) return;
  const lesson = summaryOf(session.tutor);
  if (!lesson.stats.some(([, total]) => total)) return;
  const rows = readLessons(storage);
  if (rows.some((r) => r.id === session.matchId)) return;
  // Opening a completed session again must not promote it over newer
  // lessons that were imported while it was open.
  const date = finishedAt ?? new Date().toISOString();
  if (
    finishedAt &&
    rows.length === archiveLimit &&
    rows.every((row) => row.date >= date)
  )
    return;
  rows.unshift({ id: session.matchId, date, ...lesson });
  rows.sort((a, b) => b.date.localeCompare(a.date));
  storage.setItem(archiveKey, JSON.stringify(rows.slice(0, archiveLimit)));
}
export function clearLessons(storage) {
  storage.removeItem(archiveKey);
}
export function actionName(tile, riichi) {
  return cutLabel(tile) + (riichi ? "・リーチ" : "");
}

// In a practice branch stop at the next user decision, or finish just
// this hand. Settle each earlier winner before showing the last result.
export function continueHand(session, action, auto = false) {
  if (!session.practice || session.roundEnd)
    throw Error("復習専用の操作です。");

  const results = [];
  for (let i = 0; i < 400; i++) {
    session.step(i === 0 ? action : null, { record: false });
    const g = session.game;
    if (session.roundEnd) {
      results.push(session.status());
      if (g._status === "hule" && g._hule.length) continue;
      return {
        results,
        net: g.model.defen[0] + g._fenpei[session.seat] - session.practiceStart,
      };
    }
    if (!auto && session.actions().length) return null;
  }
  throw Error("打ち直しを中断しました。");
}
