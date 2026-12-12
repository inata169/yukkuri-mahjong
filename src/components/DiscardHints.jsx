import { useMemo } from "react";
import { checkCut, reportFor, compareCut } from "../game/habits.js";
import { readLessons } from "../game/tutor.js";
import { historyStorage } from "../game/backup.js";
import Defense from "./Defense.jsx";
import { position } from "../game/simulation.js";
import ComparePicker from "./ComparePicker.jsx";
import { uniqueCuts, suggestedCuts } from "../game/picks.js";
import { speak } from "../game/speech.js";
import { points, explain, defense } from "../game/teacher.js";
import Tile from "./Tile.jsx";
import { tileName } from "../game/tiles.js";

function HabitTip({ player, ranked, selected, historyVersion }) {
  const repeated = useMemo(() => {
    try {
      return reportFor(
        readLessons(historyStorage(localStorage)),
      ).entries.filter((e) => e.repeated);
    } catch {
      return [];
    }
  }, [historyVersion]);
  if (!selected || !repeated.length) return null;
  const checks = checkCut(player, ranked, selected);
  const entry = repeated.find((e) => checks[e.i]?.hit);
  if (!entry) return null;
  const pick = ranked.find((c) => c.p === selected);
  if (!pick) return null;
  return (
    <div className="daily habit-tip" role="status">
      <strong>
        以前にも似た選び方をしました ・ {entry.matches}対局で{entry.count}回
      </strong>
      <p>{compareCut(entry.i, pick, checks[entry.i].other)}</p>
    </div>
  );
}
export default function DiscardHints({
  historyVersion,
  voice,
  player,
  hint,
  selected,
  onSelect,
}) {
  const cuts = uniqueCuts(hint.ranked),
    options = suggestedCuts(cuts);
  const recommended = options[0];
  const current = hint.ranked.find(({ p }) => p === selected) ?? recommended;
  const improvements = current.improvements.filter(({ count }) => count > 0);
  const currentInOptions = options.some(
    ({ p }) => p.slice(0, 2) === current.p.slice(0, 2),
  );

  return (
    <section className="discard-hints" aria-label="捨てる牌の候補">
      <HabitTip
        player={player}
        ranked={hint.ranked}
        selected={selected}
        historyVersion={historyVersion}
      />
      {cuts.length > 1 && (
        <Defense
          key={JSON.stringify(position(player))}
          player={player}
          cuts={cuts}
        />
      )}
      <h2>捨てる牌の候補</h2>
      <p className="muted">候補を押すと、対応する手牌を選べます。</p>
      <div className="discard-options">
        {options.map(({ p, shanten, remaining }, i) => (
          <button
            key={p.slice(0, 2)}
            type="button"
            className="discard-option"
            aria-pressed={p.slice(0, 2) === selected?.slice(0, 2)}
            onClick={() => onSelect(p)}
          >
            <span className="discard-option-tile">
              <span aria-hidden="true">
                <Tile p={p} small />
              </span>
              <strong>{tileName(p)}</strong>
            </span>
            <span>
              {shanten === 0
                ? "捨てるとテンパイ"
                : `テンパイまで${shanten}段階`}
            </span>
            <small>
              受け入れ <span className="tile-count">最大{remaining}枚</span>
            </small>
            {options[i].score === recommended.score ? (
              <small className="suggested">おすすめ</small>
            ) : null}
          </button>
        ))}
      </div>
      <div className="coach">
        <strong>先生のひとこと</strong>
        {voice && (
          <button
            className="text-button"
            onClick={() => speak(explain(hint.ranked, current))}
          >
            読み上げる
          </button>
        )}
        <p>{explain(hint.ranked, current)}</p>
        {defense(player, current.p).map((x) => (
          <p
            className={
              x.includes("◎") ? "safe" : x.includes("△") ? "caution" : "unknown"
            }
            key={x}
          >
            {tileName(current.p)} → {x}
          </p>
        ))}
      </div>
      {current.shanten === 0 && improvements.length > 0 && (
        <div className="coach">
          <strong>ツモ和了時の打点目安</strong>
          <p>{points(player, current).join(" ／ ")}</p>
          <small>
            赤5は別表示。リーチ・裏ドラ・本場・供託・特殊な状況を除きます。
          </small>
        </div>
      )}
      <div className="discard-detail">
        <h3>
          {tileName(current.p)}を捨てた後の
          {current.shanten === 0 ? "待ち牌" : "有効牌"}
        </h3>
        {!currentInOptions ? (
          <p className="muted">
            {current.shanten === 0
              ? "捨てるとテンパイ"
              : `テンパイまで${current.shanten}段階`}{" "}
            · 受け入れ 最大{current.remaining}枚
          </p>
        ) : null}
        {current.threats > 0 ? (
          <p className="muted">
            {current.safe
              ? "リーチしている相手全員に通る牌です。"
              : "リーチしている相手への安全が確認できていません。"}
          </p>
        ) : null}
        {improvements.length ? (
          <ul className="improvement-tiles">
            {improvements.map(({ tile, count }) => (
              <li key={tile}>
                <Tile p={tile} small />
                <small>最大{count}枚</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            見えていない{current.shanten === 0 ? "待ち牌" : "有効牌"}は0枚です。
          </p>
        )}
        <p className="muted">
          {current.shanten === 0
            ? "あがりには役が必要です。ロンにはフリテンの条件もあります。 "
            : ""}
          最大枚数には、相手の手牌や王牌にある分も含みます。
        </p>
      </div>
      {hint.paths.length ? (
        <details className="yaku-paths">
          <summary>今の手牌で狙える役</summary>
          {hint.paths.slice(0, 3).map(({ name, text }) => (
            <p key={name}>
              <b>{name}</b>
              {text}
            </p>
          ))}
        </details>
      ) : null}
      {options.length > 1 && (
        <ComparePicker
          key={JSON.stringify(position(player))}
          cuts={cuts}
          player={player}
          selected={selected}
        />
      )}
    </section>
  );
}
