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
export function speak(text) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  const msg = new SpeechSynthesisUtterance(spoken(text));
  msg.lang = "ja-JP";
  msg.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(msg);
}
