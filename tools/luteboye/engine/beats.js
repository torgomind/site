// beats.js
import { barSteps, groupStarts, stepsPerBeat } from "./rhythm.js";

export const ROLLED = "Rolled";
const [HARD, MID, SOFT] = [0.95, 0.72, 0.38];
const BARS = 8;

// ─── RECIPES ───

const RECIPES = {
  Rock: { kick: 1.1, push: 0.3, back: "s", time: "h", pace: 2, ghost: 0.1, fill: 0.8 },
  Pop: { kick: 1.2, push: 0.45, back: "s", time: "h", pace: 2, ghost: 0.1, fill: 0.7 },
  Punk: { kick: 1.3, push: 0.35, back: "s", time: "h", pace: 2, ghost: 0, fill: 0.8 },
  Ballad: { kick: 0.8, push: 0.2, back: "r", time: "h", pace: 4, ghost: 0, fill: 0.4 },
  "Half time": { kick: 0.9, push: 0.45, back: "s", half: true, time: "h", pace: 2, ghost: 0.15, fill: 0.6 },
  "Hip hop": { kick: 1.3, push: 0.6, back: "s", time: "h", pace: 2, ghost: 0.3, fill: 0.2 },
  "Boom bap": { kick: 1.4, push: 0.6, back: "s", time: "h", pace: 2, ghost: 0.45, fill: 0.2 },
  "Trip hop": { kick: 1.1, push: 0.6, back: "s", time: "h", pace: "bell", ghost: 0.35, fill: 0.15 },
  Break: { kick: 1.4, push: 0.65, back: "s", time: "c", pace: 2, ghost: 0.7, fill: 0.7 },
  Jungle: { kick: 1.3, push: 0.7, back: "s", time: "h", pace: 2, ghost: 0.9, fill: 0.7 },
  Reggae: { drop: true, kick: 0, push: 0, back: "r", half: true, time: "h", pace: 2, ghost: 0, fill: 0.4 },
  Bossa: { kick: 1.2, push: 0.5, back: null, clave: "r", time: "h", pace: 2, ghost: 0, fill: 0.1 },
  Jazz: { kick: 0.7, push: 0.4, quiet: true, back: "h", time: "c", pace: "bell", ghost: 0.35, fill: 0.2 },
  Waltz: { kick: 0.6, push: 0.1, back: "h", every: true, time: null, pace: 4, ghost: 0, fill: 0.2 },
  March: { kick: 0.9, push: 0.1, back: "s", time: null, pace: 4, ghost: 1.1, fill: 0.5 },
  Toms: { kick: 0.8, push: 0.3, back: null, toms: true, time: null, pace: 4, ghost: 0, fill: 0.4 },
  Folk: { kick: 0.9, push: 0.25, back: "b", time: null, pace: 4, ghost: 0, fill: 0.15 },
  Shaker: { kick: 0.7, push: 0.3, quiet: true, back: "r", half: true, time: "h", pace: "bell", ghost: 0, fill: 0 },
  Heartbeat: { kick: 0.8, push: 0.5, back: "r", half: true, time: null, pace: 4, ghost: 0, fill: 0 },
};

// ─── PATTERNS ───

export function euclid(count, size) {
  const list = [];
  for (let i = 0; i < size; i++) if ((i * count) % size < count) list.push(i);
  return list;
}

const turned = (list, by, size) => list.map((at) => (at + by) % size).sort((a, b) => a - b);

function mapOf(meter) {
  const [size, beat, starts] = [barSteps(meter), stepsPerBeat(meter), groupStarts(meter)];
  const weight = (at) => (at === 0 ? 4 : starts.includes(at) ? 3 : at % beat === 0 ? 2 : at % 2 === 0 ? 1 : 0);
  return { meter, size, beat, starts, weight, spans: meter.groups.map((group) => group * beat) };
}

function backbeats(core, recipe, map) {
  const { starts, spans, beat, size, meter } = map;
  if (!recipe.back) return [];
  const beats = Array.from({ length: size / beat }, (_, i) => i * beat).slice(1);
  if (recipe.every) return beats.filter((at) => !starts.includes(at));
  if (recipe.half) {
    const pool = meter.unit === 8 && starts.length > 1 ? starts.slice(1) : beats;
    return [pool.reduce((best, at) => (Math.abs(at - size / 2) < Math.abs(best - size / 2) ? at : best))];
  }
  if (meter.unit === 4) {
    return starts.map((start, i) => start + (spans[i] >= 12 ? core.three : 4));
  }
  if (starts.length === 1) return [beats.at(-1)];
  const odd = starts.filter((_, i) => i % 2);
  return starts.length % 2 && core.tail ? [...odd.slice(0, -1), starts.at(-1)] : odd;
}

