import test from "node:test";
import assert from "node:assert/strict";
import { Session, M } from "../src/game/engine.js";
import { explain, defense, callChoices } from "../src/game/teacher.js";
import { normalize } from "../src/game/tiles.js";
test("equal scores, red fives, separate threats and left-hand save", () => {
  const s = new Session({ side: "left" });
  assert.equal(Session.load(s.save()).settings.side, "left");
  const options = ["z3", "z4"].map((p) => ({ p, score: 1 }));
  assert.match(explain(options, options[0]), /西・北は同じ/);
  assert.equal(normalize("p0_"), normalize("p5"));
  const m = s.me.model;
  m.shoupai[1]._lizhi = m.shoupai[2]._lizhi = true;
  m.he[1].dapai("p5");
  assert.match(defense(s.me, "p0")[0], /現物/);
  assert.match(defense(s.me, "p0")[1], /根拠なし/);
});
test("call preview keeps the live hand intact", () => {
  const s = new Session();
  const m = s.me.model;
  m.shoupai[0] = M.Shoupai.fromString("m23467p234s456z55");
  m.lunban = 3;
  m.he[3].dapai("z5");
  const before = s.save();
  const rows = callChoices(s.me, [
    { kind: "call", meld: "z555-", label: "ポン" },
    { kind: "pass", label: "見送る" },
  ]);
  assert.match(rows[0], /白確定/);
  assert.match(rows[1], /門前/);
  assert.equal(s.save(), before);
});
import { archive, record, summary } from "../src/game/records.js";
test("completed games are counted once, including after reload", () => {
  const s = new Session({}, "normal", { seed: 42 });
  while (!s.finished) s.step(null, { record: false });
  const r = record(s);
  assert.ok(r.rank >= 1 && r.rank <= 4);
  assert.ok(r.rounds > 0);
  const storage = {
    getItem() {
      return this.data;
    },
    setItem(k, v) {
      this.data = v;
    },
  };
  archive(storage, r);
  assert.equal(archive(storage, record(Session.load(s.save()))).length, 1);
  assert.equal(summary([r])["平均順位"], r.rank.toFixed(2));
});
import { plan } from "../src/game/strategy.js";
import { points } from "../src/game/teacher.js";
import { candidates } from "../src/game/advice.js";
test("profiles persist and react to rank in final hand", () => {
  const s = new Session({ styles: ["guard", "fast", "attack"] });
  const p = Session.load(s.save()).game._players[1];
  assert.equal(p.style, "guard");
  p.model.jushu = 3;
  p.model.defen = [20000, 40000, 20000, 20000];
  const risk = plan(p).risk;
  p.model.defen = [30000, 10000, 30000, 30000];
  assert.ok(plan(p).risk < risk);
});
test("tenpai estimate uses hand scoring without changing the board", () => {
  const p = new Session().me;
  p.model.shoupai[0] = M.Shoupai.fromString("m123456p234s678z12");
  const c = candidates(p).find((c) => c.shanten === 0);
  assert.match(points(p, c)[0], /点/);
});
import {
  sample,
  position,
  estimates,
  unseen,
  rollout,
} from "../src/game/simulation.js";
test("paired differences use within-wall covariance; small and degenerate samples deferred", () => {
  const rows = Array.from({ length: 40 }, (_, i) => [
    { net: i * 100 },
    { net: i * 100 + (i % 2) * 20 },
  ]);
  const r = estimates(rows)[1];
  assert.equal(r.delta, 10);
  assert.ok(r.half > 3 && r.half < 3.2);
  assert.equal(estimates(rows.slice(0, 2))[1].half, null);
  assert.equal(estimates(rows)[0].half, null);
});
test("worker input excludes live hidden hands and wall; paired draws are reusable", () => {
  const s = new Session({}, "normal", { seed: 7 }),
    pos = position(s.me);
  const draw = sample(pos, unseen(pos));
  const copy = JSON.stringify(draw);
  const discard = s.actions().find((a) => a.kind === "discard").tile;
  const a = rollout(pos, draw, discard);
  assert.ok(Number.isFinite(a.net));
  assert.deepEqual(a, rollout(pos, draw, discard));
  assert.equal(JSON.stringify(draw), copy);
  s.game.model.shan._pai.reverse();
  s.game.model.shoupai[2] = new M.Shoupai();
  s.updateSettings({ reveal: true, wall: true });
  assert.deepEqual(position(s.me), pos);
});
test("riichi sampling returns tenpai and conserves all unseen tiles", () => {
  const pos = position(new Session({}, "normal", { seed: 27 }).me);
  pos.ready[2] = true;
  const pool = unseen(pos),
    draw = sample(pos, pool);
  assert.equal(M.Util.xiangting(new M.Shoupai(draw.hands[2])), 0);
  assert.deepEqual(
    [...draw.hands.flat(), ...draw.wall].sort(),
    [...pool, ...pos.dora].sort(),
  );
});
