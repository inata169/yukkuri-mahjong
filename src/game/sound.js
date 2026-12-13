// Short original electric-piano loop and wood-block cues, generated locally.
const hz = 22050,
  beat = 0.8,
  sampleCount = Math.round(hz * beat * 32);
function renderMusic(pcm) {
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
}
export function musicBuffer(ctx) {
  const buffer = ctx.createBuffer(1, sampleCount, hz);
  renderMusic(buffer.getChannelData(0));
  return buffer;
}

// Use a media element for the music so that it can start from a tap
// even when the effects AudioContext is interrupted.
export function pianoTrack() {
  const pcm = new Float32Array(sampleCount);
  renderMusic(pcm);
  const bytes = pcm.length * 2;
  const wav = new DataView(new ArrayBuffer(44 + bytes));
  function tag(offset, value) {
    for (let i = 0; i < 4; i++) wav.setUint8(offset + i, value.charCodeAt(i));
  }
  tag(0, "RIFF");
  wav.setUint32(4, 36 + bytes, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, hz, true);
  wav.setUint32(28, hz * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  tag(36, "data");
  wav.setUint32(40, bytes, true);
  pcm.forEach((v, i) =>
    wav.setInt16(44 + 2 * i, Math.round(v * 0.55 * 32767), true),
  );
  return new Blob([wav], { type: "audio/wav" });
}

export function createSound() {
  let context, music, loop, effects, resuming;
  let track,
    url,
    generation = 0;
  function stopMusic() {
    track?.pause();
    if (loop) {
      loop.stop();
      loop.disconnect();
      loop = null;
    }
  }
  function sync({ bgm, sfx }) {
    let playing;
    if (bgm && window.Audio) {
      if (!track) {
        url = URL.createObjectURL(pianoTrack());
        track = new window.Audio(url);
        track.loop = true;
        track.playsInline = true;
      }
      if (track.paused) playing = track.play();
    }
    if (!sfx) {
      generation++;
      if (effects) effects.gain.value = 0;
    }
    if (!bgm) stopMusic();
    if ((!bgm || track) && !sfx) return playing;
    if (!context || context.state === "closed") {
      const Audio = window.AudioContext || window.webkitAudioContext;
      context = new Audio();
      effects = context.createGain();
      effects.connect(context.destination);
    }
    effects.gain.value = sfx ? 0.32 : 0;
    resuming = context.state !== "running" ? context.resume() : null;
    if (bgm && !track && !loop) {
      music ??= musicBuffer(context);
      loop = context.createBufferSource();
      loop.buffer = music;
      loop.loop = true;
      const level = context.createGain();
      level.gain.value = 0.55;
      loop.connect(level);
      level.connect(context.destination);
      loop.start();
    }
    if (playing || resuming) return Promise.all([playing, resuming]);
  }
  function cue(event) {
    if (!context || !effects.gain.value) return;
    if (context.state !== "running") {
      const id = ++generation;
      return (resuming ?? context.resume()).then(() => {
        if (generation === id && context.state === "running") cue(event);
      });
    }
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
        start + (short ? 0.14 : 0.55),
      );
      oscillator.connect(gain);
      gain.connect(effects);
      oscillator.start(start);
      oscillator.stop(start + (short ? 0.15 : 0.56));
    });
  }
  return {
    sync,
    cue,
    restart() {
      stopMusic();
      if (track) track.currentTime = 0;
    },
    hide() {
      generation++;
      stopMusic();
      return context?.suspend();
    },
    close() {
      generation++;
      stopMusic();
      if (url) URL.revokeObjectURL(url);
      return context?.close();
    },
  };
}
