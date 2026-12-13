import { test } from "node:test";
import assert from "node:assert/strict";
import { Session, M } from "../src/game/engine.js";
import { waitReport } from "../src/game/waits.js";

function player(s) {
  const p = new Session({}, "waits").me;
  p.model.shoupai[0] = M.Shoupai.fromString(s);
  p.shan._baopai = ["z7"];
  return p;
}

test("待ち方と完成例をアガリ牌ごとに照合", () => {
  for (const [hand, kind, tiles] of [
    ["m23p123s789z11122", "両面", "14"],
    ["m23456p123s789z11", "三面", "147"],
    ["m24p123s789z11122", "嵌張", "3"],
    ["m12p123s789z11122", "辺張", "3"],
    ["m89p123s789z11122", "辺張", "7"],
    ["m2255p123s789z111", "双碰", "25"],
    ["m2p123456s789z111", "単騎", "2"],
    ["m2345p123s789z111", "ノベタン", "25"],
    ["m1112345678999", "多面", "123456789"],
    ["m2233p1155s7799z1", "七対子", "1"],
    ["m19p19s19z1234567", "国士無双", "1919191234567"],
    ["m23p123s789z11,z555+", "両面", "14"],
  ]) {
    const r = waitReport(player(hand));
    assert.equal(r.kind, kind, hand);
    assert.equal(r.rows.map((x) => x.p[1]).join(""), tiles);
    for (const row of r.rows)
      for (const e of row.examples) {
        assert.equal(e.groups[e.at][e.index], row.p);
        assert.equal(e.groups.flat().length, 14);
      }
  }
});
test("三面待ちの配牌、選択プレビュー、保存、打牌後の整合性", () => {
  const s = new Session({ waitArt: false }, "waits");
  const before = s.save();
  const r = waitReport(s.me, "z7_");
  assert.equal(s.me.shoupai._zimo, "z7");
  assert.equal(r.kind, "三面");
  assert.equal(r.rows[1].examples.length, 2);
  assert.equal(s.save(), before);
  s.step(s.actions().find((a) => a.kind === "discard" && a.tile === "z7_"));
  const loaded = Session.load(s.save());
  assert.equal(loaded.settings.waitArt, false);
  assert.deepEqual(waitReport(loaded.me).rows, r.rows);
});
test("4萬を切ると1・4・7萬すべてがフリテン。捨てる牌は二重に引かない", () => {
  const p = player("m23456p123s789z11m4");
  const r = waitReport(p, "m4_");
  assert.deepEqual(r.discarded, ["m4"]);
  assert.equal(r.total, 10);
  p.shoupai.dapai("m4_");
  p.he.dapai("m4_");
  assert.deepEqual(waitReport(p).rows, r.rows);
});
test("赤5の捨て牌・一時フリテンと、テンパイ前を区別", () => {
  const p = player("m34p123s789z11122");
  p._neng_rong = false;
  assert.equal(waitReport(p).passed, true);
  p.he.dapai("m0");
  assert.deepEqual(waitReport(p).discarded, ["m5"]);
  assert.equal(waitReport(player("m147p147s147z1234")), null);
});
