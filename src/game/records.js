export const resultsKey = "yukkuri-results-v1";
export function record(s) {
  const { log, rank, qijia, defen } = s.game._paipu;
  const row = {
    id: s.matchId,
    date: new Date().toISOString(),
    level: s.mixed ? "混合" : s.settings.level,
    mode: s.assisted ? "練習" : "通常",
    rank: rank[0],
    score: defen[0],
    rounds: log.length,
    wins: 0,
    losses: 0,
    calls: 0,
    riichi: 0,
    high: 0,
    roles: [],
    moves: s.moves,
    hints: s.hintsUsed,
    highlights: s.highlights.slice(),
  };
  for (const events of log) {
    const seat = (8 - qijia - events[0].qipai.jushu) % 4;
    const win = events.find((e) => e.hule?.l === seat)?.hule;
    if (win) {
      row.wins++;
      row.high = Math.max(row.high, win.defen);
      row.roles.push(
        ...win.hupai.map((x) => x.name).filter((x) => !x.includes("ドラ")),
      );
    }
    if (events.some((e) => e.hule?.baojia === seat)) row.losses++;
    if (events.some((e) => e.fulou?.l === seat)) row.calls++;
    const declaration = events.findIndex(
      (e) => e.dapai?.l === seat && e.dapai.p.endsWith("*"),
    );
    if (
      declaration >= 0 &&
      !events[declaration + 1]?.hule &&
      events[declaration + 1]?.pingju?.name !== "三家和"
    )
      row.riichi++;
  }
  return row;
}
export function archive(storage, row) {
  const rows = JSON.parse(storage.getItem(resultsKey) || "[]");
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (r) =>
        r &&
        typeof r.id === "string" &&
        typeof r.date === "string" &&
        ["練習", "通常"].includes(r.mode) &&
        [1, 2, 3, 4, 5, "混合"].includes(r.level) &&
        Array.isArray(r.roles) &&
        r.roles.every((x) => typeof x === "string") &&
        Number.isFinite(r.score) &&
        r.rounds > 0 &&
        [
          r.wins,
          r.losses,
          r.riichi,
          r.calls,
          r.moves,
          r.hints,
          r.high,
          r.rounds,
        ].every((n) => Number.isSafeInteger(n) && n >= 0) &&
        r.hints <= r.moves &&
        [1, 2, 3, 4].includes(r.rank) &&
        (!r.highlights ||
          (Array.isArray(r.highlights) &&
            r.highlights.every((x) => typeof x === "string"))),
    )
  )
    throw Error("成績データが不正です");
  if (row && !rows.some((r) => r.id === row.id)) {
    rows.push(row);
    storage.setItem(resultsKey, JSON.stringify(rows));
  }
  return rows;
}
export function summary(rows) {
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  const percent = (a, b) => (b ? ((100 * a) / b).toFixed(1) + "%" : "—");
  const roles = new Map();
  for (const r of rows)
    for (const name of r.roles) roles.set(name, (roles.get(name) || 0) + 1);
  return {
    平均順位: rows.length ? (sum("rank") / rows.length).toFixed(2) : "—",
    "1〜4位（回）": [1, 2, 3, 4]
      .map((i) => rows.filter((r) => r.rank === i).length)
      .join(" / "),
    ...Object.fromEntries(
      ["wins", "losses", "riichi", "calls"].map((k, i) => [
        ["和了率", "放銃率", "リーチ率", "副露率"][i],
        percent(sum(k), sum("rounds")),
      ]),
    ),
    ヒント使用率: percent(sum("hints"), sum("moves")),
    最高和了点:
      rows.reduce((n, r) => Math.max(n, r.high), 0).toLocaleString() + "点",
    役別回数:
      [...roles]
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => k + " × " + v)
        .join("、") || "—",
  };
}
