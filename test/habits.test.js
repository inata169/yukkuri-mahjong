import test from "node:test";
import assert from "node:assert/strict";
import { Session } from "../src/game/engine.js";
import { candidates } from "../src/game/advice.js";
import {
  themes,
  blankHabits,
  checkCut,
  countCut,
  mergeHabits,
  validHabits,
  reportFor,
  compareCut,
} from "../src/game/habits.js";
import {
  summaryOf,
  readLessons,
  archiveLesson,
  clearLessons,
  archiveKey,
} from "../src/game/tutor.js";
import {
  exportHistory,
  planRestore,
  restoreHistory,
  historyStorage,
} from "../src/game/backup.js";
import { archive, record } from "../src/game/records.js";

const cut = (p, shanten, remaining, score = 10, safe = false) => ({
  p,
  shanten,
  remaining,
  score,
  safe,
});
const quiet = { model: { shoupai: [] } };
test("separates stepping back from tenpai, slower progress and four fewer outs; ties, forced and dead alternatives are excluded", () => {
  const inspect = (best, chosen) => checkCut(quiet, [best, chosen], chosen.p);
  const best = cut("m1", 1, 11, 15);
  assert.equal(inspect(best, cut("p3", 2, 30))[2].hit, true);
  assert.equal(inspect(cut("z1", 0, 3, 15), best)[1], null);
  assert.equal(inspect(cut("z1", 0, 3, 16), best)[1].hit, true);
  assert.equal(inspect(cut("z1", 0, 0, 16), best)[1], null);
  assert.equal(inspect(best, cut("p3", 1, 7))[3].hit, true);
  assert.equal(inspect(best, cut("p3", 1, 8))[3], null);
  assert.equal(inspect(best, cut("p3", 1, 7, 15))[3], null);
  assert.ok(inspect(best, { ...best, p: "m1_" }).every((x) => !x));
  assert.match(
    compareCut(3, cut("p3", 1, 7), best),
    /最大7枚、1萬切りで最大11枚/,
  );
});
test("defensive choices are never called speed errors and require a safer legal alternative", () => {
  const choices = [cut("p3", 0, 3, 30), cut("z2", 2, 10, 10, true)];
  assert.deepEqual(
    checkCut(quiet, choices, "p3").map((c) => c?.hit ?? null),
    [true, null, null, null, null],
  );
  assert.equal(checkCut(quiet, choices, "z2")[0].hit, false);
  const exposed = {
    _menfeng: 0,
    model: { shoupai: [{}, { _fulou: ["m123-", "s555=", "p678-"] }] },
  };
  const unsafe = [choices[0], cut("m6", 2, 10)];
  assert.ok(checkCut(exposed, unsafe, "m6").every((x) => !x));
  assert.ok(
    checkCut(
      { ...exposed, model: { shoupai: [{}, { lizhi: true }] } },
      unsafe,
      "m6",
    ).every((x) => !x),
  );
});
test("red five requires same suit plain five. Hand copies and drawn copies are grouped without losing redness", () => {
  const cuts = [cut("p5", 1, 3, 20), cut("p0_", 1, 3), cut("s0", 1, 3)];
  assert.equal(checkCut(quiet, cuts, "s0")[4], null);
  assert.equal(checkCut(quiet, cuts, "p5")[4].hit, false);
  const first = countCut(undefined, checkCut(quiet, cuts, "p0_"), "p0_");
  const second = countCut(first, checkCut(quiet, cuts, "p5"), "p5");
  assert.deepEqual(first[4], { total: 1, tiles: { p0: 1 } });
  assert.deepEqual(second[4], { total: 2, tiles: { p0: 1 } });
  assert.deepEqual(mergeHabits(first, second)[4], {
    total: 3,
    tiles: { p0: 2 },
  });
});
function example(n, total) {
  const habits = blankHabits();
  habits[1] = { tiles: n ? { s2: n } : {}, total };
  return { habits };
}
test("requires repetition across matches, filters legacy rows and compares equal windows, newest first", () => {
  const rows = [
    example(1, 4),
    example(0, 5),
    example(2, 6),
    example(1, 2),
    example(1, 9),
  ];
  const report = reportFor([{}, ...rows, { habits: blankHabits() }]);
  const top = report.entries[0];
  assert.equal(report.size, 5);
  assert.equal(report.half, 2);
  assert.deepEqual(top.recent, [1, 9]);
  assert.deepEqual(top.before, [3, 8]);
  assert.deepEqual(top.tiles, [["s2", 5]]);
  assert.equal(top.matches, 4);
  assert.ok(top.repeated);
  for (const games of [
    [example(4, 5)],
    [example(1, 2), example(2, 2)],
    [example(1, 2), example(1, 8)],
  ])
    assert.ok(!reportFor(games).entries[0].repeated);
  assert.ok(reportFor([example(2, 2), example(1, 3)]).entries[0].repeated);
});
test("keeps only committed manual turns and counts every eligible discard, including ones beyond the three cards", () => {
  const s = new Session({ level: 3 }, "normal", { seed: 3 });
  const blank = summaryOf(s.tutor);
  const action = s.actions().find((a) => a.kind === "discard");
  s.step(action);
  assert.ok(summaryOf(s.tutor).habits.some((x) => x.total));
  assert.deepEqual(Session.load(s.save()).tutor, s.tutor);
  s.undo();
  assert.deepEqual(summaryOf(s.tutor), blank);
  s.step(action);
  s.replay();
  assert.deepEqual(summaryOf(s.tutor), blank);
  let expected = blankHabits();
  while (!s.finished) {
    const legal = s.actions();
    const manual =
      legal.find((a) => a.kind === "win") ??
      legal.find((a) => a.kind === "discard") ??
      legal.find((a) => a.kind === "pass");
    if (manual?.kind === "discard")
      expected = countCut(
        expected,
        checkCut(s.me, candidates(s.me), manual.tile),
        manual.tile,
      );
    s.step(manual, { record: false });
  }
  const result = summaryOf(s.tutor);
  assert.deepEqual(result.habits, expected);
  assert.ok(expected.some((x) => x.total > 3));
  assert.ok(
    expected.flatMap((x) => Object.values(x.tiles)).reduce((a, b) => a + b, 0) >
      result.cards.length,
  );
  const auto = new Session({}, "normal", { seed: 2 });
  while (!auto.finished) auto.step(null, { record: false });
  assert.deepEqual(summaryOf(auto.tutor).habits, blankHabits());
});
function storage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}
test("lesson backup, deduplication, independent clearing and pre-0.9.4 compatibility", () => {
  const db = storage(),
    restored = storage(),
    s = new Session({}, "riichi", { seed: 2 });
  s.step(
    s.actions().find((a) => a.kind === "discard" && a.tile === "m1") ??
      s.actions().find((a) => a.kind === "discard"),
  );
  while (!s.finished) s.step(null, { record: false });
  const r = record(s);
  archive(db, r);
  archiveLesson(db, s, r.date);
  archiveLesson(db, s, r.date);
  assert.equal(readLessons(db).length, 1);
  const text = exportHistory(db);
  restoreHistory(restored, text, planRestore(restored, text).prior);
  const history = historyStorage(restored);
  assert.deepEqual(readLessons(history), readLessons(db));
  clearLessons(history);
  assert.equal(readLessons(history).length, 0);
  assert.equal(archive(history).length, 1);
  const [legacy] = readLessons(db);
  delete legacy.habits;
  db.setItem(archiveKey, JSON.stringify([legacy]));
  assert.equal(reportFor(readLessons(db)).size, 0);
  assert.ok(Session.forPractice(readLessons(db)[0].cards[0]).practice);
  const old = JSON.parse(s.save());
  delete old.tutor.past.habits;
  delete old.tutor.round.habits;
  assert.equal(
    summaryOf(Session.load(JSON.stringify(old)).tutor).habits.length,
    themes.length,
  );
  assert.ok(exportHistory(db));
});
test("corrupt counters cannot pass archive validation", () => {
  for (const counter of [
    { total: 1, tiles: { m5: 2 } },
    { total: 1, tiles: { z8: 1 } },
    { total: 0, tiles: [] },
    { total: 3, tiles: { s0: 1.3 } },
    { total: -1, tiles: {} },
  ]) {
    const habits = blankHabits();
    habits[1] = counter;
    assert.equal(validHabits(habits), false);
  }
  assert.ok(validHabits(undefined));
  assert.ok(!validHabits(null));
});
