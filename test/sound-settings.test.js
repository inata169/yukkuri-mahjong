import test from "node:test";
import assert from "node:assert/strict";
import { loadSound } from "../src/components/useSound.js";
import { soundDefaults } from "../src/game/sound.js";

test("音量を個別に復元し、従来の曲と読み上げ設定も引き継ぐ", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  let data = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => JSON.stringify(data) },
  });
  const initial = { voice: false, waitVoice: true };
  const fresh = loadSound(initial);
  assert.equal(fresh.bgm, false);
  assert.equal(fresh.sfx, false);
  assert.equal(fresh.song, "dusk");
  assert.equal(fresh.waitVoice, true);

  data = { bgm: true, song: "stars", speaker: "clips", voice: true };
  const previous = loadSound(initial);
  assert.equal(previous.bgm, true);
  assert.equal(previous.voice, true);
  assert.equal(previous.song, "stars");
  assert.equal(previous.speaker, "clips");
  assert.equal(previous.bgmVolume, soundDefaults.bgmVolume);
  assert.equal(previous.sfxVolume, soundDefaults.sfxVolume);

  data = { ...data, bgmVolume: 0, sfxVolume: 100 };
  assert.deepEqual(loadSound(initial), {
    ...previous,
    bgmVolume: 0,
    sfxVolume: 100,
  });
  data = { bgmVolume: "50", sfxVolume: 101, song: "__proto__" };
  assert.deepEqual(loadSound(initial), fresh);
});
