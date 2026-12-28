// tune.js
import { makeRandom } from "./random.js";
import { barSteps, groupStarts, notesOf, stepsPerBeat } from "./rhythm.js";
import { shapeRhythm } from "./shapes.js";
import { chordOf, chordPerBar, nearestStep, pitchOf } from "./theory.js";

const HIGHEST = 93;
const CENTRES = { intro: 67, verse: 69, prechorus: 71, chorus: 73, bridge: 67, final: 74, outro: 66 };
const PATHS = [[0, 1, 2, 0], [2, 1, 0, -1], [0, 2, 1, -1], [1, 0, 2, 0], [2, 2, 1, 0], [0, -1, 1, 0], [3, 1, 2, 0]];

export function eventsOf(song, chordList, notes) {
  const size = barSteps(song.meter);
  const chords = chordPerBar(chordList).map((degree) => chordOf(degree, song.notes, song.tonic));
  const starts = new Set(groupStarts(song.meter));
  const beat = stepsPerBeat(song.meter);
  const events = notes.map((note) => {
    const bar = Math.floor(note.at / size);
    const inside = note.at % size;
    const strength = inside === 0 ? 3 : starts.has(inside) ? 2 : inside % beat === 0 ? 1 : 0;
    return { ...note, bar, inside, strength, chord: chords[bar] };
  });
  return { events, chords, size };
}

function layout(song, chordList, rhythm) {
  const bars = [...rhythm, ...rhythm];
  return { ...eventsOf(song, chordList, notesOf(bars)), bars };
}

// ─── FIT ───

function clashes(pitch, chord) {
  const pc = ((pitch % 12) + 12) % 12;
  if (chord.tones.includes(pc)) return false;
  return chord.tones.some((tone) => (tone + 1) % 12 === pc) || (chord.root + 6) % 12 === pc;
}

const holds = (event) => event.length >= 6 || (event.strength >= 2 && event.length >= 4);

export function fitted(steps, events, notes, base) {
  return steps.map((step, i) => {
    const event = events[i];
    if (!holds(event) || !clashes(pitchOf(step, notes, base), event.chord)) return step;
    for (const move of [-1, 1, -2, 2]) if (!clashes(pitchOf(step + move, notes, base), event.chord)) return step + move;
    return step;
  });
}

// ─── WRITING ───

const LEAPS = [[0, 20], [1, 46], [2, 20], [3, 7], [4, 4], [5, 1.5], [7, 1]];

function contour(rand, count, size) {
  const reach = size < 7 ? LEAPS.map(([leap, weight]) => [leap, leap > 3 ? weight * 0.4 : weight]) : LEAPS;
  const list = [0];
  let last = 0;
  let lean = rand.chance(0.55) ? -1 : 1;
  for (let i = 1; i < count; i++) {
    const leap = rand.weighted(reach);
    let sign = rand.chance(0.62) ? lean : -lean;
    if (Math.abs(last) >= 3) sign = -Math.sign(last);
    last = sign * leap;
    list.push(list[i - 1] + last);
    if (rand.chance(0.25)) lean = -lean;
  }
  return list;
}

function vary(rand, shape) {
  const copy = shape.slice();
  if (copy.length > 1) {
    const from = Math.max(1, copy.length - 1 - Math.floor(rand.next() * 2));
    const shift = rand.pick([-2, -1, 1, 2, 3]);
    for (let i = from; i < copy.length; i++) copy[i] += shift;
  }
  return copy;
}

const chordStep = (step, chord, notes, base) => {
  for (const move of [0, 1, -1, 2, -2, 3, -3]) {
    const pc = (((pitchOf(step + move, notes, base) % 12) + 12) % 12);
    if (chord.tones.includes(pc)) return step + move;
  }
  return step;
};

