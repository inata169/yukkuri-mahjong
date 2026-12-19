import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Session } from "../src/game/engine.js";
import { candidates } from "../src/game/advice.js";
import { uniqueCuts } from "../src/game/picks.js";
import { defenseGuide, shapeClue, safetyReason } from "../src/game/defense.js";
import { ronBatches, immediate } from "../src/game/ron.js";
import { position } from "../src/game/simulation.js";
import { musicBuffer, createSound } from "../src/game/sound.js";

test("three riichi: coupled comparisons, double ron is one payment event, 0 observed is not guaranteed safe", () => {
  const {
    config: { pos },
  } = JSON.parse(
    readFileSync(
      new URL("../examples/analysis-three-riichi.json", import.meta.url),
    ),
  );
  const cuts = ["m7_", "z7", "p9"];
  const a = [...ronBatches({ pos, cuts })].at(-1);
  const [seven, red, nine] = a.rows;
  assert.equal(seven.hits, 212);
  assert.equal(red.hits, 117);
  assert.equal(seven.double.hits, 9);
  assert.deepEqual(
    seven.seats.map((r) => r.hits),
    [72, 70, 0, 79],
  );
  assert.equal(seven.expectedLoss, 2349.1);
  assert.equal(nine.hits, 0);
  assert.equal(nine.meanLoss, null);
  assert.ok(nine.interval[1] > 0);
  assert.ok(seven.interval[0] < seven.rate && seven.interval[1] > seven.rate);
  const trial = (cuts) => [...ronBatches({ pos, cuts, count: 25 })].at(-1).rows;
  assert.deepEqual(trial(cuts), trial([...cuts].reverse()).reverse());
});
test("engine controls single, double, triple draw, persistent furiten and passed waits", () => {
  const pos = position(new Session({}, "normal", { seed: 5 }).me);
  pos.seat = 0;
  pos.own = "m123456789p123z12";
  pos.ready = [false, true, true, true];
  pos.declarations = [
    null,
    ...Array.from({ length: 3 }, () => ({
      passed: [],
      double: false,
      ippatsu: false,
    })),
  ];
  const hand = (suit) => [
    ...Array.from("123456789", (n) => suit + n),
    "z5",
    "z5",
    "z5",
    "z1",
  ];
  const draw = {
    hands: [null, hand("m"), hand("s"), hand("p")],
    wall: Array(60).fill("s2"),
  };
  const run = () => immediate(pos, draw, ["z1"])[0];
  assert.deepEqual(run(), { triple: true });
  pos.rivers[3].push("z1");
  const pair = run();
  assert.deepEqual(pair.winners, [1, 2]);
  pos.declarations[2].passed.push("z1");
  const single = run();
  assert.deepEqual(single.winners, [1]);
  assert.ok(pair.cost > single.cost && single.cost > 0);
  pos.rivers[1].push("z1");
  assert.equal(run(), null);
});
test("public advice distinguishes riichi safety, red five, suji and partial walls", () => {
  const p = new Session().me;
  const m = p.model;
  m.shoupai[1]._lizhi = true;
  m.he[1].dapai("p5");
  m.he[2].dapai("p6");
  assert.match(safetyReason(p, 1, "p0"), /現物/);
  assert.match(safetyReason(p, 2, "p9"), /スジ/);
  assert.match(shapeClue("p9", { p7: 4 }), /壁/);
  assert.match(shapeClue("p9", { p8: 3 }), /ワンチャンス/);
  const cuts = uniqueCuts(candidates(p));
  const guide = defenseGuide(p, cuts);
  assert.deepEqual(guide.ready, [1]);
  assert.equal(guide.rows.length, cuts.length);
});
test("scripted sounds stay independent and quiet when toggled off", () => {
  const events = [];
  const gain = () => ({
    connect() {},
    disconnect() {},
    gain: {
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
    },
  });
  const ctx = {
    state: "running",
    createGain: gain,
    createBuffer: (_channels, n) => ({
      getChannelData: () => new Float32Array(n),
    }),
    createBufferSource: () => ({
      connect() {},
      start() {
        events.push("start");
      },
      stop() {
        events.push("stop");
      },
      disconnect() {},
    }),
    createOscillator() {
      events.push("tone");
      return {
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {},
        stop() {},
      };
    },
  };
  let pcm;
  musicBuffer({
    ...ctx,
    createBuffer(channels, frames, rate) {
      assert.equal(channels, 1);
      assert.equal(rate, 22050);
      assert.equal(frames, Math.round(rate * 60 / 75 * 16 * 4));
      pcm = new Float32Array(frames);
      return { getChannelData: () => pcm };
    },
  });
  assert.ok(pcm.every((x) => Math.abs(x) < 1) && pcm.some((x) => x > 0.05));
  const old = globalThis.window;
  try {
    globalThis.window = {
      AudioContext: class {
        constructor() {
          return ctx;
        }
      },
    };
    const sound = createSound();
    sound.sync({ bgm: true, sfx: false });
    sound.cue({ select: true });
    sound.sync({ bgm: true, sfx: true });
    sound.cue({ dapai: { p: "m1" } });
    sound.sync({ bgm: false, sfx: true });
    sound.cue({ select: true });
    sound.sync({ bgm: false, sfx: false });
    sound.cue({ select: true });
    assert.deepEqual(events, ["start", "tone", "stop", "tone"]);
  } finally {
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  }
});

test("rank and score use the seat-to-player mapping, including the gap to the next place", () => {
  const p = new Session().me;
  const cuts = uniqueCuts(candidates(p));
  const self = p._menfeng;
  p.model.player_id[self] = 2;
  p.model.player_id[2] = 0;
  p.model.defen = [38200, 27700, 21000, 10100];
  const guide = defenseGuide(p, cuts);
  assert.equal(guide.points, 21000);
  assert.equal(guide.rank, 3);
  assert.equal(guide.margin, 6700);
});
