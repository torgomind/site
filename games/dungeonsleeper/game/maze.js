// maze.js
import { DATA } from "./data.js";
import { Rng } from "./rng.js";
import { ZONES } from "./zones.js";

export const OPEN = 0, WALL = 1, SHUT = 2, AJAR = 3, DOWN = 4, UP = 5, LIT = 6;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const walkable = (c) => c === OPEN || c === SHUT || c === AJAR;
export const TUNE = { power: 2.2, hp: 1.2, curve: 1 };
const NO_BLOCK = new Set(["web", "arch"]);

function carve(rng, n, outside) {
  const grid = new Array(n * n).fill(WALL), region = new Array(n * n).fill(-1), rooms = [], at = (x, y) => y * n + x;
  let count = 0;
  for (let tries = 0; tries < 90; tries++) {
    const w = rng.pick([3, 3, 5, 5, 7]), h = rng.pick([3, 3, 5, 5]), x = rng.int(0, (n - w - 2) / 2) * 2 + 1, y = rng.int(0, (n - h - 2) / 2) * 2 + 1;
    if (rooms.some((r) => x <= r.x + r.w && r.x <= x + w && y <= r.y + r.h && r.y <= y + h)) continue;
    rooms.push({ x, y, w, h });
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { grid[at(i, j)] = OPEN; region[at(i, j)] = count; }
    count++;
    if (rooms.length >= n / 3) break;
  }
  for (let sy = 1; sy < n; sy += 2) for (let sx = 1; sx < n; sx += 2) {
    if (grid[at(sx, sy)] !== WALL) continue;
    const list = [[sx, sy, -1]];
    grid[at(sx, sy)] = OPEN; region[at(sx, sy)] = count;
    while (list.length) {
      const [x, y, last] = list[list.length - 1];
      const ways = [0, 1, 2, 3].filter((d) => { const i = x + DIRS[d][0] * 2, j = y + DIRS[d][1] * 2; return i > 0 && j > 0 && i < n && j < n && grid[at(i, j)] === WALL; });
      if (!ways.length) { list.pop(); continue; }
      const d = ways.includes(last) && rng.chance(0.65) ? last : rng.pick(ways), [dx, dy] = DIRS[d];
      for (const k of [1, 2]) { grid[at(x + dx * k, y + dy * k)] = OPEN; region[at(x + dx * k, y + dy * k)] = count; }
      list.push([x + dx * 2, y + dy * 2, d]);
    }
    count++;
  }
  const root = Array.from({ length: count }, (_, i) => i), find = (i) => (root[i] === i ? i : (root[i] = find(root[i])));
  const links = [];
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    if (grid[at(x, y)] !== WALL) continue;
    for (const [a, b] of [[at(x - 1, y), at(x + 1, y)], [at(x, y - 1), at(x, y + 1)]]) if (region[a] >= 0 && region[b] >= 0 && region[a] !== region[b]) links.push([x, y, region[a], region[b]]);
  }
  for (const [x, y, a, b] of rng.shuffle(links)) {
    const joined = find(a) === find(b);
    if (joined && !rng.chance(0.025)) continue;
    if (DIRS.some(([dx, dy]) => [SHUT, AJAR].includes(grid[at(x + dx, y + dy)]))) { if (joined) continue; }
    root[find(a)] = find(b);
    grid[at(x, y)] = !outside && rng.chance(0.7) ? SHUT : OPEN;
  }
  const ends = () => { const out = []; for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) if (grid[at(x, y)] === OPEN && DIRS.filter(([dx, dy]) => grid[at(x + dx, y + dy)] !== WALL).length === 1) out.push([x, y]); return out; };
  for (let k = 0; k < n * 1.4; k++) { const list = ends(); if (list.length < n / 3) break; const [x, y] = rng.pick(list); grid[at(x, y)] = WALL; }
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) if (grid[at(x, y)] === SHUT && !((grid[at(x - 1, y)] === WALL && grid[at(x + 1, y)] === WALL) || (grid[at(x, y - 1)] === WALL && grid[at(x, y + 1)] === WALL))) grid[at(x, y)] = OPEN;
  return { grid, rooms, ends: ends() };
}

export function flood(floor, x0, y0, pass) {
  const { n } = floor, dist = new Int32Array(n * n).fill(-1), queue = [y0 * n + x0];
  dist[queue[0]] = 0;
  for (let q = 0; q < queue.length; q++) { const c = queue[q]; for (const [dx, dy] of DIRS) { const m = c + dy * n + dx; if (dist[m] < 0 && pass(m)) { dist[m] = dist[c] + 1; queue.push(m); } } }
  return { dist, queue };
}

