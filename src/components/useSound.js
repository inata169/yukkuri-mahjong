import { createContext, useEffect, useRef, useState } from "react";
import { createSound } from "../game/sound.js";
import { createReader } from "../game/speech.js";

export const ReadAloud = createContext(null);
const key = "yukkuri-mahjong-sound-v1";
function load() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return { sfx: value?.sfx === true, bgm: value?.bgm === true };
  } catch {
    return { sfx: false, bgm: false };
  }
}

export default function useSound() {
  const [settings, set] = useState(load);
  const [error, warn] = useState("");
  const audio = useRef(null),
    reader = useRef(null),
    current = useRef(settings);
  const active = useRef(false);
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
    try {
      active.current = true;
      audio.current ??= createSound();
      audio.current.sync(current.current)?.catch(failed);
    } catch (e) {
      failed(e);
    }
  }
  function cue(event) {
    if (current.current.sfx && !document.hidden) {
      try {
        audio.current?.cue(event)?.catch(failed);
      } catch (e) {
        failed(e);
      }
    }
  }
  function read(text) {
    if (document.hidden) return;
    reader.current ??= createReader();
    reader.current.read(text, () =>
      warn("音声を再生できません。日本語の読み上げ設定も確認してください。"),
    );
  }
  function test(field) {
    warn("");
    if (field === "voice") return read("東が第一候補です。");
    if (field === "bgm") audio.current?.restart();
    unlock();
    if (field === "sfx") cue({ hule: true });
  }
  function change(field, value) {
    const next = { ...current.current, [field]: value };
    current.current = next;
    set(next);
    warn("");
    unlock();
    if (field === "sfx" && value) cue({ hule: true });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      warn("音の設定を保存できません。この画面でのみ有効です。");
    }
  }
  useEffect(() => {
    function hide() {
      reader.current?.stop();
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
      reader.current?.stop();
      audio.current?.close()?.catch(() => {});
    };
  }, []);
  return {
    settings,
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
