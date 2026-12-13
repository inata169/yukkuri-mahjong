import {
  SelectedGuard,
  SeatLesson,
  SujiExample,
  WallLesson,
} from "./GuardLesson.jsx";
import DealInHelp from "./DealInHelp.jsx";
import { useState, useEffect, useRef } from "react";
import { Shield, ChevronDown } from "lucide-react";
import SimulationWorker from "../game/simulation.worker.js?worker&inline";
import { position } from "../game/simulation.js";
import { defenseGuide, shapeClue, sequenceRoutes } from "../game/defense.js";
import { WINDS, tileName } from "../game/tiles.js";
import Tile from "./Tile.jsx";

const rate = (n) => (100 * n).toFixed(1) + "%";
const points = (n) => Math.round(n).toLocaleString("ja-JP") + "点";
const range = (r) => r.interval.map(rate).join("〜");

function TileRisk({ player, cut, guide, row, done }) {
  const certain = cut.safe.length === 3;
  const level = certain
    ? "safe"
    : cut.risk === 0 && guide.alerts.length
      ? "partial"
      : cut.risk > 0 &&
          cut.risk === Math.max(...guide.rows.map((c) => c.risk)) &&
          guide.rows.some((c) => c.risk < cut.risk)
        ? "care"
        : "unknown";
  const reason =
    !certain &&
    !sequenceRoutes(cut.p, guide.seen).some((r) => r.walls.length) &&
    shapeClue(cut.p, guide.seen);
  const label = certain
    ? "全員に通る"
    : cut.safe.length
      ? cut.safe.length + "人に通る"
      : level === "care"
        ? "特に注意"
        : "要注意";
  return (
    <details className={"risk-row risk-" + level}>
      <summary>
        <span className="risk-tile">
          <span aria-hidden="true">
            <Tile p={cut.p} small />
          </span>
          {tileName(cut.p)}
        </span>
        <span className="risk-tag">{label}</span>
        <b>{certain ? "0%" : !row ? "—" : row.hits ? rate(row.rate) : "0回"}</b>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="risk-info">
        <strong>{tileName(cut.p)}を今捨てたら</strong>
        {certain ? (
          <p>3人全員に通ることが、捨て牌から分かります。</p>
        ) : (
          row && (
            <p>
              {done}回のうち{row.hits}回ロンされました。
              {!row.hits && "試算で0回でも、安全とは限りません。"}
              <br />
              95%信頼区間の目安　{range(row)}
            </p>
          )
        )}
        {reason && <p>{reason}</p>}
        {!certain && <WallLesson player={player} p={cut.p} seen={guide.seen} />}
        {guide.seats.map((i) => {
          const seat = row?.seats[i],
            safe = cut.safe.includes(i);
          return (
            <div className="risk-person" key={i}>
              <strong>
                {WINDS[i]}家 {player.model.shoupai[i].lizhi ? "· リーチ" : ""}
              </strong>
              <b>
                {safe
                  ? "通る"
                  : seat
                    ? seat.hits
                      ? rate(seat.rate)
                      : "0回"
                    : "未確認"}
              </b>
              <SeatLesson
                player={player}
                seat={i}
                p={cut.p}
                seen={guide.seen}
              />
              {!safe && seat && <small>95%区間　{range(seat)}</small>}
            </div>
          );
        })}
        {row && (
          <>
            <dl className="risk-cost">
              <dt>2人同時にロン（ダブロン）</dt>
              <dd>{rate(row.double.rate)}</dd>
              <dt>ロンされたときの平均失点</dt>
              <dd>{row.hits ? points(row.meanLoss) : "該当なし"}</dd>
              <dt>この1枚の期待失点</dt>
              <dd>{points(row.expectedLoss)}</dd>
            </dl>
            <small>
              期待失点は、ロンされなかった回を0点として平均した支払いです。ダブロンは
              {row.double.hits}
              回。1回の放銃として2人分の支払いを合計します。3人同時のロンは流局です（
              {row.triple}回）。
            </small>
          </>
        )}
      </div>
    </details>
  );
}

