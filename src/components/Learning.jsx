import {
  MessageCircle,
  Play,
  Pause,
  StepForward,
  Undo2,
  Hand,
  HelpCircle,
} from "lucide-react";
import { LEVELS } from "../game/engine.js";
import { CPU_TYPES } from "../game/strategy.js";

export default function Learning({
  session,
  onPrompt,
  onWhy,
  mode,
  paused,
  onMode,
  onPause,
  onStep,
  onUndo,
  onSettings,
}) {
  return (
    <aside className="learning">
      <div className="section-heading">
        <h2>対局サポート</h2>
        <button className="level-button" onClick={onSettings}>
          レベル {session.settings.level}
        </button>
      </div>
      <div className="learning-buttons">
        <button className="button ai-button" onClick={onPrompt}>
          <MessageCircle size={19} />
          AIに相談
        </button>
        <button className="button" onClick={onWhy}>
          <HelpCircle size={17} /> なぜ、あがれない？
        </button>
      </div>
      <div className="playback">
        <h3>見て学ぶ・自分で打つ</h3>
        <button
          className={`button ${mode === "auto" ? "primary" : ""}`}
          onClick={onMode}
        >
          {mode === "auto" ? (
            <>
              <Hand size={18} />
              ここから自分で打つ
            </>
          ) : (
            <>
              <Play size={18} />
              自動で観戦
            </>
          )}
        </button>
        <div className="playback-row">
          <button className="button" onClick={onPause}>
            {paused ? <Play size={17} /> : <Pause size={17} />}{" "}
            {paused ? "再開" : "一時停止"}
          </button>
          <button
            className="button"
            onClick={onStep}
            disabled={session.finished}
          >
            <StepForward size={17} />
            1手進める
          </button>
        </div>
        <button
          className="text-button"
          disabled={!session.history.length}
          onClick={onUndo}
        >
          <Undo2 size={17} />
          1手戻す
        </button>
        <small className="muted">
          1手進めると、その場面だけおまかせで進みます。
        </small>
      </div>
      <div className="learning-foot">
        {CPU_TYPES[session.settings.cpu]} レベル{session.settings.level} ·{" "}
        {LEVELS[session.settings.level - 1]}
        <br />
        制限時間なし · この端末に自動保存
      </div>
    </aside>
  );
}
