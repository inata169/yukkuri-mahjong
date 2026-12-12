import { useState, useRef } from "react";
import {
  exportHistory,
  planRestore,
  restoreHistory,
  maxFile,
} from "../game/backup.js";
import { localDay, monthly, achievements, ranks } from "../game/practice.js";

export function Awards({ records, practice }) {
  const { rank, points, completed, games, titles } = achievements(
    records,
    practice,
  );
  const next = ranks[rank + 1];
  return (
    <section className="daily">
      <div className="study-line">
        <h3>段位　{ranks[rank][0]}</h3>
        <strong>{points} pt</strong>
      </div>
      <p>
        通常対局 {games}戦 ・ 毎日の5問 {completed}日分完了
      </p>
      {next && (
        <>
          <progress
            aria-label="次の段位まで"
            value={points - ranks[rank][1]}
            max={next[1] - ranks[rank][1]}
          />
          <small>
            {next[0]}まであと{next[1] - points} pt
          </small>
        </>
      )}
      <details>
        <summary>段位と称号の獲得条件</summary>
        <p>
          通常対局の全レベルが対象です。1位から順に5・3・1・0
          ptを加算します。練習対局と問題の回答は段位に含みません。
        </p>
        <p>{ranks.map(([name, n]) => name + " " + n + " pt").join(" ／ ")}</p>
        {titles.map(([title, note, earned]) => (
          <div key={title} className="award">
            <b>
              {earned ? "獲得" : "未獲得"} ・ {title}
            </b>
            <small>{note}</small>
          </div>
        ))}
      </details>
      <small>
        獲得称号　
        {titles
          .filter((t) => t[2])
          .map((t) => t[0])
          .join("・") || "まだありません"}
      </small>
    </section>
  );
}
export function MonthGraph({ rows, mode, level }) {
  const data = monthly(rows).reverse();
  return (
    <section className="month-graph">
      <h3>月別の平均順位</h3>
      <p>
        {mode} ・{" "}
        {level === "混合"
          ? "レベル混合"
          : level === "全レベル"
            ? level
            : "レベル" + level}{" "}
        ・ 計{rows.length}対局
      </p>
      <small>
        端末の現地時刻で集計。対局のある月を新しい順に表示します。棒が長いほど1位に近づきます。
      </small>
      <div className="months">
        {data.map(({ month, count, mean }) => (
          <div key={month}>
            <span>
              {month}
              <small>{count}対局</small>
            </span>
            <div className="month-track">
              <i style={{ width: (5 - mean) * 25 + "%" }} />
            </div>
            <b>{mean.toFixed(2)}位</b>
          </div>
        ))}
      </div>
    </section>
  );
}
export function Backup({ onChange }) {
  const input = useRef(null),
    [pending, setPending] = useState(null),
    [message, setMessage] = useState(""),
    [reading, setReading] = useState(false);
  function download() {
    try {
      const link = document.createElement("a");
      link.download = "yukkuri-history-" + localDay() + ".json";
      link.href = URL.createObjectURL(
        new Blob([exportHistory(localStorage)], { type: "application/json" }),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      setMessage("全履歴のバックアップを作成しました。");
    } catch {
      setMessage("バックアップを作成できません。保存内容を確認してください。");
    }
  }
  async function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPending(null);
    setMessage("");
    setReading(true);
    try {
      if (file.size > maxFile) throw Error();
      const text = await file.text();
      const { merged, prior, duplicates, dropped, skipped } = planRestore(
        localStorage,
        text,
      );
      setPending({
        text,
        prior,
        duplicates,
        dropped,
        skipped,
        records: merged.records.length,
        lessons: merged.lessons.length,
        practice: merged.practice.length,
      });
    } catch {
      setMessage(
        "読み込めません。全履歴のJSON形式、破損、重複、容量（12 MiBまで）を確認してください。保存内容は変わっていません。",
      );
    } finally {
      setReading(false);
    }
  }
  function restore() {
    try {
      restoreHistory(localStorage, pending.text, pending.prior);
      onChange();
      setMessage("復元しました。進行中の対局はそのままです。");
    } catch {
      setMessage(
        "復元できません。空き容量や履歴の変更を確認し、選び直してください。保存内容は変わっていません。",
      );
    }
    setPending(null);
  }
  return (
    <details className="lesson-match backup">
      <summary>バックアップと復元</summary>
      <p>
        絞り込みに関係なく全成績、毎日の回答、分野別練習、家庭教師の復習履歴を保存します。復習用の山と全員の手牌も含みます。
      </p>
      <small>
        進行中の対局は「対局を書き出す」で別に保存します。成績表のCSV・JSONは集計用です。
      </small>
      <div className="filters">
        <button className="button" onClick={download}>
          全履歴を保存
        </button>
        <button
          className="button"
          disabled={reading}
          onClick={() => input.current.click()}
        >
          復元ファイルを選ぶ
        </button>
        <input
          hidden
          type="file"
          ref={input}
          aria-label="全履歴のJSON"
          accept=".json,application/json"
          onChange={choose}
        />
      </div>
      {pending && (
        <div className="coach">
          <b>復元後の合計</b>
          <p>
            成績 {pending.records}対局 ・ 復習 {pending.lessons}対局 ・ 練習{" "}
            {pending.practice}問
          </p>
          <p>重複 {pending.duplicates}件はこの端末の記録を優先します。</p>
          <p>
            復習は新しい10対局までです。既存の{pending.dropped}
            対局が外れ、ファイルの{pending.skipped}対局は追加されません。
          </p>
          <div className="filters">
            <button className="button" onClick={() => setPending(null)}>
              キャンセル
            </button>
            <button className="button primary" onClick={restore}>
              統合して復元
            </button>
          </div>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
