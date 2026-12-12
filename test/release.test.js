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
