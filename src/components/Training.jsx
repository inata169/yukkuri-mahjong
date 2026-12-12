import { useEffect, useRef, useState } from "react";
import { historyStorage } from "../game/backup.js";
import {
  subjects,
  localDay,
  dailyHistory,
  readPractice,
  answered,
  problemFor,
  saveAnswer,
} from "../game/practice.js";
import { explain, defense, callChoices } from "../game/teacher.js";
import { tileName, handTiles } from "../game/tiles.js";
import Hand from "./Hand.jsx";
import { Melds } from "./Table.jsx";
import Tile from "./Tile.jsx";

function useToday() {
  const [day, setDay] = useState(localDay);
  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      const now = new Date();
      setDay(localDay(now));
      timer = setTimeout(
        update,
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) -
          now +
          50,
      );
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return day;
}
function Feedback({ problem, action }) {
  const { session, actions, ranked, topic } = problem;
  const cut = ranked.find((c) => c.p === action.tile);
  const canDeclare = actions.some(
    (a) => a.kind === "riichi" && a.tile === action.tile,
  );
  return (
    <div className="coach" role="status">
      <strong>今回の選択　{action.label}</strong>
      {topic === "鳴き" ? (
        callChoices(session.me, actions).map((x) => <p key={x}>{x}</p>)
      ) : (
        <>
          <p>{explain(ranked, cut)}</p>
          <p>
            {cut.shanten ? cut.shanten + "シャンテン" : "テンパイ"} ・
            受け入れ最大{cut.remaining}枚
          </p>
          {!!cut.remaining && (
            <p>
              有効牌　
              {cut.improvements
                .filter((t) => t.count > 0)
                .map((t) => tileName(t.tile) + "×" + t.count)
                .join("、")}
            </p>
          )}
          {defense(session.me, action.tile).map((x) => (
            <p key={x}>{x}</p>
          ))}
          {topic === "守備" && (
            <p>
              リーチ者全員に通る牌　
              {[
                ...new Set(
                  ranked.filter((c) => c.safe).map((c) => tileName(c.p)),
                ),
              ].join("・")}
            </p>
          )}
          {topic === "リーチ" && (
            <p>
              {canDeclare
                ? "リーチには1,000点が必要で、宣言後は原則ツモ切りです。ダマなら手を変えられますが、ロンには役が必要です。"
                : "リーチできる打牌もあります。待ちと打点を比べてみましょう。"}
            </p>
          )}
        </>
      )}
      <small>見えている牌からの目安です。正誤の採点はしません。</small>
    </div>
  );
}
function load() {
  try {
    return readPractice(historyStorage(localStorage));
  } catch {
    return null;
  }
}
export default function Training({ PublicTable, stats }) {
  const [rows, setRows] = useState(load),
    [problem, setProblem] = useState(null),
    [selected, setSelected] = useState(null),
    [answer, setAnswer] = useState(null),
    [error, setError] = useState("");
  const today = useToday(),
    heading = useRef(null);
  useEffect(() => {
    if (problem) heading.current?.closest("dialog")?.scrollTo(0, 0);
  }, [problem, answer]);
  if (!rows)
    return (
      <p role="alert">
        練習履歴を読み込めません。このブラウザの保存設定をご確認ください。
      </p>
    );
  const days = dailyHistory(rows),
    done = answered(rows, today);
  function open(day, mode, index) {
    try {
      const latest = readPractice(historyStorage(localStorage));
      setRows(latest);
      const i = index ?? answered(latest, day, mode);
      setProblem(mode === "daily" && i >= 5 ? null : problemFor(day, mode, i));
      setAnswer(null);
      setSelected(null);
      setError("");
    } catch {
      setError("問題を開けませんでした。練習画面を開き直してください。");
    }
  }
  function respond(action) {
    try {
      setRows(saveAnswer(historyStorage(localStorage), problem, action));
      setAnswer(action);
      setError("");
    } catch {
      setError(
        "回答を保存できませんでした。空き容量や保存設定を確認し、もう一度お試しください。",
      );
    }
  }
  const warning = error && <p role="alert">{error}</p>;
  if (problem) {
    const { day, mode, index, topic, session, actions } = problem;
    const daily = mode === "daily",
      last = daily && index === 4;
    return (
      <>
        <div className="study-line" ref={heading}>
          <strong>
            {daily ? day + " ・ 第" + (index + 1) + "問" : topic + "の練習"}
          </strong>
          <button
            className="text-button"
            onClick={() => {
              setProblem(null);
              setError("");
            }}
          >
            一覧に戻る
          </button>
        </div>
        {daily && (
          <progress aria-label="回答済み" value={answered(rows, day)} max={5} />
        )}
        {warning}
        <PublicTable session={session} />
        {answer ? (
          <>
            <div className="lesson-line">
              {handTiles(session.me.shoupai).map((p, i) => (
                <Tile p={p} key={i} small />
              ))}
            </div>
            <Melds hand={session.me.shoupai} />
            <Feedback problem={problem} action={answer} />
            {last && <b>5問完了しました。お疲れさまでした！</b>}
            <div className="filters">
              <button
                className="button primary"
                onClick={() =>
                  last ? setProblem(null) : open(daily ? day : localDay(), mode)
                }
              >
                {last ? "練習を終える" : "次の問題"}
              </button>
              <button className="button" onClick={() => open(day, mode, index)}>
                もう一度挑戦
              </button>
            </div>
          </>
        ) : (
          <>
            <strong>
              {topic === "鳴き"
                ? session.status() + "。鳴きますか？"
                : topic === "リーチ"
                  ? "何を切りますか？ リーチするかも考えましょう。"
                  : topic === "守備"
                    ? "リーチにどう対応しますか？"
                    : "何を切りますか？"}
            </strong>
            <Hand
              session={session}
              actions={actions}
              selected={selected}
              setSelected={setSelected}
              manual
              onAction={respond}
              status={session.status()}
            />
          </>
        )}
      </>
    );
  }
  return (
    <>
      <section className="daily">
        <div className="study-line">
          <h3>今日の何切る</h3>
          <strong>{done} / 5 問</strong>
        </div>
        <small>{today} ・ 端末の日付で更新</small>
        <progress aria-label="今日の進み具合" max={5} value={done} />
        {done === 5 ? (
          <p>今日の5問は完了です。次は分野を選んで練習できます。</p>
        ) : (
          <button
            className="button primary full"
            onClick={() => open(localDay(), "daily")}
          >
            {done ? "第" + (done + 1) + "問から再開" : "今日の5問を始める"}
          </button>
        )}
        <small>回答ごとに保存します。元の対局や段位は変わりません。</small>
      </section>
      {warning}
      {days.some(([day, n]) => day !== today && n < 5) && (
        <details className="lesson-match">
          <summary>中断した日の続き</summary>
          {days
            .filter(([day, n]) => day !== today && n < 5)
            .map(([day, n]) => (
              <button
                className="button full"
                key={day}
                onClick={() => open(day, "daily")}
              >
                {day} ・ 第{n + 1}問から再開
              </button>
            ))}
        </details>
      )}
      <h3>分野を選んで練習</h3>
      <div className="study-topics">
        {subjects.map((topic, i) => (
          <button
            className="button"
            key={topic}
            onClick={() => open(localDay(), topic)}
          >
            <strong>{topic}</strong>
            <small>練習 {rows.filter((r) => r.mode === topic).length}問</small>
            {stats[i][1] > 0 && <small>見直し {stats[i].join(" / ")}回</small>}
          </button>
        ))}
      </div>
      <small>
        「見直し」は対局の復習で確認できる判断の傾向です。練習回数には初回の回答だけを数えます。
      </small>
      <details className="lesson-match">
        <summary>
          練習履歴 ・ 5問完了 {days.filter(([, n]) => n === 5).length}日
        </summary>
        {rows.length ? (
          rows
            .slice(-30)
            .reverse()
            .map((r) => (
              <p key={r.day + r.mode + r.index}>
                {r.day} ・{" "}
                {r.mode === "daily" ? "第" + (r.index + 1) + "問" : r.mode}　
                {r.choice}
              </p>
            ))
        ) : (
          <p>まだ回答がありません。</p>
        )}
        <small>
          直近30件を表示します。全履歴のバックアップは「成績」から作成できます。
        </small>
      </details>
    </>
  );
}
