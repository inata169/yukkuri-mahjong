import { checkCut, themes, compareCut } from "../game/habits.js";
import { useState, useMemo, useRef, useEffect } from "react";
import { Session } from "../game/engine.js";
import { candidates } from "../game/advice.js";
import { uniqueCuts, kind } from "../game/picks.js";
import { explain, defense } from "../game/teacher.js";
import { WINDS, tileName, handTiles } from "../game/tiles.js";
import {
  readLessons,
  archiveLimit,
  topics,
  combine,
  newTutor,
  actionName,
  continueHand,
} from "../game/tutor.js";
import Tile from "./Tile.jsx";
import { historyStorage } from "../game/backup.js";
import Training from "./Training.jsx";
import Hand from "./Hand.jsx";
import { Melds } from "./Table.jsx";
import Analysis from "./Analysis.jsx";

function PublicTable({ session }) {
  const m = session.me.model,
    l = session.seat;
  return (
    <div className="lesson-table">
      <div className="lesson-line">
        <b>自分は{WINDS[l]}家</b>
        <span>
          残り{m.shan.paishu}枚 ・ 供託{m.lizhibang}本
        </span>
        <span className="lesson-line">
          ドラ表示牌
          {m.shan.baopai.map((p, i) => (
            <Tile key={i} small p={p} />
          ))}
        </span>
      </div>
      <details>
        <summary>捨て牌・鳴き・持ち点を確認</summary>
        {m.he.map((h, i) => (
          <div key={i} className="lesson-river">
            <div className="lesson-line">
              <strong>
                {WINDS[i]}家 {i === l ? "（自分）" : ""}
              </strong>
              {m.defen[m.player_id[i]].toLocaleString()}点
              {m.shoupai[i].lizhi && <b>リーチ</b>}
              <Melds hand={m.shoupai[i]} />
            </div>
            <div className="lesson-line">
              {h._pai.map((p, j) => (
                <Tile
                  key={j}
                  p={p}
                  small
                  className={
                    p.includes("*")
                      ? "riichi-tile"
                      : /[+=-]$/.test(p)
                        ? "called-tile"
                        : ""
                  }
                />
              ))}
              {!h._pai.length && "捨て牌なし"}
            </div>
          </div>
        ))}
      </details>
      {m.shoupai.some((h, i) => i !== l && h.lizhi) && (
        <strong>
          リーチ中　
          {m.shoupai
            .flatMap((h, i) => (i !== l && h.lizhi ? [WINDS[i] + "家"] : []))
            .join("・")}
        </strong>
      )}
    </div>
  );
}
const label = (a) => actionName(a.tile, a.kind === "riichi");
function Breakdown({ session, card, answer, onPlay, focus, next, last }) {
  const ranked = useMemo(() => candidates(session.me), [session]);
  const cut = ranked.find((c) => c.p === answer.tile);
  const actual = card.pick + (card.declared ? "*" : "");
  const options = session
    .actions()
    .filter(
      (a) => ["discard", "riichi"].includes(a.kind) && a.reply.dapai !== actual,
    );
  const lesson =
    focus == null ? null : checkCut(session.me, ranked, card.pick)[focus];
  const suggestion =
    lesson?.other.p ?? ranked.find((c) => kind(c.p) !== kind(card.pick)).p;
  const [other, setOther] = useState(
    lesson && kind(answer.tile) === kind(card.pick)
      ? suggestion
      : answer.reply.dapai !== actual
        ? answer.reply.dapai
        : (options.find((a) => a.tile === card.pick)?.reply.dapai ??
          suggestion),
  );
  const alternative = options.find((a) => a.reply.dapai === other);
  const cuts = uniqueCuts(ranked);
  const orig = ranked.find((c) => c.p === card.pick);
  const detail = (c) =>
    (c.shanten === 0 ? "テンパイ" : c.shanten + "シャンテン") +
    "・受け入れ最大" +
    c.remaining +
    "枚";
  return (
    <>
      <div className="lesson-line">
        {handTiles(session.me.shoupai).map((p, i) => (
          <Tile key={i} p={p} small />
        ))}
        <Melds hand={session.me.shoupai} />
      </div>
      <div className="lesson-answer">
        <div>
          <b>実戦　{actionName(card.pick, card.declared)}</b>
          <p>{detail(orig)}</p>
        </div>
        <div>
          <b>今回　{label(answer)}</b>
          <p>{detail(cut)}</p>
        </div>
      </div>
      {lesson && (
        <div className="daily">
          <strong>{themes[focus].title}</strong>
          <p>{compareCut(focus, orig, lesson.other)}</p>
          <p>{feedback(focus, cut, lesson.other)}</p>
          <button className="button primary full" onClick={next}>
            {last ? "練習を終えて成績に戻る" : "次の一手を解く"}
          </button>
        </div>
      )}
      <div className="coach" role="status">
        <strong>先生の解説</strong>
        <p>{explain(ranked, cut)}</p>
        {cut.score === ranked[0].score && <p>今回の牌も最高評価の候補です。</p>}
        {cut.improvements.some((x) => x.count > 0) && (
          <p>
            今回の{cut.shanten === 0 ? "待ち牌" : "有効牌"}　
            {cut.improvements
              .filter((x) => x.count > 0)
              .map((x) => tileName(x.tile) + "（" + x.count + "枚）")
              .join("・")}
            。枚数は見えていない牌の上限です。
          </p>
        )}
        {session
          .actions()
          .some((a) => a.kind === "riichi" && a.tile === answer.tile) && (
          <p>
            リーチすると1,000点を供託し、その後は原則ツモ切りです。ダマなら手を変えられますが、ロンには役が必要です。
          </p>
        )}
        {defense(session.me, answer.tile).map((x) => (
          <p key={x}>{x}</p>
        ))}
        <p>
          評価は打牌の目安です。リーチの有無や収支の差は下の解析で比べられます。
        </p>
      </div>
      {answer.reply.dapai === actual && (
        <p>実戦と同じ一手です。比較用に別案を選びました。変更もできます。</p>
      )}
      <label className="other-choice">
        実戦と比べる別案
        <select value={other} onChange={(e) => setOther(e.target.value)}>
          {options.map((a) => (
            <option value={a.reply.dapai} key={a.reply.dapai}>
              {label(a)}
            </option>
          ))}
        </select>
      </label>
      <Analysis
        key={other}
        player={session.me}
        options={cuts}
        cuts={cuts}
        review={[actual, other]}
      />
      <div className="filters">
        <button className="button primary" onClick={() => onPlay(alternative)}>
          別案で打ち直す
        </button>
        <button
          className="button"
          onClick={() =>
            onPlay(session.actions().find((a) => a.reply.dapai === actual))
          }
        >
          実戦の手で続ける
        </button>
      </div>
      <small>
        打ち直しでは、当時の山・相手の手牌を使います。その後の展開は選択によって変わります。
      </small>
    </>
  );
}
function feedback(i, cut, other) {
  if (i === 0)
    return cut.safe
      ? "今回はリーチした全員に通る牌を選べました。"
      : "今回は通ると確認できない牌です。守る選択肢も比べてみましょう。";
  if (i === 4)
    return kind(cut.p) === kind(other.p)
      ? "普通の5を切って赤ドラを残せました。"
      : "同じ種類の普通の5を切る方法も試しましょう。";
  if (cut.shanten > other.shanten)
    return "今回は先生の候補よりテンパイまでの段階が多い形です。";
  if (
    i === 3 &&
    cut.shanten === other.shanten &&
    cut.remaining < other.remaining
  )
    return (
      "今回の受け入れは最大" +
      cut.remaining +
      "枚。先生の候補とあと" +
      (other.remaining - cut.remaining) +
      "枚の差です。"
    );
  return i === 3
    ? "手を進める牌を十分に残せました。"
    : i === 1
      ? "今回はテンパイにできました。"
      : "今回はテンパイまでの段階を抑えられました。";
}
export function Problem({ card, session, retry, focus, next, last }) {
  const [selected, setSelected] = useState(null),
    [answer, setAnswer] = useState(null),
    [playing, setPlaying] = useState(false),
    [result, setResult] = useState(null),
    [error, setError] = useState("");
  const heading = useRef(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    heading.current?.closest("dialog")?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [turn, answer]);
  function play(a, auto = false) {
    try {
      const end = continueHand(session, a, auto);
      if (end) setResult(end);
      setPlaying(true);
      setSelected(null);
      setTurn((n) => n + 1);
    } catch {
      setError("この局面から続けられませんでした。再挑戦してください。");
    }
  }
  const actions = session.actions();
  return (
    <>
      <h3 ref={heading} tabIndex={-1}>
        {card.round} ・ {playing ? "打ち直し" : card.turn + "巡目"}
      </h3>
      {error ? (
        <p role="alert">{error}</p>
      ) : result ? (
        <div className="coach" role="status">
          {result.results.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
          <b>
            打ち直し開始からの収支　{result.net > 0 ? "+" : ""}
            {result.net.toLocaleString()}点
          </b>
          <p>この山での一例です。元の成績には入りません。</p>
        </div>
      ) : (
        <>
          {focus != null && !playing && !answer && (
            <div className="daily">
              <strong>今回の目標</strong>
              {themes[focus].question}
            </div>
          )}
          <PublicTable session={session} />
          {answer && !playing ? (
            <Breakdown
              session={session}
              card={card}
              answer={answer}
              onPlay={play}
              focus={focus}
              next={next}
              last={last}
            />
          ) : (
            <>
              {!playing && <h3>何を切りますか？</h3>}
              <Hand
                session={session}
                actions={
                  playing
                    ? actions
                    : actions.filter((a) =>
                        ["discard", "riichi"].includes(a.kind),
                      )
                }
                selected={selected}
                setSelected={setSelected}
                manual
                onAction={(a) => {
                  if (playing) play(a);
                  else setAnswer(a);
                }}
                status={session.status()}
              />
              {playing && (
                <button className="button" onClick={() => play(null, true)}>
                  局末まで自動で進める
                </button>
              )}
            </>
          )}
        </>
      )}
      {(answer || error) && (
        <button className="button" onClick={retry}>
          もう一度挑戦
        </button>
      )}
    </>
  );
}
function history() {
  try {
    return readLessons(historyStorage(localStorage));
  } catch {
    return null;
  }
}
export default function Tutor({ current, onClear }) {
  const [rows, setRows] = useState(history),
    [problem, setProblem] = useState(null),
    [confirm, setConfirm] = useState(false),
    [message, setMessage] = useState("");
  const [training, setTraining] = useState(!current);
  const stats = (rows ?? []).reduce(combine, newTutor().past).stats;
  function open(card) {
    try {
      const session = Session.forPractice(card);
      setProblem({ session, card, id: (problem?.id ?? 0) + 1 });
      setMessage("");
      setConfirm(false);
    } catch {
      setMessage("この問題を復元できません。別の問題を選んでください。");
      setProblem(null);
    }
  }
  function clear() {
    try {
      onClear();
      setRows([]);
      setMessage("復習データを削除しました。");
    } catch {
      setMessage("削除できませんでした。ブラウザの保存設定をご確認ください。");
    }
    setConfirm(false);
  }
  return (
    <div className="tutor">
      {!problem && (
        <div className="study-tabs">
          {["毎日の練習", "対局の復習"].map((title, i) => (
            <button
              key={title}
              className="button"
              aria-pressed={training === (i === 0)}
              onClick={() => {
                setTraining(i === 0);
                setConfirm(false);
              }}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {training ? (
        <Training PublicTable={PublicTable} stats={stats} />
      ) : problem ? (
        <>
          <button className="text-button" onClick={() => setProblem(null)}>
            ‹ 問題一覧に戻る
          </button>
          <Problem
            key={problem.id}
            {...problem}
            retry={() => open(problem.card)}
          />
        </>
      ) : (
        <>
          <p>
            手動で打った対局から各3問まで出題します。打ち直しても元の対局や成績は変わりません。
          </p>
          {message && <p role="status">{message}</p>}
          {rows === null ? (
            <p role="alert">復習データを読み込めません。</p>
          ) : rows.length ? (
            <>
              {rows.map((row, i) => (
                <details
                  className="lesson-match"
                  key={row.id}
                  open={i === 0 || row.id === current}
                >
                  <summary>
                    {row.id === current
                      ? "今回の対局"
                      : new Date(row.date).toLocaleString("ja-JP")}{" "}
                    ・ {row.cards.length}問
                  </summary>
                  {row.cards.map((card, j) => (
                    <article key={j}>
                      <div>
                        <strong>
                          {card.round} ・ {card.turn}巡目
                        </strong>
                        <p>{card.reason}</p>
                      </div>
                      <button
                        className="button primary"
                        onClick={() => open(card)}
                      >
                        何切る？
                      </button>
                    </article>
                  ))}
                  {!row.cards.length && (
                    <p>
                      選べる打牌はありませんでした。傾向のみ記録しています。
                    </p>
                  )}
                </details>
              ))}
              <h3>判断の傾向 ・ 直近{rows.length}対局</h3>
              <p>
                見直す目安に当てはまった回数と、判断の機会を示します。誤答数ではありません。
              </p>
              {topics.map(([name, note], i) => (
                <div className="lesson-stat" key={name}>
                  <b>{name}</b>
                  <strong>
                    {stats[i][1] ? stats[i].join(" / ") + "回" : "機会なし"}
                  </strong>
                  <small>{note}</small>
                </div>
              ))}
            </>
          ) : (
            <p className="coach">
              まだ問題がありません。手動で牌を切り、東風戦または半荘戦を最後まで進めてください。v0.8.0から記録します。
            </p>
          )}
          <p className="muted">
            このブラウザに直近{archiveLimit}対局・最大{archiveLimit * 3}
            問を保存します。打ち直し用に山と全員の手牌も含みます。削除すると問題と傾向が消えます。対局成績と進行中の対局は残ります。
          </p>
          {rows?.length === 0 ? null : confirm ? (
            <div className="filters">
              <button className="button" onClick={() => setConfirm(false)}>
                キャンセル
              </button>
              <button className="button" onClick={clear}>
                すべて削除する
              </button>
            </div>
          ) : (
            <button className="text-button" onClick={() => setConfirm(true)}>
              復習データを削除
            </button>
          )}
        </>
      )}
    </div>
  );
}
