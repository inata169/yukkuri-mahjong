import test from "node:test";
import assert from "node:assert/strict";
import { Session } from "../src/game/engine.js";
import { fullSet, tileName } from "../src/game/tiles.js";
import { candidates } from "../src/game/advice.js";
import { explain } from "../src/game/teacher.js";
import { readingParts, createReader } from "../src/game/speech.js";
import clips from "../src/game/readings.json" with { type: "json" };
import { createSound, pianoTrack } from "../src/game/sound.js";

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
  reader.read("東", assert.fail);
  reader.read("中", assert.fail);
  await Promise.resolve();
  assert.equal(players.length, 2);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].text, "チュン");
  assert.equal(calls[0].voice.lang, "ja-JP");
  reader.read("南", assert.fail);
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
