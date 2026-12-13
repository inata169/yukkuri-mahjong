// Usage: node scripts/replay-analysis.mjs <analysis.json>
import { readFileSync, statSync } from "node:fs";
import pkg from "../package.json" with { type: "json" };
import assert from "node:assert/strict";
import {
  analysisVersion,
  legacyVersion,
  estimates,
  simulations,
} from "../src/game/simulation.js";
import {
  trajectory,
  meetsPrecision,
  reportedEstimates,
} from "../src/game/experiment.js";

assert.ok(
  process.argv[2] && statSync(process.argv[2]).size <= 128 * 1024,
  "解析JSONファイルを指定してください",
);
const data = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { config, done } = data;
const legacy = data.version === legacyVersion;
assert.ok(
  legacy
    ? ["0.6.0", "0.6.1"].includes(data.appVersion)
    : data.version === analysisVersion &&
        ["0.7.0", "0.8.0", "0.9.0", "0.9.1", "0.9.2", "0.9.3", "0.9.4", "0.9.5", "0.10.0", "0.11.0", "0.11.1", pkg.version].includes(data.appVersion),
  "アプリまたは解析の版が異なります",
);
assert.ok(
  [30, 100, 500, 1000].includes(config.count) && done <= config.count,
  "試行数が不正です",
);
const input = { ...config, count: done };
if (legacy) Object.assign(input, { model: "uniform", mode: "discard" });
const rows = [...simulations(input)],
  result = legacy ? estimates(rows) : reportedEstimates(rows, config.target);
assert.deepEqual(
  JSON.parse(JSON.stringify(result)),
  data.result,
  "計算結果が異なります",
);
if (!legacy) {
  if (config.target) {
    assert.ok(
      config.count === 1000 && [100, 200, 500, 1000].includes(config.target),
      "停止条件が異なります",
    );
    for (let n = 100; n < done; n += 100) {
      const prior = rows.slice(0, n);
      assert.ok(
        !meetsPrecision(prior, estimates(prior), config.target),
        "停止時点を超えています",
      );
    }
  }
  assert.deepEqual(trajectory(rows), data.series, "収束グラフが異なります");
  assert.equal(
    meetsPrecision(rows, result, config.target),
    data.precision,
    "停止判定が異なります",
  );
}
console.log("再現一致", data.version, "シード", config.seed, "完了組数", done);