export default function Defense({ player, cuts, selected }) {
  const guide = defenseGuide(player, cuts);
  const [data, setData] = useState(null),
    [running, setRunning] = useState(false),
    [error, setError] = useState("");
  const worker = useRef(null),
    list = useRef(null);
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
  }
  function run() {
    list.current.open = true;
    setError("");
    setData(null);
    setRunning(true);
    try {
      const w = (worker.current = new SimulationWorker());
      w.onmessage = ({ data: update }) => {
        if (worker.current !== w) return;
        if (update.error) {
          setError(update.error);
          stop();
          return;
        }
        setData(update);
        if (update.done === update.count) stop();
      };
      w.onerror = () => {
        if (worker.current === w) {
          setError("試算が止まりました。もう一度お試しください。");
          stop();
        }
      };
      w.postMessage({
        config: {
          mode: "ron",
          pos: position(player),
          cuts: cuts.map((c) => c.p),
          count: 1000,
          seed: 42,
        },
      });
    } catch {
      setError("この環境では試算を開始できません。");
      stop();
    }
  }
  const { ready, points: score, rank, tied, left, guarded, alerts } = guide;
  const [open, setOpen] = useState(alerts.length > 0);
  return (
    <section className="defense" aria-label="守備の家庭教師">
      <button
        type="button"
        className="defense-title"
        aria-expanded={open}
        onClick={() => {
          if (open && running) stop();
          setOpen(!open);
        }}
      >
        <Shield aria-hidden="true" size={21} />
        <span>
          守備の家庭教師<small>今、どの牌ならロンされにくい？</small>
        </span>
        <ChevronDown size={20} aria-hidden="true" />
      </button>
      {open && (
        <div className="defense-body">
          <div className="risk-context">
            <b>{ready.length ? ready.length + "人リーチ" : "リーチなし"}</b>{" "}
            残り{left}枚 · {tied ? "同率" : ""}
            {rank}位（{points(score)}）
          </div>
          {!tied && (
            <small>
              {rank === 1 ? "2位との差" : rank - 1 + "位まであと"}{" "}
              {points(guide.margin)}
            </small>
          )}
          <p>{guide.advice}</p>
          {alerts.length > 0 && (
            <div className="guard-choice">
              <Tile p={guarded.p} />
              <div>
                <strong>守るなら {tileName(guarded.p)}</strong>
                <p>{guide.hint}</p>
              </div>
            </div>
          )}
          {selected ? (
            <SelectedGuard player={player} guide={guide} p={selected} />
          ) : (
            <p>手牌を1枚選ぶと、その牌の守り方を確認できます。</p>
          )}
          <DealInHelp />
          <h3>この1枚でロンされる確率</h3>
          <p>
            捨てた牌で相手にあがられることを「放銃」と言います。ここでは今の1枚だけを調べます。
          </p>
          {running || data?.done !== 1000 ? (
            <button
              type="button"
              className="button primary full"
              onClick={running ? stop : run}
            >
              {running
                ? "試算を止める"
                : data
                  ? "最初から試算する"
                  : "切れる牌をすべて試す（1,000回）"}
            </button>
          ) : null}
          {error && <p role="alert">{error}</p>}
          {running && <progress max={1000} value={data?.done ?? 0} />}
          <small role="status">
            {running
              ? "試算中"
              : data
                ? data.done === data.count
                  ? "試算完了"
                  : "途中で停止"
                : ""}
            {data && "　" + data.done + " / " + data.count + "回"}
          </small>
          <details ref={list} className="risk-list">
            <summary>
              全{cuts.length}種類の牌と守り方{data ? "・試算結果" : ""}
            </summary>
            <p className="risk-note">
              「通る」は捨て牌からロンされないと分かる相手の数です。
              {data
                ? "試算で「0回」でも、安全とは限りません。"
                : "牌を押すと相手ごとの理由が分かります。"}
            </p>
            {data && (
              <small>
                仮の手牌を使った練習用の目安です。CPU対局の検証では、実際より低めに出ました。牌を押すと相手ごとの理由や失点が分かります。
              </small>
            )}
            <div className="risk-head">
              <span>切る牌</span>
              <span>捨て牌の読み</span>
              <span>ロンされる率</span>
              <span />
            </div>
            {guide.rows.map((cut, i) => (
              <TileRisk
                key={cut.p}
                cut={cut}
                player={player}
                guide={guide}
                row={data?.rows[i]}
                done={data?.done}
              />
            ))}
          </details>
          <details className="deal-help">
            <summary>ベテランはどこを見る？</summary>
            <p>
              ①
              まず、相手がすでに捨てた牌（現物）を探します。複数の相手に共通する現物を優先します。
            </p>
            <p>
              ②
              次に、相手の捨て牌（スジ）や4枚見える牌（壁）から、どんな待ち方ならロンされないかを考えます。
            </p>
            <SujiExample />
            <p>
              ③
              順位と残り枚数を見て、攻めるか守るかを決めます。下の「じっくり解析」で「押す・降りる」を比べられます。
            </p>
          </details>
          <details className="deal-help">
            <summary>確率の読み方と限界</summary>
            <p>
              自分の手牌と公開情報だけを使い、同じ仮の相手3人に各牌を試します。ダブロンは重なるため、3人の確率の合計と全体の確率は一致しないことがあります。
            </p>
            <p>
              乱数シードは42です。鳴いた回数と捨て牌の枚数から、リーチしないで待っている可能性も考えます。95%区間は試行回数によるばらつきの目安です。七対子・国士無双などの特殊な待ちや相手の打ち方による推定の偏りは含みません。
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
