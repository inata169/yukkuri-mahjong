import test from "node:test";
import assert from "node:assert/strict";
import {
  uniqueCuts,
  compareRatings,
  togglePick,
  comparisonCuts,
  suggestedCuts,
} from "../src/game/picks.js";
import { Session, M } from "../src/game/engine.js";
import { candidates } from "../src/game/advice.js";
test("all four equal recommendations appear and s7 can displace the third slot", () => {
  const p = new Session().me;
  p.model.shoupai[0] = M.Shoupai.fromString("m8p179s179z233457s4");
  p.shan.baopai = ["s7"];
  const cuts = uniqueCuts(candidates(p));
  assert.deepEqual(
    suggestedCuts(cuts).map((x) => x.p),
    ["m8", "p7", "s4_", "s7"],
  );
  assert.deepEqual(
    comparisonCuts(cuts, "s7").map((x) => x.p),
    ["m8", "p7", "s7"],
  );
  assert.deepEqual(
    comparisonCuts(cuts, "s7", ["s7", "p1"]).map((x) => x.p),
    ["s7", "p1"],
  );
});
test("collapse hand and draw copies, preserve exact selection and distinguish red fives", () => {
  const cuts = uniqueCuts(["m0", "m5", "m5_"].map((p) => ({ p })));
  assert.deepEqual(
    comparisonCuts(cuts, "m5_").map((c) => c.p),
    ["m0", "m5_"],
  );
});
test("review retains all tied recommendations on save and reload", () => {
  const s = new Session({}, "normal", { seed: 2 });
  const ranked = candidates(s.me);
  s.step(s.actions().find((a) => a.kind === "discard"));
  const top = uniqueCuts(ranked)
    .filter((c) => c.score === ranked[0].score)
    .map((c) => c.p);
  assert.deepEqual(Session.load(s.save()).reviews[0].top, top);
});

test("adding a fourth cut preserves a locked draw, removing one preserves order and baseline", () => {
  const cuts = ["m0", "m5", "p3", "z1"].map((p) => ({ p }));
  const initial = comparisonCuts(cuts, "p3_");
  const swapped = togglePick(initial, "p3_", "z1");
  assert.deepEqual(swapped, ["m0", "p3", "z1"]);
  const next = comparisonCuts(cuts, "p3_", swapped);
  assert.deepEqual(
    next.map((c) => c.p),
    ["m0", "p3_", "z1"],
  );
  assert.deepEqual(togglePick(next, "p3_", "p3"), swapped);
  assert.deepEqual(togglePick(next, "p3_", "m0"), ["p3", "z1"]);
  assert.deepEqual(togglePick([cuts[1]], null, "m5"), ["m5"]);
  assert.deepEqual(togglePick(initial, null, "z1"), ["m0", "m5", "z1"]);
});
test("quick comparison uses all legal kinds for ties and danger, with no safety claim when unthreatened", () => {
  const cuts = ["m0", "m5", "p3", "z1"].map((p, i) => ({
    p,
    score: [10, 10, 5, 1][i],
  }));
  const pair = comparisonCuts(cuts, "m5_", ["p3", "m5"]);
  assert.deepEqual(compareRatings(cuts, pair, null), [
    { rank: 3, danger: "—" },
    { rank: 1, danger: "—" },
  ]);
  assert.deepEqual(compareRatings(cuts, pair, [1, 0, 0.45, 0.75]), [
    { rank: 3, danger: "中間" },
    { rank: 1, danger: "通る" },
  ]);
  assert.deepEqual(
    compareRatings(cuts, cuts, [1, 0, 0.45, 0.75]).map((r) => r.danger),
    ["高め", "通る", "中間", "中間"],
  );
  assert.deepEqual(
    compareRatings(cuts, pair, [1, 1, 1, 1]).map((r) => r.danger),
    ["同じ", "同じ"],
  );
});
