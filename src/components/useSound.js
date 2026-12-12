import { useEffect, useRef, useState } from "react";
import { createSound } from "../game/sound.js";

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
  const audio = useRef(null);
  const current = useRef(settings);
  const active = useRef(false);
  function failed() {
    warn("音を再生できません。端末の音量やブラウザの設定を確認してください。");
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
    } catch {
      failed();
    }
  }
  function cue(event) {
    if (current.current.sfx && !document.hidden) {
      try {
        audio.current?.cue(event);
      } catch {
        failed();
      }
    }
  }
  function change(field, value) {
    const next = { ...current.current, [field]: value };
    current.current = next;
    set(next);
    warn("");
    unlock();
    if (field === "sfx" && value) cue({ select: true });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      warn("音の設定を保存できません。この画面でのみ有効です。");
    }
  }
  useEffect(() => {
    function visibility() {
      if (document.hidden) audio.current?.hide()?.catch(failed);
      else if (active.current) unlock();
    }
    function hide() {
      audio.current?.hide()?.catch(failed);
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", visibility);
      audio.current?.close()?.catch(() => {});
    };
  }, []);
  return { settings, error, change, unlock, cue };
}
