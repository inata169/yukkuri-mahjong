import test from "node:test";
import assert from "node:assert/strict";
import { Session } from "../src/game/engine.js";
import { candidates } from "../src/game/advice.js";
import { position, simulations } from "../src/game/simulation.js";
import { labels } from "../src/game/experiment.js";
import {
  newTutor,
  summaryOf,
  archiveLesson,
  readLessons,
  clearLessons,
  archiveLimit,
  continueHand,
  observe,
} from "../src/game/tutor.js";

function discard(s) {
  return s.actions().find((a) => a.kind === "discard");
}
const fixture = () => {
  const s = new Session({ level: 3 }, "riichi", { seed: 2 });
  s.step(s.actions().find((a) => a.kind === "riichi" && a.tile === "z1"));
  return s;
};
test("practice restores the exact pre-decision state, including riichi and wall; retries are independent", () => {
  const start = new Session({ level: 3 }, "riichi", { seed: 2 });
  const s = fixture(),
    before = s.save();
  const [card] = summaryOf(Session.load(before).tutor).cards;
  assert.equal(card.declared, true);
  const practice = Session.forPractice(card);
  assert.deepEqual(position(practice.me), position(start.me));
  assert.deepEqual(practice.game.model.shan._pai, start.game.model.shan._pai);
  assert.deepEqual(practice.actions(), start.actions());
  const other = practice
    .actions()
    .find((a) => a.kind === "discard" && a.tile !== "z1");
  const result = continueHand(practice, other, true);
  assert.ok(practice.roundEnd && Number.isFinite(result.net));
  const retry = Session.forPractice(card);
  assert.deepEqual(continueHand(retry, other, true), result);
  assert.equal(s.save(), before);
  assert.throws(() => continueHand(s, null, true), /専用/);
  assert.throws(() => continueHand(practice, null, true), /専用/);
});
test("practice keeps the riichi deposit across multiple manual turns and never starts the next hand", () => {
  const [card] = summaryOf(fixture().tutor).cards;
  const play = () => Session.forPractice(card);
  const p = play(),
    auto = play();
  const a = p
    .actions()
    .find((a) => a.kind === "riichi" && a.tile === card.pick);
  let result = continueHand(p, a);
  assert.equal(result, null);
  assert.equal(p.game.model.defen[0], 24000);
  while (!result) result = continueHand(p, null);
  assert.deepEqual(result, continueHand(auto, a, true));
  const end = p.snapshot();
  p.step();
  assert.deepEqual(p.snapshot(), end);
});
test("quiz comparison preserves first-move declarations and is blind to changes in hidden hands and wall", () => {
  const [card] = summaryOf(fixture().tutor).cards;
  const p = Session.forPractice(card);
  const config = {
    pos: position(p.me),
    choices: ["z1*", "z1"],
    seed: 42,
    count: 1,
    mode: "review",
    model: "inferred",
  };
  assert.deepEqual(labels(config), ["実戦 · 東切り リーチ", "別案 · 東切り"]);
  const rows = [...simulations(config)];
  assert.deepEqual(
    rows[0].map((r) => r.net),
    [11700, 7700],
  );
  // Declining the initial riichi still allows a declaration on a later turn.
  const later = [...simulations({ ...config, seed: 5 })][0];
  assert.deepEqual(
    later.map((r) => r.net),
    [-1000, -1000],
  );
  const never = [
    ...simulations({
      ...config,
      seed: 5,
      mode: "riichi",
      choices: ["z1", "z1"],
    }),
  ][0];
  assert.deepEqual(
    never.map((r) => r.net),
    [0, -1000],
  );
  p.game.model.shan._pai.reverse();
  p.game.model.shoupai[2] = null;
  assert.deepEqual([...simulations({ ...config, pos: position(p.me) })], rows);
  assert.deepEqual(
    [...simulations({ ...config, choices: ["z1", "z1*"] })],
    [rows[0].slice().reverse()],
  );
  assert.throws(
    () => [...simulations({ ...config, choices: ["m1*", "z1"] })],
    /リーチ/,
  );
});
test("manual match selects at most three different learning opportunities and keeps stats beyond the shortlist", () => {
  const s = new Session({}, "normal", { seed: 3 });
  while (!s.finished) {
    s.step(discard(s) ?? s.actions().find((a) => a.kind === "pass"), {
      record: false,
    });
  }
  const { cards, stats } = summaryOf(s.tutor);
  assert.equal(cards.length, 3);
  assert.equal(new Set(cards.map((c) => c.reason)).size, 3);
  assert.ok(stats[0][1] > 3 && stats[1][1] > 0 && stats[2][1] > 0);
  assert.equal(cards[0].priority, 90);
  for (const c of cards) {
    assert.equal(c.game._paipu.log.length, 1);
    const p = Session.forPractice(c);
    assert.equal(p.me.he._pai.length + 1, c.turn);
    assert.ok(candidates(p.me).some((x) => x.p === c.pick));
  }
  assert.deepEqual(summaryOf(Session.load(s.save()).tutor), summaryOf(s.tutor));
});
test("undo and replay restore counters; auto play and forced discards never generate questions", () => {
  const s = fixture();
  assert.equal(summaryOf(s.tutor).stats[3][1], 1);
  assert.ok(s.undo());
  assert.deepEqual(s.tutor, newTutor());
  s.step(discard(s));
  s.replay();
  assert.deepEqual(s.tutor, newTutor());
  while (!s.finished) s.step(null, { record: false });
  assert.deepEqual(s.tutor, newTutor());
});
test("equal scores are not counted as efficiency gaps; call/pass counts are kept separately", () => {
  const s = new Session();
  const list = [
    { p: "s1", score: 3, remaining: 10, shanten: 1 },
    { p: "s2", score: 3, remaining: 2, shanten: 1 },
  ];
  let t = observe(
    newTutor(),
    s.me,
    [],
    { kind: "discard", tile: "s2" },
    {},
    list,
    () => ({}),
  );
  assert.deepEqual(t.round.stats[0], [0, 1]);
  assert.match(t.round.cards[0].reason, /同点/);
  t = observe(
    t,
    s.me,
    [{ kind: "call" }],
    { kind: "pass" },
    { fulou: "m123-" },
    null,
  );
  assert.deepEqual(t.round.stats[2], [1, 1]);
  assert.equal(t.round.cards.length, 1);
});
test("bounded lessons are deduplicated and can be cleared independently of results and session", () => {
  const data = new Map([["yukkuri-results-v1", "previous"]]);
  const storage = {
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
  const s = fixture();
  archiveLesson(storage, s);
  assert.equal(readLessons(storage).length, 0);
  while (!s.finished) s.step(null, { record: false });
  for (let i = 0; i <= archiveLimit; i++) {
    s.matchId = String(i);
    archiveLesson(storage, s);
    archiveLesson(storage, s);
  }
  const rows = readLessons(storage);
  assert.equal(rows.length, archiveLimit);
  assert.equal(rows[0].id, String(archiveLimit));
  assert.equal(rows.at(-1).id, "1");
  const original = s.snapshot();
  s.forgetLessons();
  clearLessons(storage);
  archiveLesson(storage, Session.load(s.save()));
  assert.deepEqual(readLessons(storage), []);
  assert.deepEqual(s.snapshot(), original);
  assert.equal(data.get("yukkuri-results-v1"), "previous");
});
test("older sessions load and malformed lesson snapshots or counters are rejected", () => {
  const old = JSON.parse(fixture().save());
  delete old.tutor;
  assert.deepEqual(Session.load(JSON.stringify(old)).tutor, newTutor());
  for (const edit of [
    (t) => t.round.cards.push(...Array(3).fill(t.round.cards[0])),
    (t) => (t.round.stats[0] = [2, 1]),
    (t) => (t.round.cards[0].game._model.shan._pai = []),
    (t) => (t.round.cards[0].pick = "z9"),
  ]) {
    const x = JSON.parse(fixture().save());
    edit(x.tutor);
    assert.throws(() => Session.load(JSON.stringify(x)), /保存データ/);
  }
});

test("review distinguishes a drawn copy from the same tile in hand, including declarations", () => {
  const s = new Session({}, "normal", { seed: 1 });
  const moves = s
    .actions()
    .filter((a) => a.kind === "discard")
    .map((a) => a.tile);
  assert.ok(moves.includes("z7") && moves.includes("z7_"));
  assert.deepEqual(labels({ mode: "review", choices: ["z7_", "z7"] }), [
    "実戦 · 中切り（ツモ切り）",
    "別案 · 中切り",
  ]);
  assert.match(
    labels({ mode: "review", choices: ["m0_*", "m0"] })[0],
    /赤5萬切り（ツモ切り） リーチ/,
  );
});
