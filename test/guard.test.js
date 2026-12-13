import { test } from "node:test";
import assert from "node:assert/strict";
import { Session } from "../src/game/engine.js";
import { sequenceRoutes, wallSources } from "../src/game/defense.js";
import { visibleCounts, isSafe } from "../src/game/advice.js";

test("4萬の捨て牌で23と56の両面だけが除かれる。現物や他家と区別", () => {
  const p = new Session({}, "waits").me;
  const [me, a, b, c] = p.model.he;
  a.dapai("m4");
  b.dapai("m1");
  c.dapai("m7");
  const check = (t, r) =>
    sequenceRoutes(t, {}, r)
      .filter((x) => x.suji)
      .map((x) => x.pair);
  assert.deepEqual(check("m1", a), [["m2", "m3"]]);
  assert.deepEqual(check("m7", a), [["m5", "m6"]]);
  assert.deepEqual(check("m7", b), []);
  assert.deepEqual(check("m4", b), [["m2", "m3"]]);
  assert.deepEqual(check("m4", c), [["m5", "m6"]]);
  b.dapai("m7");
  assert.equal(check("m4", b).length, 2);
  assert.equal(isSafe(p, 1, "m1"), false);
  assert.equal(isSafe(p, 2, "m1"), true);
  assert.deepEqual(check("z1", me), []);
});
test("壁は鳴かれた捨て牌と赤5を重複させず、手牌・鳴き・表示牌を数える", () => {
  const p = new Session({}, "waits").me;
  p.shan.baopai = ["m5"];
  p.model.he[1].dapai("m0");
  p.model.he[1].fulou("m40-6");
  p.model.shoupai[2]._fulou = ["m40-6"];
  p.model.he[3].dapai("m5");
  const seen = visibleCounts(p);
  assert.equal(seen.m5, 4);
  assert.deepEqual(wallSources(p, "m5"), [
    "手牌1枚",
    "北家の捨て牌1枚",
    "西家の鳴き・カン1枚",
    "ドラ表示牌1枚",
  ]);
  const routes = sequenceRoutes("m7", seen);
  assert.deepEqual(
    routes.map((r) => r.walls),
    [["m5"], [], []],
  );
  assert.deepEqual(sequenceRoutes("m1", { m2: 3 })[0].walls, []);
  assert.deepEqual(sequenceRoutes("m1", { m2: 4 })[0].walls, ["m2"]);
});
test("赤5のスジは2と8、字牌に順子なし", () => {
  const p = new Session().me;
  p.model.he[1].dapai("s0");
  for (const t of ["s2", "s8"])
    assert.ok(sequenceRoutes(t, {}, p.model.he[1]).some((r) => r.suji));
  assert.deepEqual(
    sequenceRoutes("m0", {}).map((r) => r.end),
    ["m2", null, "m8"],
  );
  assert.deepEqual(sequenceRoutes("z5", {}), []);
});