function kicks(rand, recipe, map, backs, accents, wild) {
  const { size, starts, beat, weight } = map;
  const half = size / 2;
  const push = Math.min(0.75, recipe.push + (wild ? 0.15 : 0));
  const pulses = Array.from({ length: size / beat }, (_, i) => i * beat);
  const made = new Map();
  for (let tries = 0; tries < 90; tries++) {
    const count = Math.max(1, Math.min(half, Math.round(starts.length * (recipe.kick || 1) * (0.75 + rand.next() * 0.6))));
    const even = turned(euclid(count, half), Math.floor(rand.next() * half), half).map((at) => at * 2);
    let list = [...new Set([0, ...even])];
    if (rand.chance(push * 0.5)) list = [...new Set(list.map((at) => (at && at % beat === 0 && rand.chance(0.4) ? at - 1 : at)))];
    list = list.filter((at) => !backs.includes(at) && !backs.includes(at - 1)).sort((a, b) => a - b);
    const loose = list.filter((at) => weight(at) <= 1).length / list.length;
    const heard = accents.length ? list.filter((at) => accents.includes(at)).length / list.length : 0.5;
    const strong = starts.filter((at) => !backs.includes(at));
    const held = strong.filter((at) => list.includes(at)).length / strong.length;
    const close = list.filter((at, i) => i && at - list[i - 1] === 1).length;
    const gaps = list.map((at, i) => (list[i + 1] ?? size) - at);
    const flat = pulses.length > 2 && pulses.every((at) => list.includes(at) || backs.includes(at)) ? 2.5 : 0;
    const four = pulses.length > 2 && pulses.every((at) => list.includes(at)) ? 20 : 0;
    const score = heard * 1.3 + held * 1.1 - Math.abs(loose - push) * 2.6 - close * 1.2 - flat - four - Math.max(0, Math.max(...gaps) - Math.max(12, beat * 3)) * 0.15;
    made.set(list.join(), { list, score });
  }
  return [...made.values()].sort((a, b) => b.score - a.score).map(({ list }) => list);
}

function bellOf(rand, map) {
  const { size, weight } = map;
  const half = size / 2;
  const count = Math.max(2, Math.round(half * (0.5 + rand.next() * 0.2)));
  const all = Array.from({ length: half }, (_, by) => turned(euclid(count, half), by, half).map((at) => at * 2)).filter((list) => list[0] === 0);
  const fit = (list) => list.reduce((sum, at) => sum + weight(at), 0);
  return all.sort((a, b) => fit(b) - fit(a))[0];
}

function timekeeper(rand, core, recipe, map, speed) {
  const { size, starts, beat } = map;
  if (!recipe.time) return [];
  if (recipe.pace === "bell" || core.ringing) return core.bell.map((at) => ({ at, drum: recipe.time, loud: starts.includes(at) ? MID : SOFT }));
  const pace = recipe.pace === 2 && speed > 165 ? 4 : recipe.pace;
  const hits = [];
  for (let at = 0; at < size; at += pace) hits.push({ at, drum: recipe.time, loud: at % beat === 0 ? MID : SOFT });
  if (speed <= 95 && pace === 2 && rand.chance(0.45)) hits.push({ at: core.skip, drum: recipe.time, loud: SOFT });
  return hits;
}

function claveOf(rand, map) {
  const half = map.size / 2;
  const shape = euclid(Math.max(2, Math.round(half * 0.4)), half);
  return rand.pick(shape.map((by) => turned(shape, half - by, half))).map((at) => at * 2);
}

const claveOn = (core, drum) => core.clave.map((at) => ({ at, drum, loud: at ? MID : HARD }));

// ─── GROOVE ───

export function makeGroove(rand, style, { meter, speed }, accents = [], wild = false) {
  const recipe = RECIPES[style] ?? RECIPES.Rock;
  const map = mapOf(meter);
  const { starts, size } = map;
  const core = { three: rand.pick([4, 8, 8]), tail: rand.chance(0.45) };
  const backs = backbeats(core, recipe, map);
  core.kicks = rand.pick(kicks(rand, recipe, map, backs, accents, wild).slice(0, 5));
  core.bell = bellOf(rand, map);
  core.ringing = (wild && rand.chance(0.4)) || (starts.length > 2 && starts.length % 2 === 1 && rand.chance(0.25));
  core.clave = claveOf(rand, map);
  core.skip = 1 + 2 * Math.floor(rand.next() * (size / 2));
  return core;
}

function nudge(rand, list, map, backs, accents, way = null) {
  const { size, beat, weight } = map;
  const pulses = Array.from({ length: size / beat }, (_, i) => i * beat);
  const steady = (made) => pulses.length > 2 && pulses.every((at) => made.includes(at));
  const moves = [];
  if (way !== "add" && list.length > 2) for (const at of list) if (at) moves.push([list.filter((one) => one !== at), weight(at) <= 1 ? 1.5 : 0.6]);
  if (way !== "drop") {
    for (let at = 2; at < size; at += 2) {
      if (list.includes(at) || backs.includes(at)) continue;
      const crowd = list.includes(at - 2) && list.includes(at + 2) ? 0.2 : 1;
      moves.push([[...list, at].sort((a, b) => a - b), crowd * (weight(at) === 1 ? 1.6 : 0.8) * (accents.includes(at) ? 2.5 : 1)]);
    }
  }
  const fair = moves.filter(([made]) => !steady(made));
  return fair.length ? rand.weighted(fair) : list;
}

