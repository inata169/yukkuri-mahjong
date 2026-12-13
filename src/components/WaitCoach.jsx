import { useState } from "react";
import { explanations } from "../game/waits.js";
import { tileName } from "../game/tiles.js";
import Tile from "./Tile.jsx";

const names = (ps) => ps.map(tileName).join("・");
const key = (kind) => "yukkuri-wait-read-" + kind;
function learned(kind) {
  try {
    return localStorage.getItem(key(kind)) === "1";
  } catch {
    return false;
  }
}
export function WaitNotice({ report, settings, open }) {
  const { kind, rows, cut, total, discarded, passed } = report;
  const alert = (discarded.length || passed) && (!cut || settings.warnDiscard);
  const show = settings.waitAuto && !(settings.waitOnce && learned(kind));
  return (
    <button
      type="button"
      className={"coach-notice" + (alert ? " caution" : "")}
      onClick={open}
    >
      <span>
        {cut ? tileName(cut) + "を捨てると" : "テンパイ中"}
        {show && (
          <>
            {" "}
            · {kind}待ち
            <br />
            {names(rows.map((r) => r.p))}　最大{total}枚
          </>
        )}
        {alert ? (
          <strong>フリテン · どの待ち牌でもロンできません</strong>
        ) : null}
      </span>
      <b>{show || alert ? "なぜ？" : "待ちを見る"}</b>
    </button>
  );
}

function Completed({ example, art }) {
  return (
    <div className="coach-groups">
      {example.groups.map((group, i) => (
        <span key={i}>
          {group.map((p, j) => (
            <span
              key={j}
              className={
                i === example.at && j === example.index ? "coach-new" : ""
              }
            >
              {art ? <Tile small p={p} /> : tileName(p)}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

export function WaitLesson({ report, settings, read }) {
  const { kind, cut, rows, discarded, passed, riichi, total } = report;
  const [short, setShort] = useState(() => settings.waitOnce && learned(kind));
  const warning = discarded.length
    ? names(discarded) +
      "が自分の捨て牌に含まれます。待ち牌を1種類でも自分で捨てていると、ほかの待ち牌でもロンできません。"
    : passed
      ? "待ち牌が相手から出た後です。" +
        (riichi
          ? "リーチ後に見送ると、この局はもうロンできません。"
          : "自分の次の打牌までロンできません。")
      : "";
  const note =
    "あがるには役が必要です。フリテンでも、役があれば自分で引いてあがれます。";
  return (
    <section className="coach-lesson">
      <small>{cut ? tileName(cut) + "を捨てたあとの形" : "今の手牌"}</small>
      <h3>
        {kind}待ち · {rows.length}種類、最大{total}枚
      </h3>
      <strong>{names(rows.map((r) => r.p))}</strong>
      {warning && (
        <p className="coach-warning">
          <b>フリテン</b>　{warning}
        </p>
      )}
      {short ? (
        <button className="button" onClick={() => setShort(false)}>
          説明をもう一度見る
        </button>
      ) : (
        <p>{explanations[kind]}</p>
      )}
      {settings.waitVoice && (
        <button
          className="button"
          onClick={() =>
            read(
              explanations[kind] +
                names(rows.map((r) => r.p)) +
                "で形が完成します。" +
                warning +
                note,
            )
          }
        >
          解説を読み上げる
        </button>
      )}
      <p>
        枠のついた牌を足すと、次の形が完成します。赤い5も同じ5として数えます。
      </p>
      {rows.map((r) => (
        <article key={r.p}>
          <strong>
            {tileName(r.p)}が来たら　最大{r.count}枚
          </strong>
          {r.discarded && <b>（自分の捨て牌）</b>}
          {warning && <div>ロン不可</div>}
          <Completed example={r.examples[0]} art={settings.waitArt} />
          {r.examples.length > 1 && (
            <details>
              <summary>別の分け方を見る</summary>
              {r.examples.slice(1).map((e, i) => (
                <Completed key={i} example={e} art={settings.waitArt} />
              ))}
            </details>
          )}
        </article>
      ))}
      <p>{note}</p>
      <small>
        最大枚数は見えていない枚数です。相手の手牌や王牌も含むため、山に残っているとは限りません。
      </small>
    </section>
  );
}

export function rememberWait(kind) {
  try {
    localStorage.setItem(key(kind), "1");
  } catch {
    /* Private storage */
  }
}
