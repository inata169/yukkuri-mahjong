import Habits, { HabitQuiz } from "./Habits.jsx";
import DealInHelp from "./DealInHelp.jsx";
import { useState, useMemo } from "react";
import { Awards, MonthGraph, Backup } from "./Progress.jsx";
import { historyStorage } from "../game/backup.js";
import { readPractice } from "../game/practice.js";
import { archive, summary } from "../game/records.js";
function download(rows, format) {
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const csv = [
    "\uFEFF" + keys.join(","),
    ...rows.map((r) =>
      keys
        .map(
          (k) =>
            '"' +
            String(r[k] ?? "")
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    ),
  ].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([format === "csv" ? csv : JSON.stringify(rows, null, 2)], {
      type: format === "csv" ? "text/csv" : "application/json",
    }),
  );
  link.download = "mahjong-results." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export default function Records({ initialHabits = false }) {
  const [showHabits, setShowHabits] = useState(initialHabits);
  const [mode, setMode] = useState("全対局"),
    [level, setLevel] = useState("全レベル");
  const [refreshId, refresh] = useState(0);
  const [quiz, setQuiz] = useState(null),
    [choice, choose] = useState(null);
  const result = useMemo(() => {
    try {
      const storage = historyStorage(localStorage);
      const records = archive(storage);
      const rows = records.filter(
        (r) =>
          (mode === "全対局" || r.mode === mode) &&
          (level === "全レベル" || String(r.level) === level),
      );
      return { rows, records, practice: readPractice(storage) };
    } catch {
      return null;
    }
  }, [mode, level, refreshId]);
  if (quiz)
    return (
      <HabitQuiz quiz={quiz} onChange={setQuiz} onBack={() => setQuiz(null)} />
    );
  if (!result) return <p>この端末の成績を読み込めません。</p>;
  const { rows, records, practice } = result;
  const all = summary(rows),
    recent = summary(rows.slice(-20)),
    last = rows.slice(-20);
  return (
    <div className="records">
      <div className="study-tabs">
        <button
          className="button"
          aria-pressed={showHabits}
          onClick={() => setShowHabits(true)}
        >
          捨て牌のくせ
        </button>
        <button
          className="button"
          aria-pressed={!showHabits}
          onClick={() => setShowHabits(false)}
        >
          成績・段位
        </button>
      </div>
      {!showHabits && (
        <>
          <DealInHelp />
          <Awards records={records} practice={practice} />
        </>
      )}
      <Backup
        onChange={() => {
          choose(null);
          refresh((n) => n + 1);
        }}
      />
      <div className="filters">
        {[
          ["対局区分", mode, setMode, ["全対局", "通常", "練習"]],
          ["CPUレベル", level, setLevel, ["全レベル", 1, 2, 3, 4, 5, "混合"]],
        ].map(([label, val, set, list]) => (
          <select
            key={label}
            aria-label={label}
            value={val}
            onChange={(e) => {
              choose(null);
              set(e.target.value);
            }}
          >
            {list.map((v) => (
              <option key={v} value={v}>
                {typeof v === "number" ? "レベル " + v : v}
              </option>
            ))}
          </select>
        ))}
      </div>
      {showHabits ? (
        <Habits
          key={refreshId}
          rows={rows}
          choice={choice}
          choose={choose}
          onQuiz={(q) => {
            choose(q.topic);
            setQuiz(q);
          }}
        />
      ) : rows.length ? (
        <>
          <MonthGraph rows={rows} mode={mode} level={level} />
          <h3>順位の推移 · 直近{last.length}対局</h3>
          <div className="trend">
            {last.map((r) => (
              <span
                key={r.id}
                title={
                  new Date(r.date).toLocaleDateString() + " " + r.score + "点"
                }
                style={{ height: (5 - r.rank) * 25 + "%" }}
              >
                {r.rank}
              </span>
            ))}
          </div>
          <small>左から古い順。高い棒ほど上位です。</small>
          <h3>対局別の和了率と放銃率</h3>
          <div className="trend rates">
            {last.map((r, i) => (
              <div
                className="pair"
                key={r.id}
                title={
                  i +
                  1 +
                  "戦目 " +
                  r.rounds +
                  "局・和了" +
                  r.wins +
                  "局・放銃" +
                  r.losses +
                  "局"
                }
              >
                {[r.wins, r.losses].map((n, j) => (
                  <i key={j} style={{ height: (100 * n) / r.rounds + "%" }} />
                ))}
              </div>
            ))}
          </div>
          <small>
            左はあがった局の割合（和了率・緑）、右はロンされた局の割合（放銃率・橙）。上端は100%です。
          </small>
          <details>
            <summary>直近の対局別成績と振り返り</summary>
            {last
              .slice()
              .reverse()
              .map((r, i) => {
                const stats = summary([r]);
                return (
                  <details key={r.id} className="coach">
                    <summary>
                      {last.length - i}戦目 ・ {r.rank}位 ・{" "}
                      {r.score.toLocaleString()}点（{r.mode}）
                    </summary>
                    <p>
                      {new Date(r.date).toLocaleString("ja-JP")} ・ レベル
                      {r.level}
                    </p>
                    <p>
                      リーチ {stats.リーチ率} ／ 副露 {stats.副露率} ／ ヒント{" "}
                      {stats.ヒント使用率}
                    </p>
                    <p>
                      最高和了点 {stats.最高和了点} ・ {stats.役別回数}
                    </p>
                    {r.highlights?.map((x, j) => (
                      <p key={j}>{x}</p>
                    ))}
                  </details>
                );
              })}
          </details>
          <table>
            <thead>
              <tr>
                <th>指標</th>
                <th>全{rows.length}戦</th>
                <th>直近{last.length}戦</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(all).map((k) => (
                <tr key={k}>
                  <th>{k}</th>
                  <td>{all[k]}</td>
                  <td>{recent[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="filters">
            {["csv", "json"].map((f) => (
              <button
                className="button"
                key={f}
                onClick={() => download(rows, f)}
              >
                {f.toUpperCase()}で保存
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="coach">
          まだ該当する成績がありません。東風戦または半荘戦を最後まで進めると、ここに記録されます。
        </div>
      )}
      <p className="muted">
        練習配牌・ヒント・公開・巻き戻し・自動操作を使うと練習扱いです。各率は局数、ヒント使用率は手動の打牌回数が分母です。成績はこのブラウザに保存します。
      </p>
    </div>
  );
}
