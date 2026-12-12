import test from "node:test";
import assert from "node:assert/strict";
import { Session, M } from "../src/game/engine.js";
import {
  position,
  unseen,
  sample,
  simulations,
  estimates,
  startRound,
} from "../src/game/simulation.js";
import {
  batches,
  meetsPrecision,
  trajectory,
  labels,
} from "../src/game/experiment.js";
import { affinity } from "../src/game/inference.js";
import { pcg32 } from "../src/game/random.js";
import { parseTiles } from "../src/game/tiles.js";
import { danger } from "../src/game/strategy.js";
function late() {
  const s = new Session({ level: 2 }, "normal", { seed: 0 });
  while (!s.finished) {
    const a = s.actions();
    if (
      s.me.shan.paishu === 3 &&
      a.some((x) => x.tile === "z3") &&
      a.some((x) => x.tile === "z2") &&
      s.me.shoupai.toString() === "p1s122567899z234s9"
    )
      return s;
    s.step(
      a.find((x) => x.kind === "pass") || a.find((x) => x.kind === "discard"),
      { record: false },
    );
  }
  throw Error("missing test hand");
}
const game = late(),
  pos = position(game.me);
const config = {
  pos,
  seed: 42,
  count: 30,
  mode: "defense",
  model: "inferred",
  choices: ["z3", "z2"],
  target: 0,
};
function last(generator) {
  let value;
  for (const step of generator) value = step;
  return value;
}

test("resuming from a worker checkpoint appends only missing trials, with identical data", () => {
  const initial = last(batches({ ...config, count: 5 }));
  const saved = structuredClone(initial.checkpoint);
  const next = last(batches(config, initial.checkpoint));
  const direct = last(batches(config));
  assert.deepEqual(next, direct);
  assert.deepEqual(next.checkpoint.rows.slice(0, 5), saved.rows);
  assert.deepEqual(initial.checkpoint, saved);
  assert.deepEqual(
    next.series.at(-1).means,
    next.result.map((r) => r.net),
  );
  assert.throws(() => last(batches(config, { rows: saved.rows })));
});
test("sequential looks require a minimum number of nonzero differences and precision on every contrast", () => {
  const rows = Array.from({ length: 200 }, (_, i) => [
    { net: 0 },
    { net: i % 2 ? 100 : -100 },
    { net: i % 2 ? 200 : -200 },
  ]);
  const testAt = (rs, target) => meetsPrecision(rs, estimates(rs), target);
  assert.ok(!testAt(rows.slice(0, 99), 1000));
  assert.ok(!testAt(rows.slice(0, 101), 1000));
  assert.ok(!testAt(rows, 0));
  assert.ok(!testAt(rows, 40));
  assert.ok(testAt(rows, 50));
  assert.ok(
    !testAt(
      rows.map((r) => [r[0], r[0]]),
      500,
    ),
  );
  assert.ok(
    !testAt(
      rows.map((r, i) => (i < 19 ? r : [r[0], r[0], r[0]])),
      1000,
    ),
  );
  assert.ok(
    !testAt(
      rows.map((r) => [r[0], { net: 200 }]),
      500,
    ),
  );
});
test("convergence includes the actual last observation between graph ticks", () => {
  assert.deepEqual(
    trajectory([[{ net: 100 }], [{ net: 200 }], [{ net: -300 }]]),
    [
      { n: 1, means: [100] },
      { n: 3, means: [0] },
    ],
  );
});
test("ready comparison uses the same legal discard and charges the declaration deposit", () => {
  const s = new Session({}, "riichi", { seed: 2 });
  const input = {
    ...config,
    pos: position(s.me),
    choices: ["z1", "z1"],
    seed: 5,
    count: 1,
    mode: "riichi",
  };
  const [row] = [...simulations(input)];
  assert.deepEqual(
    row.map((r) => r.net),
    [0, -1000],
  );
  assert.deepEqual(labels(input), ["ダマ · 東切り", "リーチ · 東切り"]);
  assert.throws(() => [...simulations({ ...input, choices: ["z1", "p9_"] })]);
  assert.throws(
    () => [...simulations({ ...input, choices: ["m2", "m2"] })],
    /リーチ/,
  );
});
test("fold selects lowest public risk, without a declaration, and leaves live choices unchanged", () => {
  const prior = game.save(),
    g = startRound(pos, sample(pos, unseen(pos), pcg32(42), "inferred")),
    me = g._players[0];
  me.policy = "fold";
  const tile = me.chooseDiscard().dapai;
  assert.ok(!tile.endsWith("*"));
  assert.equal(
    danger(me, tile),
    Math.min(...g.get_dapai().map((p) => danger(me, p))),
  );
  assert.deepEqual(labels(config), ["押す · 西切り", "降りる · 南切り"]);
  assert.equal(game.save(), prior);
});
test("opponent proposal weights depend on discards, timing and called suits", () => {
  const tiles = parseTiles("m123456p22s23");
  const weight = (m, r) => affinity(tiles, [m], r);
  assert.ok(weight("m789-", ["p1"]) > weight("m789-", ["m1"]));
  assert.ok(weight("m789-", ["p1"]) > weight("p789-", ["p1"]));
  assert.ok(weight("m789-", Array(12).fill("z2_")) > weight("m789-", ["z2_"]));
});
test("inference conserves exact tiles, including red fives, and ignores the live hidden wall", () => {
  const pool = unseen(pos),
    draw = sample(pos, pool, pcg32(41), "inferred");
  assert.deepEqual(
    [...draw.hands.flat(), ...draw.wall].sort(),
    [...pool, ...pos.dora].sort(),
  );
  const s = Session.load(game.save());
  s.game.model.shan._pai.reverse();
  s.updateSettings({ reveal: true, wall: true });
  assert.deepEqual(sample(position(s.me), pool, pcg32(41), "inferred"), draw);
  assert.notDeepEqual(sample(pos, pool, pcg32(41), "uniform"), draw);
});
import { reportedEstimates } from "../src/game/experiment.js";
test("automatic stopping reports a wider interval only at the preselected looks", () => {
  const rows = Array.from({ length: 100 }, (_, i) => [
    { net: 0 },
    { net: i % 2 ? 100 : -100 },
  ]);
  const fixed = reportedEstimates(rows, 0)[1],
    auto = reportedEstimates(rows, 500)[1];
  assert.equal(auto.half, auto.pairedSE * 3.03);
  assert.ok(auto.half > fixed.half);
  assert.equal(reportedEstimates(rows.slice(0, 95), 500)[1].half, null);
});

