// A tiny seeded generator (mulberry32) so a race, a screenshot or a replay
// can be reproduced exactly from one number, and so the game can still roll
// fresh randomness from the clock when nobody asks for a seed.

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

export function pickSeed() {
  return (Date.now() % 2147483647) >>> 0;
}
