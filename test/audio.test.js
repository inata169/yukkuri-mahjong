import test from "node:test";
import assert from "node:assert/strict";
import { Session } from "../src/game/engine.js";
import { fullSet, tileName } from "../src/game/tiles.js";
import { candidates } from "../src/game/advice.js";
import { explain } from "../src/game/teacher.js";
import { readingParts, createReader } from "../src/game/speech.js";
import clips from "../src/game/readings.json" with { type: "json" };
import {
  createSound,
  pianoTrack,
  songs,
  soundDefaults,
} from "../src/game/sound.js";

test("all 37 tile names, counters and teacher phrases have offline audio", () => {
  const names = new Set(fullSet().map(tileName));
  assert.equal(names.size, 37);
  for (const name of names) assert.deepEqual(readingParts(name), [name]);
  for (let i = 1; i <= 136; i++) {
    const parts = readingParts(i + "枚多くなります。");
    assert.equal(
      parts.slice(0, -1).reduce((sum, n) => sum + Number(n), 0),
      i,
    );
    assert.ok(parts.every((p) => clips[p]));
  }
  for (let seed = 0; seed < 8; seed++) {
    const ranked = candidates(new Session({}, "normal", { seed }).me);
    for (const cut of ranked)
      assert.ok(readingParts(explain(ranked, cut))?.length);
  }
  assert.ok(
    readingParts(
      "南・赤5筒は同じ評価です。東はリーチ者全員に通ります。發よりテンパイに近づきます。",
    ),
  );
  assert.equal(readingParts("未登録の文章"), null);
  for (const base64 of Object.values(clips)) {
    const buf = Buffer.from(base64, "base64");
    assert.ok(buf.length > 500);
    assert.equal(buf.readUInt16BE(0) & 0xffe0, 0xffe0);
  }
});

test("quick tile changes and mute invalidate stale speech failures", async (t) => {
  const players = [],
    calls = [];
  class Player {
    play() {
      players.push(this.src);
      return Promise.reject(new Error("decode"));
    }
    pause() {}
  }
  t.mock.method(Player.prototype, "pause");
  const old = globalThis.window;
  t.after(() => {
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  });
  globalThis.window = {
    Audio: Player,
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
      }
    },
    speechSynthesis: {
      getVoices: () => [{ lang: "ja-JP" }],
      speak: (msg) => calls.push(msg),
      cancel() {},
    },
  };
  const reader = createReader();
  reader.read("東", assert.fail, { speaker: "clips" });
  reader.read("中", assert.fail, { speaker: "clips" });
  await Promise.resolve();
  assert.equal(players.length, 2);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].text, "チュン");
  assert.equal(calls[0].lang, "ja-JP");
  reader.read("南", assert.fail, { speaker: "clips" });
  reader.stop();
  await Promise.resolve();
  assert.equal(calls.length, 1);
});

test("a suspended context plays the first effect after resume, but never after mute", async (t) => {
  const old = globalThis.window;
  t.after(() => {
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  });
  let resume,
    notes = 0;
  const control = {
    state: "suspended",
    currentTime: 0,
    createGain: () => ({
      connect() {},
      gain: {
        value: 0,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
      },
    }),
    createOscillator: () => ({
      connect() {},
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      stop() {},
      start() {
        notes++;
      },
    }),
    resume: () =>
      new Promise((resolve) => {
        resume = () => {
          control.state = "running";
          resolve();
        };
      }),
  };
  globalThis.window = {
    AudioContext: class {
      constructor() {
        return control;
      }
    },
  };
  const sound = createSound();
  const start = sound.sync({ sfx: true });
  const chime = sound.cue({ hule: true });
  assert.equal(notes, 0);
  resume();
  await Promise.all([start, chime]);
  assert.equal(notes, 3);
  control.state = "interrupted";
  const restarting = sound.sync({ sfx: true }),
    tap = sound.cue({ select: true });
  sound.sync({ sfx: false });
  resume();
  await Promise.all([restarting, tap]);
  assert.equal(notes, 3);
});

