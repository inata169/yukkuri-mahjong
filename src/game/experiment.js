import { simulations, estimates, analysisVersion } from "./simulation.js";
import { tileName, cutLabel } from "./tiles.js";

export function labels({ mode, choices }) {
  if (mode === "review")
    return choices.map(
      (p, i) =>
        (i ? "別案" : "実戦") +
        " · " +
        cutLabel(p) +
        (p.endsWith("*") ? " リーチ" : ""),
    );
  const actions =
    mode === "riichi"
      ? ["ダマ", "リーチ"]
      : mode === "defense"
        ? ["押す", "降りる"]
        : [];
  return choices.map(
    (p, i) => (actions[i] ? actions[i] + " · " : "") + tileName(p) + "切り",
  );
}
// Ten prespecified looks at most, with up to two contrasts against baseline.
// 2 * P(Z > 3.03) < .05 / 20. The normal approximation can miss rare outcomes.
export const adjustedZ = 3.03;
export function meetsPrecision(rows, result, target) {
  if (
    !target ||
    rows.length < 100 ||
    rows.length % 100 ||
    rows.length > 1000 ||
    result.length < 2
  )
    return false;
  return result
    .slice(1)
    .every(
      (r, i) =>
        r.pairedSE > 0 &&
        adjustedZ * r.pairedSE <= target &&
        rows.filter((row) => row[0].net !== row[i + 1].net).length >= 20,
    );
}
// Keep the displayed difference interval in the exported numeric result.
export function reportedEstimates(rows, target) {
  const results = estimates(rows);
  if (target)
    for (const r of results) {
      r.half =
        rows.length % 100 === 0 && r.pairedSE > 0
          ? adjustedZ * r.pairedSE
          : null;
    }
  return results;
}
export function trajectory(rows) {
  const sums = rows[0].map(() => 0),
    series = [];
  for (const [i, row] of rows.entries()) {
    row.forEach(({ net }, j) => (sums[j] += net));
    if (!i || (i + 1) % 10 === 0 || i === rows.length - 1)
      series.push({ n: i + 1, means: sums.map((sum) => sum / (i + 1)) });
  }
  return series;
}
export function* batches(config, checkpoint) {
  // Only the trial limit can change when continuing an experiment.
  const {
    pos,
    seed,
    choices,
    mode = "discard",
    model = "uniform",
    target = 0,
  } = config;
  const key = JSON.stringify([
    analysisVersion,
    pos,
    seed,
    choices,
    mode,
    model,
    target,
  ]);
  if (
    checkpoint &&
    (checkpoint.key !== key ||
      !Array.isArray(checkpoint.rows) ||
      !checkpoint.rows.length ||
      checkpoint.done !== checkpoint.rows.length)
  )
    throw Error("再開条件が不正です");
  const rows = checkpoint?.rows.slice() ?? [];
  const resume = { done: rows.length, state: checkpoint?.state };
  if (rows.length >= config.count || (rows.length && !resume.state))
    throw Error("再開条件が不正です");
  for (const row of simulations(config, resume)) {
    rows.push(row);
    const done = rows.length;
    if (done !== 1 && done % 5 && done !== config.count) continue;
    const result = reportedEstimates(rows, config.target);
    const precision = meetsPrecision(rows, result, config.target);
    yield {
      version: analysisVersion,
      config,
      done,
      result,
      precision,
      series: trajectory(rows),
      checkpoint: { key, done, state: resume.state, rows: rows.slice() },
    };
    if (precision) return;
  }
}
