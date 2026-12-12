export function speak(text) {
  if (!window.speechSynthesis) return;
  const msg = new SpeechSynthesisUtterance(
    text.replace(/萬/g, "マン").replace(/筒/g, "ピン").replace(/索/g, "ソウ"),
  );
  msg.lang = "ja-JP";
  msg.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(msg);
}
