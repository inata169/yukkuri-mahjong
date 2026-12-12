import test from "node:test";
import assert from "node:assert/strict";
import { Session } from "../src/game/engine.js";
import { callChoices, explain } from "../src/game/teacher.js";
import { record, archive, resultsKey } from "../src/game/records.js";
import { archiveLesson, readLessons, clearLessons } from "../src/game/tutor.js";
import {
  achievements,
  answered,
  dailyHistory,
  monthly,
  problemFor,
  readPractice,
  practiceKey,
  recentPractice,
  saveAnswer,
  validDay,
  localDay,
  validatePractice,
  subjects,
} from "../src/game/practice.js";
import {
  exportHistory,
  planRestore,
  restoreHistory,
  historyStorage,
} from "../src/game/backup.js";

function memory() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
    state: () => [...map],
  };
}
const day = "2026-12-31",
  tomorrow = "2027-01-01";
function answer(store, day, mode, index) {
  const q = problemFor(day, mode, index);
  return saveAnswer(store, q, q.actions[0]);
}
function seedStore() {
  const db = memory();
  const s = new Session({}, "riichi", { seed: 2 });
  s.step(s.actions().find((a) => a.kind === "riichi"));
  while (!s.finished) s.step(null, { record: false });
  archive(db, record(s));
  archiveLesson(db, s);
  answer(db, day, "daily", 0);
  answer(db, day, "daily", 1);
  return db;
}
test("daily questions work without prior games, resume with the same hand and never double-count retries", () => {
  const db = memory(),
    hands = new Set();
  for (let i = 0; i < 5; i++) {
    const q = problemFor(day, "daily", i);
    hands.add(q.session.me.shoupai.toString());
    const next = problemFor(day, "daily", answered(readPractice(db), day));
    assert.equal(
      next.session.me.shoupai.toString(),
      q.session.me.shoupai.toString(),
    );
    assert.deepEqual(next.actions, q.actions);
    assert.ok(q.actions.some((a) => a.kind === "discard"));
    saveAnswer(db, q, q.actions[0]);
    assert.equal(saveAnswer(db, q, q.actions[1]).length, i + 1);
  }
  assert.equal(hands.size, 5);
  assert.throws(() => problemFor(day, "daily", 5));
  assert.equal(achievements([], readPractice(db)).completed, 1);
  assert.equal(db.getItem(resultsKey), null);
});
test("the 72 curated decisions support their actual subject and have usable feedback", () => {
  for (const mode of subjects.slice(1)) {
    for (let i = 0; i < 24; i++) {
      const q = problemFor(day, mode, i);
      assert.ok(!q.session.actions().some((a) => a.kind === "win"));
      if (mode === "守備") {
        assert.ok(
          q.ranked.some((c) => c.safe) && q.ranked.some((c) => !c.safe),
        );
        assert.ok(explain(q.ranked, q.ranked[0]));
      } else if (mode === "リーチ")
        assert.ok(q.actions.some((a) => a.kind === "riichi"));
      else {
        assert.ok(
          q.actions.some((a) => a.kind === "pass") &&
            q.actions.some((a) => a.kind === "call"),
        );
        assert.equal(
          callChoices(q.session.me, q.actions).length,
          q.actions.length,
        );
      }
    }
  }
});
test("local midnight and leap years keep prior progress separate", () => {
  assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), day);
  assert.equal(localDay(new Date(2027, 0, 1, 0, 0)), tomorrow);
  assert.ok(validDay("2028-02-29"));
  assert.ok(!validDay("2026-02-29"));
  const db = memory();
  answer(db, day, "daily", 0);
  answer(db, tomorrow, "daily", 0);
  answer(db, day, "daily", 1);
  answer(db, tomorrow, "鳴き", 0);
  assert.deepEqual(dailyHistory(readPractice(db)), [
    [tomorrow, 1],
    [day, 2],
  ]);
  assert.equal(answered(readPractice(db), tomorrow), 1);
});
test("only regular play earns rank points, while practice unlocks independent titles", () => {
  const practice = subjects.map((mode) => ({
    day,
    mode,
    index: 0,
    choice: "回答",
  }));
  const result = achievements(
    [{ mode: "練習", rank: 1, high: 18000 }],
    practice,
  );
  assert.equal(result.points, 0);
  assert.equal(result.games, 0);
  assert.deepEqual(
    result.titles.map((t) => t[2]),
    [false, false, false, false, true],
  );
  const normal = Array.from({ length: 16 }, () => ({
    mode: "通常",
    rank: 1,
    high: 8000,
  }));
  assert.equal(achievements(normal, []).rank, 5);
  assert.equal(achievements(normal.slice(0, 15), []).rank, 4);
  assert.equal(
    achievements(
      [1, 2, 3, 4].map((rank) => ({ mode: "通常", rank })),
      [],
    ).points,
    9,
  );
});
test("monthly mean and counts use device-local boundaries and include sparse months", () => {
  const date = (m, d, h) => new Date(2026, m, d, h).toISOString();
  const rows = [
    { date: date(12, 1, 0), rank: 2 },
    { date: date(11, 31, 23), rank: 4 },
    { date: date(11, 15, 12), rank: 1 },
  ];
  assert.deepEqual(monthly([]), []);
  assert.deepEqual(
    monthly(rows).map((m) => [m.month, m.count, m.mean]),
    [
      ["2026-12", 2, 2.5],
      ["2027-01", 1, 2],
    ],
  );
});
test("restore migrates legacy results, replay cards and partial days without changing the active match", () => {
  const source = seedStore(),
    db = memory();
  db.setItem("yukkuri-mahjong-session-v1", "game");
  const text = exportHistory(source),
    preview = planRestore(db, text);
  assert.equal(preview.duplicates, 0);
  assert.equal(db.state().length, 1);
  restoreHistory(db, text, preview.prior);
  assert.equal(db.getItem("yukkuri-mahjong-session-v1"), "game");
  const store = historyStorage(db);
  assert.deepEqual(archive(store), archive(source));
  assert.equal(answered(readPractice(store), day), 2);
  assert.ok(Session.forPractice(readLessons(store)[0].cards[0]).practice);
  const prior = db.state(),
    repeat = planRestore(db, text);
  assert.equal(repeat.duplicates, 4);
  restoreHistory(db, text, repeat.prior);
  assert.deepEqual(db.state(), prior);
  answer(store, day, "daily", 2);
  assert.equal(JSON.parse(exportHistory(db)).data.practice.length, 3);
  clearLessons(store);
  assert.equal(readLessons(store).length, 0);
  assert.equal(archive(store).length, 1);
});
test("merging overlapping days preserves local picks and adds missing questions", () => {
  const source = memory(),
    db = memory();
  answer(source, day, "daily", 0);
  answer(source, day, "daily", 1);
  const q = problemFor(day, "daily", 0);
  saveAnswer(db, q, q.actions.at(-1));
  const text = exportHistory(source),
    p = planRestore(db, text);
  assert.equal(p.duplicates, 1);
  restoreHistory(db, text, p.prior);
  const r = readPractice(historyStorage(db));
  assert.equal(r.length, 2);
  assert.equal(r[0].choice, q.actions.at(-1).label);
});
test("bad format, altered data, invalid replay state, internal duplicates and missing answers keep existing history intact", () => {
  const db = seedStore(),
    before = db.state(),
    text = exportHistory(db);
  for (const edit of [
    (f) => f.version++,
    (f) => f.data.records[0].score++,
    (f) => f.data.records.push(f.data.records[0]),
    (f) => (f.data.lessons[0].cards[0].game._model.shan._pai = []),
    (f) => f.data.practice.shift(),
    (f) => f.data.practice.push(f.data.practice[0]),
    (f) => (f.data.practice[0].day = "2026-02-30"),
  ]) {
    const f = JSON.parse(text);
    edit(f);
    assert.throws(() =>
      restoreHistory(db, JSON.stringify(f), planRestore(db, text).prior),
    );
    assert.deepEqual(db.state(), before);
  }
  for (const bad of ["{", "null", "[]"])
    assert.throws(() => planRestore(db, bad));
  assert.throws(() =>
    validatePractice([{ day, mode: "daily", index: 1, choice: "牌" }]),
  );
});
test("stale preview or full storage fails before the old history is removed", () => {
  const db = seedStore(),
    text = exportHistory(db),
    old = planRestore(db, text);
  answer(db, tomorrow, "daily", 0);
  const before = db.state();
  assert.throws(() => restoreHistory(db, text, old.prior), /変わり/);
  db.setItem = () => {
    throw Error("quota");
  };
  assert.throws(
    () => restoreHistory(db, text, planRestore(db, text).prior),
    /quota/,
  );
  assert.deepEqual(db.state(), before);
});
test("review limit previews both displaced and skipped games, and repeated restores are stable", () => {
  const db = memory(),
    source = memory();
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: "r" + i,
    date: new Date(2026, 0, 20 - i).toISOString(),
    stats: subjects.map(() => [0, 1]),
    cards: [],
  }));
  db.setItem("yukkuri-tutor-v1", JSON.stringify(rows));
  source.setItem(
    "yukkuri-tutor-v1",
    JSON.stringify([
      { ...rows[0], id: "new", date: new Date(2026, 3, 3).toISOString() },
      { ...rows[0], id: "old", date: new Date(2025, 0, 1).toISOString() },
    ]),
  );
  const file = exportHistory(source),
    plan = planRestore(db, file);
  assert.equal(plan.dropped, 1);
  assert.equal(plan.skipped, 1);
  restoreHistory(db, file, plan.prior);
  const restored = readLessons(historyStorage(db));
  assert.equal(restored.length, 10);
  assert.equal(restored[0].id, "new");
  assert.equal(restored.at(-1).id, "r8");
  assert.equal(planRestore(db, file).dropped, 0);
});

