import { songs, renderMusic } from "./music.js";
import { hz, noise, orchestra, ring } from "./synth.js";

export { songs };
export const soundDefaults = { song: "dusk", bgmVolume: 55, sfxVolume: 75 };

export function musicBuffer(ctx, song = "piano") {
  const pcm = renderMusic(song);
  const buffer = ctx.createBuffer(1, pcm.length, hz);
  buffer.getChannelData(0).set(pcm);
  return buffer;
}
export function pianoTrack(song = "piano") {
  return wavFile(renderMusic(song));
}
function wavFile(pcm, gain = 1) {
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
  for (let i = 0; i < pcm.length; i++)
    wav.setInt16(44 + 2 * i, Math.round(pcm[i] * gain * 32767), true);
  return new Blob([wav], { type: "audio/wav" });
}

const cues = {
  select: [86],
  discard: [78],
  confirm: [74, 81],
  qipai: [62, 69],
  call: [69, 76],
  kan: [62, 69, 74],
  riichi: [74, 81, 86],
  hule: [74, 78, 81],
  pingju: [76, 74, 69],
};

function cueName(event) {
  if (event.dapai) return event.dapai.p?.endsWith("*") ? "riichi" : "discard";
  if (event.gang) return "kan";
  if (event.fulou)
    return event.fulou.m?.replace(/\D/g, "").length === 4 ? "kan" : "call";
  for (const kind of Object.keys(cues)) if (event[kind]) return kind;
}

function effectSamples(kind, seat) {
  const notes = cues[kind];
  const duration = notes.length === 1 ? 0.18 : 1.2;
  const pcm = new Float32Array(Math.ceil(hz * duration));

  // A dry edge click and a deeper table knock. Each resonant mode has
  // its own decay and the bounce is slightly detuned from the first hit.
  function strike(at, gain, pitch) {
    const hit = pcm.subarray(Math.round(at * hz));
    noise(hit, 0.34 * gain, 0.021, 0.86);
    ring(hit, 237 * pitch, 0.17 * gain, 0.128);
    ring(hit, 943 * pitch, 0.16 * gain, 0.054);
    ring(hit, 1816 * pitch, 0.12 * gain, 0.047);
    ring(hit, 3668 * pitch, 0.11 * gain, 0.031);
    ring(hit, 5563 * pitch, 0.08 * gain, 0.018);
  }
  if (kind === "select") {
    strike(0, 0.64, 1.32);
  } else if (kind === "discard") {
    const pitch = [1, 0.94, 1.05, 0.98][seat];
    noise(pcm, 0.29, 0.131, 0.21);
    strike(0.014, 1, pitch);
    strike(0.045, 0.49, pitch + 0.08);
    strike(0.058, 0.17, pitch - 0.12);
  } else if (kind === "qipai") {
    [0, 0.038, 0.051, 0.126, 0.162, 0.24, 0.274].forEach((at, i) =>
      strike(at, 0.43, 0.89 + (i % 3) * 0.13),
    );
  } else if (kind !== "confirm" && kind !== "pingju") {
    strike(0, 1, 1);
    strike(0.027, 0.38, 1.08);
    if (kind === "call" || kind === "kan") strike(0.074, 0.81, 0.93);
    if (kind === "kan") strike(0.129, 0.69, 1.14);
  }

  if (notes.length > 1) {
    const play = orchestra(pcm);
    const win = kind === "hule",
      ui = kind === "confirm";
    const step = ui ? 0.052 : kind === "pingju" ? 0.19 : 0.099;
    if (win || kind === "riichi") play("drum", 48, 0, 0.18);
    notes.forEach((key, i) => {
      const at = 0.022 + step * i;
      if (ui) play("keys", key, at, 0.115, 0.19);
      else if (kind === "pingju") play("piano", key - 12, at, 0.23, 0.79);
      else {
        play("koto", key, at, 0.21, 0.67);
        if (win || kind === "riichi")
          play("bell", key + 12, at + 0.037, 0.091, 0.87);
      }
    });
    if (win) {
      play("piano", 62, 0.27, 0.21, 0.92);
      play("bell", 86, 0.345, 0.14, 0.85);
    }
  }
  return pcm;
}

function volume(value, fallback) {
  return Number.isFinite(value)
    ? Math.max(0, Math.min(100, value)) / 100
    : fallback / 100;
}

