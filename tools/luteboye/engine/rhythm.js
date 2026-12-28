// rhythm.js

// ─── METERS ───

export function groupingsOf(beats) {
  if (beats < 4) return [[beats]];
  const found = [];
  const walk = (left, list) => {
    if (left === 0) found.push(list);
    if (left >= 2) walk(left - 2, [...list, 2]);
    if (left >= 3) walk(left - 3, [...list, 3]);
  };
  walk(beats, []);
  const untidy = (list) => list.length * 10 + list.reduce((sum, size, i) => sum + (i && size !== list[i - 1] ? 4 : 0) + (i && size > list[i - 1] ? 1 : 0), 0);
  return found.sort((a, b) => untidy(a) - untidy(b));
}

export function defaultGroups(beats, unit) {
  const all = groupingsOf(beats);
  if (unit === 4 && beats % 2 === 0 && beats !== 6) return all.find((list) => list.every((size) => size === 2)) ?? all[0];
  if (beats % 3 === 0) return all.find((list) => list.every((size) => size === 3)) ?? all[0];
  return all[0];
}

export const stepsPerBeat = (meter) => (meter.unit === 8 ? 2 : 4);
export const barSteps = (meter) => meter.groups.reduce((sum, size) => sum + size, 0) * stepsPerBeat(meter);

export function groupStarts(meter) {
  const starts = [];
  let at = 0;
  for (const size of meter.groups) {
    starts.push(at);
    at += size * stepsPerBeat(meter);
  }
  return starts;
}

// ─── CELLS ───

const BODY = {
  1: [["x---", 4], ["x-x-", 3], ["x...", 1], ["x-xx", 1]],
  2: [
    ["x-------", 5], ["x---x---", 8], ["x---x-x-", 8], ["x-x-x---", 6], ["x-x-x-x-", 4], ["x-----x-", 7],
    ["x--x--x-", 5], ["x--x----", 4], ["x-x---x-", 5], ["x-x-----", 3], ["x---....", 2], ["x-x-....", 2],
    ["..x-x-x-", 4], ["..x---x-", 4], ["..x-x---", 3], ["....x-x-", 3], ["....x---", 3], ["x-----xx", 1.5],
    ["x---x-xx", 1.5], ["x-xxx---", 1.5], ["--x-x-x-", 3], ["--x---x-", 3], ["----x-x-", 3], ["----x---", 2],
  ],
  3: [
    ["x-----------", 4], ["x---x---x---", 7], ["x-------x---", 9], ["x---x-------", 6], ["x-----x-x---", 7],
    ["x-------x-x-", 6], ["x-----x-----", 4], ["x---x---x-x-", 5], ["x---x-x-x---", 6], ["x-x-x---x---", 5],
    ["x-x-x-x-x-x-", 2], ["x-x-x-------", 4], ["x--x--x--x--", 2], ["x-----x-x-x-", 5], ["x---x-----x-", 4],
    ["....x---x---", 4], ["..x-x-x-x---", 4], ["....x-x-x-x-", 3], ["----x---x---", 3], ["----x-x-x-x-", 2],
    ["x---x---....", 3], ["x-x-x---....", 3], ["x-----xxx---", 1.5], ["x---x-xxx---", 1.5],
  ],
};

const ENDING = {
  1: [["x---", 1]],
  2: [["x-----..", 5], ["x---....", 6], ["x-------", 4], ["x-x-....", 2], ["x---..x-", 3], ["........", 2]],
  3: [["x-------....", 7], ["x---x---....", 5], ["x-----------", 4], ["x---x-------", 3], ["x-x-x---....", 4], ["x---........", 3], ["x-------..x-", 2], ["............", 1.5]],
};

const halve = (cell) => (/^(.[^x])*$/.test(cell) ? [...cell].filter((_, i) => i % 2 === 0).join("") : null);

function cellsFor(table, size, unit) {
  if (unit === 4) return table[size];
  return table[size].map(([cell, weight]) => [halve(cell), weight]).filter(([cell]) => cell);
}

const hits = (text) => text.split("x").length - 1;

