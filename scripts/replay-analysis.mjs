// Usage: node scripts/replay-analysis.mjs <analysis.json>
import { readFileSync, statSync } from "node:fs";
import pkg from "../package.json" with { type: "json" };
import assert from "node:assert/strict";
import {
  analysisVersion,
  estimates,
  simulations,
} from "../src/game/simulation.js";
assert.ok(
  process.argv[2] && statSync(process.argv[2]).size <= 128 * 1024,
  "解析JSONファイルを指定してください",
);
const data = JSON.parse(readFileSync(process.argv[2], "utf8"));
assert.equal(data.version, analysisVersion, "解析版が異なります");
assert.ok(
  ["0.6.0", pkg.version].includes(data.appVersion),
  "アプリの版が異なります",
);
assert.ok(
  [30, 100, 500, 1000].includes(data.config.count) &&
    data.done <= data.config.count,
  "試行数が不正です",
);
const results = estimates([
  ...simulations({ ...data.config, count: data.done }),
]);
assert.deepEqual(
  JSON.parse(JSON.stringify(results)),
  data.result,
  "計算結果が異なります",
);
console.log(
  "再現一致",
  analysisVersion,
  "シード",
  data.config.seed,
  "完了組数",
  data.done,
);
