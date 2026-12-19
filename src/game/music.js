import { hz, master, orchestra } from "./synth.js";

export const songs = {
  dusk: "宵桜 · 箏と篠笛",
  piano: "木漏れ日 · ピアノ",
  garden: "月の庭 · 和の弦",
  cafe: "午後の喫茶店 · 軽いスイング",
  stars: "星あかり · オルゴール",
};

// Original 16-bar scores. Times and note lengths are in beats, pitches in MIDI.
const scores = {
  dusk: [74, 3, dusk],
  piano: [75, 4, piano],
  garden: [84, 4, garden],
  cafe: [108, 4, cafe],
  stars: [66, 4, stars],
};

export function renderMusic(song) {
  const [bpm, beatsPerBar, score] = scores[song];
  const beat = 60 / bpm;
  const pcm = new Float32Array(Math.round(hz * beat * beatsPerBar * 16));
  const play = orchestra(pcm);
  function note(voice, at, key, volume, beats = 5) {
    play(voice, key, at * beat, volume, beats * beat);
  }
  score(note);
  return master(pcm);
}

// 宵桜 – two voices trade a pentatonic melody over a lilting 6/8 pulse.
function dusk(note) {
  const changes = [
    [50, 57, 64, 69],
    [48, 55, 64, 71],
    [47, 55, 62, 67],
    [45, 52, 62, 69],
    [40, 52, 59, 67],
    [47, 54, 62, 69],
    [43, 55, 62, 71],
    [45, 52, 62, 69],
  ];
  // [entry, pitch, length]
  const tune = [
    [[0, 74, 1.45], [1.5, 76, 0.5], [2, 81, 1]],
    [[0, 79, 1.8], [2, 76, 0.55], [2.5, 74, 0.5]],
    [[0, 71, 1], [1, 69, 0.5], [1.5, 67, 1.4]],
    [[0, 69, 1.8]],
    [[0.5, 67, 0.5], [1, 71, 0.5], [1.5, 74, 1.5]],
    [[0, 76, 0.5], [0.5, 74, 0.5], [1, 71, 1.8]],
    [[0, 69, 1], [1, 67, 0.5], [1.5, 64, 1.5]],
    [[0, 62, 1.9], [2.5, 69, 0.5]],
    [[0, 74, 0.97], [1, 76, 0.5], [1.5, 81, 1.5]],
    [[0, 83, 1.4], [1.5, 81, 0.5], [2, 79, 0.5], [2.5, 76, 0.5]],
    [[0, 74, 1.5], [1.5, 71, 1], [2.5, 67, 0.5]],
    [[0, 69, 2.1]],
    [[0, 76, 1], [1, 79, 0.5], [1.5, 76, 0.5], [2, 74, 1]],
    [[0, 71, 1.4], [1.5, 74, 0.5], [2, 69, 0.9]],
    [[0, 67, 1.5], [1.5, 69, 0.5], [2, 71, 1]],
    [[0, 69, 1.25], [1.5, 64, 1.1]],
  ];
  tune.forEach((line, bar) => {
    const at = bar * 3,
      [root, a, b, c] = changes[bar % 8];
    const flute = bar < 4 || (bar >= 8 && bar < 12);
    note("bass", at, root, 0.48);
    note("koto", at + 0.026, a, 0.35);
    note("koto", at + 0.51, b, 0.25);
    note("koto", at + 1.515, c, 0.31);
    if (bar % 4 !== 3) note("koto", at + 2.5, b, 0.19);
    if (bar % 4 === 0) note("bell", at + 0.08, 86, 0.095);
    if (bar >= 4 && bar < 15) {
      note("drum", at, 41, 0.37);
      if (bar % 2) note("drum", at + 2.5, 48, 0.19);
    }
    if (bar % 4 === 3) {
      [a, b, c, b + 12].forEach((key, i) =>
        note("koto", at + 1.94 + 0.14 * i, key, 0.16 + 0.05 * i),
      );
    }
    line.forEach(([entry, key, length], i) => {
      const time = at + entry + (i % 2 ? 0.018 : 0);
      if (flute) note("flute", time, key, i ? 0.33 : 0.36, length);
      else note("koto", time, key, i ? 0.51 : 0.63);
    });
  });
}

