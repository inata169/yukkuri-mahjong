import { createContext, useEffect, useRef, useState } from "react";
import { createSound, songs, soundDefaults } from "../game/sound.js";
import { createReader } from "../game/speech.js";

export const ReadAloud = createContext(null);
const key = "yukkuri-mahjong-sound-v1";
function volume(value, fallback) {
  return Number.isInteger(value) && value >= 0 && value <= 100 ? value : fallback;
}

export function loadSound(initial) {
  let value;
  try {
    value = JSON.parse(localStorage.getItem(key));
  } catch {}
  return {
    sfx: value?.sfx === true,
    solo: value?.solo === true,
    bgm: value?.bgm === true,
    voice: typeof value?.voice === "boolean" ? value.voice : initial.voice,
    waitVoice:
      typeof value?.waitVoice === "boolean"
        ? value.waitVoice
        : initial.waitVoice,
    song:
      typeof value?.song === "string" && Object.hasOwn(songs, value.song)
        ? value.song
        : soundDefaults.song,
    bgmVolume: volume(value?.bgmVolume, soundDefaults.bgmVolume),
    sfxVolume: volume(value?.sfxVolume, soundDefaults.sfxVolume),
    speaker: typeof value?.speaker === "string" ? value.speaker : "auto",
    rate: [0.85, 1, 1.15].includes(value?.rate) ? value.rate : 1,
  };
}

export default function useSound(initial) {
  const [settings, set] = useState(() => loadSound(initial));
  const [status, report] = useState("");
  const [error, warn] = useState("");
  const audio = useRef(null),
    reader = useRef(null),
    current = useRef(settings);
  const active = useRef(false),
    quiet = useRef(false);
  function failed(e) {
    if (e?.name === "AbortError" || document.hidden) return;
    warn("再生を開始できません。「音の設定」で試聴し直してください。");
  }
  function unlock() {
    if (
      document.hidden ||
      (!current.current.sfx && !current.current.bgm && !audio.current)
    )
      return;
    // Remember new requests even when the voice is temporarily playing alone.
    active.current = true;
    if (quiet.current) return;
    try {
      audio.current ??= createSound();
      audio.current.sync(current.current)?.catch(failed);
    } catch (e) {
      failed(e);
    }
  }
  function cue(event) {
    if (current.current.sfx && !document.hidden && !quiet.current) {
      try {
        audio.current?.cue(event)?.catch(failed);
      } catch (e) {
        failed(e);
      }
    }
  }
  function beginSpeech() {
    if (!current.current.solo) return;
    quiet.current = true;
    audio.current?.hide()?.catch(failed);
    // Request playback routing only during an explicitly isolated reading.
    let session, previous;
    try {
      session = window.navigator?.audioSession;
      if (session) {
        previous = session.type;
        session.type = "playback";
      }
    } catch {}
    return () => {
      try {
        if (previous && session?.type === "playback") session.type = previous;
      } catch {}
      quiet.current = false;
      if (active.current) unlock();
    };
  }
  function read(text) {
    if (document.hidden) return;
    reader.current ??= createReader();
    report("");
    reader.current.read(
      text,
      () =>
        warn("音声を再生できません。日本語の読み上げ設定も確認してください。"),
      { ...current.current, beginSpeech },
      report,
    );
  }
  function test(field, sample = { hule: true }) {
    warn("");
    if (field === "voice")
      return read("東が第一候補です。役やドラの評価が高くなります。");
    if (field === "bgm") audio.current?.restart();
    unlock();
    if (field === "sfx") cue(sample);
  }
  function change(field, value) {
    const next = { ...current.current, [field]: value };
    current.current = next;
    set(next);
    warn("");
    if (["rate", "speaker", "voice", "waitVoice", "solo"].includes(field)) {
      reader.current?.stop();
      report("");
    }
    unlock();
    if (field === "sfx" && value) cue({ hule: true });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      warn("音の設定を保存できません。この画面でのみ有効です。");
    }
  }
  function tryVoice(field, value) {
    change(field, value);
    test("voice");
  }
  function recover() {
    warn("");
    report("");
    reader.current?.stop();
    reader.current = null;
    audio.current?.close()?.catch(failed);
    audio.current = null;
    unlock();
    if (current.current.sfx) cue({ hule: true });
    if (!current.current.bgm && !current.current.sfx) test("voice");
  }
  useEffect(() => {
    function hide() {
      const wasActive = active.current;
      active.current = false;
      reader.current?.stop();
      active.current = wasActive;
      audio.current?.hide()?.catch(failed);
    }
    function visibility() {
      if (document.hidden) hide();
      else if (active.current) unlock();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", visibility);
      active.current = false;
      reader.current?.stop();
      audio.current?.close()?.catch(() => {});
    };
  }, []);
  return {
    settings,
    status,
    recover,
    tryVoice,
    error,
    change,
    unlock,
    cue,
    read,
    test,
    stopReading: () => reader.current?.stop(),
    dismiss: () => warn(""),
  };
}
