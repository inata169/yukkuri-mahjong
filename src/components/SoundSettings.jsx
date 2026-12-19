import { useEffect, useId, useState } from "react";
import {
  AudioLines,
  Check,
  Coffee,
  Flower2,
  Leaf,
  Moon,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Speech,
} from "lucide-react";
import { songs } from "../game/sound.js";
import { japaneseVoices } from "../game/speech.js";
import "./sound-settings.css";

const trackIcons = {
  dusk: Flower2,
  piano: Leaf,
  garden: Moon,
  cafe: Coffee,
  stars: Sparkles,
};

const samples = [
  ["選択", { select: true }],
  ["打牌", { dapai: { p: "p2" } }],
  ["リーチ", { dapai: { p: "p2*" } }],
  ["あがり", { hule: true }],
];

function Channel({ sound, field, label, icon: Icon, onChange }) {
  const id = useId();
  const volume = field + "Volume";
  const level = sound.settings[volume];
  const enabled = sound.settings[field];
  return (
    <div className="mixer-channel">
      <label className="mixer-name" htmlFor={id}>
        <Icon aria-hidden="true" size={20} />
        {label}
      </label>
      {field !== "voice" && (
        <div className="mixer-volume">
          <input
            aria-label={label + "の音量"}
            type="range"
            min="0"
            max="100"
            value={level}
            aria-valuetext={level + "%"}
            onChange={(e) => sound.change(volume, e.target.valueAsNumber)}
          />
          <span>{level}%</span>
        </div>
      )}
      <label className="switch-label">
        <input
          id={id}
          type="checkbox"
          aria-label={label}
          checked={enabled}
          onChange={(e) => onChange(e.target.checked)}
        />
      </label>
    </div>
  );
}

function Tracks({ sound }) {
  const name = useId();
  return (
    <div className="mixer-tracks" role="radiogroup" aria-label="曲を選ぶ">
      {Object.entries(songs).map(([key, title]) => {
        const [track, instrument] = title.split(" · ");
        const Icon = trackIcons[key] ?? Music;
        return (
          <label key={key}>
            <input
              type="radio"
              name={name}
              value={key}
              aria-label={title}
              checked={key === sound.settings.song}
              onChange={() => sound.change("song", key)}
            />
            <span className="mixer-track">
              <Icon size={20} aria-hidden="true" />
              <b>{track}</b>
              <small>{instrument}</small>
              <Check className="track-check" size={16} aria-hidden="true" />
            </span>
          </label>
        );
      })}
    </div>
  );
}

function Voices({ sound }) {
  const [voices, setVoices] = useState(japaneseVoices);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const update = () => setVoices(japaneseVoices());
    synth?.addEventListener?.("voiceschanged", update);
    update();
    return () => synth?.removeEventListener?.("voiceschanged", update);
  }, []);
  const { speaker, rate, voice, waitVoice, solo } = sound.settings;
  const enabled = voice || waitVoice;
  const missing =
    speaker !== "clips" &&
    speaker !== "auto" &&
    !voices.some((v) => v.voiceURI === speaker);
  return (
    <>
      <div className="mixer-voices">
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
            onChange={(e) => sound.change("rate", Number(e.target.value))}
          >
            <option value="0.85">ゆっくり</option>
            <option value="1">ふつう</option>
            <option value="1.15">少し速く</option>
          </select>
        </label>
      </div>
      {missing && (
        <small>以前選んだ声が見つからないため、自動で選びます。</small>
      )}
      {enabled && (
        <>
          <small>
            {voice &&
              "手牌を選ぶと牌名を読みます。先生の解説は「読み上げる」を押してください。"}
            待ち方の解説には端末の日本語音声が必要です。
          </small>
          {speaker !== "clips" && (
            <>
              {!voices.length && (
                <small>
                  選べる日本語の声が見つかりません。自動では端末に日本語での読み上げを依頼します。
                </small>
              )}
              <label className="switch-label">
                <span>
                  声だけで読み上げる
                  <small>読み上げ中はBGMと効果音を一時停止します。</small>
                </span>
                <input
                  type="checkbox"
                  aria-label="声だけで読み上げる"
                  checked={solo}
                  onChange={(e) => sound.tryVoice("solo", e.target.checked)}
                />
              </label>
            </>
          )}
          <button className="button full" onClick={() => sound.test("voice")}>
            <Play size={16} aria-hidden="true" />
            読み上げを試す
          </button>
        </>
      )}
      {sound.status && <small role="status">{sound.status}</small>}
      {sound.status && enabled && speaker !== "clips" && (
        <>
          <small>
            通知が届いても無音の場合は「声だけで読み上げる」をお試しください。
          </small>
          <button
            className="button full"
            onClick={() => sound.tryVoice("speaker", "clips")}
          >
            同梱音声に切り替えて試す
          </button>
        </>
      )}
    </>
  );
}

export default function SoundSettings({ sound, onChange }) {
  const { bgm, bgmVolume, sfx, sfxVolume, voice, waitVoice } = sound.settings;
  return (
    <div className="sound-settings">
      <div className="mixer-section">
        <Channel
          sound={sound}
          field="bgm"
          label="BGM"
          icon={Music}
          onChange={(value) => sound.change("bgm", value)}
        />
        <Tracks sound={sound} />
        {!bgmVolume ? (
          <small>音量が0%のため、BGMは聞こえません。</small>
        ) : bgm ? (
          <div className="mixer-restart">
            <small>次回は最初の操作で再生します。</small>
            <button className="button" onClick={() => sound.test("bgm")}>
              <RotateCcw size={16} aria-hidden="true" />
              BGMを最初から再生
            </button>
          </div>
        ) : (
          <small>BGMをオンにすると、選んだ曲が流れます。</small>
        )}
      </div>
      <div className="mixer-section">
        <Channel
          sound={sound}
          field="sfx"
          label="効果音"
          icon={AudioLines}
          onChange={(value) => sound.change("sfx", value)}
        />
        {!sfxVolume ? (
          <small>音量が0%のため、効果音は聞こえません。</small>
        ) : sfx ? (
          <div className="mixer-samples" role="group" aria-label="効果音を試す">
            {samples.map(([label, sample]) => (
              <button
                key={label}
                className="button"
                aria-label={label + "の音を試す"}
                onClick={() => sound.test("sfx", sample)}
              >
                <Play size={15} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        ) : (
          <small>オンにすると、牌の音やリーチの合図を試せます。</small>
        )}
      </div>
      <div className="mixer-section">
        <Channel
          sound={sound}
          field="voice"
          label="牌と解説の読み上げ"
          icon={Speech}
          onChange={(value) => onChange({ voice: value })}
        />
        <Voices sound={sound} />
      </div>
      {sound.error && <p role="alert">{sound.error}</p>}
      {(bgm || sfx || voice || waitVoice) && (
        <div className="mixer-section">
          <button className="button full" onClick={sound.recover}>
            音が出ないとき · 再生し直す
          </button>
          <small>
            聞こえないときは端末の音量とBluetoothの出力先もご確認ください。
          </small>
        </div>
      )}
    </div>
  );
}
