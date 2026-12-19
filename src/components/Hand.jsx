import { useContext } from "react";
import { ReadAloud } from "./useSound.js";
import { callChoices } from "../game/teacher.js";
import { ArrowRight, Lightbulb } from "lucide-react";
import Tile from "./Tile.jsx";
import DiscardHints from "./DiscardHints.jsx";
import { Melds } from "./Table.jsx";
import { handTiles, tileName } from "../game/tiles.js";

export default function Hand({
  session,
  children,
  actions,
  selected,
  setSelected,
  onAction,
  manual,
  status,
  onTakeover,
  hint,
  historyVersion,
  showCall,
  toggleCall,
  onToggleHint,
}) {
  const read = useContext(ReadAloud);
  const hand = session.me.shoupai,
    tiles = handTiles(hand).map((p, index, all) => {
      const tsumo = index === all.length - 1 && hand._zimo?.length === 2;
      return { p, tsumo, token: tsumo ? `${p}_` : p };
    });
  const discard = actions.find(
    (a) => a.kind === "discard" && a.tile === selected?.token,
  );
  const riichi = actions.find(
    (a) => a.kind === "riichi" && a.tile === selected?.token,
  );
  const special = actions.filter(
    (a) => !["discard", "riichi"].includes(a.kind),
  );
  function select(value) {
    setSelected(value);
    read?.(tileName(value.token));
  }
  function selectHint(token) {
    if (selected?.token.slice(0, 2) === token.slice(0, 2)) return;
    const index = tiles.findIndex((tile) => tile.token === token);
    if (index >= 0) select({ index, token });
  }
  return (
    <section className="hand-panel" aria-label="あなたの手牌">
      <div className="hand-title">
        <span>あなたの手牌</span>
        <small>
          {hand.lizhi
            ? "リーチ中"
            : hand.menqian
              ? "鳴いていない手"
              : "鳴いている手"}
          {hand._zimo?.length === 2 ? " · 最後がツモ牌" : ""}
        </small>
      </div>
      <div className="your-hand">
        {tiles.map(({ p, tsumo, token }, i) => {
          const enabled =
            manual &&
            actions.some((a) => a.kind === "discard" && a.tile === token);
          return (
            <Tile
              p={p}
              key={i}
              onClick={() =>
                selected?.index === i
                  ? setSelected(null)
                  : select({ index: i, token })
              }
              disabled={!enabled}
              selected={selected?.index === i && enabled}
              className={tsumo ? "drawn-tile" : ""}
              label={`${tileName(p)}${tsumo ? "（ツモ牌）" : ""}を選ぶ`}
            />
          );
        })}
      </div>
      <Melds hand={hand} />
      <div className="hand-actions">
        <p role="status">
          {manual
            ? discard
              ? `${tileName(discard.tile)}を選択しています`
              : status
            : "自動で観戦しています。いつでも参加できます。"}
        </p>
        {manual && actions.some((a) => a.kind === "discard") ? (
          <div className="discard-actions">
            {onToggleHint ? (
              <button
                className="button hint-button"
                aria-expanded={Boolean(hint)}
                onClick={onToggleHint}
              >
                <Lightbulb size={18} aria-hidden="true" />
                {hint ? "候補を閉じる" : "候補を比べる"}
              </button>
            ) : null}
            <button
              className="button primary"
              disabled={!discard}
              onClick={() => onAction(discard)}
            >
              この牌を捨てる <ArrowRight aria-hidden="true" size={20} />
            </button>
            {riichi ? (
              <button
                className="button riichi-button"
                onClick={() => onAction(riichi)}
              >
                リーチして捨てる
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {!manual ? (
        <button className="button primary full" onClick={onTakeover}>
          ここから自分で打つ
        </button>
      ) : null}
      {manual && special.length ? (
        <div className="special-actions">
          {special.map((a, i) => (
            <button
              key={i}
              className={`button ${a.kind === "win" ? "primary" : a.kind === "pass" ? "" : "secondary"}`}
              onClick={() => onAction(a)}
            >
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
      {manual && special.some((a) => a.kind === "call") ? (
        <div className="call-explanation">
          {toggleCall && (
            <button className="button" onClick={toggleCall}>
              {showCall ? "比較を閉じる" : "鳴きと見送りを比較"}
            </button>
          )}
          {showCall &&
            callChoices(session.me, actions).map((x) => <p key={x}>{x}</p>)}
          {showCall && (
            <p>
              最大枚数は形が進む牌です。役やフリテンであがれない場合があります。
            </p>
          )}
        </div>
      ) : null}
      {children}
      {hint ? (
        <DiscardHints
          historyVersion={historyVersion}
          voice={read}
          player={session.me}
          hint={hint}
          selected={selected?.token}
          onSelect={selectHint}
        />
      ) : null}
    </section>
  );
}