test("piano media file has a complete mono PCM header and audible, unclipped samples", async () => {
  const blob = pianoTrack();
  const buf = Buffer.from(await blob.arrayBuffer());
  assert.equal(blob.type, "audio/wav");
  assert.equal(buf.toString("ascii", 0, 4), "RIFF");
  assert.equal(buf.readUInt32LE(4), buf.length - 8);
  assert.equal(buf.readUInt32LE(24), 22050);
  assert.equal(buf.readUInt32LE(40), buf.length - 44);
  let peak = 0;
  for (let i = 44; i < buf.length; i += 2)
    peak = Math.max(peak, Math.abs(buf.readInt16LE(i)));
  assert.ok(peak > 2000 && peak < 32767);
});

test("端末の日本語音声で解説を一続きに読み、指定した声と速さを使う", (t) => {
  const old = globalThis.window;
  t.after(() => {
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  });
  const utterances = [],
    media = [];
  const voices = [
    { lang: "en-US" },
    { lang: "ja-JP", voiceURI: "one", default: true },
    { lang: "ja_JP", voiceURI: "two" },
  ];
  globalThis.window = {
    Audio: class {
      play() {
        media.push(this.src);
      }
      pause() {}
    },
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
      }
    },
    speechSynthesis: {
      getVoices: () => voices,
      cancel() {},
      speak(msg) {
        utterances.push(msg);
        msg.onstart();
      },
    },
  };
  const reader = createReader();
  reader.read(
    "東が第一候補です。赤5索を切る場合より受け入れが最大12枚多くなります。",
    assert.fail,
    { speaker: "two", rate: 0.85 },
  );
  assert.equal(utterances.length, 1);
  assert.equal(
    utterances[0].text,
    "おすすめは、トンです。アカウーソーを切る場合より、受け入れが最大12枚多くなります。",
  );
  assert.equal(utterances[0].voice, voices[2]);
  assert.equal(utterances[0].rate, 0.85);
  reader.read("東", assert.fail);
  assert.equal(utterances[1].voice, undefined);
  assert.equal(utterances[1].lang, "ja-JP");
  utterances[0].onerror();
  assert.equal(media.length, 0);
  utterances[1].onerror();
  assert.equal(media.length, 1);
  reader.stop();
});

