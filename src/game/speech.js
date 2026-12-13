import clips from "./readings.json" with { type: "json" };
const honors = {
  東: "トン",
  南: "ナン",
  西: "シャー",
  北: "ペー",
  白: "ハク",
  發: "ハツ",
  中: "チュン",
};
export function spoken(text) {
  return text
    .replace(/[東南西北白發中](?![一-龥])/g, (c) => honors[c])
    .replace(
      /([1-9])([萬筒索])/g,
      (_, n, s) =>
        [
          "",
          "イー",
          "リャン",
          "サン",
          "スー",
          "ウー",
          "ロー",
          "チー",
          "パー",
          "キュー",
        ][+n] + { 萬: "マン", 筒: "ピン", 索: "ソウ" }[s],
    );
}

// Match whole tile names before numbers. The clips have matching sample rates,
// mono frames and no file tags, so the whole sentence plays with a single tap.
const words = Object.keys(clips)
  .filter((key) => !/^\d+$/.test(key))
  .sort((a, b) => b.length - a.length);
export function readingParts(text) {
  const parts = [];
  while (text) {
    if (text.startsWith("・")) {
      text = text.slice(1);
      continue;
    }
    const word = words.find((key) => text.startsWith(key));
    if (word) {
      parts.push(word);
      text = text.slice(word.length);
      continue;
    }
    const digits = text.match(/^\d+(?=枚)/)?.[0];
    if (!digits || Number(digits) > 136) return null;
    let n = Number(digits);
    if (n >= 100) {
      parts.push("100");
      n -= 100;
    }
    if (n >= 10) parts.push(String(n - (n % 10)));
    if (n % 10) parts.push(String(n % 10));
    text = text.slice(digits.length);
  }
  return parts.length ? parts : null;
}

// Keep the entire explanation in one utterance for natural Japanese prosody.
export function narration(text) {
  return spoken(text)
    .replace(/^([^。]+)が第一候補です。/, "おすすめは、$1です。")
    .replace(
      /役やドラの評価が高くなります。/g,
      "役やドラを活かしやすくなります。",
    )
    .replace(
      /見えている牌から、守備面で有利と見ています。/g,
      "見えている牌から考えると、守りにも向いています。",
    )
    .replace(/([東南西北白發中])切り/g, (_, c) => honors[c] + "切り")
    .replace(/切りより受け入れは/g, "を切る場合より、受け入れは")
    .replace(/を切る場合より受け入れが/g, "を切る場合より、受け入れが")
    .replace(/赤ウ/g, "アカウ")
    .replace(
      /(イー|リャン|サン|スー|ウー|ロー|チー|パー|キュー)ソウ/g,
      "$1ソー",
    )
    .replace(/手牌/g, "テハイ")
    .replace(/捨て牌/g, "ステハイ")
    .replace(/待ち牌/g, "マチハイ")
    .replace(/字牌/g, "ジハイ")
    .replace(/数牌/g, "シューパイ")
    .replace(/打牌/g, "ダハイ")
    .replace(/牌/g, "ハイ")
    .replace(/役やドラ/g, "ヤクやドラ")
    .replace(/役が/g, "ヤクが")
    .replace(/リーチ者全員/g, "リーチした人、全員")
    .replace(/・/g, "、");
}

export function japaneseVoices() {
  try {
    return window.speechSynthesis
      .getVoices()
      .filter((v) => /^ja(-|_|$)/i.test(v.lang));
  } catch {
    return [];
  }
}

export function createReader() {
  let audio,
    request = 0,
    utterance,
    timer;
  function stop() {
    request++;
    clearTimeout(timer);
    audio?.pause();
    if (utterance) window.speechSynthesis?.cancel();
    utterance = null;
  }
  function read(text, failed, options = {}, report = () => {}) {
    stop();
    const id = request;
    const parts = readingParts(text);
    const voices = japaneseVoices();
    const voice =
      voices.find((v) => v.voiceURI === options.speaker) ||
      voices.find((v) => v.default) ||
      voices.find((v) => v.localService) ||
      voices[0];
    let mediaTried = false,
      speechTried = false;
    function media() {
      if (id !== request) return;
      if (mediaTried || !parts || !window.Audio)
        return speechTried ? failed() : speak();
      mediaTried = true;
      try {
        audio ??= new window.Audio();
        audio.playsInline = true;
        const data = parts.map((part) => atob(clips[part])).join("");
        audio.src = "data:audio/mpeg;base64," + btoa(data);
        const started = audio.play();
        Promise.resolve(started).then(() => {
          if (id === request) report("同梱音声で再生");
        }, speak);
      } catch {
        speak();
      }
    }
    function speak() {
      if (id !== request) return;
      if (speechTried) return failed();
      speechTried = true;
      const synth = window.speechSynthesis;
      try {
        const msg = new window.SpeechSynthesisUtterance(narration(text));
        utterance = msg;
        msg.lang = "ja-JP";
        msg.rate = options.rate ?? 1;
        if (voice) msg.voice = voice;
        const valid = () => id === request && utterance === msg;
        msg.onstart = () => {
          if (!valid()) return;
          clearTimeout(timer);
          report((voice?.name || "端末の日本語音声") + "で読み上げ");
        };
        msg.onend = () => {
          if (!valid()) return;
          clearTimeout(timer);
          utterance = null;
        };
        msg.onerror = () => {
          if (!valid()) return;
          clearTimeout(timer);
          utterance = null;
          media();
        };
        if (synth.paused) synth.resume();
        timer = setTimeout(() => {
          if (!valid() || synth.speaking) return;
          utterance = null;
          synth.cancel();
          media();
        }, 2500);
        synth.speak(msg);
      } catch {
        clearTimeout(timer);
        utterance = null;
        media();
      }
    }
    if (
      parts &&
      (options.speaker === "clips" ||
        !window.speechSynthesis ||
        !window.SpeechSynthesisUtterance)
    )
      media();
    else speak();
  }
  return { read, stop };
}
