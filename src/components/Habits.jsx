import { useMemo, useState } from "react";
import { Target } from "lucide-react";
import { Session } from "../game/engine.js";
import { candidates } from "../game/advice.js";
import { themes, checkCut, reportFor } from "../game/habits.js";
import { readLessons } from "../game/tutor.js";
import { historyStorage } from "../game/backup.js";
import { tileName } from "../game/tiles.js";
import { Problem } from "./Tutor.jsx";
import Tile from "./Tile.jsx";

function lessonData(ids) {
  const lessons = readLessons(historyStorage(localStorage)).filter((row) =>
    ids.has(row.id),
  );
  const examples = themes.map(() => []);
  for (const lesson of lessons) {
    for (const card of lesson.cards) {
      const session = Session.forPractice(card);
      checkCut(session.me, candidates(session.me), card.pick).forEach(
        (check, i) => {
          if (check?.hit) examples[i].push({ card, date: lesson.date });
        },
      );
    }
  }
  return {
    ...reportFor(lessons),
    examples,
    older: lessons.some((r) => !r.habits),
  };
}

function ratio([n, total]) {
  return total
    ? n + " / " + total + "回（" + Math.round((n / total) * 100) + "%）"
    : "機会なし";
}

export default function Habits({ rows, onQuiz, choice, choose }) {
  const data = useMemo(() => {
    try {
      return lessonData(new Set(rows.map((r) => r.id)));
    } catch {
      return null;
    }
  }, [rows]);
  if (!data)
    return <p role="alert">捨て牌の復習データを読み込めませんでした。</p>;
  const { size, half, entries, examples, older } = data;
  const all = entries.filter((e) => e.total || examples[e.i].length);
  const focus =
    all.find((e) => e.i === choice) ??
    all.find((e) => e.count) ??
    all.find((e) => examples[e.i].length) ??
    all[0];
  const heading = (
    <div className="study-line">
      <h3>
        <Target size={19} aria-hidden="true" /> 捨て牌のくせ
      </h3>
      {size > 0 && <small>手動の打牌 · {size}対局</small>}
    </div>
  );
  if (!focus)
    return (
      <section className="daily habits">
        {heading}
        <p>
          牌を自分で選んで、東風戦か半荘戦を最後まで打ちましょう。繰り返した選び方と、次の一手で試せるコツがここに出ます。
        </p>
        <small>
          この絞り込みではまだ集計できる場面がありません。自動打牌や選択肢が1種類の場面は除きます。
        </small>
      </section>
    );
  const { i, count, total, tiles, repeated, matches, recent, before } = focus;
  const theme = themes[i],
    samples = examples[i];
  return (
    <section className="daily habits">
      {heading}
      <div className="habit-card" aria-live="polite">
        <small className="habit-tag">
          {repeated
            ? "繰り返し見られた選び方"
            : count
              ? "振り返り候補"
              : total
                ? "今回の記録"
                : "以前の復習問題"}
        </small>
        <h4>{!count && total ? "見直しなし" : theme.title}</h4>
        {total > 0 && (
          <p className="habit-number">
            <span>
              <b>{count}回</b> / {total}回の機会
            </span>
            {matches > 0 && <small>{matches}対局で確認</small>}
          </p>
        )}
        <p>{theme.when}</p>
        {tiles.length > 0 && (
          <div className="habit-tiles">
            {tiles.slice(0, 3).map(([p, n]) => (
              <span key={p}>
                <Tile small p={p} />
                <span>
                  {tileName(p)}
                  <br />
                  <b>{n}回</b>
                </span>
              </span>
            ))}
          </div>
        )}
        {tiles.length > 0 && (
          <small>
            そのときに切った牌です（多い順に3種類まで）。同じ牌でも手の形で判断は変わります。
          </small>
        )}
        {half > 0 && (
          <div className="habit-period">
            <span>
              前の{half}対局 <b>{ratio(before)}</b>
            </span>
            <span>
              直近{half}対局 <b>{ratio(recent)}</b>
            </span>
          </div>
        )}
      </div>
      <strong>次の対局で意識すること</strong>
      <p>{theme.tip}</p>
      {samples.length > 0 ? (
        <>
          <button
            className="button primary full"
            onClick={() => onQuiz({ samples, index: 0, topic: i })}
          >
            自分の一手を解き直す（{samples.length}問）
          </button>
          <small>
            前の答えは選んだ後に表示します。元の成績は変わりません。
          </small>
        </>
      ) : (
        <small>
          {count
            ? "このテーマの局面は保存されていません。各対局で保存する復習問題は3問までです。"
            : "この条件で見直す打牌はありませんでした。"}
        </small>
      )}
      <div className="habit-menu">
        <strong>テーマを選ぶ</strong>
        {all.map((e) => (
          <button
            type="button"
            key={e.i}
            aria-pressed={i === e.i}
            onClick={(event) => {
              choose(e.i);
              event.currentTarget
                .closest(".habits")
                .scrollIntoView({ block: "start" });
            }}
          >
            <span>{themes[e.i].title}</span>
            <b>{e.total ? e.count + " / " + e.total + "回" : "復習のみ"}</b>
          </button>
        ))}
      </div>
      <small>
        守りや役を優先した選択もあります。回数は間違いの数ではありません。
      </small>
      {older && (
        <small>
          旧版の復習問題も解けます。以前の打牌に新しい集計はありません。
        </small>
      )}
      <details>
        <summary>集計方法と対局中のヒント</summary>
        <p>
          直近10対局分の復習履歴から、成績の絞り込みに合う対局を使います。テーマごとに選べた機会が分母です。1手が複数のテーマに入ることがあります。
        </p>
        <p>
          リーチや3回以上鳴いた相手がいるときは、守りだけを見ます。手の速さは先生の評価が同点なら数えません。前後の比較は同じ対局数で、奇数なら一番古い1戦を除きます。
        </p>
        <p>
          機会が5回以上あり、2対局以上で計3回以上見られた選び方を優先します。対局中は絞り込みに関係なく全復習履歴で同じ条件を使い、「候補を比べる」で似た牌を選んだときにコツを表示します。
        </p>
      </details>
    </section>
  );
}

export function HabitQuiz({ quiz, onChange, onBack }) {
  const { samples, index, topic } = quiz;
  const { card, date } = samples[index];
  const [attempt, retry] = useState(0);
  const session = useMemo(() => Session.forPractice(card), [card, attempt]);
  return (
    <div className="tutor habit-quiz">
      <div className="study-line">
        <button className="text-button" onClick={onBack}>
          ‹ 捨て牌のくせに戻る
        </button>
        <small>
          {new Date(date).toLocaleDateString("ja-JP")} · {index + 1} /{" "}
          {samples.length}問
        </small>
      </div>
      <Problem
        key={index + "-" + attempt}
        session={session}
        card={card}
        focus={topic}
        next={
          index + 1 < samples.length
            ? () => onChange({ ...quiz, index: index + 1 })
            : onBack
        }
        last={index + 1 === samples.length}
        retry={() => retry((n) => n + 1)}
      />
    </div>
  );
}