test("BGM5曲はループの境目が滑らかで音量が揃っている", async () => {
  assert.equal(Object.keys(songs)[0], "dusk");
  assert.equal(soundDefaults.song, "dusk");
  const times = new Set();
  for (const k of ["piano", "garden", "cafe", "stars", "dusk"]) {
    const pcm = new Int16Array(await pianoTrack(k).arrayBuffer(), 44);
    times.add(pcm.length);
    assert.ok(pcm.length > 30 * 22050);
    assert.ok(pcm.some((v) => Math.abs(v) > 2000));
    assert.ok(pcm.every((v) => Math.abs(v) < 32000));
    const rms = Math.sqrt(pcm.reduce((sum, v) => sum + v * v, 0) / pcm.length);
    assert.ok(rms > 2000 && rms < 2600);
    assert.ok(Math.abs(pcm[0] - pcm.at(-1)) < 500);
  }
  assert.equal(times.size, 5);
});
test("効果音もメディア再生し、曲変更・非表示・再開・オフに対応", async (t) => {
  const old = globalThis.window;
  t.after(() => {
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  });
  const players = [];
  globalThis.window = {
    Audio: class {
      constructor(src) {
        players.push(this);
        this.src = src;
        this.paused = true;
      }
      play() {
        this.paused = false;
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    },
  };
  const sound = createSound();
  const on = { sfx: true, bgm: true, song: "stars" };
  await sound.sync(on);
  await sound.cue({ select: true });
  const [song, effect] = players;
  assert.equal(song.loop, true);
  assert.equal(effect.paused, false);
  assert.equal(song.volume, soundDefaults.bgmVolume / 100);
  assert.equal(effect.volume, soundDefaults.sfxVolume / 100);
  assert.match(effect.src, /^blob:/);
  const first = song.src;
  song.currentTime = 5;
  await sound.sync({ ...on, bgmVolume: 31, sfxVolume: 94 });
  assert.equal(song.volume, 0.31);
  assert.equal(effect.volume, 0.94);
  assert.equal(song.src, first);
  assert.equal(song.currentTime, 5);
  await sound.sync({ ...on, bgmVolume: 0, sfxVolume: 0 });
  await sound.cue({ select: true });
  assert.ok(song.muted && effect.paused);
  sound.hide();
  assert.ok(song.paused && effect.paused);
  await sound.sync({ ...on, song: "garden" });
  assert.ok(song.paused && !players[2].paused);
  await sound.cue({ hule: true });
  assert.equal(effect.paused, false);
  await sound.sync({ sfx: false, bgm: false });
  sound.cue({ select: true });
  assert.ok(players.every((p) => p.paused));
  sound.close();
});

test("端末が音量を固定する場合は音源に反映し、効果音の種類を鳴らし分ける", async (t) => {
  const old = globalThis.window;
  const sound = createSound();
  t.after(() => {
    sound.close();
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  });
  const players = [];
  globalThis.window = {
    Audio: class {
      constructor() {
        players.push(this);
      }
      get volume() {
        return 1;
      }
      play() {}
      pause() {}
    },
  };
  async function samples(player) {
    const response = await fetch(player.src);
    return new Int16Array(await response.arrayBuffer(), 44);
  }
  function peak(data) {
    return data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  }
  const on = { sfx: true, bgm: true };
  sound.sync({ ...on, bgmVolume: 25, sfxVolume: 50 });
  sound.cue({ select: true });
  const [song, effect] = players;
  const softMusic = peak(await samples(song));
  const softClick = peak(await samples(effect));
  song.currentTime = 7;
  sound.sync({ ...on, bgmVolume: 100, sfxVolume: 100 });
  assert.equal(song.currentTime, 7);
  assert.ok(Math.abs(peak(await samples(song)) - 4 * softMusic) <= 2);
  const sounds = new Set();
  for (const event of [
    { dapai: { p: "p2" } },
    { dapai: { p: "p2*" } },
    { qipai: true },
    { confirm: true },
    { fulou: { m: "z555-" } },
    { gang: { m: "s7777" } },
    { hule: true },
    { pingju: true },
    { select: true },
  ]) {
    sound.cue(event);
    const pcm = await samples(effect);
    assert.ok(peak(pcm) > 2000 && peak(pcm) < 32000);
    sounds.add(Buffer.from(pcm.buffer).toString("base64"));
  }
  assert.equal(sounds.size, 9);
  assert.ok(Math.abs(peak(await samples(effect)) - 2 * softClick) <= 1);
  const url = effect.src;
  sound.cue({ select: true });
  assert.equal(effect.src, url);
});

test("端末がspeakingのまま、開始直後に終了、終了通知なしの各ケースで同梱音声へ戻す", async (t) => {
  const old = globalThis.window;
  t.after(() => {
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  });
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const messages = [],
    played = [],
    status = [];
  const kyoko = {
    voiceURI: "jp-kyoko",
    name: "Kyoko",
    lang: "ja-JP",
    default: true,
  };
  globalThis.window = {
    Audio: class {
      pause() {}
      play() {
        played.push(this.src);
      }
    },
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
      }
    },
    speechSynthesis: {
      speaking: true,
      getVoices: () => [kyoko],
      speak(msg) {
        messages.push(msg);
      },
      cancel() {},
    },
  };
  const reader = createReader();
  let paused = 0;
  const start = (speaker) =>
    reader.read(
      "東が第一候補です。",
      assert.fail,
      {
        speaker,
        beginSpeech() {
          paused++;
          return () => paused--;
        },
      },
      (s) => status.push(s),
    );
  start("auto");
  assert.equal(messages[0].voice, undefined);
  assert.equal(messages[0].lang, "ja-JP");
  assert.equal(paused, 1);
  t.mock.timers.tick(2600);
  assert.equal(played.length, 1);
  assert.equal(paused, 0);
  start("jp-kyoko");
  assert.equal(messages[1].voice, kyoko);
  messages[1].onstart();
  messages[1].onend();
  assert.equal(played.length, 2);
  assert.equal(paused, 0);
  start("auto");
  messages[2].onstart();
  t.mock.timers.tick(30000);
  assert.equal(played.length, 3);
  assert.equal(paused, 0);
  start("jp-kyoko");
  messages[3].onstart();
  t.mock.timers.tick(1400);
  messages[3].onend();
  assert.match(status.at(-1), /Kyokoから終了通知/);
  assert.equal(paused, 0);
  start("auto");
  messages[4].onstart();
  reader.stop();
  messages[4].onerror();
  t.mock.timers.tick(30000);
  assert.equal(paused, 0);
  assert.equal(played.length, 3);
});
