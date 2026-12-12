import { Session } from "./engine.js";
import { candidates } from "./advice.js";

export const practiceKey = "yukkuri-practice-v1";
export const subjects = ["牌効率", "守備", "鳴き", "リーチ"];
export const daily = ["牌効率", "牌効率", "守備", "牌効率", "リーチ"];
// Fixed (wall seed, event count) pairs for decisions in the first hand.
// These only use CPU play up to the question. No answer is inferred from later events.
const bank = {
  守備: [
    [40, 28],
    [4, 32],
    [70, 32],
    [76, 32],
    [19, 38],
    [20, 38],
    [5, 40],
    [59, 40],
    [83, 40],
    [12, 48],
    [58, 48],
    [61, 48],
    [65, 48],
    [74, 48],
    [93, 48],
    [81, 52],
    [34, 54],
    [73, 54],
    [82, 54],
    [24, 56],
    [72, 56],
    [99, 56],
    [66, 58],
    [1, 60],
  ],
  鳴き: [
    [23, 3],
    [37, 3],
    [63, 3],
    [13, 5],
    [40, 5],
    [54, 5],
    [85, 5],
    [7, 7],
    [39, 7],
    [64, 7],
    [69, 7],
    [83, 7],
    [5, 11],
    [22, 11],
    [90, 11],
    [95, 11],
    [41, 13],
    [65, 13],
    [2, 15],
    [8, 15],
    [10, 15],
    [21, 15],
    [28, 15],
    [55, 15],
  ],
  リーチ: [
    [64, 8],
    [33, 30],
    [42, 38],
    [90, 38],
    [69, 40],
    [41, 46],
    [91, 46],
    [77, 48],
    [9, 56],
    [44, 56],
    [57, 58],
    [53, 62],
    [66, 66],
    [85, 68],
    [96, 68],
    [7, 72],
    [39, 72],
    [48, 80],
    [98, 80],
    [102, 80],
    [11, 84],
    [67, 96],
    [71, 100],
    [10, 128],
  ],
};
export function localDay(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
export function validDay(day) {
  return (
    typeof day === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  );
}
export function problemFor(day, mode, index) {
  if (
    !validDay(day) ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    index > 100000 ||
    !(mode === "daily" ? index < daily.length : subjects.includes(mode))
  )
    throw Error("問題の指定が不正です。");
  const topic = mode === "daily" ? daily[index] : mode;
  const serial = Date.parse(day) / 86400000;
  const n = (serial + (mode === "daily" ? 0 : index + 1)) >>> 0;
  let session;
  if (topic === "牌効率") {
    const seed =
      (serial * 1000003 + index + (mode === "daily" ? 100001 : 0)) >>> 0;
    session = new Session({ level: 4 }, "normal", { seed });
    // A rare opening win is not a discard question.
    for (let i = 1; session.actions().some((a) => a.kind === "win"); i++) {
      session = new Session({ level: 4 }, "normal", {
        seed: (seed + i * 100003) >>> 0,
      });
    }
    // Vary the stage of play, falling back to the opening if the hand ends early.
    const turn = mode === "daily" ? [0, 3, 0, 8, 0][index] : (index % 4) * 3;
    if (turn) {
      const trial = new Session({ level: 4 }, "normal", { seed });
      for (let i = 0; i < 120 && !trial.roundEnd; i++) {
        if (trial.me.he._pai.length >= turn) {
          const choices = trial.actions();
          if (choices.some((a) => a.kind === "win")) break;
          if (choices.filter((a) => a.kind === "discard").length >= 2) {
            session = trial;
            break;
          }
        }
        trial.step(null, { record: false });
      }
    }
  } else {
    const [seed, steps] = bank[topic][n % bank[topic].length];
    session = new Session({ level: 4 }, "normal", { seed });
    for (let i = 0; i < steps; i++) session.step(null, { record: false });
  }
  const actions = session
    .actions()
    .filter((a) =>
      topic === "鳴き"
        ? ["call", "pass"].includes(a.kind)
        : ["discard", "riichi"].includes(a.kind),
    );
  if (actions.length < 2) throw Error("問題を準備できません。");
  return {
    session,
    day,
    mode,
    index,
    topic,
    actions,
    ranked: topic === "鳴き" ? [] : candidates(session.me),
  };
}
export function answerId(row) {
  return [row.day, row.mode, row.index].join("/");
}
export function validatePractice(rows) {
  if (!Array.isArray(rows)) throw Error("練習履歴の形式が異なります。");
  const progress = new Map();
  for (const r of rows) {
    if (
      !validDay(r?.day) ||
      (r.answeredAt !== undefined &&
        (typeof r.answeredAt !== "string" ||
          !Number.isFinite(Date.parse(r.answeredAt)) ||
          new Date(r.answeredAt).toISOString() !== r.answeredAt)) ||
      !Number.isSafeInteger(r.index) ||
      r.index < 0 ||
      r.index > 100000 ||
      !(r.mode === "daily"
        ? r.index < daily.length
        : subjects.includes(r.mode)) ||
      typeof r.choice !== "string" ||
      !r.choice.length ||
      r.choice.length > 80
    )
      throw Error("練習履歴の内容が不正です。");
    const id = r.day + "/" + r.mode;
    const n = progress.get(id) ?? 0;
    if (r.index !== n) throw Error("練習履歴に重複または抜けがあります。");
    progress.set(id, n + 1);
  }
  return rows;
}
export function readPractice(storage) {
  return validatePractice(JSON.parse(storage.getItem(practiceKey) ?? "[]"));
}
export function answered(rows, day, mode = "daily") {
  return rows.filter((r) => r.day === day && r.mode === mode).length;
}
export function saveAnswer(storage, problem, action) {
  const { day, mode, index, actions } = problem;
  if (!actions.includes(action)) throw Error("この回答は選べません。");
  const rows = readPractice(storage);
  const n = answered(rows, day, mode);
  if (n > index) return rows;
  if (n !== index) throw Error("履歴が変わりました。開き直してください。");
  rows.push({
    day,
    mode,
    index,
    choice: action.label,
    answeredAt: new Date().toISOString(),
  });
  storage.setItem(practiceKey, JSON.stringify(rows));
  return rows;
}
// Keep the underlying per-day sequence intact for resumption. Older
// answers have only a local question date, with no time of day.
export function recentPractice(rows) {
  const time = (r) =>
    r.answeredAt
      ? Date.parse(r.answeredAt)
      : new Date(r.day + "T00:00:00").getTime();
  return rows
    .slice()
    .reverse()
    .sort((a, b) => time(b) - time(a))
    .slice(0, 30);
}
export function dailyHistory(rows) {
  const days = new Map();
  for (const r of rows)
    if (r.mode === "daily") days.set(r.day, (days.get(r.day) ?? 0) + 1);
  return [...days.entries()].sort(([a], [b]) => b.localeCompare(a));
}
export const ranks = [
  ["五級", 0],
  ["四級", 5],
  ["三級", 15],
  ["二級", 30],
  ["一級", 50],
  ["初段", 80],
  ["二段", 120],
  ["三段", 180],
];
export function achievements(records, practice) {
  const games = records.filter((r) => r.mode === "通常");
  const points = games.reduce((sum, r) => sum + [0, 5, 3, 1, 0][r.rank], 0);
  const rank = ranks.filter(([, need]) => points >= need).length - 1;
  const completed = dailyHistory(practice).filter(
    ([, n]) => n === daily.length,
  ).length;
  return {
    points,
    rank,
    completed,
    games: games.length,
    titles: [
      ["初勝利", "通常対局で1位を獲得", games.some((r) => r.rank === 1)],
      [
        "大きな一手",
        "通常対局で1回の和了が8,000点以上",
        games.some((r) => r.high >= 8000),
      ],
      ["一日五問", "毎日の5問を1日分完了", completed > 0],
      ["継続の達人", "毎日の5問を通算7日分完了", completed >= 7],
      [
        "四分野制覇",
        "分野別練習の全4分野に回答",
        subjects.every((t) => practice.some((r) => r.mode === t)),
      ],
    ],
  };
}
export function monthly(records) {
  const months = new Map();
  for (const r of records) {
    const month = localDay(new Date(r.date)).slice(0, 7);
    const stats = months.get(month) ?? { month, count: 0, total: 0 };
    stats.count++;
    stats.total += r.rank;
    months.set(month, stats);
  }
  return [...months.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({ ...m, mean: m.total / m.count }));
}