// ─── MONSTERS ───

function roster(zone, depth) {
  const z = ZONES[zone], first = new Set((z.first ?? []).map(String));
  const list = DATA.monsters.filter((m) => first.has(m.id) || z.kinds.includes(m.kind)).sort((a, b) => a.hp - b.hp);
  const spot = (depth - 0.5) / 10, half = 0.2;
  return list.filter((m, i) => { const at = i / list.length; return Math.abs(at - spot) < half || (first.has(m.id) && at < spot + 0.45); }).flatMap((m) => (first.has(m.id) ? [m, m, m] : [m]));
}

function pack(rng, list, depth, boss) {
  const kind = rng.pick(boss ? list.slice(-Math.max(3, Math.ceil(list.length / 4))) : list), many = boss ? 1 : rng.pick(depth > 1 ? [1, 1, 1, 2, 2, 3] : [1, 1, 1, 2]);
  const share = [1, 1, 0.68, 0.52][many], base = TUNE.hp * (11 + 9.5 * depth ** 1.42) * (boss ? 3.2 : 1);
  return { boss, foes: Array.from({ length: many }, () => { const hp = Math.round(base * share * rng.between(0.8, 1.25)); return { id: kind.id, hp, max: hp }; }), power: TUNE.power * (2.6 + 2.05 * depth ** TUNE.curve) * (boss ? 1.3 : 1) * (many === 1 ? 1 : many === 2 ? 0.66 : 0.5) };
}

// ─── FLOORS ───

export function makeFloor(seed, zone, depth, last) {
  const rng = new Rng(seed), z = ZONES[zone], n = Math.min(27, 17 + 2 * Math.floor(depth / 2) + 2 * rng.int(0, 1)), outside = Boolean(z.trees);
  const { grid, rooms, ends } = carve(rng, n, outside), at = (x, y) => y * n + x, floor = { zone, depth, n, grid, things: [], packs: [], chests: [], seen: new Array(n * n).fill(0), steps: 0 };
  const spots = [];
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) if (grid[at(x, y)] === OPEN) for (let d = 0; d < 4; d++) { const [dx, dy] = DIRS[d], wx = x + dx, wy = y + dy, back = grid[at(x - dx, y - dy)]; if (grid[at(wx, wy)] === WALL && walkable(back) && back !== SHUT) spots.push({ x, y, d, wx, wy, end: ends.some(([i, j]) => i === x && j === y) }); }
  const start = rng.pick(spots.filter((s) => s.end).length > 3 ? spots.filter((s) => s.end) : spots);
  grid[at(start.wx, start.wy)] = UP;
  const from = flood(floor, start.x, start.y, (m) => walkable(grid[m])), far = Math.max(...from.queue.map((m) => from.dist[m]));
  const deep = spots.filter((s) => grid[at(s.wx, s.wy)] === WALL && from.dist[at(s.x, s.y)] > far * 0.62), exit = rng.pick(deep.filter((s) => s.end).length ? deep.filter((s) => s.end) : deep);
  if (!last) grid[at(exit.wx, exit.wy)] = DOWN;
  floor.start = { x: start.x, y: start.y, d: (start.d + 2) % 4 }; floor.exit = { x: exit.x, y: exit.y, d: exit.d };
  const used = new Set([at(start.x, start.y), at(exit.x, exit.y)]), free = (x, y) => grid[at(x, y)] === OPEN && !used.has(at(x, y));

  const kinds = roster(zone, depth);
  floor.packs.push({ x: exit.x, y: exit.y, ...pack(rng, kinds, depth, true) });
  const cells = rng.shuffle(from.queue.filter((m) => grid[m] === OPEN && from.dist[m] > 5 && !used.has(m))), want = Math.round(6 + n * 0.42);
  for (const m of cells) { if (floor.packs.length > want) break; const x = m % n, y = (m - x) / n; if (floor.packs.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < 4)) continue; used.add(m); floor.packs.push({ x, y, ...pack(rng, kinds, depth, false) }); }

  const nooks = rng.shuffle([...ends.filter(([x, y]) => free(x, y)), ...rooms.flatMap((r) => [[r.x, r.y], [r.x + r.w - 1, r.y], [r.x, r.y + r.h - 1], [r.x + r.w - 1, r.y + r.h - 1]]).filter(([x, y]) => free(x, y))]);
  const stays = (m) => { const { queue } = flood(floor, start.x, start.y, (k) => k !== m && walkable(grid[k]) && !floor.things.some((t) => t.block && at(t.x, t.y) === k) && !floor.chests.some((c) => at(c.x, c.y) === k)); return queue.length; };
  let room = stays(-1);
  const place = (x, y) => { const left = stays(at(x, y)); if (left < room - 1) return false; room = left; used.add(at(x, y)); return true; };
  for (const [x, y] of nooks) { if (floor.chests.length >= 3 + Math.floor(n / 6)) break; if (free(x, y) && place(x, y)) floor.chests.push({ x, y, open: false, locked: rng.chance(0.6), trap: rng.chance(0.35), tier: depth + rng.between(-0.6, 1.4) }); }
  for (const [x, y] of nooks) { if (!free(x, y)) continue; if (!floor.things.some((t) => t.kind === "pool") && rng.chance(0.3)) { if (place(x, y)) floor.things.push({ x, y, kind: "pool", block: true, use: true }); } else { const kind = rng.pick(z.things), block = !NO_BLOCK.has(kind); if (!block || place(x, y)) floor.things.push({ x, y, kind, block }); } }
  for (const r of rooms) if (r.w >= 5 && rng.chance(0.6)) { const x = r.x + (r.w >> 1), y = r.y + (r.h >> 1), kind = rng.pick(z.things); if (free(x, y) && (NO_BLOCK.has(kind) || place(x, y))) floor.things.push({ x, y, kind, block: !NO_BLOCK.has(kind) }); }
  for (const s of spots) if (!outside && grid[at(s.wx, s.wy)] === WALL && rng.chance(0.075) && !DIRS.some(([dx, dy]) => [LIT, UP, DOWN].includes(grid[at(s.wx + dx, s.wy + dy)]))) grid[at(s.wx, s.wy)] = LIT;
  return floor;
}