test("resumption refuses checkpoints for other choices, seeds, positions or precision settings", () => {
  const saved = last(batches({ ...config, count: 5 })).checkpoint;
  for (const change of [
    { seed: 1 },
    { model: "uniform" },
    { choices: config.choices.toReversed() },
    { mode: "discard" },
    { target: 500 },
    { pos: { ...config.pos, changbang: config.pos.changbang + 1 } },
  ])
    assert.throws(
      () => last(batches({ ...config, ...change }, saved)),
      /再開条件/,
    );
  assert.throws(
    () => last(batches(config, { ...saved, rows: saved.rows.slice(1) })),
    /再開条件/,
  );
  assert.deepEqual(last(batches(config, saved)), last(batches(config)));
});

test("late three-riichi draw retries the whole assignment without changing resume or paired outcomes", () => {
  const s = new Session({ level: 3 }, "normal", { seed: 34 });
  while (
    !s.finished &&
    !(
      s.seat === 2 &&
      s.me.shan.paishu === 3 &&
      s.me.shoupai.toString() === "m4p5679s3344889z7m7"
    )
  ) {
    const a = s.actions();
    s.step(
      a.find((x) => x.kind === "discard") ?? a.find((x) => x.kind === "pass"),
      { record: false },
    );
  }
  assert.ok(!s.finished);
  const p = position(s.me);
  assert.deepEqual(p.ready, [true, true, false, true]);
  const input = {
    pos: p,
    seed: 42,
    count: 30,
    mode: "discard",
    model: "inferred",
    choices: ["m4", "p5"],
  };
  const initial = last(batches({ ...input, count: 1 }));
  const direct = last(batches(input));
  assert.equal(direct.done, 30);
  assert.deepEqual(last(batches(input, initial.checkpoint)), direct);
  const reversed = last(
    batches({ ...input, choices: input.choices.toReversed() }),
  );
  assert.deepEqual(
    reversed.checkpoint.rows,
    direct.checkpoint.rows.map((r) => r.toReversed()),
  );
  const rng = pcg32(42),
    pool = unseen(p);
  for (let i = 0; i < 30; i++) {
    const draw = sample(p, pool, rng, "inferred");
    const g = startRound(p, draw);
    for (const seat of [0, 1, 3])
      assert.equal(M.Util.xiangting(g.model.shoupai[seat]), 0);
    assert.deepEqual(
      [...draw.hands.flat(), ...draw.wall].sort(),
      [...pool, ...p.dora].sort(),
    );
  }
});
