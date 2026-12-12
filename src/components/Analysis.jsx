import { useState, useEffect, useRef } from "react";
import SimulationWorker from "../game/simulation.worker.js?worker&inline";
import { position } from "../game/simulation.js";
import { tileName } from "../game/tiles.js";

const number = (x) => Math.round(x).toLocaleString("ja-JP");
function difference({ delta, half }) {
  if (half == null) return "区間推定を保留（30組未満または差の分散がゼロ）";
  return (
    "差 " +
    number(delta) +
    "点 ｜ 近似95%信頼区間 " +
    number(delta - half) +
    "〜" +
    number(delta + half) +
    "点" +
    (Math.abs(delta) <= half ? "（差は不明確）" : "")
  );
}
export default function Analysis({ player, options }) {
  const worker = useRef(null);
  const [count, setCount] = useState(30),
    [status, setStatus] = useState(""),
    [data, setData] = useState(null);
  const running = status === "解析中";
  useEffect(() => () => worker.current?.terminate(), []);
  function stop(message) {
    worker.current?.terminate();
    worker.current = null;
    setStatus(message);
  }
  function start() {
    setData(null);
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
        if (!e.currentTarget.open && running) stop("停止しました");
      }}
    >
      <summary>じっくり解析</summary>
      <p>
        上の候補を同じ仮想の山・配牌で比較します。初手はリーチせずに切り、その後は自分もCPUに任せます。
      </p>
      <div className="filters">
        <select
          aria-label="候補ごとの試行数"
          value={count}
          disabled={running}
          onChange={(e) => {
            setCount(+e.target.value);
            setData(null);
            setStatus("");
          }}
        >
          {[30, 100, 500, 1000].map((n) => (
            <option key={n} value={n}>
              各{n}回
            </option>
          ))}
        </select>
        <button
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
            収支はこの局の平均。差は{tileName(options[0].p)}切りが基準です。
          </small>
          {data.result.map((r, i) => (
            <div key={options[i].p} className="coach">
              <strong>
                {tileName(options[i].p)}切り　{number(r.net)}点
              </strong>
              <p>
                和了 {(r.win * 100).toFixed(1)}% ・ 放銃{" "}
                {(r.loss * 100).toFixed(1)}%
              </p>
              {i > 0 && <small>{difference(r)}</small>}
            </div>
          ))}
        </>
      )}
      <small>
        練習用の推定です。相手の手作りは再現せず、リーチ者には仮のテンパイ手を作ります。CPU方針や仮定の偏りは区間に含まれません。途中結果は参考値です。閉じると停止します。
      </small>
    </details>
  );
}
