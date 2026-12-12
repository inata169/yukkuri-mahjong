import { useState, useEffect, useRef } from "react";
import SimulationWorker from "../game/simulation.worker.js?worker&inline";
import { position } from "../game/simulation.js";
import { freshSeed, validSeed } from "../game/random.js";
import { tileName } from "../game/tiles.js";

const number = (x) => Math.round(x).toLocaleString("ja-JP");
const rate = (ratio) => (100 * ratio).toFixed(1) + "%";
const limits = (interval) => interval.map(rate).join("〜");
function range(mean, half) {
  return half == null
    ? "推定保留"
    : number(mean - half) + "〜" + number(mean + half) + "点";
}
function download(data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ ...data, appVersion: __VERSION__ }, null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "mahjong-mc-" + data.config.seed + "-" + data.done + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export default function Analysis({ player, options }) {
  const worker = useRef(null);
  const [seed, setSeed] = useState("42"),
    [count, setCount] = useState(30),
    [status, setStatus] = useState(""),
    [data, setData] = useState(null);
  const running = status === "解析中",
    valid = /^\d+$/.test(seed) && validSeed(+seed);
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  function stop(message) {
    worker.current?.terminate();
    worker.current = null;
    setStatus(message);
  }
  function reset() {
    setStatus("");
    setData(null);
  }
  function start() {
    if (!valid || worker.current) return;
    reset();
    setStatus("解析中");
    try {
      const w = (worker.current = new SimulationWorker());
      w.onmessage = ({ data }) => {
        if (w !== worker.current) return;
        if (data.error) return stop(data.error);
        setData(data);
        if (data.done === count) stop("解析完了");
      };
      w.onerror = () => {
        if (w === worker.current)
          stop("解析を実行できません。ブラウザの動作環境をご確認ください。");
      };
      w.postMessage({
        pos: position(player),
        choices: options.map((x) => x.p),
        seed: +seed,
        count,
      });
    } catch {
      stop("この環境で解析を起動できません。");
    }
  }
  return (
    <details
      className="analysis"
      onToggle={(e) => {
        if (!e.currentTarget.open && worker.current) stop("停止しました");
      }}
    >
      <summary>じっくり解析</summary>
      <p>
        {options.map((c) => tileName(c.p)).join("・")}
        を同じ仮想の山と配牌で比較します。初手はリーチせずに切り、以後は自分もCPUに任せます。
      </p>
      <div className="filters">
        <label>
          乱数シード
          <input
            type="text"
            inputMode="numeric"
            maxLength={10}
            value={seed}
            aria-invalid={!valid}
            disabled={running}
            onChange={(e) => {
              setSeed(e.target.value);
              reset();
            }}
          />
        </label>
        <button
          className="button"
          disabled={running}
          onClick={() => {
            setSeed(String(freshSeed()));
            reset();
          }}
        >
          別のシード
        </button>
      </div>
      <small>
        {valid
          ? "同じ版・局面・シード・試行数で再現できます。別の標本を見るにはシードを変更します。"
          : "0〜4294967295の半角整数を入力してください。"}
      </small>
      <div className="filters">
        <select
          aria-label="候補ごとの試行数"
          value={count}
          disabled={running}
          onChange={(e) => {
            setCount(+e.target.value);
            reset();
          }}
        >
          {[30, 100, 500, 1000].map((n) => (
            <option key={n} value={n}>
              各{n}回
            </option>
          ))}
        </select>
        <button
          disabled={!valid}
          className="button primary"
          onClick={() => (running ? stop("停止しました") : start())}
        >
          {running ? "停止" : "解析開始"}
        </button>
      </div>
      {status && (
        <>
          <progress value={data?.done || 0} max={count} />
          <p role="status">
            {status} · {data?.done || 0} / {count} 組
          </p>
        </>
      )}
      {data && (
        <>
          <small>
            局収支の平均と、{tileName(options[0].p)}
            切りを基準にした差です。括弧内は近似95%信頼区間です。
          </small>
          {data.result.map((r, i) => (
            <div key={options[i].p} className="coach">
              <strong>
                {tileName(options[i].p)}切り　{number(r.net)}点
              </strong>
              <p>
                和了 {rate(r.win)} ・ 放銃 {rate(r.loss)}
              </p>
              {i > 0 && (
                <p>
                  差 {number(r.delta)}点（{range(r.delta, r.half)}）
                  {r.half !== null && Math.abs(r.delta) <= r.half
                    ? "差は不明確です。"
                    : ""}
                </p>
              )}
              <details>
                <summary>推定の幅</summary>
                <p>
                  和了率 {limits(r.win95)}
                  <br />
                  放銃率 {limits(r.loss95)}
                  <br />
                  平均収支 {range(r.net, r.netHalf)}
                </p>
              </details>
            </div>
          ))}
          {!running && (
            <button className="button" onClick={() => download(data)}>
              解析条件・結果を保存（JSON）
            </button>
          )}
          <p>
            <small>
              PCG32 ・ シード {data.config.seed} ・ {data.done}
              組。収支と差は30組未満または分散ゼロなら区間を保留します。
            </small>
          </p>
        </>
      )}
      <small>
        公開情報からリーチ者には仮のテンパイ手、それ以外の相手には無作為な手を割り当てます。相手の手作りやCPU方針による偏りは区間に含みません。少数の試行では、まれな高得点で平均が大きく動きます。途中の数値は参考値です。閉じると停止します。
      </small>
    </details>
  );
}
