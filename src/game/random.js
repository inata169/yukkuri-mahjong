// PCG XSH-RR 64/32. Reference sequence: https://www.pcg-random.org/using-pcg-c-basic.html
// Use exact low 64 bits for the LCG and unsigned 32-bit output rotations.
const RANGE = 2 ** 32;
export function validSeed(value) {
  return Number.isInteger(value) && value >= 0 && value < RANGE;
}
export function pcg32(seed, stream = 54, checkpoint) {
  if (!validSeed(seed) || !validSeed(stream))
    throw Error("乱数シードは0〜4294967295の整数です。");
  const increment = 2n * BigInt(stream) + 1n;
  let state = increment + BigInt(seed);
  function next() {
    const x = state;
    state = BigInt.asUintN(64, x * 6364136223846793005n + increment);
    const rot = Number(x >> 59n);
    const bits = Number(((x >> 18n) ^ x) >> 27n);
    return ((bits >>> rot) | (bits << (32 - rot))) >>> 0;
  }
  next();
  if (checkpoint !== undefined) {
    if (!/^[0-9a-f]{1,16}$/.test(checkpoint))
      throw Error("乱数の再開情報が不正です");
    state = BigInt("0x" + checkpoint);
  }
  next.checkpoint = () => state.toString(16);
  return next;
}
// The accepted interval contains an integral number of batches of size n.
export function bounded(next, n) {
  if (!Number.isInteger(n) || n < 1 || n > RANGE)
    throw RangeError("乱数の範囲が不正です");
  const limit = RANGE - (RANGE % n);
  let x;
  do {
    x = next();
  } while (x >= limit);
  return x % n;
}
export function shuffle(items, next) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = bounded(next, i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
export function freshSeed() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}
