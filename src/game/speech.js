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

export function createReader() {
  let audio,
    request = 0,
    utterance;
  function stop() {
    request++;
    audio?.pause();
    if (utterance) window.speechSynthesis?.cancel();
    utterance = null;
  }
  function read(text, failed) {
    stop();
    const id = request;
    function fallback() {
      if (id !== request) return;
      try {
        const synth = window.speechSynthesis;
        const msg = new window.SpeechSynthesisUtterance(spoken(text));
        utterance = msg;
        msg.lang = "ja-JP";
        msg.rate = 0.9;
        const voice = synth.getVoices().find((v) => /^ja(-|_|$)/i.test(v.lang));
        if (voice) msg.voice = voice;
        msg.onend = () => {
          if (id === request) utterance = null;
        };
        msg.onerror = () => {
          if (id === request) failed();
        };
        if (synth.paused) synth.resume();
        synth.speak(msg);
      } catch {
        failed();
      }
    }
    try {
      const parts = readingParts(text);
      if (!parts || !window.Audio) return fallback();
      audio ??= new window.Audio();
      audio.playsInline = true;
      const data = parts.map((part) => atob(clips[part])).join("");
      audio.src = "data:audio/mpeg;base64," + btoa(data);
      audio.play()?.catch(fallback);
    } catch {
      fallback();
    }
  }
  return { read, stop };
}