function chooseCell(rand, table, size, meter, target, allow) {
  const pairs = cellsFor(table, size, meter.unit)
    .filter(([cell]) => allow(cell))
    .map(([cell, weight]) => {
      const beats = meter.unit === 8 ? size / 2 : size;
      const miss = hits(cell) / beats - target;
      return [cell, weight * Math.exp((-miss * miss) / 0.3) + 1e-6];
    });
  return rand.weighted(pairs);
}

// ─── BARS ───

function bodyBar(rand, meter, target, first) {
  return meter.groups
    .map((size, i) => chooseCell(rand, BODY, size, meter, target, (cell) => (i > 0 ? true : first ? cell[0] !== "-" : true)))
    .join("");
}

function endingBar(rand, meter, target) {
  const last = meter.groups.length - 1;
  const cells = meter.groups.map((size, i) => {
    if (i < last) return chooseCell(rand, BODY, size, meter, target * 0.8, (cell) => cell[0] !== "." || i > 0);
    return rand.weighted(cellsFor(ENDING, size, meter.unit));
  });
  if (last > 1 && rand.chance(0.6)) {
    const held = cells[last - 1];
    cells[last - 1] = "x" + "-".repeat(held.length - 1);
    if (rand.chance(0.6)) cells[last] = ".".repeat(cells[last].length);
  }
  return cells.join("");
}

const PLANS = [["ABAC", 6], ["AABC", 3], ["ABAB", 1], ["AAAC", 2.5], ["ABBC", 1]];

export const TARGETS = { sparse: 0.75, medium: 1.15, busy: 1.7 };

export function notesOf(bars) {
  const text = bars.join("");
  const notes = [];
  for (let at = 0; at < text.length; at++) {
    if (text[at] !== "x") continue;
    let end = at + 1;
    while (text[end] === "-") end++;
    notes.push({ at, length: end - at });
  }
  return notes;
}

function scoreRhythm(bars, meter, target) {
  const size = barSteps(meter);
  const beat = stepsPerBeat(meter);
  const quarters = size / 4;
  const notes = notesOf(bars);
  const lengths = new Set(notes.map((n) => n.length));
  let score = 0;
  if (lengths.size < 2) score -= 4;
  if (lengths.size > 5) score -= lengths.size - 5;
  const longest = Math.max(...notes.map((n) => n.length));
  if (longest >= 6) score += 1.5;
  if (longest > size) score -= 3;
  score -= Math.abs(notes.length / (quarters * 4) - target * 0.9) * 4;
  const offbeat = notes.filter((n) => n.at % beat !== 0).length / notes.length;
  score -= Math.abs(offbeat - 0.3) * 2.5;
  const tail = bars[3];
  if (/\.{2,}$/.test(tail)) score += 0.6;
  if (hits(tail) < hits(bars[0])) score += 0.7;
  const quiet = [...bars.slice(0, 3).join("")].filter((c) => c === ".").length / (size * 3);
  if (quiet > 0.28) score -= (quiet - 0.28) * 12;
  if (bars[0][0] !== "x") score -= 0.8;
  const starts = groupStarts(meter);
  for (const start of starts) if (bars[0][start] === "x") score += 0.8 / starts.length;
  let run = 0;
  let worst = 0;
  notes.forEach((n, i) => {
    run = i && n.length === notes[i - 1].length ? run + 1 : 1;
    worst = Math.max(worst, run);
  });
  if (worst > 6) score -= (worst - 6) * 0.6;
  return score;
}

export function rollRhythm(rand, meter, density) {
  const target = TARGETS[density];
  const made = [];
  for (let tries = 0; tries < 80; tries++) {
    const plan = rand.weighted(PLANS);
    const parts = { A: bodyBar(rand, meter, target, true), B: bodyBar(rand, meter, target, false), C: endingBar(rand, meter, target) };
    const bars = [...plan].map((letter) => parts[letter]);
    if (plan === "ABAB") bars[3] = parts.C;
    if (!hits(bars[0]) || !hits(bars[1]) || !hits(bars[3])) continue;
    made.push({ bars, score: scoreRhythm(bars, meter, target) });
  }
  made.sort((a, b) => b.score - a.score);
  return rand.pick(made.slice(0, 8)).bars;
}
