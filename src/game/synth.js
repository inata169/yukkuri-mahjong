// Mono at 22.05 kHz keeps a whole phrase small enough to loop offline.
export const hz = 22050;

// Each partial is a frequency ratio, relative amplitude and decay time in
// seconds. A string's high harmonics die away faster than its fundamental.
const voices = {
  piano: [
    [1, 0.79, 3.6], [1.0025, 0.31, 2.7], [2.003, 0.4, 1.9],
    [3.009, 0.17, 1.3], [4.021, 0.11, 0.5], [6.045, 0.08, 0.16],
  ],
  koto: [
    [1, 0.85, 2.1], [2.008, 0.58, 1.4], [3.014, 0.32, 0.8],
    [4.026, 0.15, 0.39], [5.04, 0.24, 0.26], [7.082, 0.21, 0.14],
    [8.09, 0.07, 0.13], [9.119, 0.13, 0.074],
  ],
  bass: [[1, 0.91, 2.7], [2, 0.42, 1.45], [3, 0.12, 0.55]],
  keys: [[1, 1, 2.6], [2, 0.15, 1.3], [3.998, 0.1, 0.8], [7, 0.08, 0.17]],
  bell: [[1, 1, 3.1], [2.73, 0.19, 1.3], [5.19, 0.08, 0.69]],
  drum: [[1, 0.93, 0.45], [1.59, 0.44, 0.23], [2.14, 0.31, 0.11]],
};

// Damped oscillator recurrence avoids per-sample trigonometry. The decay
// time is the time to reach -60 dB.
export function ring(samples, frequency, gain, seconds) {
  if (frequency >= hz / 2) return;
  const phase = (2 * Math.PI * frequency) / hz,
    decay = 0.001 ** (1 / (seconds * hz)),
    a = 2 * Math.cos(phase) * decay,
    b = decay * decay;
  let current = 0,
    last = (-gain * Math.sin(phase)) / decay;
  const end = Math.min(samples.length, Math.ceil(seconds * hz));
  for (let i = 0; i < end; i++) {
    const next = a * current - b * last;
    samples[i] += current;
    last = current;
    current = next;
  }
}

// Reproducible filtered noise, independent of the game's random stream.
export function noise(samples, gain, seconds, cutoff = 0.64) {
  let seed = samples.length,
    smooth = 0;
  const decay = 0.001 ** (1 / (seconds * hz));
  const end = Math.min(samples.length, Math.ceil(seconds * hz));
  for (let i = 0; i < end; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    smooth += cutoff * (seed / 2147483648 - smooth);
    samples[i] += smooth * gain;
    gain *= decay;
  }
}

function flute(samples, frequency) {
  // A breathy onset, a slight scoop into the note and delayed vibrato.
  noise(samples, 0.145, 1.6, 0.35);
  const step = (2 * Math.PI * frequency) / hz;
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / hz;
    const wave = Math.sin(phase);
    const vibrato = Math.min(1, 3 * t) * Math.sin(32 * t);
    samples[i] +=
      (0.87 + 0.055 * vibrato) * wave +
      0.12 * Math.sin(2 * phase) -
      0.18 * wave ** 3;
    phase += step * (1 - 0.026 * Math.max(0, 1 - 14 * t) + 0.004 * vibrato);
  }
}

function instrument(name, key) {
  const freq = 440 * 2 ** ((key - 69) / 12);
  const seconds =
    name === "flute" ? 2.4 : name === "brush" ? 0.36 : voices[name][0][2];
  const samples = new Float32Array(Math.ceil(hz * seconds));
  if (name === "flute") flute(samples, freq);
  else if (name === "brush") noise(samples, 1, seconds, 0.92);
  else {
    for (const [ratio, gain, decay] of voices[name])
      ring(samples, freq * ratio, gain, decay);
    if (name === "koto") noise(samples, 0.24, 0.05);
    if (name === "drum") noise(samples, 0.4, 0.09, 0.28);
  }
  const attack = Math.ceil(hz * (name === "flute" ? 0.075 : 0.003));
  for (let i = 0; i < attack; i++) samples[i] *= i / attack;
  return samples;
}

// Sample each pitch once per render. Let notes ring across the loop seam.
export function orchestra(pcm) {
  const cache = new Map();
  return (name, key, start, gain, duration = 4) => {
    const id = name + key;
    if (!cache.has(id)) cache.set(id, instrument(name, key));
    const samples = cache.get(id);
    const length = Math.min(samples.length, Math.round(duration * hz));
    const release = Math.min(length / 2, hz * (name === "flute" ? 0.19 : 0.06));
    let offset = Math.round(hz * start) % pcm.length;
    for (let i = 0; i < length; i++) {
      pcm[offset] += samples[i] * gain * Math.min(1, (length - i) / release);
      if (++offset === pcm.length) offset = 0;
    }
  };
}

// Four damped, recirculating echoes. Feed the last second through the
// room first so the reverb is already present on beat one.
export function master(pcm) {
  const dry = pcm.slice();
  for (const delay of [683, 821, 937, 1061]) {
    const line = new Float32Array(delay);
    let offset = 0,
      damped = 0;
    for (let i = -hz; i < pcm.length; i++) {
      damped += 0.62 * (line[offset] - damped);
      line[offset] = dry[i < 0 ? pcm.length + i : i] + 0.72 * damped;
      if (i >= 0) pcm[i] += damped * 0.117;
      if (++offset === delay) offset = 0;
    }
  }
  let peak = 0,
    power = 0;
  for (let i = 0; i < pcm.length; i++) {
    peak = Math.max(peak, Math.abs(pcm[i]));
    power += pcm[i] * pcm[i];
  }
  const gain = Math.min(0.8 / peak, 0.07 / Math.sqrt(power / pcm.length));
  for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
  return pcm;
}
