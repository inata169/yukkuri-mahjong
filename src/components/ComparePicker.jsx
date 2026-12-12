import { useState } from "react";
import { comparisonCuts, kind } from "../game/picks.js";
import { tileName } from "../game/tiles.js";
import Analysis from "./Analysis.jsx";

export default function ComparePicker({ player, cuts, selected }) {
  const [picks, setPicks] = useState(null);
  const options = comparisonCuts(cuts, selected, picks);
  function toggle(key) {
    let list = options.map((c) => kind(c.p));
    if (list.includes(key)) list = list.filter((x) => x !== key);
    else {
      if (list.length === 3)
        list.splice(list[2] === selected?.slice(0, 2) ? 1 : 2, 1);
      list.push(key);
    }
    setPicks(list);
  }
  return (
    <section className="compare-picker">
      <details>
        <summary>
          比較する牌を選ぶ　{options.map((c) => tileName(c.p)).join("・")}
        </summary>
        <p>
          2〜3枚を選びます。先頭が基準です。手牌で選んだ牌は固定し、4枚目を押すと末尾の固定されていない牌と入れ替えます。
        </p>
        <div className="pick-list">
          {cuts.map((c) => {
            const key = kind(c.p),
              i = options.findIndex((o) => kind(o.p) === key),
              locked = key === selected?.slice(0, 2);
            return (
              <button
                key={key}
                className="button"
                aria-pressed={i >= 0}
                disabled={locked || (options.length === 1 && i === 0)}
                onClick={() => toggle(key)}
              >
                {i >= 0 ? i + 1 + " · " : ""}
                {tileName(c.p)}
                {locked ? "（固定）" : ""}
              </button>
            );
          })}
        </div>
        <button className="text-button" onClick={() => setPicks(null)}>
          おすすめに戻す
        </button>
      </details>
      {options.length > 1 ? (
        <Analysis
          key={options.map((c) => c.p).join(",")}
          options={options}
          cuts={cuts.map((c) =>
            selected && kind(c.p) === kind(selected)
              ? { ...c, p: selected }
              : c,
          )}
          selected={selected}
          player={player}
        />
      ) : (
        <p>もう1枚選んでください。</p>
      )}
    </section>
  );
}
