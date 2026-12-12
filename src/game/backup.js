import { archive, resultsKey } from "./records.js";
import { readLessons, archiveLimit, archiveKey } from "./tutor.js";
import { Session } from "./engine.js";
import { readPractice, practiceKey, answerId } from "./practice.js";

const bundleKey = "yukkuri-history-v1";
const parts = [resultsKey, archiveKey, practiceKey];
const format = "yukkuri-mahjong-history";
export const maxFile = 12 * 1024 * 1024;
// Keep v0.8 keys until the first import. Restores switch all three stores
// together with one atomic setItem. The session never goes through this adapter.
export function historyStorage(storage) {
  function bundle() {
    const text = storage.getItem(bundleKey);
    if (text === null) return null;
    const obj = JSON.parse(text);
    if (!parts.every((k) => typeof obj?.[k] === "string"))
      throw Error("保存履歴を読み込めません。");
    return obj;
  }
  function write(key, value) {
    const obj = bundle();
    if (!obj)
      return value === null
        ? storage.removeItem(key)
        : storage.setItem(key, value);
    obj[key] = value ?? "[]";
    storage.setItem(bundleKey, JSON.stringify(obj));
  }
  return {
    getItem: (key) => bundle()?.[key] ?? storage.getItem(key),
    setItem: write,
    removeItem: (key) => write(key, null),
  };
}
function fromStorage(storage) {
  return {
    records: archive(storage),
    lessons: readLessons(storage),
    practice: readPractice(storage),
  };
}
function partsOf({ records, lessons, practice }) {
  return {
    [resultsKey]: JSON.stringify(records),
    [archiveKey]: JSON.stringify(lessons),
    [practiceKey]: JSON.stringify(practice),
  };
}
function checkData(data) {
  if (![data?.records, data?.lessons, data?.practice].every(Array.isArray))
    throw Error("成績・復習・練習履歴が必要です。");
  const obj = partsOf(data);
  fromStorage({ getItem: (key) => obj[key] });
  for (const rows of [data.records, data.lessons]) {
    const ids = new Set();
    for (const r of rows) {
      if (
        !r.id ||
        r.id.length > 128 ||
        !Number.isFinite(Date.parse(r.date)) ||
        new Date(r.date).toISOString() !== r.date
      )
        throw Error("対局IDまたは日時が不正です。");
      if (ids.has(r.id)) throw Error("ファイル内で対局IDが重複しています。");
      ids.add(r.id);
    }
  }
  for (const r of data.records) {
    if (
      !Number.isSafeInteger(r.score) ||
      [r.wins, r.losses, r.calls, r.riichi].some((n) => n > r.rounds) ||
      (r.highlights !== undefined && !Array.isArray(r.highlights))
    )
      throw Error("対局結果が不正です。");
  }
  for (const row of data.lessons)
    for (const card of row.cards) Session.forPractice(card);
}
// Accidental corruption check, not a signature.
function checksum(data) {
  let n = 2166136261;
  const s = JSON.stringify(data);
  for (let i = 0; i < s.length; i++)
    n = Math.imul(n ^ s.charCodeAt(i), 16777619);
  return (n >>> 0).toString(16);
}
export function exportHistory(storage) {
  const data = fromStorage(historyStorage(storage));
  checkData(data);
  return JSON.stringify({
    format,
    version: 1,
    created: new Date().toISOString(),
    data,
    checksum: checksum(data),
  });
}
function parse(text) {
  if (typeof text !== "string" || text.length > maxFile)
    throw Error("バックアップが大きすぎます。");
  const file = JSON.parse(text);
  if (file?.format !== format || file.version !== 1)
    throw Error("ゆっくり麻雀の履歴バックアップを選んでください。");
  checkData(file.data);
  if (file.checksum !== checksum(file.data))
    throw Error("ファイルが破損または変更されています。");
  return file.data;
}
function merge(a, b, id) {
  const map = new Map(a.map((r) => [id(r), r]));
  for (const r of b) if (!map.has(id(r))) map.set(id(r), r);
  return [...map.values()];
}
export function planRestore(storage, text) {
  const incoming = parse(text),
    before = fromStorage(historyStorage(storage));
  checkData(before);
  const byId = (r) => r.id,
    byDate = (a, b) => a.date.localeCompare(b.date);
  const allLessons = merge(before.lessons, incoming.lessons, byId).sort(
    (a, b) => byDate(b, a),
  );
  const merged = {
    records: merge(before.records, incoming.records, byId).sort(byDate),
    lessons: allLessons.slice(0, archiveLimit),
    practice: merge(before.practice, incoming.practice, answerId),
  };
  const dropped = before.lessons.filter(
    (a) => !merged.lessons.some((b) => a.id === b.id),
  ).length;
  const duplicates =
    incoming.records.length +
    before.records.length -
    merged.records.length +
    incoming.lessons.length +
    before.lessons.length -
    allLessons.length +
    incoming.practice.length +
    before.practice.length -
    merged.practice.length;
  return {
    merged,
    duplicates,
    dropped,
    skipped: allLessons.length - merged.lessons.length - dropped,
    prior: checksum(before),
  };
}
export function restoreHistory(storage, text, prior) {
  const plan = planRestore(storage, text);
  if (prior !== plan.prior)
    throw Error("保存内容が変わりました。ファイルを選び直してください。");
  storage.setItem(bundleKey, JSON.stringify(partsOf(plan.merged)));
  // Legacy copies stop being authoritative immediately after the commit.
  for (const k of parts)
    try {
      storage.removeItem(k);
    } catch {}
  return plan;
}
