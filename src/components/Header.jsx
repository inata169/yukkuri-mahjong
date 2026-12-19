import {
  BookOpen, ChartColumnIncreasing, Cpu, GraduationCap, Settings, Volume2, VolumeX,
} from "lucide-react";
import Tile from "./Tile.jsx";

const menu = [
  ["tutor", "家庭教師", GraduationCap],
  ["records", "成績", ChartColumnIncreasing],
  ["comparison", "CPU比較", Cpu],
  ["guide", "役の手引き", BookOpen],
  ["settings", "練習設定", Settings],
];

export default function Header({ audio, open }) {
  const enabled = (audio.bgm && audio.bgmVolume > 0) ||
    (audio.sfx && audio.sfxVolume > 0) || audio.voice || audio.waitVoice;
  const Speaker = enabled ? Volume2 : VolumeX;
  return (
    <header className="app-header">
      <div className="brand">
        <span aria-hidden="true"><Tile p="z7" /></span>
        <h1>ゆっくり麻雀</h1>
        <span aria-hidden="true" className="blossom">✿</span>
      </div>
      <nav aria-label="メニュー">
        {menu.map(([type, label, Icon]) => (
          <button key={type} className="header-button" onClick={() => open({ type })}>
            <Icon aria-hidden="true" strokeWidth={1.7} />
            {label}
          </button>
        ))}
      </nav>
      <button
        className="audio-button"
        aria-label="音の設定"
        title="音の設定"
        onClick={() => open({ type: "sound" })}
      >
        <Speaker aria-hidden="true" />
      </button>
    </header>
  );
}