// Some mobile browsers expose a read-only media volume. In that case
// bake the gain into the local WAV instead of silently playing at 100%.
function fileGain(player, volume) {
  player.muted = volume === 0;
  try {
    player.volume = volume;
  } catch {}
  return Math.abs(player.volume - volume) < 0.001 ? 1 : volume;
}

export function createSound() {
  let context, music, loop, effects, resuming, level;
  let effect,
    effectVolume,
    effectGain,
    currentSong,
    enabled = false;
  const files = new Map();
  let track,
    url,
    trackGain,
    samples,
    generation = 0;
  function stopMusic() {
    track?.pause();
    if (loop) {
      loop.stop();
      loop.disconnect();
      level.disconnect();
      loop = null;
    }
  }
  function clearEffects() {
    for (const file of files.values()) URL.revokeObjectURL(file);
    files.clear();
  }
  function sync({ bgm, sfx, song = soundDefaults.song, bgmVolume, sfxVolume }) {
    const musicVolume = volume(bgmVolume, soundDefaults.bgmVolume);
    const nextVolume = volume(sfxVolume, soundDefaults.sfxVolume);
    if (effect && nextVolume !== effectVolume) fileGain(effect, nextVolume);
    effectVolume = nextVolume;
    enabled = sfx && effectVolume > 0;
    if (!enabled) {
      effect?.pause();
      generation++;
      if (effects) effects.gain.value = 0;
    }
    if (currentSong !== song) {
      stopMusic();
      if (url) URL.revokeObjectURL(url);
      track = url = music = samples = null;
      currentSong = song;
    }
    if (!bgm) stopMusic();
    if (window.Audio) {
      if (!bgm) return;
      if (!track) {
        track = new window.Audio();
        track.loop = true;
        track.playsInline = true;
      }
      const gain = fileGain(track, musicVolume);
      if (!url || gain !== trackGain) {
        const time = track.currentTime;
        if (url) URL.revokeObjectURL(url);
        samples ??= renderMusic(song);
        url = URL.createObjectURL(wavFile(samples, gain));
        trackGain = gain;
        track.src = url;
        if (time) {
          try {
            track.currentTime = time;
          } catch {
            // Some players cannot seek before loading the new WAV header.
          }
        }
        return track.play();
      }
      if (track.paused) return track.play();
      return;
    }
    if (!bgm && !enabled) return;
    if (!context || context.state === "closed") {
      const Audio = window.AudioContext || window.webkitAudioContext;
      context = new Audio();
      effects = context.createGain();
      effects.connect(context.destination);
    }
    effects.gain.value = enabled ? 0.42 * effectVolume : 0;
    resuming = context.state !== "running" ? context.resume() : null;
    if (bgm && !loop) {
      music ??= musicBuffer(context, song);
      loop = context.createBufferSource();
      loop.buffer = music;
      loop.loop = true;
      level = context.createGain();
      loop.connect(level);
      level.connect(context.destination);
      loop.start();
    }
    if (loop) level.gain.value = musicVolume;
    return resuming;
  }
  function cue(event) {
    if (!enabled) return;
    const kind = cueName(event);
    if (!kind) return;
    if (window.Audio) {
      effect ??= new window.Audio();
      effect.playsInline = true;
      effect.pause();
      const gain = fileGain(effect, effectVolume);
      if (gain !== effectGain) {
        clearEffects();
        effectGain = gain;
      }
      const seat = kind === "discard" ? (event.dapai?.l & 3) : 0;
      const key = kind + seat;
      if (!files.has(key)) {
        const samples = effectSamples(kind, seat);
        files.set(key, URL.createObjectURL(wavFile(samples, gain)));
      }
      effect.src = files.get(key);
      return effect.play();
    }
    if (!context || !effects.gain.value) return;
    if (context.state !== "running") {
      const id = ++generation;
      return (resuming ?? context.resume()).then(() => {
        if (generation === id && context.state === "running") cue(event);
      });
    }
    const notes = cues[kind];
    notes.forEach((key, i) => {
      const freq = 440 * 2 ** ((key - 69) / 12);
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
      clearEffects();
      generation++;
      stopMusic();
      if (url) URL.revokeObjectURL(url);
      return context?.close();
    },
  };
}
