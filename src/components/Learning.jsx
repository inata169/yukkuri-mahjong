import {
  ChartNoAxesColumnIncreasing, CircleHelp, Eye, Hand, Lightbulb,
  MessageCircle, Pause, Play, StepForward, Undo2,
} from "lucide-react";
import { LEVELS } from "../game/engine.js";
import { CPU_TYPES } from "../game/strategy.js";

function Divider() {
  return <div className="divider" aria-hidden="true">✿</div>;
}

export default function Learning({
  session, onPrompt, onWhy, mode, paused, onMode, onPause,
  onStep, onUndo, onSettings, onWall,
}) {
  const { level, cpu, hints, reveal, wall } = session.settings;
  return (
    <aside className="learning" aria-label="対局サポート">
      <h2>対局サポート</h2>
      <label className="level">
        <ChartNoAxesColumnIncreasing aria-hidden="true" /> レベル
        <select
          value={level}
          title={CPU_TYPES[cpu] + " · " + LEVELS[level - 1]}
          onChange={(e) => onSettings({ level: Number(e.target.value) })}
        >
          {LEVELS.map((name, i) => (
            <option key={name} value={i + 1}>{i + 1} · {name}</option>
          ))}
        </select>
      </label>
      <div className="learning-buttons">
        <button className="button" onClick={onPrompt}>
          <MessageCircle /> AIに相談
        </button>
        <button className="button" onClick={onWhy}>
          <CircleHelp /> なぜ、あがれない？
        </button>
      </div>
      <Divider />
      <div className="playback">
        <h3>見て学ぶ</h3>
        <button className="button watch" onClick={onMode}>
          {mode === "auto" ? (
            <><Hand /> ここから自分で打つ</>
          ) : (
            <><Play fill="currentColor" /> 自動で観戦</>
          )}
        </button>
        <div className="playback-row">
          <button className="button" onClick={onPause}>
            {paused ? <Play /> : <Pause fill="currentColor" />}
            {paused ? "再開" : "一時停止"}
          </button>
          <button
            className="button"
            onClick={onStep}
            disabled={session.finished}
            title="この1手だけ自動で打ちます"
          >
            <StepForward fill="currentColor" /> 1手進める
          </button>
        </div>
        <button className="button" disabled={!session.history.length} onClick={onUndo}>
          <Undo2 /> 1手戻す
        </button>
      </div>
      <Divider />
      <div className="quick-bar">
        <label>
          <Lightbulb aria-hidden="true" /> ヒント
          <select
            aria-label="ヒント設定"
            value={hints}
            onChange={(e) => onSettings({ hints: e.target.value })}
          >
            <option value="ask">聞いたときだけ</option>
            <option value="always">いつも表示</option>
            <option value="off">なし</option>
          </select>
        </label>
        <label className="quick-toggle">
          <Eye aria-hidden="true" /> 手牌公開
          <input
            aria-label="相手の手牌を公開"
            type="checkbox"
            checked={reveal}
            onChange={(e) => onSettings({ reveal: e.target.checked })}
          />
        </label>
        {wall && <button className="button" onClick={onWall}>山を見る</button>}
      </div>
    </aside>
  );
}
