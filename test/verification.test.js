import test from "node:test";
import assert from "node:assert/strict";
import { Session, M } from "../src/game/engine.js";
import { pcg32, shuffle, bounded } from "../src/game/random.js";
import {
  position,
  unseen,
  sample,
  simulations,
  startRound,
  rollout,
  estimates,
} from "../src/game/simulation.js";
import { handTiles, fullSet } from "../src/game/tiles.js";
import { spoken } from "../src/game/speech.js";
import { record, archive } from "../src/game/records.js";
import { callChoices, points, explain, defense } from "../src/game/teacher.js";
import { candidates, yakuPaths } from "../src/game/advice.js";
import { plan } from "../src/game/strategy.js";
const game = (seed = 7) => new Session({ level: 3 }, "normal", { seed });
const discard = (s) => s.actions().find((a) => a.kind === "discard");

test("PCG32 matches the six reference words and rejects invalid initialization", () => {
  const next = pcg32(42, 54);
  assert.deepEqual(
    Array.from({ length: 6 }, () => next().toString(16)),
    ["a15c02b7", "7b47f409", "ba1d3330", "83d2f293", "bfa4784b", "cbed606e"],
  );
  for (const seed of [-1, 2 ** 32, NaN, 1.5, "42", undefined])
    assert.throws(() => pcg32(seed));
  for (const seed of [0, 2 ** 32 - 1]) {
    const tiles = shuffle(fullSet(), pcg32(seed));
    assert.deepEqual(tiles.slice().sort(), fullSet().sort());
    assert.deepEqual(tiles, shuffle(fullSet(), pcg32(seed)));
  }
});
test("bounded integers reject the non-divisible tail before taking a remainder", () => {
  const words = [0xffffffff, 5];
  assert.equal(
    bounded(() => words.shift(), 3),
    2,
  );
  assert.deepEqual(words, []);
  assert.throws(() => bounded(pcg32(0), 0));
});
test("identical trials, shared walls under reordering, prefixes, no global random", (t) => {
  const s = game(),
    pos = position(s.me),
    choices = s
      .actions()
      .filter((a) => a.kind === "discard")
      .slice(0, 3)
      .map((a) => a.tile);
  const input = { pos, choices, count: 3, seed: 42 };
  t.mock.method(Math, "random", () => {
    throw Error("global RNG");
  });
  const rows = [...simulations(input)];
  assert.deepEqual(rows, [...simulations(input)]);
  assert.deepEqual(rows.slice(0, 2), [...simulations({ ...input, count: 2 })]);
  assert.deepEqual(
    rows.map((r) => r.toReversed()),
    [...simulations({ ...input, choices: choices.toReversed() })],
  );
  assert.notDeepEqual(
    sample(pos, unseen(pos), pcg32(42)),
    sample(pos, unseen(pos), pcg32(43)),
  );
  for (const count of [0, 1001, 2.5])
    assert.throws(() => [...simulations({ ...input, count })]);
});
test("synthetic round agrees with actual play when given the same hidden tiles in a test only", () => {
  const s = game(12),
    seats = new Set();
  while (!s.finished) {
    const a = discard(s);
    if (!a || seats.has(s.seat)) {
      s.step(null, { record: false });
      continue;
    }
    const m = s.game.model,
      seat = s.seat,
      score = m.defen[0];
    seats.add(seat);
    const expected = rollout(
      position(s.me),
      { hands: m.shoupai.map(handTiles), wall: m.shan._pai.slice() },
      a.tile,
    );
    s.step(a, { record: false });
    while (!s.roundEnd) s.step(null, { record: false });
    while (s.game._hule.length) s.step(null, { record: false });
    const events = s.game._paipu.log.at(-1);
    assert.deepEqual(expected, {
      net: m.defen[0] - score + s.game._fenpei[seat],
      win: events.some((e) => e.hule?.l === seat),
      loss: events.some((e) => e.hule?.baojia === seat),
    });
  }
  assert.equal(seats.size, 4);
});
test("pending open kan and revealed indicators stay in the correct wall slots", () => {
  const pos = position(game().me);
  pos.melds[0] = ["z5555-"];
  pos.own = "m123456p123s56,z5555-";
  pos.rivers[3] = ["z5-"];
  const indicators = ["z4", "z7", "z1", "z2", "z3"];
  for (const kans of [1, 2, 3, 4]) {
    // Earlier closed kans in other hands plus the current player's open kan.
    pos.melds[1] = ["z6666", "p8888", "m9999"].slice(0, kans - 1);
    pos.left = 69 - kans;
    for (const pending of [true, false]) {
      pos.dora = indicators.slice(0, kans + Number(!pending));
      const draw = sample(pos, unseen(pos), pcg32(42));
      const g = startRound(pos, draw),
        wall = g.model.shan;
      assert.equal(wall._weikaigang, pending);
      const reference = new M.Shan(g._rule);
      reference._pai = [...Array(kans).fill("s9"), ...wall._pai];
      reference._baopai = [reference._pai[4]];
      reference._fubaopai = [reference._pai[9]];
      for (let i = 1; i <= kans; i++) {
        reference.gangzimo();
        if (!pending || i < kans) reference.kaigang();
      }
      assert.deepEqual(wall._baopai, reference._baopai);
      assert.deepEqual(wall._fubaopai, reference._fubaopai);
      assert.ok(Number.isFinite(rollout(pos, draw, "s6_").net));
    }
  }
});
test("riichi history survives reload and informs defense, ippatsu and furiten", () => {
  const s = game(),
    p = s.me;
  p.model.shoupai[1]._lizhi = true;
  p.riichiInfo[1] = { double: true, ippatsu: true, passed: ["p5"] };
  assert.match(defense(p, "p0")[0], /リーチ後/);
  const pos = position(Session.load(s.save()).me);
  const draw = sample(pos, unseen(pos), pcg32(92));
  pos.declarations[1].passed = M.Util.tingpai(new M.Shoupai(draw.hands[1]));
  const g = startRound(pos, draw);
  assert.equal(g._lizhi[1], 2);
  assert.equal(g._yifa[1], 1);
  assert.equal(g._neng_rong[1], false);
  assert.equal(g._players[1]._neng_rong, false);
  p.cancelIppatsu();
  assert.equal(p.riichiInfo[1].ippatsu, false);
});
test("zero events still have an upper bound, while a constant difference has no reported interval", () => {
  const [r] = estimates(
    Array.from({ length: 100 }, () => [{ net: 0, win: false, loss: true }]),
  );
  assert.equal(r.win95[0], 0);
  assert.ok(Math.abs(r.win95[1] - 0.0369935) < 1e-6);
  assert.equal(r.loss95[1], 1);
  assert.equal(r.half, null);
  assert.equal(r.netHalf, null);
});
test("chi with outside tiles cannot suggest tanyao and a no-yaku wait is flagged", () => {
  const p = game().me,
    m = p.model;
  m.shoupai[0] = M.Shoupai.fromString("m12p123456s34566");
  m.lunban = 3;
  m.he[3].dapai("m3");
  const [message] = callChoices(p, [
    { kind: "call", meld: "m123-", label: "チー" },
  ]);
  assert.match(message, /役なし/);
  assert.ok(
    !yakuPaths(p.shoupai.clone().fulou("m123-"), 0, 0).some(
      (x) => x.name === "タンヤオ",
    ),
  );
  assert.ok(
    !yakuPaths(M.Shoupai.fromString("m22334455p12,z1111"), 0, 0).some(
      (x) => x.name === "七対子",
    ),
  );
});
test("equal acceptance with different value or defense and Japanese tile readings", () => {
  const a = { p: "z3", score: 3, remaining: 6, value: 4, defense: 1 },
    b = { ...a, p: "z4", score: 2, value: 3, defense: 2 };
  assert.match(explain([a, b], b), /役やドラ.*守備/);
  assert.equal(
    spoken("西・北は同じ評価です。赤5筒と中"),
    "シャー・ペーは同じ評価です。赤ウーピンとチュン",
  );
});
test("red and non-red five waits are priced separately unless visible", () => {
  const p = game().me;
  p.model.shoupai[0] = M.Shoupai.fromString("m12346p123s789z115");
  p.shan.baopai = ["z2"];
  const c = candidates(p).find((c) => c.p === "z5_");
  const both = points(p, c);
  assert.equal(both.length, 2);
  assert.match(both[1], /赤5萬/);
  assert.notEqual(both[0].split(" ")[1], both[1].split(" ")[1]);
  p.model.he[2].dapai("m0");
  assert.deepEqual(points(p, c), [both[0]]);
});
test("turn counters follow undo, save, replay and a new round", () => {
  let s = game();
  s.hintSeen = true;
  s.step(discard(s));
  assert.deepEqual([s.moves, s.hintsUsed], [1, 1]);
  assert.ok(s.undo());
  assert.deepEqual([s.moves, s.hintsUsed, s.hintSeen], [0, 0, true]);
  s.step(discard(s));
  s = Session.load(s.save());
  s.replay();
  assert.deepEqual([s.moves, s.hintsUsed], [0, 0]);
  s.hintSeen = true;
  s.step(discard(s));
  while (s.game._handNumber === 1) s.step(null, { record: false });
  while (!discard(s)) s.step(null, { record: false });
  s.step(discard(s));
  s.replay();
  assert.deepEqual([s.moves, s.hintsUsed], [1, 1]);
});
test("first result is retained even after replaying a completed game", () => {
  const s = game(),
    storage = {
      getItem() {
        return this.data;
      },
      setItem(k, v) {
        this.data = v;
      },
    };
  while (!s.finished) s.step(null, { record: false });
  const r = record(s);
  archive(storage, r);
  s.replay();
  while (!s.finished) s.step(null, { record: false });
  assert.equal(archive(storage, record(s)).length, 1);
  assert.equal(r.mode, "練習");
});
test("deal-in on declaration is one loss even for double ron and no accepted riichi", () => {
  const s = game(),
    paipu = s.game._paipu;
  paipu.rank = [1, 2, 3, 4];
  paipu.defen = [25000, 25000, 25000, 25000];
  paipu.log = [
    [
      { qipai: { jushu: 0 } },
      { dapai: { l: 0, p: "m2*" } },
      { hule: { l: 1, baojia: 0 } },
      { hule: { l: 3, baojia: 0 } },
    ],
  ];
  assert.equal(record(s).losses, 1);
  assert.equal(record(s).riichi, 0);
});
test("malformed stats and reviews do not replace a saved game, older fields are optional", () => {
  const data = JSON.parse(game().save());
  delete data.roundStart;
  delete data.highlights;
  delete data.game._players[0].riichiInfo;
  assert.doesNotThrow(() => Session.load(JSON.stringify(data)));
  assert.throws(() =>
    Session.load(JSON.stringify({ ...data, hintsUsed: 1, moves: 0 })),
  );
  assert.throws(() =>
    Session.load(JSON.stringify({ ...data, highlights: [{}] })),
  );
  assert.throws(() => archive({ getItem: () => '[{"level":{}}]' }));
});
test("only changes during play mark mixed levels, and the previous-to-last round adjusts risk", () => {
  const s = game();
  s.updateSettings({ level: 4 });
  assert.equal(s.mixed, false);
  s.step(discard(s));
  s.updateSettings({ level: 5 });
  assert.equal(s.mixed, true);
  const p = s.game._players[1];
  p.style = "balanced";
  p.model.defen = [20000, 40000, 20000, 20000];
  const normal = plan(p).risk;
  p.model.jushu = 2;
  assert.ok(plan(p).risk > normal);
});
