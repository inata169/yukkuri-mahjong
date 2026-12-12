// Short original electric-piano loop and wood-block cues, generated locally.
export function musicBuffer(ctx) {
  const hz = 22050,
    beat = 0.8,
    length = beat * 32;
  const buffer = ctx.createBuffer(1, Math.round(hz * length), hz);
  const pcm = buffer.getChannelData(0);
  function note(start, key, volume, duration) {
    const omega = 2 * Math.PI * 440 * 2 ** ((key - 69) / 12);
    const offset = Math.round(hz * beat * start);
    for (let i = 0; i < duration * hz; i++) {
      const t = i / hz,
        phase = omega * t;
      const env =
        Math.min(1, t * 60) *
        Math.exp((-4 * t) / duration) *
        Math.min(1, (duration - t) * 24);
      pcm[(offset + i) % pcm.length] +=
        volume *
        env *
        (Math.sin(phase) +
          0.19 * Math.sin(phase * 2.003) +
          0.05 * Math.sin(phase * 3));
    }
  }
  const chords = [
    [48, 55, 64, 71],
    [43, 55, 62, 69],
    [45, 52, 60, 67],
    [41, 53, 60, 69],
    [40, 55, 59, 67],
    [45, 52, 60, 67],
    [38, 53, 60, 65],
    [43, 53, 62, 69],
  ];
  const melody = [
    [76, 79],
    [74, 72],
    [71, 72],
    [69, 67],
    [71, 76],
    [72, 69],
    [65, 69],
    [67, 74],
  ];
  chords.forEach(([root, a, b, c], bar) => {
    const at = 4 * bar;
    note(at, root, 0.13, 3.8);
    note(at + 0.5, a, 0.08, 2.5);
    note(at + 1, b, 0.08, 2.6);
    note(at + 2, c, 0.06, 2.8);
    note(at + (bar % 2 ? 0 : 1.5), melody[bar][0], 0.095, 2.5);
    note(at + 3, melody[bar][1], 0.068, 2.2);
  });
  return buffer;
}

export function createSound() {
  let context, music, loop, effects;
  function stopMusic() {
    if (loop) {
      loop.stop();
      loop.disconnect();
      loop = null;
    }
  }
  function sync({ bgm, sfx }) {
    if (!bgm) stopMusic();
    if (!bgm && !sfx) {
      if (effects) effects.gain.value = 0;
      return;
    }
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      context = new Audio();
      effects = context.createGain();
      effects.connect(context.destination);
    }
    effects.gain.value = sfx ? 0.16 : 0;
    if (bgm && !loop) {
      music ??= musicBuffer(context);
      loop = context.createBufferSource();
      loop.buffer = music;
      loop.loop = true;
      const level = context.createGain();
      level.gain.value = 0.22;
      loop.connect(level);
      level.connect(context.destination);
      loop.start();
    }
    if (context.state !== "running") return context.resume();
  }
  function cue(event) {
    if (!context || !effects.gain.value || context.state !== "running") return;
    const notes = event.hule
      ? [523, 659, 784]
      : event.dapai?.p.endsWith("*")
        ? [660, 880]
        : event.fulou || event.gang
          ? [440, 554]
          : event.dapai
            ? [750]
            : event.select
              ? [1150]
              : [];
    notes.forEach((freq, i) => {
      const start = context.currentTime + i * 0.104,
        short = notes.length === 1;
      const oscillator = context.createOscillator(),
        gain = context.createGain();
      oscillator.type = short ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(freq, start);
      if (short)
        oscillator.frequency.exponentialRampToValueAtTime(
          freq * 0.55,
          start + 0.035,
        );
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(short ? 0.8 : 0.42, start + 0.003);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        start + (short ? 0.08 : 0.55),
      );
      oscillator.connect(gain);
      gain.connect(effects);
      oscillator.start(start);
      oscillator.stop(start + (short ? 0.09 : 0.56));
    });
  }
  return {
    sync,
    cue,
    hide() {
      stopMusic();
      return context?.suspend();
    },
    close() {
      stopMusic();
      return context?.close();
    },
  };
}
