import { sequenceRoutes, wallSources, safetyReason } from "../game/defense.js";
import { isSafe } from "../game/advice.js";
import { WINDS, tileName } from "../game/tiles.js";
import Tile from "./Tile.jsx";

function Pair({ tiles }) {
  return (
    <span className="guard-pair">
      {tiles.map((p) => (
        <Tile key={p} p={p} small />
      ))}
    </span>
  );
}

export function SujiExample() {
  return (
    <div className="guard-lesson">
      <strong>例　相手が4萬を捨てていたら</strong>
      <p>
        <Pair tiles={["m2", "m3"]} /> なら、1萬か4萬で完成。
      </p>
      <p>
        <Pair tiles={["m5", "m6"]} /> なら、4萬か7萬で完成。
      </p>
      <p>
        どちらも4萬が待ちに入るため、フリテンです。自分の待ち牌を1種類でも捨てた人は、ほかの待ち牌でもロンできません。
      </p>
      <p>
        たとえば1萬を2枚持って、もう1枚の1萬を待つ形には4萬が関係しないことがあります。
      </p>
      <strong>例　2萬が4枚見えていたら</strong>
      <p>
        相手は手の中に2萬を持てないので、2萬と3萬を使って1萬を待つことはできません。これが「壁」です。
      </p>
    </div>
  );
}

export function WallLesson({ player, p, seen }) {
  const routes = sequenceRoutes(p, seen);
  const walls = [...new Set(routes.flatMap((r) => r.walls))];
  if (!walls.length) return null;
  return (
    <div className="guard-lesson">
      {walls.map((t) => (
        <div key={t}>
          <strong>壁 · {tileName(t)}が4枚見えます</strong>
          <p>{wallSources(player, t).join("、")}</p>
          {routes
            .filter((r) => r.walls.includes(t))
            .map((r) => (
              <p key={r.pair.join("")}>
                <Pair tiles={r.pair} /> この2枚を持って{tileName(p)}
                を待つことはできません。
              </p>
            ))}
        </div>
      ))}
      <small>
        鳴かれた牌は鳴いた人の組に数えます。別の待ち方には注意しましょう。
      </small>
    </div>
  );
}

export function SeatLesson({ player, p, seat, seen }) {
  if (isSafe(player, seat, p) || p[0] === "z")
    return <p>{safetyReason(player, seat, p)}</p>;
  const routes = sequenceRoutes(p, seen, player.model.he[seat]).filter(
    (r) => r.end,
  );
  const blocked = routes.filter((r) => r.suji);
  if (!blocked.length)
    return (
      <p>
        {routes.every((r) => r.walls.length)
          ? "両面待ちは壁で除けます。ほかの待ち方は要注意です。"
          : "この人の捨て牌だけでは、両面待ちを除けません。"}
      </p>
    );
  return (
    <div className="guard-lesson">
      <strong>
        {blocked.length < routes.length
          ? "片スジ"
          : routes.length === 2
            ? "両スジ"
            : "スジ"}{" "}
        · {blocked.map((r) => tileName(r.end)).join("・")}を捨てています
      </strong>
      {blocked.map((r) => (
        <p key={r.end}>
          <Pair tiles={r.pair} /> なら{tileName(p)}と{tileName(r.end)}待ち。
          {tileName(r.end)}を自分で捨てたので、フリテンで{tileName(p)}
          でもロンできません。
        </p>
      ))}
      {routes
        .filter((r) => !r.suji && !r.walls.length)
        .map((r) => (
          <p key={r.end}>
            <Pair tiles={r.pair} /> で{tileName(p)}と{tileName(r.end)}
            を待つ形は除けません。
          </p>
        ))}
      <small>同じ牌を重ねる待ち（単騎・双碰）にはスジが効きません。</small>
    </div>
  );
}

export function SelectedGuard({ player, guide, p }) {
  const routes = sequenceRoutes(p, guide.seen).filter(
    (r) => r.end && !r.walls.length,
  );
  const safe = guide.seats.filter((i) => isSafe(player, i, p));
  return (
    <details className="deal-help guard-focus">
      <summary>
        {tileName(p)}の守り方 · 安全を確認できた相手 {safe.length}人
      </summary>
      <p>
        まず、この牌でロンされない相手を確認します。スジと壁だけでは安全と決まりません。
      </p>
      {safe.length < 3 && routes.length > 0 && (
        <div className="guard-lesson">
          <strong>両面待ちなら、どの牌を探す？</strong>
          {routes.map((r) => (
            <p key={r.end}>
              <Pair tiles={r.pair} /> の両端は{tileName(p)}と{tileName(r.end)}
              。相手の捨て牌に{tileName(r.end)}
              があれば、この形でのロンはありません。
            </p>
          ))}
        </div>
      )}
      {[
        ...guide.ready,
        ...guide.seats.filter((i) => !guide.ready.includes(i)),
      ].map((i) => (
        <div key={i} className="risk-person">
          <strong>
            {WINDS[i]}家 {guide.ready.includes(i) ? "· リーチ" : ""}　
            {safe.includes(i) ? "通る" : "要注意"}
          </strong>
          <SeatLesson player={player} p={p} seat={i} seen={guide.seen} />
        </div>
      ))}
      {safe.length < 3 && (
        <WallLesson player={player} p={p} seen={guide.seen} />
      )}
    </details>
  );
}