function attempt(rand, plan, song, base, centre) {
  const { events, bars, chords } = plan;
  const notes = song.notes;
  const path = rand.pick(PATHS);
  const shapes = new Map();
  const written = [];
  const steps = [];
  const lift = rand.weighted([[0, 3], [1, 2], [2, 3], [3, 1]]);
  for (let bar = 0; bar < 8; bar++) {
    const here = events.filter((event) => event.bar === bar);
    if (!here.length) {
      written.push(null);
      continue;
    }
    const twin = bar >= 4 && bar < 7 && chords[bar].degree === chords[bar - 4].degree;
    let line;
    if (twin && written[bar - 4]?.length === here.length && !(bar === 6 && lift)) {
      line = written[bar - 4];
    } else {
      const key = bars[bar] + (bar % 4 === 3 ? "end" : "");
      let shape = shapes.get(key);
      if (!shape) {
        shape = contour(rand, here.length, notes.length);
        shapes.set(key, shape);
      } else if (shape.length !== here.length) {
        shape = contour(rand, here.length, notes.length);
      } else if (bar === 7 || (bar < 4 && rand.chance(0.45))) {
        shape = vary(rand, shape);
      }
      const main = here.reduce((best, event, i) => (event.strength * 2 + event.length / 4 > here[best].strength * 2 + here[best].length / 4 ? i : best), 0);
      const wanted = centre + path[bar % 4] + (bar === 6 ? lift : 0);
      const middle = Math.round((Math.max(...shape) + Math.min(...shape)) / 2);
      const ideal = wanted + shape[main] - middle;
      const previous = steps[steps.length - 1];
      let landing = chordStep(ideal, here[main].chord, notes, base);
      if (previous !== undefined) {
        let cheapest = Infinity;
        for (let step = ideal - 4; step <= ideal + 4; step++) {
          if (chordStep(step, here[main].chord, notes, base) !== step) continue;
          const jump = Math.abs(step - shape[main] - previous);
          const cost = Math.abs(step - ideal) + Math.max(0, jump - 1) * 0.9;
          if (cost < cheapest) {
            cheapest = cost;
            landing = step;
          }
        }
      }
      line = shape.map((offset) => offset - shape[main] + landing);
    }
    written.push(line);
    steps.push(...line);
  }
  const lastOf = (bar) => {
    for (let i = events.length - 1; i >= 0; i--) if (events[i].bar <= bar) return i;
    return 0;
  };
  const close = lastOf(7);
  const before = steps[Math.max(0, close - 1)];
  const home = Math.round(before / notes.length) * notes.length;
  const homePc = song.tonic % 12;
  if (events[close].chord.tones.includes(homePc) && Math.abs(home - before) <= 4) steps[close] = home;
  else steps[close] = chordStep(steps[close], events[close].chord, notes, base);
  return fitted(steps, events, notes, base);
}

// ─── JUDGING ───

export function judge(steps, events, song, base, centrePitch) {
  const pitches = steps.map((step) => pitchOf(step, song.notes, base));
  const top = Math.max(...pitches);
  const low = Math.min(...pitches);
  let score = 0;
  const span = top - low;
  score -= Math.max(0, 7 - span) * 0.8 + Math.max(0, span - 15) * 0.8;
  const mean = pitches.reduce((sum, p) => sum + p, 0) / pitches.length;
  score -= Math.max(0, Math.abs(mean - centrePitch) - 2) * 0.5;

  let weight = 0;
  let sweet = 0;
  events.forEach((event, i) => {
    const pc = ((pitches[i] % 12) + 12) % 12;
    const share = Math.min(event.length, 12) * (event.strength + 1);
    weight += share;
    if (event.chord.tones.includes(pc)) sweet += share;
    else if (pc === event.chord.colour) sweet += share * (event.length >= 6 ? 1.15 : 0.8);
    else if (clashes(pitches[i], event.chord)) sweet -= share * (event.length >= 4 ? 0.9 : 0.1);
    else sweet += share * (event.length >= 6 ? 0.5 : 0.35);
  });
  score += Math.min(sweet / weight, 0.85) * 12;

  let stepsMade = 0;
  let still = 0;
  let leaps = 0;
  let turns = 0;
  let run = 1;
  let same = 1;
  for (let i = 1; i < pitches.length; i++) {
    const move = pitches[i] - pitches[i - 1];
    const size = Math.abs(move);
    const before = i > 1 ? pitches[i - 1] - pitches[i - 2] : 0;
    if (size === 0) {
      still++;
      same++;
      if (same > 3) score -= 1.2;
      continue;
    }
    same = 1;
    if (size <= 2) stepsMade++;
    if (size >= 5) {
      leaps++;
      if (size === 6 || size === 10 || size === 11) score -= 1.2;
      if (size > 9) score -= size > 12 ? 4 : 1;
      const after = i + 1 < pitches.length ? pitches[i + 1] - pitches[i] : -move;
      score += after * move < 0 ? 0.35 : after === 0 ? 0 : -0.7;
    }
    if (before * move > 0) {
      run++;
      if (run > 4) score -= 0.9;
    } else {
      run = 1;
      if (before * move < 0) turns++;
    }
  }
  const moves = pitches.length - 1;
  score -= Math.abs(stepsMade / moves - 0.42) * 6;
  score -= Math.abs(still / moves - 0.15) * 4;
  score -= Math.abs(leaps / moves - 0.15) * 12;
  score -= Math.max(0, turns / moves - 0.55) * 8;

  const peaks = pitches.filter((p) => p === top).length;
  score -= Math.max(0, peaks - 3) * 0.6;
  const kinds = new Set(pitches).size;
  score -= Math.max(0, 5 - kinds) * 1.2 + Math.max(0, kinds - 9) * 0.5;
  const second = events.findIndex((event) => event.bar >= 4);
  if (second > 0 && Math.max(...pitches.slice(second)) >= Math.max(...pitches.slice(0, second))) score += 0.7;
  const endPc = ((pitches[pitches.length - 1] % 12) + 12) % 12;
  if (endPc === song.tonic % 12) score += 1.2;
  const half = events.reduce((found, event, i) => (event.bar <= 3 ? i : found), 0);
  if (((pitches[half] % 12) + 12) % 12 !== song.tonic % 12) score += 0.8;
  return score;
}

