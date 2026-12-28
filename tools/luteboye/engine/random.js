// random.js
export function makeRandom(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (list) => list[Math.floor(next() * list.length)];
  const weighted = (pairs) => {
    let total = 0;
    for (const [, weight] of pairs) total += weight;
    let mark = next() * total;
    for (const [value, weight] of pairs) {
      mark -= weight;
      if (mark < 0) return value;
    }
    return pairs[pairs.length - 1][0];
  };
  return { next, pick, weighted, chance: (odds) => next() < odds };
}

export const newSeed = () => Math.floor(Math.random() * 4294967296);
