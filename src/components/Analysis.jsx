import DealInHelp from "./DealInHelp.jsx";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import SimulationWorker from "../game/simulation.worker.js?worker&inline";
import { position } from "../game/simulation.js";
import { freshSeed, validSeed } from "../game/random.js";
import { kind } from "../game/picks.js";
import { tileName } from "../game/tiles.js";

const number = (x) => Math.round(x).toLocaleString("ja-JP");
const rate = (ratio) => (100 * ratio).toFixed(1) + "%";
const limits = (interval) => interval.map(rate).join("〜");
function range(mean, half) {
  return half == null
    ? "推定保留"
    : number(mean - half) + "〜" + number(mean + half) + "点";
}
function download({ checkpoint, ...data }) {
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
import { labels } from "../game/experiment.js";
import { danger, threats } from "../game/strategy.js";
import Convergence from "./Convergence.jsx";

function Results({ names, result, target }) {
  return (
    <>
      <table className="cut-table mc-table">
        <caption>モンテカルロ解析の結果（この局の最後まで）</caption>
        <thead>
          <tr>
            <th scope="col">初手</th>
            {names.map((name, i) => (
              <th key={i} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">平均収支</th>
            {result.map((r, i) => (
              <td key={i}>{number(r.net)}点</td>
            ))}
          </tr>
          <tr>
            <th scope="row">和了率</th>
            {result.map((r, i) => (
              <td key={i}>{rate(r.win)}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">ロンされる確率</th>
            {result.map((r, i) => (
              <td key={i}>{rate(r.loss)}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">収支差</th>
            {result.map((r, i) => (
              <td key={i}>{i ? number(r.delta) + "点" : "基準"}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <small>
        「ロンされる確率」（放銃率）は、この1枚とその後の打牌を含みます。今の1枚だけを調べるには、対局中の「守備の家庭教師」を開きます。
      </small>
      <DealInHelp />
      {result.slice(1).map((r, i) => (
        <p key={i} className="difference">
          <strong>
            {names[i + 1]}と基準の差　{number(r.delta)}点
          </strong>
          <br />
          {r.half == null ? (
            "差の判定は保留です。"
          ) : (
            <>
              {target ? "補正後の区間" : "近似95%信頼区間"}{" "}
              {range(r.delta, r.half)}
              {Math.abs(r.delta) <= r.half && (
                <strong>　差は不明確です。</strong>
              )}
            </>
          )}
        </p>
      ))}
    </>
  );
}

// A drawn tile and its hand copy have one button but distinct legal tokens.
function currentToken(list, token) {
  return token && list.find((c) => kind(c.p) === kind(token))?.p;
}

const sizes = [30, 100, 500, 1000];
const se = (x) => (x == null ? "保留" : number(x) + "点");
export default function Analysis({ player, options, cuts, selected, review }) {
  const worker = useRef(null),
    panel = useRef(null),
    controls = useRef(null);
  const [seed, setSeed] = useState("42"),
    [count, setCount] = useState(30),
    [mode, setMode] = useState(review ? "review" : "discard"),
    [model, setModel] = useState("inferred"),
    [target, setTarget] = useState(0),
    [status, setStatus] = useState(""),
    [lastResult, setData] = useState(null);
  const running = status === "解析中",
    valid = /^\d+$/.test(seed) && validSeed(+seed);
  const ready = cuts.filter(
    (c) => c.shanten === 0 && player.allow_lizhi(player.shoupai, c.p),
  );
  const [declaredTile, setDeclaration] = useState(
    ready.find((c) => c.p === selected)?.p ?? ready[0]?.p,
  );
  const [pushTile, setPush] = useState(selected ?? options[0].p);
  const [foldTile, setFold] = useState(
    () =>
      cuts.slice().sort((a, b) => danger(player, a.p) - danger(player, b.p))[0]
        .p,
  );
  const declaration = currentToken(ready, declaredTile) ?? ready[0]?.p;
  const push = currentToken(cuts, pushTile) ?? options[0].p;
  const fold = currentToken(cuts, foldTile) ?? cuts[0].p;
  const choices =
    review ??
    (mode === "discard"
      ? options.map((c) => c.p)
      : mode === "riichi"
        ? [declaration, declaration]
        : [push, fold]);
  const canCompare = mode !== "discard" || options.length >= 2;
  const choiceKey = JSON.stringify([mode, ...choices]);

  // Never render an old series with a different number or order of labels.
  const data =
    lastResult &&
    JSON.stringify([lastResult.config.mode, ...lastResult.config.choices]) ===
      choiceKey
      ? lastResult
      : null;
  const names = labels({ choices, mode });
  const max = target ? 1000 : count;
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  function stop(text) {
    worker.current?.terminate();
    worker.current = null;
    setStatus(text);
  }
  function reset() {
    setStatus("");
    setData(null);
  }
  // A hand selection can change without changing the list of suggested
  // tiles. Keep an explicit dropdown choice until the next hand selection.
  const previousSelection = useRef(selected);
  useLayoutEffect(() => {
    if (previousSelection.current === selected) return;
    previousSelection.current = selected;
    if (!selected) return;
    setPush(selected);
    if (ready.some((c) => c.p === selected)) setDeclaration(selected);
  }, [selected, ready]);
  // Cancel only the affected experiment. Keep the panel and user settings
  // mounted, including while temporarily down to one discard.
  useLayoutEffect(() => {
    stop("");
    setData(null);
  }, [choiceKey]);
  function start(continuing = false, limit = max) {
    if (!valid || !canCompare || worker.current) return;
    if (!continuing) reset();
    if (!target) setCount(limit);
    setStatus("解析中");
    try {
      const w = (worker.current = new SimulationWorker());
      w.onmessage = ({ data: update }) => {
        if (worker.current !== w) return;
        if (update.error) return stop(update.error);
        setData(update);
        if (update.precision) stop("目標精度で停止");
        else if (update.done === limit)
          stop(target ? "上限到達・目標未達" : "解析完了");
      };
      w.onerror = () => {
        if (worker.current === w)
          stop("解析を実行できません。ブラウザをご確認ください。");
      };
      w.postMessage({
        config: {
          pos: position(player),
          choices,
          mode,
          model,
          seed: +seed,
          count: limit,
          target,
        },
        checkpoint: continuing ? data.checkpoint : undefined,
      });
    } catch {
      stop("この環境で解析を起動できません。");
    }
  }
  function selectTile(title, list, value, set) {
    return (
      <label>
        {title}
        <select
          aria-label={title}
          value={value}
          onChange={(e) => {
            set(e.target.value);
            reset();
          }}
        >
          {list.map((c) => (
            <option key={c.p} value={c.p}>
              {tileName(c.p)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const done = data?.done ?? 0;
  const nextLimit = sizes.find((n) => n > done);
  function quickStart() {
    panel.current.open = true;
    if (!running && !data) start();
    controls.current.focus({ preventScroll: true });
    controls.current.scrollIntoView({ block: "start" });
  }
  return (
    <>
      {!review &&
        (options.length < 2 ? (
          <p role="status">打牌を比べるには、もう1枚選んでください。</p>
        ) : mode === "discard" ? (
          <>
            <button
              type="button"
              className="button primary full quick-run"
              disabled={!valid}
              onClick={quickStart}
            >
              {running
                ? "解析の進み具合を見る"
                : data
                  ? "解析結果を見る"
                  : "選んだ" + options.length + "枚をモンテカルロ解析する"}
            </button>
            <small className="muted">
              {valid
                ? (target
                    ? "精度で自動停止・最大1,000組"
                    : "各" + count + "回") +
                  " · シード " +
                  seed
                : "「じっくり解析」で乱数シードを修正してください。"}
            </small>
          </>
        ) : (
          <>
            <p>
              「{mode === "defense" ? "押す・降りる" : "リーチとダマテン"}
              」では下の「じっくり解析」で初手を指定します。
            </p>
            <button
              type="button"
              className="button full"
              disabled={running}
              onClick={() => setMode("discard")}
            >
              選んだ{options.length}枚の打牌比較に戻る
            </button>
          </>
        ))}
      <details
        ref={panel}
        className="analysis"
        onToggle={(e) => {
          if (!e.currentTarget.open && worker.current) stop("停止しました");
        }}
      >
        <summary>{review ? "期待収支の差を解析" : "じっくり解析"}</summary>
        <fieldset disabled={running} className="experiment">
          <legend>比較条件</legend>
          {review ? (
            <p>
              {names.join(" ／ ")}
              。当時の自分の手牌と公開情報から仮の山と相手の手牌を作り、両方に共通で使います。初手のリーチ宣言を反映します。見送った場合も、次巡以降にCPUがリーチすることがあります。
            </p>
          ) : (
            <label>
              比べる内容
              <select
                aria-label="比べる内容"
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  reset();
                }}
              >
                <option value="discard">打牌ごとの収支</option>
                <option value="riichi" disabled={!ready.length}>
                  リーチとダマテン
                </option>
                <option value="defense">押す・降りる</option>
              </select>
            </label>
          )}
          {mode === "discard" && canCompare && (
            <p>
              {names.join(" ／ ")}
              を同じ仮想の山と手牌で比べます。初手はリーチせず、以降はCPUが打ちます。
              {!ready.length ? "リーチ比較は宣言できるときに選べます。" : ""}
            </p>
          )}
          {mode === "riichi" && (
            <>
              {selectTile("共通の打牌", ready, declaration, setDeclaration)}
              {selected && !ready.some((c) => c.p === selected) && (
                <small>
                  選択中の{tileName(selected)}
                  ではリーチできません。上の「共通の打牌」で比較します。
                </small>
              )}
              <p>
                この局はリーチせずに進める場合と、今すぐ宣言する場合を比較します。供託の支払いと受け取りも含みます。
              </p>
            </>
          )}
          {mode === "defense" && (
            <>
              <div className="filters">
                {selectTile("押す初手", cuts, push, setPush)}
                {selectTile("降りる初手", cuts, fold, setFold)}
              </div>
              <p>
                初手は指定した牌を切り、以後は「押す」で牌効率・打点を優先し、「降りる」で危険度の低い牌を選び、鳴き・カン・リーチを控えます。両方とも和了できるときはあがります。
              </p>
              {!threats(player).length && (
                <small>
                  現在、リーチまたは3副露以上の相手はいません。警戒する相手が現れるまでは危険度が同じです。
                </small>
              )}
            </>
          )}
          <label>
            相手の手牌
            <select
              aria-label="相手の手牌"
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                reset();
              }}
            >
              <option value="inferred">捨て牌・鳴き・巡目を考慮</option>
              <option value="uniform">無作為に配分（従来）</option>
            </select>
          </label>
          <div className="filters">
            <label>
              乱数シード
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={seed}
                aria-invalid={!valid}
                onChange={(e) => {
                  setSeed(e.target.value);
                  reset();
                }}
              />
            </label>
            <button
              className="button"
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
              ? "同じ版・局面・条件・シードで再現できます。"
              : "0〜4294967295の半角整数を入力してください。"}
          </small>
          <label>
            精度による自動停止
            <select
              aria-label="精度による自動停止"
              value={target}
              onChange={(e) => {
                setTarget(+e.target.value);
                reset();
              }}
            >
              <option value="0">なし（回数指定）</option>
              {[100, 200, 500, 1000].map((n) => (
                <option key={n} value={n}>
                  収支差の幅 ±{n}点以内
                </option>
              ))}
            </select>
          </label>
          {target ? (
            <small>
              100組ごとに最大1,000組まで判定します。全候補と基準の差が各20組以上でゼロ以外になり、分散が正で、補正した区間の半幅が目標以下なら停止します。
            </small>
          ) : (
            <label>
              候補ごとの試行数
              <select
                aria-label="候補ごとの試行数"
                value={count}
                onChange={(e) => {
                  const n = +e.target.value;
                  setCount(n);
                  if (n < done) reset();
                  else if (done)
                    setStatus(n === done ? "解析完了" : "追加計算できます");
                }}
              >
                {sizes.map((n) => (
                  <option key={n} value={n}>
                    各{n}回
                  </option>
                ))}
              </select>
            </label>
          )}
        </fieldset>
        <div className="filters run-buttons" ref={controls} tabIndex={-1}>
          {!running && data && !data.precision && nextLimit && (
            <button
              className="button primary"
              onClick={() => start(true, done < max ? max : nextLimit)}
            >
              {done < max ? "続きから再開" : nextLimit + "組まで追加"}
            </button>
          )}
          <button
            className={"button " + (!data || running ? "primary" : "")}
            disabled={!valid || !canCompare}
            onClick={() => (running ? stop("停止しました") : start())}
          >
            {running ? "停止" : data ? "最初から計算" : "解析開始"}
          </button>
        </div>
        {status && (
          <>
            <progress value={done} max={max} />
            <p role="status">
              {status} · {done} / {max} 組
            </p>
          </>
        )}
        {data && (
          <>
            <Results names={names} result={data.result} target={target} />
            <small>
              基準は{names[0]}です。
              {review && "差は別案から実戦の平均収支を引いた値です。"}
              {target
                ? "差の区間は100組ごとに表示し、複数回の判定と候補数を考慮して補正します。"
                : "差の区間は近似95%信頼区間です。"}
            </small>
            <Convergence series={data.series} names={names} />
            <details>
              <summary>標準誤差と推定の幅（参考95%区間）</summary>
              {data.result.map((r, i) => (
                <div key={i} className="coach">
                  <strong>{names[i]}</strong>
                  <p>平均の標準誤差 {se(r.se)}</p>
                  {i > 0 && <p>差の標準誤差 {se(r.pairedSE)}</p>}
                  <p>
                    和了率 {limits(r.win95)}
                    <br />
                    放銃率 {limits(r.loss95)}
                    <br />
                    平均収支 {range(r.net, r.netHalf)}
                  </p>
                </div>
              ))}
            </details>
            {!running && (
              <button className="button" onClick={() => download(data)}>
                解析条件・結果を保存（JSON）
              </button>
            )}
            <p>
              <small>
                PCG32 ・ シード {data.config.seed} ・ {done}
                組。収支と差は30組未満または分散ゼロなら区間を保留します。
              </small>
            </p>
          </>
        )}
        <small>
          リーチ者には仮のテンパイ手を割り当てます。相手の手作りやCPUによる偏りは区間に含みません。まれな高得点や途中停止で推定が不安定になることがあります。閉じると停止し、局面や候補・設定を変えると計算をリセットします。
        </small>
      </details>
    </>
  );
}
