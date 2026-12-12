import { useState } from "react";
import {
  comparisonCuts,
  compareRatings,
  kind,
  togglePick,
} from "../game/picks.js";
import { danger, threats } from "../game/strategy.js";
import { visibleCounts } from "../game/advice.js";
import { tileName } from "../game/tiles.js";
import Analysis from "./Analysis.jsx";
import Tile from "./Tile.jsx";

function QuickComparison({ cuts, options, player }) {
  const seen = visibleCounts(player);
  const risks = threats(player).length
    ? cuts.map((c) => danger(player, c.p, seen))
    : null;
  const ratings = compareRatings(cuts, options, risks);
  return (
    <>
      <table className="cut-table">
        <caption>この牌を切ったら？</caption>
        <thead>
          <tr>
            <th scope="col">切る牌</th>
            {options.map(({ p }, i) => (
              <th key={p} scope="col">
                <span className="pick-number">{i + 1}</span> {tileName(p)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">シャンテン数</th>
            {options.map((c) => (
              <td key={c.p}>{c.shanten || "テンパイ"}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">受け入れ</th>
            {options.map((c) => (
              <td key={c.p}>最大{c.remaining}枚</td>
            ))}
          </tr>
          <tr>
            <th scope="row">危険度</th>
            {ratings.map((r, i) => (
              <td key={options[i].p}>{r.danger}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">先生の評価</th>
            {ratings.map(({ rank }, i) => (
              <td key={options[i].p} className={rank === 1 ? "best-cut" : ""}>
                {rank === 1 ? "◎" : rank === 2 ? "○" : "△"} {rank}位
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <small className="muted">
        先生の順位は切れる牌全体での評価です。
        {risks
          ? "危険度はリーチ・3副露以上の相手に対する全候補内の目安です。「通る」はその全員に通る牌です。"
          : "リーチ・3副露以上の相手がいないとき、危険度は「—」です。"}
      </small>
    </>
  );
}

export default function ComparePicker({ player, cuts, selected }) {
  const [picks, setPicks] = useState(null);
  const options = comparisonCuts(cuts, selected, picks);
  return (
    <section className="compare-picker">
      <details>
        <summary>
          比較する牌を選ぶ　{options.map((c) => tileName(c.p)).join("・")}
        </summary>
        <p>
          2〜3枚を選ぶと下の表が変わります。実際には捨てません。1番が収支差の基準です。
        </p>
        <div className="pick-list">
          {cuts.map((c) => {
            const key = kind(c.p),
              i = options.findIndex((o) => kind(o.p) === key),
              locked = key === selected?.slice(0, 2);
            return (
              <button
                key={key}
                type="button"
                className="button"
                aria-pressed={i >= 0}
                disabled={locked || (options.length === 1 && i === 0)}
                onClick={() => setPicks(togglePick(options, selected, key))}
              >
                {i >= 0 && <span className="pick-number">{i + 1}</span>}
                <span aria-hidden="true">
                  <Tile p={c.p} small />
                </span>
                <span>
                  {tileName(c.p)}
                  {locked && <span className="pick-lock">固定</span>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="pick-tools">
          <details className="pick-help">
            <summary>牌の入れ替え方</summary>
            <small className="muted">
              番号付きの牌を押すと外せます。4枚目は固定以外の最後の牌と入れ替わります。
              手牌で選んだ牌は固定され、手牌をもう一度押すと解除できます。
            </small>
          </details>
          <button className="text-button" onClick={() => setPicks(null)}>
            おすすめに戻す
          </button>
        </div>
      </details>
      <QuickComparison cuts={cuts} options={options} player={player} />
      <Analysis
        options={options}
        cuts={cuts.map((c) =>
          selected && kind(c.p) === kind(selected) ? { ...c, p: selected } : c,
        )}
        selected={selected}
        player={player}
      />
    </section>
  );
}
