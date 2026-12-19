import { createContext, useContext } from "react";
import { normalize, tileFile, tileName } from "../game/tiles.js";
import back from "../art/back.webp?inline";
export const Match = createContext(null);
export default function Tile({
  p,
  small = false,
  selected = false,
  onClick,
  disabled = false,
  label,
  className = "",
}) {
  const match = normalize(useContext(Match)) === normalize(p);
  const props = {
    className: `tile ${match ? "matching" : ""} ${small ? "tile-small" : ""} ${selected ? "selected" : ""} ${className}`,
    title: tileName(p),
    "data-back": p === "_" || undefined,
  };
  const face = tileFile(p);
  const src = face === "Back"
    ? back
    : globalThis.__MAHJONG_ASSETS?.[face] || `${import.meta.env.BASE_URL}tiles/${face}.svg`;
  const picture = (
    <img src={src} alt={onClick ? "" : tileName(p)} draggable="false" />
  );
  return onClick ? (
    <button
      {...props}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label || `${tileName(p)}を選ぶ`}
      aria-pressed={selected}
    >
      {picture}
    </button>
  ) : (
    <span {...props}>{picture}</span>
  );
}