test("reopening the finished match after import cannot evict a newer practice hand", () => {
  const db = memory(),
    source = memory();
  const s = new Session({}, "riichi", { seed: 2 });
  s.step(s.actions().find((a) => a.kind === "riichi"));
  while (!s.finished) s.step(null, { record: false });
  const date = "2026-09-30T00:00:00.000Z";
  archive(db, { ...record(s), date });
  archiveLesson(db, s, date);
  const [one] = readLessons(db);
  const newer = Array.from({ length: 10 }, (_, i) => ({
    ...one,
    id: "m" + i,
    date: new Date(Date.UTC(2026, 9, 11 - i)).toISOString(),
  }));
  source.setItem("yukkuri-tutor-v1", JSON.stringify(newer));
  const text = exportHistory(source);
  restoreHistory(db, text, planRestore(db, text).prior);
  const store = historyStorage(db),
    loaded = Session.load(s.save());
  const rows = archive(store, record(loaded));
  archiveLesson(store, loaded, rows.find((r) => r.id === loaded.matchId).date);
  assert.deepEqual(
    readLessons(store).map((r) => r.id),
    newer.map((r) => r.id),
  );
});

test("merging over 30 historical answers keeps recent items visible and preserves resumption order", () => {
  const db = memory(),
    source = memory();
  const item = (day, index) => ({
    day,
    mode: "牌効率",
    index,
    choice: "東を捨てる",
  });
  const old = Array.from({ length: 35 }, (_, i) => item("2026-12-01", i));
  source.setItem(practiceKey, JSON.stringify(old));
  db.setItem(
    practiceKey,
    JSON.stringify([
      item("2026-12-12", 0),
      { ...item("2026-12-02", 0), answeredAt: "2026-12-13T01:00:00.000Z" },
    ]),
  );
  const text = exportHistory(source);
  restoreHistory(db, text, planRestore(db, text).prior);
  const rows = readPractice(historyStorage(db));
  const original = structuredClone(rows);
  const latest = recentPractice(rows);
  assert.equal(latest.length, 30);
  assert.deepEqual(latest.map((r) => r.day).slice(0, 3), [
    "2026-12-02",
    "2026-12-12",
    "2026-12-01",
  ]);
  assert.equal(latest[2].index, 34);
  assert.deepEqual(rows, original);
  assert.equal(answered(rows, "2026-12-01", "牌効率"), 35);
});