function garden(note) {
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
  for (let bar = 0; bar < 16; bar++) {
    const at = bar * 4,
      i = bar % 8;
    const bass = [45, 43, 48, 38, 41, 43, 38, 45][i];
    note("bass", at, bass, 0.52);
    note("koto", at + 2, bass + 7, 0.35);
    note("drum", at + 3.5, 46, 0.21);
    if (bar >= 8) {
      note("koto", at + 0.5, bass + 12, 0.24);
      note("koto", at + 2.5, bass + 19, 0.24);
      note("bell", at + 2, lines[i][0] + 12, 0.105);
    }
    lines[i].forEach((key, j) => {
      const start = at + [0, 1, 1.5, 3][j];
      if (bar >= 8 && j === 0) note("koto", start + 0.135, key + 12, 0.21);
      note("koto", start, key, j === 0 ? 0.62 : 0.49);
    });
  }
}

function cafe(note) {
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
  for (let bar = 0; bar < 16; bar++) {
    const at = bar * 4,
      i = bar % 8,
      [bass, ...chord] = changes[i];
    note("bass", at, bass, 0.67, 1.65);
    note("bass", at + 2, bass + 7, 0.5, 1.4);
    if (bar >= 8) {
      note("bass", at + 1, chord[0] - 12, 0.37, 0.9);
      note("bass", at + 3, changes[(i + 1) % 8][0] - 1, 0.4, 0.91);
    }
    for (const [j, key] of chord.entries()) {
      note("keys", at + 2 / 3 + 0.01 * j, key, 0.22, 0.68);
      note("keys", at + 2 + 2 / 3 + 0.01 * j, key, 0.18, 0.62);
    }
    for (const beat of [0, 2]) {
      note("brush", at + beat, 0, 0.055);
      note("brush", at + beat + 1, 0, 0.14);
      note("brush", at + beat + 1 + 2 / 3, 0, 0.057);
    }
    const line = tune[i];
    line.forEach((key, j) =>
      note("keys", at + [0, 1 + 2 / 3, 3][j], key, 0.46, 1.6),
    );
    if (bar >= 8) note("keys", at + 3 + 2 / 3, line[1], 0.28, 0.32);
  }
}

function stars(note) {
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
  const answer = [78, 76, 74, 71, 74, 73, 71, 69];
  for (let bar = 0; bar < 16; bar++) {
    const at = bar * 4,
      i = bar % 8,
      [bass, a, b, c] = boxes[i];
    note("piano", at, bass, 0.52);
    [a, b, c, b, c + 12, b].forEach((key, j) =>
      note("bell", at + [0, 0.5, 1, 2, 2.5, 3][j], key, j === 4 ? 0.14 : 0.27),
    );
    if (bar >= 8) {
      note("piano", at + 1.5, a - 12, 0.33);
      note("bell", at + 0.035, answer[i], 0.31);
      note("bell", at + 3.5, answer[(i + 1) % 8] - 12, 0.18);
    }
  }
}

function piano(note) {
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
  for (let bar = 0; bar < 16; bar++) {
    const at = bar * 4,
      i = bar % 8,
      [root, a, b, c] = chords[i];
    note("piano", at, root, 0.56);
    note("piano", at + 0.51, a, 0.32);
    note("piano", at + 1.01, b, 0.31);
    note("piano", at + 2, c, 0.24);
    note("piano", at + (i % 2 ? 0.032 : 1.53), melody[i][0], 0.49);
    note("piano", at + 3.018, melody[i][1], 0.37);
    if (bar >= 8) {
      note("bass", at, root - 12, 0.28);
      note("piano", at + 2.5, b, 0.28);
      note("piano", at + 3.5, a, 0.19);
      if (i % 2 === 0) note("bell", at + 1.55, melody[i][0] + 12, 0.071);
    }
  }
}
