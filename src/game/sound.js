// Original loops, rendered on the device. Each phrase wraps its decay into beat one.
export const songs = {
  piano: "木漏れ日 · ピアノ",
  garden: "月の庭 · 和の弦",
  cafe: "午後の喫茶店 · 軽いスイング",
  stars: "星あかり · オルゴール",
};
const hz = 22050;
const tempo = { piano: 75, garden: 84, cafe: 108, stars: 66 };
function renderMusic(song = "piano") {
  const beat = 60 / tempo[song];
  const pcm = new Float32Array(Math.round(hz * beat * 32));
  function note(start, key, volume, duration) {
    const omega = 2 * Math.PI * 440 * 2 ** ((key - 69) / 12);
    const [second, third, ratio] = {
      piano: [0.19, 0.05, 2.003],
      garden: [0.42, 0.24, 2.01],
      cafe: [0.1, 0.03, 2],
      stars: [0.24, 0.09, 2.72],
    }[song];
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
          second * Math.sin(phase * ratio) +
          third * Math.sin(phase * 3));
    }
  }
  if (song === "garden") {
    const lines = [
      [69, 72, 74, 76],
      [79, 76, 74],
      [72, 69, 67, 64],
      [62, 64, 67],
      [69, 72, 76, 81],
      [79, 76, 74, 72],
      [67, 69, 72, 74],
      [72, 69, 64],
    ];
    lines.forEach((line, i) => {
      const at = 4 * i,
        bass = [45, 43, 48, 38, 41, 43, 38, 45][i];
      note(at, bass, 0.12, 2.4);
      note(at + 2, bass + 7, 0.07, 1.6);
      line.forEach((k, j) => note(at + [0, 1, 1.5, 3][j], k, 0.12, 1.25));
    });
  } else if (song === "cafe") {
    const changes = [
      [41, 57, 64, 67],
      [38, 53, 60, 64],
      [43, 58, 62, 65],
      [36, 52, 58, 62],
      [41, 57, 60, 64],
      [45, 55, 60, 64],
      [43, 53, 58, 62],
      [36, 52, 58, 62],
    ];
    const tune = [
      [72, 76, 79],
      [77, 76, 72],
      [70, 74, 77],
      [76, 74, 70],
      [69, 72, 76],
      [79, 76, 72],
      [74, 77, 81],
      [79, 76, 67],
    ];
    changes.forEach(([bass, ...chord], i) => {
      const at = i * 4;
      note(at, bass, 0.16, 1.1);
      note(at + 2, bass + 7, 0.12, 1);
      for (const k of chord) {
        note(at + 2 / 3, k, 0.055, 0.7);
        note(at + 2 + 2 / 3, k, 0.043, 0.65);
      }
      tune[i].forEach((k, j) => note(at + [0, 1 + 2 / 3, 3][j], k, 0.106, 1.1));
    });
  } else if (song === "stars") {
    const boxes = [
      [50, 57, 66, 73],
      [45, 57, 64, 71],
      [47, 54, 62, 69],
      [43, 50, 59, 66],
      [40, 47, 55, 62],
      [42, 49, 57, 64],
      [43, 50, 59, 66],
      [45, 52, 61, 67],
    ];
    boxes.forEach(([bass, a, b, c], i) => {
      note(i * 4, bass, 0.08, 4);
      [a, b, c, b, c + 12, b].forEach((k, j) =>
        note(i * 4 + [0, 0.5, 1, 2, 2.5, 3][j], k, j === 4 ? 0.044 : 0.08, 2.7),
      );
    });
  } else {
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
  return pcm;
}
export function musicBuffer(ctx, song) {
  const pcm = renderMusic(song);
  const buffer = ctx.createBuffer(1, pcm.length, hz);
  buffer.getChannelData(0).set(pcm);
  return buffer;
}
export function pianoTrack(song = "piano") {
  return wavFile(renderMusic(song));
}
function wavFile(pcm) {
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

const cues = {
  hule: [523, 659, 784],
  riichi: [660, 880],
  call: [440, 554],
  discard: [750],
  select: [1150],
};

function effectFile(notes) {
  const single = notes.length === 1;
  const pcm = new Float32Array(
    Math.ceil(hz * (single ? 0.16 : 0.56 + 0.104 * (notes.length - 1))),
  );
  notes.forEach((freq, j) => {
    const offset = Math.round(hz * j * 0.104);
    let phase = 0;
    for (let i = 0; offset + i < pcm.length; i++) {
      const t = i / hz;
      phase +=
        (2 * Math.PI * freq * (single ? 0.55 + 0.45 * Math.exp(-85 * t) : 1)) /
        hz;
      const envelope = Math.min(1, t * 500) * Math.exp(-(single ? 44 : 14) * t);
      pcm[offset + i] += Math.sin(phase) * envelope * (single ? 0.67 : 0.41);
    }
  });
  return wavFile(pcm);
}

export function createSound() {
  let context, music, loop, effects, resuming;
  let effect,
    enabled = false,
    currentSong;
  const files = new Map();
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
  function sync({ bgm, sfx, song = "piano" }) {
    enabled = sfx;
    if (!sfx) effect?.pause();
    if (currentSong !== song) {
      stopMusic();
      if (url) URL.revokeObjectURL(url);
      track = url = music = null;
      currentSong = song;
    }
    let playing;
    if (bgm && window.Audio) {
      if (!track) {
        url = URL.createObjectURL(pianoTrack(song));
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
    if (window.Audio) return playing;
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
      music ??= musicBuffer(context, song);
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
    if (!enabled) return;
    const kind = event.hule
      ? "hule"
      : event.dapai?.p.endsWith("*")
        ? "riichi"
        : event.fulou || event.gang
          ? "call"
          : event.dapai
            ? "discard"
            : event.select
              ? "select"
              : null;
    if (!kind) return;
    const notes = cues[kind];
    if (window.Audio) {
      if (!files.has(kind))
        files.set(kind, URL.createObjectURL(effectFile(notes)));
      effect ??= new window.Audio();
      effect.playsInline = true;
      effect.pause();
      effect.src = files.get(kind);
      return effect.play();
    }
    if (!context || !effects.gain.value) return;
    if (context.state !== "running") {
      const id = ++generation;
      return (resuming ?? context.resume()).then(() => {
        if (generation === id && context.state === "running") cue(event);
      });
    }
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
      enabled = false;
      effect?.pause();
      generation++;
      stopMusic();
      return context?.suspend();
    },
    close() {
      enabled = false;
      effect?.pause();
      for (const file of files.values()) URL.revokeObjectURL(file);
      files.clear();
      generation++;
      stopMusic();
      if (url) URL.revokeObjectURL(url);
      return context?.close();
    },
  };
}
