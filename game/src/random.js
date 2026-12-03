// Seeded random helpers. Everything the game randomises comes from one of
// these, so a race with a fixed seed plays out the same way every time.

/** mulberry32: a small fast seeded PRNG returning a float in [0, 1). */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** An integer in [min, max). */
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min));
}

/** One element of an array, uniformly. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
