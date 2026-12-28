// theory.js
import { SCALES, PROGRESSIONS } from "./data.js";

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// ─── TUNING ───

export const TUNINGS = {
  equal12: { divisions: 12, frequency: (pitch) => 440 * 2 ** ((pitch - 69) / 12) },
};

// ─── SCALES ───

export const scaleById = (id) => SCALES.find((scale) => scale.id === id);

const SEVENS = ["major", "natural-minor", "dorian", "mixolydian", "harmonic-minor", "phrygian", "lydian", "melodic-minor", "spanish", "bhairav", "hungarian-minor", "romanian-minor", "harmonic-major", "lydian-dominant", "neapolitan-minor", "locrian"];
const parents = new Map();

export function parentOf(notes) {
  if (notes.length === 7) return notes;
  const key = notes.join();
  if (!parents.has(key)) {
    const known = SEVENS.map(scaleById);
    const pool = [...known, ...SCALES.filter((scale) => scale.notes.length === 7 && !known.includes(scale))];
    const minor = notes.includes(3) && !notes.includes(4);
    let best = null;
    let bestScore = -Infinity;
    pool.forEach((scale, rank) => {
      const shared = notes.filter((n) => scale.notes.includes(n)).length;
      const extra = notes.length > 7 ? 0 : notes.length - shared;
      const score = shared * 10 - extra * 10 - rank * 0.2 + (scale.notes.includes(3) === minor ? 3 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = scale.notes;
      }
    });
    parents.set(key, best);
  }
  return parents.get(key);
}

export const isMinor = (notes) => {
  const parent = parentOf(notes);
  return parent.includes(3) && !parent.includes(4);
};

export function pitchOf(step, notes, base) {
  const size = notes.length;
  const octave = Math.floor(step / size);
  return base + octave * 12 + notes[step - octave * size];
}

export function nearestStep(pitch, notes, base) {
  const guess = Math.round(((pitch - base) / 12) * notes.length);
  let best = guess;
  let gap = Infinity;
  for (let step = guess - 4; step <= guess + 4; step++) {
    const distance = Math.abs(pitchOf(step, notes, base) - pitch);
    if (distance < gap) {
      gap = distance;
      best = step;
    }
  }
  return best;
}

// ─── CHORDS ───

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

export function chordOf(degree, notes, tonic) {
  const parent = parentOf(notes);
  const at = (step) => parent[(degree + step) % 7] + (degree + step >= 7 ? 12 : 0) + (degree + step >= 14 ? 12 : 0);
  const root = parent[degree];
  const third = at(2) - root;
  const fifth = at(4) - root;
  const seventh = at(6) - root;
  const ninth = at(1) - root;
  const small = third <= 3;
  let numeral = small ? ROMAN[degree].toLowerCase() : ROMAN[degree];
  let suffix = small ? "m" : "";
  if (small && fifth === 6) {
    numeral += "o";
    suffix = "dim";
  } else if (!small && fifth === 8) {
    numeral += "+";
    suffix = "aug";
  }
  const pc = (tonic + root) % 12;
  return {
    degree,
    numeral,
    name: NOTE_NAMES[pc] + suffix,
    root: pc,
    tones: [pc, (pc + third) % 12, (pc + fifth) % 12],
    colour: ninth === 2 && fifth === 7 ? (pc + 2) % 12 : (pc + seventh) % 12,
  };
}

// ─── PROGRESSIONS ───

const MOVES = {
  major: [
    { 3: 29, 4: 26, 5: 13, 1: 12, 2: 8 },
    { 4: 35, 0: 22, 3: 16, 2: 11, 5: 10 },
    { 5: 34, 3: 29, 1: 14, 0: 9, 4: 9 },
    { 0: 41, 4: 29, 5: 8, 1: 8, 2: 7 },
    { 0: 41, 3: 20, 5: 20, 1: 7, 2: 6 },
    { 3: 27, 4: 24, 1: 18, 0: 16, 2: 9 },
    { 0: 36, 3: 29, 4: 8, 5: 8, 2: 10 },
  ],
  minor: [
    { 5: 23, 6: 20, 3: 17, 4: 15, 2: 15, 1: 4 },
    { 4: 31, 0: 26, 2: 14, 3: 9, 6: 8 },
    { 6: 26, 5: 20, 3: 19, 0: 15, 4: 11 },
    { 0: 31, 4: 23, 6: 15, 5: 15, 2: 10 },
    { 0: 49, 5: 22, 3: 12, 6: 6, 2: 5 },
    { 6: 32, 4: 19, 0: 17, 2: 15, 3: 12 },
    { 0: 41, 5: 18, 2: 13, 3: 12, 4: 11 },
  ],
};

const kindOf = (notes) => (isMinor(notes) ? "minor" : "major");
export const presetsFor = (notes) => PROGRESSIONS[kindOf(notes)];
export const likelihood = (from, to, notes) => MOVES[kindOf(notes)][from][to] ?? 2;

export function rollProgression(rand, notes, role, avoid = []) {
  const taken = avoid.map(String);
  const awkward = (list) => list.some((degree) => /[o+]/.test(chordOf(degree, notes, 0).numeral));
  for (let tries = 0; tries < 60; tries++) {
    let list;
    if (rand.chance(0.5)) {
      list = rand.pick(presetsFor(notes)).chords.slice();
    } else {
      const length = rand.chance(role === "verse" ? 0.3 : 0.15) ? 8 : 4;
      list = [role === "verse" ? (rand.chance(0.85) ? 0 : 5) : rand.pick(role === "bridge" ? [3, 5, 2, 1] : [0, 5, 3, 0])];
      while (list.length < length) {
        const moves = MOVES[kindOf(notes)][list[list.length - 1]];
        list.push(Number(rand.weighted(Object.entries(moves))));
      }
      if (length === 8 && list.slice(0, 4).join() !== list.slice(4).join() && rand.chance(0.6)) {
        list.splice(4, 2, list[0], list[1]);
      }
    }
    if (role === "bridge" && list[0] === 0 && tries < 40) continue;
    if (![2, 4, 8].includes(list.length) && tries < 50) continue;
    if (new Set(list).size < (list.length > 2 ? 3 : 2) && tries < 50) continue;
    if (awkward(list) && tries < 45 && rand.chance(0.8)) continue;
    if (taken.includes(String(list)) && tries < 55) continue;
    return list;
  }
  return [0, 5, 3, 4];
}

export function chordPerBar(list) {
  const bars = [];
  const count = list.length;
  for (let bar = 0; bar < 8; bar++) {
    if (count <= 4) {
      const inside = bar % 4;
      bars.push(list[count === 1 ? 0 : count === 2 ? Math.floor(inside / 2) : Math.min(inside, count - 1)]);
    } else {
      bars.push(list[Math.min(bar, count - 1)]);
    }
  }
  return bars;
}