function shapeKicks(rand, core, recipe, map, backs, accents, size, wild) {
  if (recipe.drop) return backs;
  if (!recipe.kick) return [];
  const { starts, weight } = map;
  let list = [0, ...core.kicks.filter((at) => at && !backs.includes(at))];
  if (size === "soft") {
    const signature = list.find((at) => weight(at) <= 1);
    list = list.filter((at) => starts.includes(at) || at === signature);
  }
  if (size === "near") list = nudge(rand, list, map, backs, accents);
  if (size === "big") for (let i = 0; i < (map.size > 8 && rand.chance(0.6) ? 2 : 1); i++) list = nudge(rand, list, map, backs, accents, "add");
  if (wild && size !== "main") list = nudge(rand, list, map, backs, accents);
  return list;
}

function ghosts(rand, recipe, map, taken, backs) {
  const hits = [];
  if (!recipe.ghost) return hits;
  const edge = (at) => backs.some((back) => at === back - 1 || at === back + 1 || at === back + 3 || at === back - 2);
  for (let at = 1; at < map.size; at++) {
    if (taken.has(at) || (map.weight(at) > 1 && recipe.ghost < 1) || hits.at(-1)?.at === at - 1) continue;
    if (rand.chance(recipe.ghost * (edge(at) ? 0.45 : 0.14))) hits.push({ at, drum: "s", loud: SOFT });
  }
  return hits;
}

function fillIn(rand, map, bar) {
  const span = Math.min(8, map.size / 2 >= 4 ? Math.max(4, map.spans.at(-1)) : map.size);
  const from = map.size - Math.min(span, map.size - (map.starts.length > 1 ? map.starts[1] : map.beat));
  const long = map.size - from;
  const kept = bar.filter((hit) => hit.at < from);
  const drums = rand.pick([["s", "t", "l"], ["s", "s", "l"], ["t", "t", "l"], ["s", "t", "t"], ["t", "l", "l"]]);
  const made = [{ at: from, drum: drums[0], loud: MID }];
  for (let i = 1; i < long; i++) {
    const late = i / long;
    if (!rand.chance(i % 2 === 0 ? 0.82 : 0.12 + late * 0.4)) continue;
    made.push({ at: from + i, drum: drums[Math.min(2, Math.floor(late * 3))], loud: i % 2 ? SOFT : late > 0.6 ? HARD : MID });
  }
  return [...kept, { at: from, drum: "k", loud: MID }, ...made];
}

// ─── BEAT ───

export function growBeat(rand, style, { meter, speed }, accents = [], wild = false, core = makeGroove(rand, style, { meter, speed }, accents, wild), size = "main") {
  const recipe = RECIPES[style] ?? RECIPES.Rock;
  const map = mapOf(meter);
  const backs = [...new Set(backbeats(core, recipe, map))].filter((at) => at > 0 && at < map.size);
  const main = shapeKicks(rand, core, recipe, map, backs, accents, size, wild);
  const other = recipe.drop || !recipe.kick ? main : nudge(rand, main, map, backs, accents);
  const time = timekeeper(rand, core, recipe, map, speed);
  const steady = [
    ...time.filter((hit) => recipe.time !== "h" || recipe.back !== "h" || !backs.includes(hit.at)),
    ...backs.map((at) => ({ at, drum: recipe.back, loud: recipe.quiet || recipe.every ? MID : HARD })),
    ...(recipe.clave ? claveOn(core, recipe.clave) : []),
    ...(recipe.toms ? claveOn(core, "l") : []),
  ];
  if (recipe.toms) {
    const low = steady.map(({ at }) => at);
    const free = Array.from({ length: map.size / 2 }, (_, i) => i * 2).filter((at) => at && !low.includes(at));
    for (const at of free) if (rand.chance(0.4)) steady.push({ at, drum: "t", loud: MID });
  }
  const barWith = (list) => {
    const low = list.map((at) => ({ at, drum: "k", loud: recipe.quiet ? SOFT : map.weight(at) >= 3 ? HARD : map.weight(at) === 0 ? SOFT : MID }));
    return [...steady, ...low, ...ghosts(rand, recipe, map, new Set([...list, ...backs]), backs)];
  };
  const [a, b] = [barWith(main), barWith(other)];
  const plan = rand.weighted([["AAAB", 4], ["ABAB", 2], ["AABA", 2], ["AABB", 1]]);
  const hits = [];
  for (let bar = 0; bar < BARS; bar++) {
    let cell = plan[bar % 4] === "A" ? a : b;
    if (bar % 4 === 3 && recipe.time === "h" && !recipe.quiet && map.size > 6 && recipe.ghost < 0.8 && rand.chance(0.35)) {
      const last = map.size - 2;
      if (!backs.includes(last)) cell = [...cell.filter((hit) => hit.drum !== "h" || hit.at < last), { at: last, drum: "o", loud: SOFT }];
    }
    if (bar === BARS - 1 && rand.chance(recipe.fill)) cell = fillIn(rand, map, cell);
    const seen = new Set();
    for (const hit of cell) {
      const key = `${hit.at}${hit.drum}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({ at: bar * map.size + hit.at, drum: hit.drum, loud: hit.loud });
    }
  }
  return hits;
}
