import { useEffect, useState } from "react";
import { songs } from "../game/sound.js";
import { japaneseVoices } from "../game/speech.js";
import { waitOptions } from "../game/waits.js";
import Tile from "./Tile.jsx";
import { LEVELS, PRESETS } from "../game/engine.js";
import { STYLES, CPU_TYPES } from "../game/strategy.js";
export default function Settings({
  settings,
  sound,
  onChange,
  onNew,
  onReplay,
  preset,
  setPreset,
  length,
  setLength,
}) {
  const [voices, setVoices] = useState(japaneseVoices);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const update = () => setVoices(japaneseVoices());
    synth?.addEventListener?.("voiceschanged", update);
    update();
    return () => synth?.removeEventListener?.("voiceschanged", update);
  }, []);
  const { speaker, rate, song } = sound.settings;
  const missing =
    speaker !== "clips" &&
    speaker !== "auto" &&
    !voices.some((v) => v.voiceURI === speaker);
  return (
    <div className="settings">
      <label>
        操作する手
        <select
          value={settings.side}
          onChange={(e) => onChange({ side: e.target.value })}
        >
          <option value="left">左手</option>
          <option value="right">右手</option>
        </select>
      </label>
      <label>
        CPUの種類
        <select
          value={settings.cpu}
          onChange={(e) => onChange({ cpu: e.target.value })}
        >
          {Object.entries(CPU_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">
        改善版はレベル3から鳴きを比較し、4・5ではスジ・壁・相手の鳴きも守備の目安にします。相手3人と自動操作に反映します。ヒントは従来の基準です。
      </p>
      <label>
        ヒントの出し方
        <select
          value={settings.hints}
          onChange={(e) => onChange({ hints: e.target.value })}
        >
          <option value="ask">聞いたときだけ</option>
          <option value="always">いつも表示</option>
          <option value="off">ヒントなし</option>
        </select>
      </label>
      <fieldset>
        <legend>画面</legend>
        {[
          ["size", "手牌"],
          ["font", "文字"],
        ].map(([k, label]) => (
          <label key={k}>
            {label}の大きさ
            <select
              value={settings[k]}
              onChange={(e) => onChange({ [k]: e.target.value })}
            >
              <option value="small">小</option>
              <option value="normal">標準</option>
              <option value="large">大</option>
            </select>
          </label>
        ))}
        <div className="size-demo" aria-label="牌の見本">
          <small>大きさの見本</small>
          {["m5", "p2", "s7", "z1"].map((p) => (
            <Tile key={p} p={p} />
          ))}
        </div>
        <label className="switch-label">
          ダークモード
          <input
            type="checkbox"
            checked={settings.dark}
            onChange={(e) => onChange({ dark: e.target.checked })}
          />
        </label>
      </fieldset>
      <fieldset>
        <legend>待ち方アシスタント</legend>
        {Object.entries(waitOptions).map(([key, [label]]) => (
          <label key={key} className="switch-label">
            {label}
            <input
              type="checkbox"
              checked={
                key === "waitVoice" ? sound.settings.waitVoice : settings[key]
              }
              disabled={key !== "coach" && !settings.coach}
              onChange={(e) => onChange({ [key]: e.target.checked })}
            />
          </label>
        ))}
        <small>
          「ヒントなし」では表示しません。「なぜ？」などで詳しい解説を開くと練習対局になります。
        </small>
      </fieldset>
      <fieldset className="sound-settings">
        <legend>音の設定</legend>
        {[
          [
            "sfx",
            "効果音",
            "牌を選ぶ音、捨てる音、リーチやあがりの合図",
            "効果音を試す",
          ],
          [
            "bgm",
            "BGM",
            "4曲から選べます。オンのまま曲を変えると、すぐに切り替わります。",
            "BGMを最初から再生",
          ],
          [
            "voice",
            "牌と解説の読み上げ",
            "手牌を選ぶと牌名を読みます。解説は「先生のひとこと」の「読み上げる」を押してください。",
            "読み上げを試す",
          ],
        ].map(([id, label, description, button]) => {
          const enabled = sound.settings[id];
          return (
            <div className="sound-choice" key={id}>
              <label className="switch-label">
                <span>
                  {label}
                  <small>{description}</small>
                </span>
                <input
                  type="checkbox"
                  aria-label={label}
                  checked={enabled}
                  onChange={(e) =>
                    id === "voice"
                      ? onChange({ voice: e.target.checked })
                      : sound.change(id, e.target.checked)
                  }
                />
              </label>
              {id === "bgm" && (
                <label>
                  曲を選ぶ
                  <select
                    value={song}
                    onChange={(e) => sound.change("song", e.target.value)}
                  >
                    {Object.entries(songs).map(([k, title]) => (
                      <option key={k} value={k}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {id === "voice" && (
                <>
                  <label>
                    読み上げる声
                    <select
                      value={missing ? "auto" : speaker}
                      onChange={(e) => sound.change("speaker", e.target.value)}
                    >
                      <option value="auto">自動 · 日本語だけを指定</option>
                      {voices.map((v, i) => (
                        <option key={i} value={v.voiceURI}>
                          {v.name}
                        </option>
                      ))}
                      <option value="clips">従来の同梱音声</option>
                    </select>
                  </label>
                  <label>
                    端末の声の速さ
                    <select
                      value={rate}
                      onChange={(e) =>
                        sound.change("rate", Number(e.target.value))
                      }
                    >
                      <option value="0.85">ゆっくり</option>
                      <option value="1">ふつう</option>
                      <option value="1.15">少し速く</option>
                    </select>
                  </label>
                  {speaker !== "clips" &&
                    (enabled || sound.settings.waitVoice) && (
                      <label className="switch-label">
                        <span>
                          声だけで読み上げる
                          <small>
                            端末の声が出ないときにオン。読み上げ中はBGMと効果音を休み、終わると元に戻します。
                          </small>
                        </span>
                        <input
                          type="checkbox"
                          aria-label="声だけで読み上げる"
                          checked={sound.settings.solo}
                          onChange={(e) =>
                            sound.tryVoice("solo", e.target.checked)
                          }
                        />
                      </label>
                    )}
                  <small>
                    待ち方の解説は端末の日本語音声を使います。牌名と先生の解説には予備の同梱音声があります。
                  </small>
                  {!voices.length && (
                    <small>
                      選べる日本語の声が見つかりません。自動では端末に日本語での読み上げを依頼します。
                    </small>
                  )}
                  {missing && (
                    <small>
                      以前選んだ声が見つからないため、自動で選びます。
                    </small>
                  )}
                </>
              )}
              {(enabled || (id === "voice" && sound.settings.waitVoice)) && (
                <button
                  type="button"
                  className="button full"
                  onClick={() => sound.test(id)}
                >
                  {button}
                </button>
              )}
            </div>
          );
        })}
        {sound.status && <small role="status">{sound.status}</small>}
        {sound.status &&
          speaker !== "clips" &&
          (sound.settings.voice || sound.settings.waitVoice) && (
            <>
              <small>
                通知が届いても無音の場合は「声だけで読み上げる」をお試しください。
              </small>
              <button
                type="button"
                className="button full"
                onClick={() => sound.tryVoice("speaker", "clips")}
              >
                同梱音声に切り替えて試す
              </button>
            </>
          )}
        {[
          sound.settings.bgm,
          sound.settings.sfx,
          sound.settings.voice,
          sound.settings.waitVoice,
        ].some(Boolean) && (
          <button type="button" className="button full" onClick={sound.recover}>
            音が出ないとき · 再生し直す
          </button>
        )}
        {sound.error && <p role="alert">{sound.error}</p>}
        <small>
          オンにすると音が出ます。次回は最初の操作でBGMが始まります。聞こえないときは、試聴中に端末の音量とBluetoothの出力先をご確認ください。
        </small>
      </fieldset>
      {settings.cpu === "improved" && (
        <fieldset>
          <legend>相手の打ち方</legend>
          {settings.styles.map((style, i) => (
            <label key={i}>
              {["こはる", "あおい", "ひなた"][i]}
              <select
                value={style}
                onChange={(e) =>
                  onChange({
                    styles: settings.styles.map((x, j) =>
                      i === j ? e.target.value : x,
                    ),
                  })
                }
              >
                {Object.entries(STYLES).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <small>
            「従来どおり」以外では終盤の残り局数・オーラスの順位・点差を考慮します。鳴きはレベル3からです。
          </small>
        </fieldset>
      )}
      <fieldset>
        <legend>CPUの強さ</legend>
        <div className="levels">
          {LEVELS.map((name, i) => (
            <button
              key={i}
              className={settings.level === i + 1 ? "chosen" : ""}
              aria-pressed={settings.level === i + 1}
              onClick={() => onChange({ level: i + 1 })}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <p>{LEVELS[settings.level - 1]}</p>
        <small>
          次の判断から反映します。自分の席の自動操作はレベル5です。対戦段位を示すものではありません。
        </small>
      </fieldset>
      <label>
        進む速さ
        <select
          value={settings.speed}
          onChange={(e) => onChange({ speed: Number(e.target.value) })}
        >
          <option value="1500">ゆっくり</option>
          <option value="850">ふつう</option>
          <option value="250">はやい</option>
        </select>
      </label>
      <fieldset>
        <legend>見て学ぶ・チート練習</legend>
        <label className="switch-label">
          <span>相手の手牌を公開</span>
          <input
            type="checkbox"
            checked={settings.reveal}
            onChange={(e) => onChange({ reveal: e.target.checked })}
          />
        </label>
        <label className="switch-label">
          <span>山の残り牌を公開</span>
          <input
            type="checkbox"
            checked={settings.wall}
            onChange={(e) => onChange({ wall: e.target.checked })}
          />
        </label>
        <small>公開しても、CPUとヒントは非公開情報を使いません。</small>
        <button className="button full" onClick={onReplay}>
          この局を同じ配牌からやり直す
        </button>
      </fieldset>
      <fieldset>
        <legend>新しく始める</legend>
        <label>
          対局の長さ
          <select
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
          >
            <option value="1">東風戦（東場）</option>
            <option value="2">半荘戦（東場＋南場）</option>
          </select>
        </label>
        <label>
          配牌
          <select value={preset} onChange={(e) => setPreset(e.target.value)}>
            {Object.entries(PRESETS).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">
          現在の対局を終了して、新しい対局に切り替えます。
        </p>
        <button className="button primary full" onClick={onNew}>
          新しい対局を始める
        </button>
      </fieldset>
      <p className="muted">
        採用ルール：25,000点持ち、赤5各1枚、喰いタンあり、後付けあり、ダブロンあり、喰い替えなし。親は和了・テンパイで連荘、延長戦なしです。
      </p>
    </div>
  );
}
