// arp.js
import { makeRandom } from "./random.js";

export const WAYS = [["up", "Up"], ["down", "Down"], ["inclusive", "Inclusive"], ["exclusive", "Exclusive"], ["random", "Random"]];
export const PACES = [[4, "Slow"], [2, "Medium"], [1, "Fast"]];
export const OCTAVES = [[1, "1"], [2, "2"], [3, "3"], [4, "4"]];

export function writeArp({ way, pace, octaves, seed }, scaleSize, size, bars = 8) {
  const low = -Math.floor(octaves / 2) * scaleSize;
  const up = Array.from({ length: scaleSize * octaves + 1 }, (_, i) => low + i);
  const down = up.slice().reverse();
  const cycle = { up, down, inclusive: [...up, ...down], exclusive: [...up, ...down.slice(1, -1)] }[way];
  const rand = makeRandom(seed);
  const bar = [];
  let last = null;
  for (let at = 0, i = 0; at < size; at += pace, i++) {
    const step = cycle ? cycle[i % cycle.length] : rand.pick(up.filter((other) => other !== last));
    last = step;
    bar.push({ at, length: Math.min(pace, size - at), step });
  }
  return Array.from({ length: bars }, (_, n) => bar.map((note) => ({ ...note, at: note.at + n * size }))).flat();
}
