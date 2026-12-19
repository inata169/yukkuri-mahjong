import Tile from "./Tile.jsx";
import { WINDS, handTiles, meldName, parseTiles } from "../game/tiles.js";
import { Eye } from "lucide-react";

export function PlayerDetail({ session, seat }) {
  const m = session.game.model,
    h = m.shoupai[seat],
    own = m.player_id[seat] === 0;
  return (
    <>
      <p>
        {WINDS[seat]}家 · {m.defen[m.player_id[seat]].toLocaleString()}点{" "}
        {h.lizhi ? " · リーチ" : ""}
      </p>
      <h3>手牌</h3>
      {own || session.settings.reveal ? (
        <div className="detail-tiles">
          {handTiles(h).map((p, i) => (
            <Tile p={p} key={i} />
          ))}
        </div>
      ) : (
        <p>手牌は伏せています。「練習設定」の手牌公開で見られます。</p>
      )}
      <h3>鳴いた牌</h3>
      <Melds hand={h} />
      {!h._fulou.length ? <p>まだ鳴いていません。</p> : null}
      <h3>捨て牌（順番どおり）</h3>
      <div className="detail-tiles">
        {m.he[seat]._pai.map((p, i) => (
          <span className="detail-discard" key={i}>
            <Tile p={p} />
            <small>
              {i + 1}
              {p.includes("*") ? " リーチ" : ""}
              {/[+=-]$/.test(p) ? " 鳴かれた" : ""}
            </small>
          </span>
        ))}
      </div>
    </>
  );
}
export function Melds({ hand }) {
  return (
    <div className="melds">
      {hand._fulou.map((meld, i) => (
        <span className="meld" key={i}>
          {parseTiles(meld).map((p, j) => (
            <Tile p={p} small key={j} />
          ))}
        </span>
      ))}
    </div>
  );
}
function Seat({ session, seat, position, onInspect, children }) {
  const m = session.game.model,
    id = m.player_id[seat],
    hand = m.shoupai[seat],
    river = m.he[seat]._pai,
    active = m.lunban === seat && !session.roundEnd;
  const show = session.settings.reveal;
  const name = m.player[id];
  const own = id === 0;
  return (
    <div className={`seat seat-${position}${active ? " active" : ""}`}>
      <div className="seat-info">
        <button
          className="player-name"
          onClick={() => onInspect(seat)}
          aria-label={`${name}の牌を確認、${WINDS[seat]}家、${m.defen[id].toLocaleString()}点${hand.lizhi ? "、リーチ" : ""}`}
        >
          {!own && <span aria-hidden="true" className={`portrait portrait-${id}`} />}
          <span className="nameplate">
            <b>{WINDS[seat]}</b>
            <span className="name">{name}</span>
            <strong>{m.defen[id].toLocaleString()}</strong>
            {hand.lizhi && <span className="riichi">リーチ</span>}
          </span>
        </button>
        {children}
      </div>
      {!own && (
        <div className="rack">
          <div
            className={`opponent-hand${show ? " revealed" : ""}`}
            aria-label={show ? "公開手牌" : "伏せた手牌"}
          >
            {handTiles(hand).map((p, i) => (
              <Tile p={show ? p : "_"} small key={i} />
            ))}
          </div>
          <Melds hand={hand} />
        </div>
      )}
      <button
        className="river"
        hidden={river.length === 0}
        onClick={() => onInspect(seat)}
        aria-label={`${own ? "自分" : name}の捨て牌を拡大`}
      >
        {river.map((p, i) => (
          <Tile
            p={p}
            small
            key={i}
            className={[
              p.includes("*") && "riichi-tile",
              /[+=-]$/.test(p) && "called-tile",
              active && i === river.length - 1 && session.game._status === "dapai" && "last-discard",
            ].filter(Boolean).join(" ")}
          />
        ))}
      </button>
    </div>
  );
}

function declaration(event) {
  if (event.hule) return event.hule.baojia == null ? "ツモ" : "ロン";
  if (event.pingju) return "流局";
  if (event.gang) return "カン";
  if (event.fulou) return meldName(event.fulou.m);
  if (event.dapai?.p?.endsWith("*")) return "リーチ";
  return null;
}

export default function Table({ session, onInspect, turn }) {
  const m = session.game.model, l = session.seat;
  const call = declaration(session.game._event);
  return (
    <section className="table" aria-label="麻雀卓">
      {[["top", 2], ["left", 3], ["right", 1]].map(([position, offset]) => (
        <Seat
          key={position}
          position={position}
          seat={(l + offset) % 4}
          session={session}
          onInspect={onInspect}
        />
      ))}
      <div className="table-center">
        <span className="round-label">
          {WINDS[m.zhuangfeng]}{m.jushu + 1}局
          {call && <span className="declaration" key={call}>{call}</span>}
        </span>
        <strong>残り <b>{m.shan.paishu}</b> 枚</strong>
        <span>{m.changbang}本場　供託 {m.lizhibang}本</span>
        <div className="dora">
          <small>ドラ表示牌</small>
          <div>
            {m.shan.baopai.map((p, i) => (
              <Tile p={p} small key={i} />
            ))}
          </div>
        </div>
        {(session.settings.reveal || session.settings.wall) && (
          <span className="training-indicator"><Eye size={13} /> 公開練習中</span>
        )}
      </div>
      <Seat session={session} seat={l} position="bottom" onInspect={onInspect}>
        {!session.roundEnd && turn && <span className="turn-label">{turn}</span>}
      </Seat>
    </section>
  );
}
