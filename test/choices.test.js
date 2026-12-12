import test from "node:test";
import assert from "node:assert/strict";
import {
  uniqueCuts,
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