export const baseOf = (song) => 60 + song.tonic - (song.tonic > 6 ? 12 : 0);

const written = (events, steps) => events.map(({ at, length }, i) => ({ at, length, step: steps[i] }));

export function writeTune(song, chordList, rhythm, role, seed, tries = 260) {
  const rand = makeRandom(seed);
  const plan = layout(song, chordList, rhythm);
  const base = baseOf(song);
  const centrePitch = CENTRES[role];
  const centre = nearestStep(centrePitch, song.notes, base);
  const made = [];
  for (let i = 0; i < tries; i++) {
    const steps = attempt(rand, plan, song, base, centre);
    made.push({ steps, score: judge(steps, plan.events, song, base, centrePitch) });
  }
  made.sort((a, b) => b.score - a.score);
  const steps = rand.pick(made.slice(0, 5)).steps.map((step) => {
    while (pitchOf(step, song.notes, base) > HIGHEST) step -= song.notes.length;
    return step;
  });
  return written(plan.events, steps);
}

export function writeShape(song, chordList, role, shape) {
  const plan = layout(song, chordList, shapeRhythm(shape, song.meter));
  const base = baseOf(song);
  const centre = nearestStep(CENTRES[role], song.notes, base);
  const steps = [];
  for (let bar = 0; bar < 8; bar++) {
    const here = plan.events.filter((event) => event.bar === bar);
    let step = chordStep(centre + shape.path[bar % 4] + (bar === 6 ? 1 : 0), plan.chords[bar], song.notes, base);
    here.forEach((event, i) => {
      if (i) step += shape.moves[(i - 1) % shape.moves.length];
      if (step > centre + 7) step -= 3;
      if (step < centre - 7) step += 3;
      steps.push(step);
    });
  }
  const close = steps.length - 1;
  const home = Math.round(steps[close - 1] / song.notes.length) * song.notes.length;
  const { chord } = plan.events[close];
  steps[close] = chord.tones.includes(song.tonic % 12) ? home : chordStep(steps[close - 1], chord, song.notes, base);
  return written(plan.events, fitted(steps, plan.events, song.notes, base));
}

// ─── KEEPING A TUNE ───

export function refit(song, chordList, notes) {
  const { events } = eventsOf(song, chordList, notes);
  const steps = fitted(notes.map((note) => note.step), events, song.notes, baseOf(song));
  return notes.map((note, i) => (note.own || steps[i] === note.step ? note : { ...note, step: steps[i] }));
}

export function moveNotes(notes, oldNotes, newNotes) {
  if (oldNotes.length === newNotes.length) return notes;
  return notes.map((note) => ({ ...note, step: nearestStep(pitchOf(note.step, oldNotes, 0), newNotes, 0) }));
}