// ─── THE ENDING ───

export function makeVault() {
  const n = 15, grid = new Array(n * n).fill(WALL), at = (x, y) => y * n + x, things = [], chests = [];
  for (let y = 3; y <= 11; y++) for (let x = 3; x <= 11; x++) grid[at(x, y)] = OPEN;
  grid[at(7, 12)] = UP; grid[at(7, 2)] = DOWN;
  for (const [x, y] of [[4, 2], [10, 2], [2, 5], [2, 9], [12, 5], [12, 9], [4, 12], [10, 12]]) grid[at(x, y)] = LIT;
  for (const [x, y, kind] of [[3, 3, "hoard"], [11, 3, "hoard"], [3, 11, "hoard"], [11, 11, "hoard"], [3, 5, "gold"], [11, 5, "gold"], [3, 7, "hoard"], [11, 7, "hoard"], [3, 9, "gold"], [11, 9, "gold"], [5, 3, "statue"], [9, 3, "statue"], [5, 11, "armour"], [9, 11, "armour"]]) things.push({ x, y, kind, d: y === 3 ? 2 : y === 11 ? 0 : x < 7 ? 1 : 3, block: true });
  for (const y of [4, 6, 8, 10]) for (const x of [4, 10]) chests.push({ x, y, d: x < 7 ? 1 : 3, open: false, locked: false, trap: false, rich: true, tier: 11 });
  return { zone: "castle", vault: true, depth: 11, n, grid, things, packs: [], chests, seen: new Array(n * n).fill(1), steps: 0, wish: 0, start: { x: 7, y: 11, d: 0 }, exit: { x: 7, y: 3, d: 0 } };
}

export function makeMeadow() {
  const n = 25, grid = new Array(n * n).fill(WALL);
  for (let y = 1; y < 24; y++) for (let x = 0; x < n; x++) if (Math.abs(x - 12) <= 2 + (23 - y) * 0.42 && x > 0 && x < n - 1) grid[y * n + x] = OPEN;
  return { zone: "meadow", depth: 12, n, grid, things: [], packs: [], chests: [], seen: new Array(n * n).fill(0), steps: 0, start: { x: 12, y: 22, d: 0 }, exit: { x: 12, y: 1, d: 0 } };
}

export function makeCrypt() {
  const n = 44, grid = new Array(n * n).fill(WALL), things = [];
  for (let y = 2; y < 42; y++) for (let x = 20; x <= 24; x++) grid[y * n + x] = OPEN;
  for (let y = 3; y < 42; y += 5) for (const x of [19, 25]) grid[y * n + x] = LIT;
  for (let y = 3; y < 40; y += 3) for (const x of [20, 24]) things.push({ x, y, kind: ["tomb", "slab", "candle", "coffin"][(y / 3 + (x === 24 ? 2 : 0)) % 4], d: x === 20 ? 1 : 3, block: true });
  return { zone: "crypt", depth: 13, n, grid, things, packs: [], chests: [], seen: new Array(n * n).fill(0), steps: 0, start: { x: 22, y: 40, d: 0 }, exit: { x: 22, y: 3, d: 0 } };
}
