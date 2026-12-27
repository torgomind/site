// sim.js
import { DATA } from "./data.js";
import { AJAR, DIRS, DOWN, LIT, OPEN, SHUT, UP, flood, makeCrypt, makeFloor, makeMeadow, makeVault, walkable } from "./maze.js";
import { NAMES } from "./names.js";
import { Rng } from "./rng.js";
import { MAIN_TEN, ZONES } from "./zones.js";

const ROLES = {
  Fighter: { hp: 11, hit: 1.15, front: 5, slots: ["Sword", "Axe", "Hammer", "Spear"] }, Samurai: { hp: 10, hit: 1.22, front: 5, slots: ["Katana"] }, Lord: { hp: 10, hit: 1, front: 5, heal: 0.6, slots: ["Sword"] }, Valkyrie: { hp: 9, hit: 1.05, front: 4, heal: 0.4, slots: ["Spear"] },
  Thief: { hp: 7, hit: 0.95, front: 3, lock: 0.85, slots: ["Dagger"] }, Ninja: { hp: 7.5, hit: 1.12, front: 3, lock: 0.7, crit: 0.15, slots: ["Katana", "Dagger"] }, Hunter: { hp: 7, hit: 1.08, front: 2, slots: ["Bow"] }, Bard: { hp: 7, hit: 0.85, front: 2, lock: 0.5, heal: 0.3, slots: ["Whip"] },
  Cleric: { hp: 7, hit: 0.75, front: 1, heal: 1, slots: ["Mace", "Club"] }, Mage: { hp: 5, hit: 0.5, front: 0, magic: 1, slots: ["Staff"] },
};
const RACES = ["Human", "Elf", "Dwarf", "Gnome", "Hobbit", "Fairy", "Beastkin", "Dragonkin"];
const SPELLS = [["Fire", "spell3", "firemix1", 1], ["Ice", "spell2", "spell46", 1], ["Lightning", "spell6", "crackle2", 1], ["Acid", "spell4", "spell26", 1], ["Flame wave", "spell10", "flmbld", 0.62], ["Blizzard", "spell12", "spell95", 0.62], ["Magic missile", "spell11", "spell25", 1]];
const TRAPS = ["Rockslide", "Poison Needles", "Bomb", "Poison Gas"];
const need = (level) => Math.round(34 * level ** 1.75);
const gearOf = (m, slot) => m.gear[slot]?.tier ?? 0;
const attackOf = (m) => (3 + m.level * 1.5 + gearOf(m, "weapon") * 2.3 + (m.str - 10) * 0.25) * ROLES[m.role].hit;
const guardOf = (m) => gearOf(m, "armour") * 0.5 + gearOf(m, "shield") * 0.3 + gearOf(m, "helm") * 0.2 + gearOf(m, "gloves") * 0.14 + gearOf(m, "boots") * 0.14 + gearOf(m, "cape") * 0.12;
const PRICED = {};
for (const [title, type, slot, price] of DATA.items) (PRICED[slot] ??= []).push({ title, type, slot, price });
for (const list of Object.values(PRICED)) list.sort((a, b) => a.price - b.price);
export const MONSTERS = Object.fromEntries(DATA.monsters.map((m) => [m.id, m]));

export class Game {
  constructor(save, seed = Math.floor(Math.random() * 2 ** 32)) {
    this.clock = 0; this.next = 0; this.hear = () => {}; this.camera = null; this.fight = null; this.sparks = []; this.hurt = {}; this.camp = false; this.fade = null; this.door = null; this.banner = null; this.moves = new Map(); this.credits = null; this.auto = true; this.rate = 1; this.held = null; this.tap = null;
    this.S = save ?? { version: 1, dungeon: 0, wins: 0, log: [] };
    this.rng = new Rng(seed);
    if (!save) this.newDungeon();
    this.run = this.live();
    this.snap();
  }
  get floor() { return this.S.floors[this.S.depth - 1]; }
  get alive() { return this.S.party.filter((m) => m.hp > 0); }
  say(text, tone = "") { this.S.log.push([text, tone]); if (this.S.log.length > 60) this.S.log.shift(); }
  sound(id, level = 1, extra = {}) { this.hear({ id, level, ...extra }); }
  advance(dt) { this.clock += dt; for (let k = 0; this.clock >= this.next && k < 400; k++) this.next += this.run.next().value; if (this.next < this.clock - 5) this.next = this.clock; }

  // ─── SETTING UP ───
  newDungeon() {
    const { rng, S } = this, others = Object.keys(ZONES).filter((z) => !MAIN_TEN.includes(z) && !ZONES[z].secret);
    const list = rng.shuffle(MAIN_TEN).slice(0, 7).concat(rng.shuffle(others).slice(0, 3));
    Object.assign(S, { dungeon: S.dungeon + 1, zones: rng.shuffle(list), floors: [], remains: [], parties: 0, best: 1, kills: 0, gold: 0, bag: [], fallen: [], slain: {}, last: null, deepest: 1, party: [] });
    this.say(`Dungeon ${S.dungeon}`, "gold");
    this.enter(1);
    this.newParty();
  }
  enter(depth, up = false) {
    const { S, rng } = this;
    for (let d = S.floors.length + 1; d <= depth; d++) S.floors.push(d === 11 ? makeVault() : d === 12 ? makeMeadow() : d === 13 ? makeCrypt() : makeFloor(rng.int(1, 2 ** 31), S.zones[d - 1], d, d === 10));
    if (depth > 10) { S.zones[10] = "castle"; S.zones[11] = "meadow"; S.zones[12] = "crypt"; }
    S.depth = depth; S.deepest = Math.max(S.deepest, depth);
    const spot = up ? this.floor.exit : this.floor.start;
    S.x = spot.x; S.y = spot.y; S.d = up ? (spot.d + 2) % 4 : spot.d;
    this.look(); this.snap();
  }
  newParty() {
    const { S, rng } = this;
    S.parties++;
    const taken = new Set(S.party.flatMap((m) => [m.name, m.face])), count = 6, level = Math.max(1, Math.floor(S.best * 0.7));
    S.party = Array.from({ length: count }, () => {
      let face; do { const list = DATA.faces.flatMap((f) => new Array(f[3]).fill(f)); face = rng.pick(list); } while (taken.has(face[0]));
      taken.add(face[0]);
      let name; do name = rng.pick(NAMES); while (taken.has(name));
      taken.add(name);
      const role = face[2] || rng.pick(Object.keys(ROLES)), stat = () => rng.int(4, 9) + rng.int(4, 9);
      const m = { name, face: face[0], race: face[1] || rng.pick(RACES), role, level, xp: 0, str: stat(), int: stat(), vit: stat(), agi: stat(), luk: stat(), gear: {}, kills: 0 };
      m.gear.weapon = this.makeItem(0.5 + level * 0.18, "weapon", role); m.gear.armour = this.makeItem(0.4 + level * 0.15, "armour");
      m.max = Math.round(12 + (ROLES[role].hp + (m.vit - 12) * 0.3) * (1 + (level - 1) * 0.62)); m.hp = m.max; m.magic = this.magicOf(m); m.mp = m.magic;
      return m;
    }).sort((a, b) => ROLES[b.role].front - ROLES[a.role].front);
    this.say(S.parties === 1 ? "A party enters." : `Party ${S.parties} enters.`, "gold");
  }
  magicOf(m) { const r = ROLES[m.role]; return r.magic || r.heal ? Math.round((r.magic ? 5 : 4 * r.heal + 1) + m.level * 1.1 + (m.int - 12) * 0.2) : 0; }
  makeItem(tier, slot, role) {
    const { rng } = this, types = role && slot === "weapon" ? ROLES[role].slots : null, list = types ? PRICED[slot].filter((i) => types.includes(i.type)) : PRICED[slot], at = Math.max(0, Math.min(0.999, tier / 12 + rng.between(-0.05, 0.05)));
    const item = list[Math.floor(at * list.length)];
    return { title: item.title, type: item.type, slot, tier: Math.max(0.3, Math.round(tier * 10) / 10) };
  }

  // ─── MOVING ───
  snap() { const { x, y, d } = this.S; this.camera = { x, y, a: d, fx: x, fy: y, fa: d, from: this.clock, for: 0 }; }
  glide(x, y, a, secs) { const now = this.pose(); this.camera = { x, y, a, fx: now.x, fy: now.y, fa: now.a, from: this.next, for: secs }; }
  pose() { const c = this.camera, t = c.for ? Math.max(0, Math.min(1, (this.clock - c.from) / c.for)) : 1, s = t * t * (3 - 2 * t); return { x: c.fx + (c.x - c.fx) * s, y: c.fy + (c.y - c.fy) * s, a: c.fa + (c.a - c.fa) * s, moving: t < 1, t }; }
  look() {
    const f = this.floor, { x, y } = this.S, { n } = f, mark = (i, j) => { f.seen[j * n + i] = 1; };
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) mark(x + i, y + j);
    for (const [dx, dy] of DIRS) for (let k = 1; k < 8; k++) { const i = x + dx * k, j = y + dy * k, c = f.grid[j * n + i]; mark(i, j); if (c !== OPEN && c !== AJAR) break; mark(i + dy, j + dx); mark(i - dy, j - dx); }
  }
  packAt(x, y) { return this.floor.packs.find((p) => p.x === x && p.y === y); }
  blocked(m) { const f = this.floor, x = m % f.n, y = (m - x) / f.n; return f.things.some((t) => t.block && t.x === x && t.y === y) || f.chests.some((c) => c.x === x && c.y === y); }
  *face(d, pace = 0.5) {
    if (d === this.S.d) return;
    let turn = (d - this.S.d + 4) % 4;
    if (turn === 3) turn = -1;
    const a = this.S.d + turn;
    this.glide(this.S.x, this.S.y, a, Math.abs(turn) * pace);
    yield Math.abs(turn) * pace + (this.auto ? 0.06 : 0.01);
    this.S.d = d; this.snap();
  }
  *step(d) { yield* this.face(d); yield* this.stride(d, 0.72); }
  *stride(d, secs) {
    const { S } = this, f = this.floor, [dx, dy] = DIRS[d];
    const x = S.x + dx, y = S.y + dy, m = y * f.n + x;
    if (f.grid[m] === SHUT) { this.door = { m, from: this.next, for: 0.9 }; this.sound(ZONES[f.zone].label === "Spaceship" ? "mgkdoor" : this.rng.pick(["door_00", "door_02", "door_03"]), 0.7); yield 1; f.grid[m] = AJAR; this.door = null; }
    this.glide(x, y, S.d, secs);
    this.sound("dirtstep", 0.32, { rate: this.rng.between(0.85, 1.1) });
    yield secs + 0.02;
    S.x = x; S.y = y; f.steps++; this.look();
  }
  route(goal) {
    const f = this.floor, here = this.S.y * f.n + this.S.x, open = (m) => walkable(f.grid[m]) && f.seen[m] && !this.blocked(m) && !this.packAt(m % f.n, Math.floor(m / f.n));
    const { dist, queue } = flood(f, this.S.x, this.S.y, open);
    let best = null, low = Infinity;
    for (const m of queue) { if (dist[m] >= low) break; const extra = goal(m); if (extra === null || extra === undefined) continue; if (dist[m] + extra < low) { low = dist[m] + extra; best = m; } }
    if (best === null) return null;
    const path = [];
    for (let m = best; m !== here;) { const ways = [0, 1, 2, 3].filter((k) => { const b = m - DIRS[k][1] * f.n - DIRS[k][0]; return dist[b] === dist[m] - 1 && dist[b] >= 0; }), k = path.length && ways.includes(path[path.length - 1]) ? path[path.length - 1] : ways[0]; path.push(k); m -= DIRS[k][1] * f.n + DIRS[k][0]; }
    return { path: path.reverse(), at: best };
  }
  beside(m, list) { const f = this.floor, x = m % f.n, y = Math.floor(m / f.n); for (const t of list) { const d = DIRS.findIndex(([dx, dy]) => t.x === x + dx && t.y === y + dy); if (d >= 0) return { t, d }; } return null; }

  // ─── PROWLING ───
  prowl(eager) {
    const { S, rng } = this, f = this.floor, { n } = f, { dist } = flood(f, S.x, S.y, (m) => (f.grid[m] === OPEN || f.grid[m] === AJAR) && !this.blocked(m)), at = (x, y) => dist[y * n + x];
    for (const p of f.packs) {
      const far = at(p.x, p.y);
      if (p.boss || far < 0 || far > 7) { p.awake = false; continue; }
      if (!p.awake) { if (far > 5) continue; p.awake = true; const info = MONSTERS[p.foes[0].id]; this.sound("voice", 0.2 + 0.2 / far, { kind: info.kind, foe: info.id }); continue; }
      if (far < 2 || !rng.chance(eager)) continue;
      const ways = DIRS.map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => at(x, y) > 0 && !this.packAt(x, y)), closer = ways.filter(([x, y]) => at(x, y) < far), to = rng.chance(0.85) && closer.length ? rng.pick(closer) : ways.length ? rng.pick(ways) : null;
      if (!to) continue;
      this.moves.set(p, { x: p.x, y: p.y, from: this.next, for: this.auto ? 0.7 : 0.4 * this.rate });
      [p.x, p.y] = to;
    }
  }
  menace() { return this.beside(this.S.y * this.floor.n + this.S.x, this.floor.packs.filter((p) => p.awake)); }

  // ─── TESTING ───
  test(kind) {
    const { S } = this;
    if (kind === "Win fight") { if (this.fight) for (const f of this.fight.pack.foes) f.hp = Math.min(f.hp, 1); return; }
    if (kind === "Level up") { this.train(1 + Math.max(...S.party.map((m) => m.level))); return; }
    this.fight = null; this.camp = false; this.door = null; this.fade = null; this.banner = null; this.credits = null; this.next = this.clock;
    if (!this.alive.length) { this.enter(1); this.newParty(); }
    this.snap();
    this.run = this.staged(kind);
  }
  *staged(kind) {
    const { S } = this;
    if (kind === "Next floor" && S.depth < 10) { this.enter(S.depth + 1); this.banner = { text: ZONES[this.floor.zone].label, until: this.next + 4 }; }
    if (kind === "Rest") yield* this.rest();
    if (kind === "Kill party") for (const m of this.alive) { this.harm(m, m.hp, "Debug"); yield 0.7; }
    if (kind === "Treasure") yield* this.vault();
    if (kind === "Credits") { this.pretend(); this.enter(12); yield* this.ending(); }
    if (kind === "Final boss") {
      this.enter(10); this.train(13);
      const f = this.floor, { dist } = flood(f, f.exit.x, f.exit.y, (m) => walkable(f.grid[m]) && !this.blocked(m)), m = dist.findIndex((far) => far === 3);
      if (!f.packs.some((p) => p.boss)) { yield* this.vault(); } else { f.seen.fill(1); f.wish = 0; f.packs = f.packs.filter((p) => p.boss); if (m >= 0) { S.x = m % f.n; S.y = Math.floor(m / f.n); } this.snap(); }
    }
    yield* this.live();
  }
  pretend() {
    const { S, rng } = this;
    this.enter(10); S.fallen ??= []; S.slain ??= {};
    if (Object.keys(S.slain).length < 8) for (const f of S.floors) for (const p of f.packs) for (const q of p.foes) S.slain[q.id] = (S.slain[q.id] ?? 0) + rng.int(1, 3);
    const names = Object.keys(S.slain);
    while (S.fallen.length < 12) S.fallen.push({ name: rng.pick(NAMES), face: rng.pick(DATA.faces)[0], race: rng.pick(RACES), role: rng.pick(Object.keys(ROLES)), level: rng.int(2, 12), depth: rng.int(2, 10), by: MONSTERS[rng.pick(names)].name });
  }
  train(level) {
    for (const m of this.alive) { while (m.level < level) { const xp = need(m.level) - m.xp; this.raise(m, xp, true); } if (level > 9) for (const slot of ["weapon", "armour", "shield", "helm"]) if (gearOf(m, slot) < level * 0.7) m.gear[slot] = this.makeItem(level * 0.7, slot, m.role); m.hp = m.max; m.mp = m.magic; }
  }

  // ─── THE LOOP ───
  *live() {
    yield 1.2;
    for (;;) {
      if (!this.alive.length) { yield* this.wiped(); continue; }
      this.saved = JSON.stringify(this.S);
      yield* (this.auto || this.S.depth >= 12 ? this.decide() : this.steer());
    }
  }

  // ─── STEERING ───
  weary() {
    const health = this.alive.reduce((s, m) => s + m.hp / m.max, 0) / this.alive.length, magic = this.alive.filter((m) => m.magic), mana = magic.length ? magic.reduce((s, m) => s + m.mp / m.magic, 0) / magic.length : 1;
    return { health, mana, tired: health < 0.62 || (mana < 0.15 && health < 0.85) || this.alive.some((m) => m.hp < m.max * 0.25) };
  }
  press(way) { if (!way.startsWith("turn")) this.held = way; this.tap = { way, at: this.clock }; }
  pressed() { return this.auto ? null : this.tap && this.clock - this.tap.at < 0.6 * this.rate ? this.tap.way : this.held; }
  *steer() {
    for (let idle = 0; !this.auto && this.alive.length; idle += 0.05) {
      const way = this.pressed(), { floor: f, S } = this;
      this.tap = null;
      if (way) { yield* this.push(way); return; }
      if (idle > 1.5 && this.weary().tired && !this.beside(S.y * f.n + S.x, f.packs.filter((p) => f.seen[p.y * f.n + p.x]))) { yield* this.rest(); return; }
      yield 0.05;
    }
  }
  *push(way) {
    const { S } = this, f = this.floor, turn = { turnLeft: 3, turnRight: 1 }[way];
    if (turn) { yield* this.face((S.d + turn) % 4, 0.26 * this.rate); return; }
    const d = (S.d + ["forward", "right", "back", "left"].indexOf(way)) % 4, [dx, dy] = DIRS[d], x = S.x + dx, y = S.y + dy, m = y * f.n + x, here = (t) => t.x === x && t.y === y, { health, mana } = this.weary();
    const pack = this.packAt(x, y), chest = f.chests.find((c) => here(c) && !c.open), pool = f.things.find((t) => here(t) && t.use), body = S.remains.find((r) => r.depth === S.depth && here(r));
    if (pack) { yield* this.battle({ t: pack, d }); return; }
    if (chest) { yield* this.unlock({ t: chest, d }); return; }
    if (pool && (health < 1 || mana < 1)) { yield* this.drink({ t: pool, d }); return; }
    if (body) { yield* this.recover({ t: body, d }); return; }
    if (f.grid[m] === DOWN && S.x === f.exit.x && S.y === f.exit.y && d === f.exit.d) { yield* this.leave(); return; }
    if (!walkable(f.grid[m]) || this.blocked(m)) { yield 0.05; return; }
    yield* this.stride(d, 0.42 * this.rate);
    this.prowl(0.5);
    const near = this.menace();
    if (near) yield* this.battle(near);
  }
  *doze(secs) { for (let left = secs; left > 0; left -= 0.1) { if (this.pressed()) return true; yield Math.min(0.1, left); } return false; }
  *decide() {
    if (this.S.depth >= 12) { yield* this.ending(); return; }
    const { S, rng } = this, f = this.floor, { n } = f, { health, tired } = this.weary();
    const seenPacks = f.packs.filter((p) => f.seen[p.y * n + p.x]);
    if (tired) {
      const well = this.route((m) => (this.beside(m, f.things.filter((t) => t.use && f.seen[t.y * n + t.x])) ? 0 : null));
      if (well && well.path.length < 14) { if (yield* this.walk(well.path)) return; yield* this.drink(this.beside(well.at, f.things.filter((t) => t.use))); return; }
      if (!this.beside(S.y * n + S.x, seenPacks)) { yield* this.rest(); return; }
    }
    const body = S.remains.filter((r) => r.depth === S.depth && f.seen[r.y * n + r.x]), found = body.length && this.route((m) => (this.beside(m, body) ? 0 : null));
    if (found) { if (yield* this.walk(found.path)) return; const at = this.beside(S.y * n + S.x, body); if (at) yield* this.recover(at); return; }
    const chests = f.chests.filter((c) => !c.open && f.seen[c.y * n + c.x]), chest = chests.length && this.route((m) => (this.beside(m, chests) ? 0 : null));
    if (chest && chest.path.length < 16) { if (yield* this.walk(chest.path)) return; const at = this.beside(S.y * n + S.x, chests); if (at) yield* this.unlock(at); return; }
    const total = f.grid.filter(walkable).length, known = f.grid.reduce((s, c, m) => s + (walkable(c) && f.seen[m] ? 1 : 0), 0) / total, travelled = S.depth < S.deepest && S.parties > 1;
    f.wish ??= rng.between(0.72, 0.98);
    const exitSeen = f.seen[f.exit.y * n + f.exit.x], boss = f.packs.find((p) => p.boss);
    if (exitSeen && (known > f.wish || travelled)) {
      const out = this.route((m) => (m === f.exit.y * n + f.exit.x ? 0 : null));
      if (out) { if (yield* this.walk(out.path, 5)) return; if (S.x === f.exit.x && S.y === f.exit.y) yield* this.leave(); return; }
      const near = boss && this.route((m) => (this.beside(m, [boss]) ? 0 : null));
      if (near) { if (health < 0.9) { yield* this.rest(); return; } if (yield* this.walk(near.path, 6)) return; const at = this.beside(S.y * n + S.x, [boss]); if (at) yield* this.battle(at); return; }
    }
    const ahead = DIRS[S.d], edge = this.route((m) => { const x = m % n, y = Math.floor(m / n); if (!DIRS.some(([dx, dy]) => !f.seen[(y + dy) * n + x + dx]) && !(f.grid[m] === SHUT)) return null; return (x - S.x) * ahead[0] + (y - S.y) * ahead[1] > 0 ? 0 : 1.5; });
    const small = seenPacks.filter((p) => !p.boss), foe = this.route((m) => (this.beside(m, small.length ? small : seenPacks) ? 0 : null));
    if (foe && (!edge || (foe.path.length <= edge.path.length + 2 && rng.chance(0.8)))) { if (health < 0.75) { yield* this.rest(); return; } if (yield* this.walk(foe.path, 6)) return; const at = this.beside(S.y * n + S.x, seenPacks); if (at) yield* this.battle(at); return; }
    if (edge && edge.path.length) { if (yield* this.walk(edge.path, 4)) return; if (rng.chance(0.06)) yield* this.glance(); return; }
    const hidden = f.grid.findIndex((c, m) => walkable(c) && !f.seen[m]);
    if (edge && f.grid[S.y * n + S.x] === AJAR) { f.seen.fill(1); return; }
    f.wish = 0;
    if (hidden >= 0 && !exitSeen) f.seen.fill(1);
    if (S.depth === 10 && !boss) { yield* this.vault(); return; }
    if (hidden < 0 || exitSeen) { const clear = f.things.findIndex((t) => t.block); if (!this.route((m) => (this.beside(m, boss ? [boss] : [f.exit]) || m === f.exit.y * n + f.exit.x ? 0 : null)) && clear >= 0) f.things.splice(clear, 1); }
    yield 0.3;
  }
  *walk(path, most = 99) {
    for (const d of path.slice(0, most)) {
      if (!this.auto) return true;
      const [dx, dy] = DIRS[d];
      if (this.packAt(this.S.x + dx, this.S.y + dy) || this.blocked((this.S.y + dy) * this.floor.n + this.S.x + dx)) return false;
      const packs = this.floor.packs.filter((p) => this.floor.seen[p.y * this.floor.n + p.x]).length;
      yield* this.step(d);
      this.prowl(0.5);
      const near = this.menace();
      if (near) { yield* this.battle(near); return true; }
      if (!this.auto) return true;
      if (this.floor.packs.filter((p) => this.floor.seen[p.y * this.floor.n + p.x]).length > packs) return false;
    }
    return false;
  }
  *glance() { const d = this.S.d; yield 0.5; yield* this.face((d + 3) % 4); yield 0.9; yield* this.face(d); yield* this.face((d + 1) % 4); yield 0.9; }
  *leave() {
    const { S } = this;
    if (S.depth === 10) { yield* this.vault(); return; }
    yield* this.face(this.floor.exit.d);
    this.sound("s_lever", 0.4);
    const [dx, dy] = DIRS[S.d];
    this.glide(S.x + dx * 0.55, S.y + dy * 0.55, S.d, 1.3); this.fade = { from: this.next, for: 1.3, to: 1, white: S.depth === 11 };
    yield 1.4;
    this.enter(S.depth + 1); this.fade = { from: this.next, for: S.depth === 12 ? 3 : 1.4, to: 0, white: S.depth === 12 };
    if (S.depth === 12) { yield 2; return; }
    this.say(`Floor ${S.depth}: ${ZONES[this.floor.zone].label}`, "gold"); this.banner = { text: ZONES[this.floor.zone].label, until: this.next + 4 };
    yield 1.6;
  }
  *vault() {
    const { S } = this;
    S.wins++; this.say("The dungeon is beaten!", "gold"); this.banner = { text: "Dungeon beaten", until: this.next + 5 }; this.sound("gong", 0.6);
    yield 5;
    this.fade = { from: this.next, for: 1.5, to: 1 }; yield 1.6;
    for (const m of this.alive) { m.hp = m.max; m.mp = m.magic; }
    this.enter(11); this.fade = { from: this.next, for: 1.5, to: 0 }; this.sound("fanfare", 0.6); this.say("Treasure room", "gold"); this.banner = { text: "Treasure room", until: this.next + 6 };
    yield 4;
  }
  *ending() {
    const { S } = this, living = this.alive.map((m) => ({ ...m }));
    if (S.depth === 12) {
      for (let k = 0; k < 4; k++) { const y = S.y - 1; this.glide(S.x, y, 0, 1.3); this.sound("twigsnap", 0.08); yield 1.3; S.y = y; this.snap(); }
      yield 1.5;
      this.credits = { part: "party", from: this.next, for: 11, living }; yield 11.5;
      this.fade = { from: this.next, for: 2.5, to: 1 }; yield 2.8;
      this.enter(13); this.fade = { from: this.next, for: 3, to: 0 };
    }
    const { items, tall } = this.graves(), speed = Math.max(24, tall / 200), long = (tall + 340) / speed;
    this.glide(S.x, S.y - Math.min(34, (long + 9) * 0.3), 0, long + 11);
    yield 2;
    this.credits = { part: "roll", from: this.next, items, speed }; yield long;
    this.credits = { part: "sums", from: this.next }; yield 9;
    this.fade = { from: this.next, for: 2.5, to: 1 }; yield 2.6;
    this.credits = null; this.newDungeon(); this.fade = { from: this.next, for: 2, to: 0 }; this.banner = { text: ZONES[this.floor.zone].label, until: this.next + 4 };
    yield 2;
  }
  graves() {
    const { S } = this, items = [], most = 300, slain = S.slain ?? {}, dead = (S.fallen ?? []).slice(-150);
    let tall = 0, row = [], across = 0;
    dead.forEach((m, i) => { const line = Math.floor(i / 3), inLine = Math.min(3, dead.length - line * 3); items.push({ m, x: ((i % 3) - (inLine - 1) / 2) * 104, y: line * 124, h: 116 }); tall = (line + 1) * 124; });
    if (dead.length) tall += 50;
    const lay = () => { if (!row.length) return; const h = Math.max(...row.map((g) => g.h)); let x = -across / 2; for (const g of row) { items.push({ ...g, x: x + g.w / 2, y: tall + h - g.h }); x += g.w + 14; } tall += h + 16; row = []; across = 0; };
    for (const id of Object.keys(slain).filter((k) => MONSTERS[k]).sort((a, b) => (a === S.last) - (b === S.last) || MONSTERS[a].hp - MONSTERS[b].hp)) {
      const count = slain[id], { w, h, name } = MONSTERS[id], per = count < 4 ? count : count < 13 ? Math.ceil(count / 2) : 9, step = per > 1 ? Math.min(30, (most - w - 12) / (per - 1)) : 0, lines = Math.ceil(count / per), g = { id, count, per, step, lines, w: Math.max(w + step * (per - 1) + (lines > 1 ? 12 : 0), name.length * 6 + 26), h: h + (lines - 1) * 13 + 14 };
      if (row.length && (across + 14 + g.w > most || id === S.last)) lay();
      across += (row.length ? 14 : 0) + g.w; row.push(g);
    }
    lay();
    return { items, tall };
  }
  *wiped() {
    const { S } = this;
    this.say("The party is dead.", "red"); this.banner = { text: "The party is dead", until: this.next + 7 };
    yield 6; this.fade = { from: this.next, for: 2.5, to: 1 }; yield 3;
    this.fight = null;
    this.enter(1); this.newParty(); this.fade = { from: this.next, for: 2.5, to: 0 }; this.banner = { text: `Party ${S.parties}`, until: this.next + 5 };
    yield 2.5;
  }

  // ─── FINDS ───
  give(item) { const who = this.wear(item); if (!who) this.S.gold += Math.round(8 + item.tier * 14); return who; }
  wear(item) {
    const useful = this.alive.filter((m) => item.slot !== "weapon" || ROLES[m.role].slots.includes(item.type)).sort((a, b) => gearOf(a, item.slot) - gearOf(b, item.slot))[0];
    if (!useful || gearOf(useful, item.slot) >= item.tier) return null;
    useful.gear[item.slot] = item;
    return useful;
  }
  loot(tier) { const slot = this.rng.pick(["weapon", "weapon", "weapon", "armour", "armour", "shield", "helm", "gloves", "boots", "cape", "trinket"]), role = slot === "weapon" ? this.rng.pick(this.alive).role : null, item = this.makeItem(tier, slot, role), who = this.give(item); this.say(who ? `${who.name} takes ${item.title}` : `Sold ${item.title}`, "item"); return item; }
  *unlock({ t, d }) {
    const { rng } = this;
    yield* this.face(d); yield 0.4;
    if (t.rich) { t.open = true; this.sound("s_door", 0.5); yield 0.5; const gold = rng.int(300, 1200); this.S.gold += gold; this.say(`${gold} gold`, "gold"); for (let k = 0; k < 5; k++) { this.sound("clink1", 0.4, { rate: rng.between(0.85, 1.35) }); yield 0.17; } yield 0.6; return; }
    const best = [...this.alive].sort((a, b) => (ROLES[b.role].lock ?? 0.25) - (ROLES[a.role].lock ?? 0.25))[0], skill = (ROLES[best.role].lock ?? 0.25) + best.agi * 0.008;
    if (t.locked) { this.say(`${best.name} picks the lock`); for (let k = 0; k < 4; k++) { this.sound("s_lock", 0.5, { rate: rng.between(0.9, 1.15) }); yield 0.9; if (rng.chance(skill)) break; } }
    if (t.trap && !rng.chance(skill)) { const trap = rng.pick(TRAPS), hit = this.alive; this.say(`${trap}!`, "red"); this.sound(trap === "Bomb" ? "m_boom1" : "metal_spikes", 0.7); for (const m of hit) if (hit.length === 1 || rng.chance(0.6)) this.harm(m, Math.round((2 + this.S.depth * 1.8) * rng.between(0.6, 1.3)), trap); yield 1.2; if (!this.alive.length) return; }
    t.open = true; this.sound("s_door", 0.6); yield 0.6;
    const gold = Math.round(12 * this.S.depth * rng.between(0.6, 2)); this.S.gold += gold; this.say(`${gold} gold`, "item"); this.sound("clink1", 0.5); yield 0.8;
    for (let k = rng.pick([1, 1, 2]); k > 0; k--) { this.loot(t.tier + 0.4); yield 1.3; }
  }
  *recover({ t, d }) {
    const { S, rng } = this, here = S.remains.filter((r) => r.depth === S.depth && r.x === t.x && r.y === t.y);
    yield* this.face(d);
    for (const r of here) {
      this.say(`Found the bodies of party ${r.party}`, "gold"); this.sound("bones1", 0.5); yield 1.6;
      const share = Math.round((r.xp * 0.5) / this.alive.length); S.gold += r.gold;
      for (const item of rng.shuffle(r.gear)) { const who = this.give(item); if (who) { this.say(`${who.name} takes ${item.title}`, "item"); this.sound("clink1", 0.35); yield 0.7; } }
      if (share) { this.say(`${share} xp each`, "item"); this.learn(share); } yield 1;
    }
    S.remains = S.remains.filter((r) => !here.includes(r));
  }
  *drink(spot) {
    if (!spot) return;
    yield* this.face(spot.d); this.say("The party drinks", "green"); this.sound("gulp", 0.6); yield 1; this.sound("healer", 0.5);
    for (const m of this.alive) { m.hp = Math.min(m.max, Math.round(m.hp + m.max * 0.6)); m.mp = Math.min(m.magic, Math.round(m.mp + m.magic * 0.6)); }
    spot.t.use = false; yield 1.5;
  }
  *rest() {
    this.camp = true; this.say("The party rests", "green"); this.sound("firemix1", 0.25);
    if (yield* this.doze(2)) { this.camp = false; return; }
    for (let k = 0; k < 12; k++) { for (const m of this.alive) { m.hp = Math.min(m.max, m.hp + Math.ceil(m.max * 0.085)); m.mp = Math.min(m.magic, m.mp + Math.max(1, Math.round(m.magic * 0.09))); } if (yield* this.doze(1.1)) { this.camp = false; return; } this.prowl(0.25); const near = this.menace(); if (near) { this.camp = false; this.say("Attacked while resting!", "red"); yield 0.5; yield* this.battle(near); return; } }
    this.camp = false; yield 0.6;
  }
  learn(xp) { for (const m of this.alive) this.raise(m, xp); }
  raise(m, xp, quiet = false) {
    m.xp += xp;
    while (m.xp >= need(m.level)) { m.xp -= need(m.level); m.level++; const r = ROLES[m.role], more = Math.round((r.hp + (m.vit - 12) * 0.3) * 0.62); m.max += more; m.hp += more; const was = m.magic; m.magic = this.magicOf(m); m.mp += m.magic - was; for (const k of ["str", "int", "vit", "agi", "luk"]) if (this.rng.chance(0.3)) m[k]++; this.S.best = Math.max(this.S.best, m.level); if (!quiet) { this.say(`${m.name} is level ${m.level}`, "gold"); this.sound("healer", 0.35); } }
  }

  // ─── FIGHTING ───
  spark(kind, target, extra = {}) { this.sparks.push({ kind, target, from: this.next, for: 0.6, ...extra }); this.sparks = this.sparks.filter((s) => s.from + s.for > this.clock - 1); }
  harm(m, amount, by) {
    m.hp = Math.max(0, m.hp - amount); this.hurt[m.name] = { at: this.next, amount };
    if (m.hp > 0) return;
    (this.S.fallen ??= []).push({ name: m.name, face: m.face, race: m.race, role: m.role, level: m.level, depth: this.S.depth, by: by ?? "" }); this.say(`${m.name} dies`, "red"); this.sound(this.rng.pick(["m_scream", "m_ooh"]), 0.4);
    const { S } = this, gear = Object.values(m.gear);
    m.gear = {}; S.bag ??= [];
    if (this.alive.length) { for (const item of gear) if (!this.wear(item)) S.bag.push(item); return; }
    S.remains.push({ depth: S.depth, x: S.x, y: S.y, party: S.parties, xp: Math.round(S.party.reduce((s, q) => s + need(q.level) * q.level * 0.36 + q.xp, 0)), gold: S.gold, gear: [...S.bag, ...gear].sort((a, b) => b.tier - a.tier).slice(0, 30) });
    S.bag = []; S.gold = 0;
  }
  *battle({ t: pack, d }) {
    const { S, rng } = this, info = MONSTERS[pack.foes[0].id], title = info.name, voice = { kind: info.kind, foe: info.id };
    yield* this.face(d);
    this.fight = { pack, from: this.next, swing: null };
    this.say(pack.foes.length > 1 ? `${pack.foes.length} x ${title}` : title, pack.boss ? "red" : "foe"); this.sound("voice", pack.boss ? 0.75 : 0.55, voice);
    yield 1.5;
    const xp = Math.round((9 + 7 * S.depth ** 1.45) * (pack.boss ? 4 : 1) * (0.75 + pack.foes.length * 0.25));
    for (let round = 0; round < 80 && this.alive.length && pack.foes.some((f) => f.hp > 0); round++) {
      const order = [...this.alive.map((m) => ({ m, go: m.agi + rng.between(0, 10) })), ...pack.foes.map((f) => ({ f, go: 9 + S.depth * 0.6 + rng.between(0, 10) }))].sort((a, b) => b.go - a.go);
      for (const { m, f } of order) {
        if (!this.alive.length || !pack.foes.some((q) => q.hp > 0)) break;
        if (m && m.hp > 0) yield* this.act(m, pack, title, info);
        else if (f && f.hp > 0) yield* this.bite(f, pack, title, info, voice);
      }
    }
    if (!this.alive.length) return;
    if (pack.foes.some((f) => f.hp > 0)) { this.fight = null; return; }
    this.floor.packs = this.floor.packs.filter((p) => p !== pack); S.kills += pack.foes.length; yield 0.6; this.fight = null;
    this.say(`${xp} xp`, "item"); this.learn(xp); yield 0.9;
    if (rng.chance(pack.boss ? 1 : 0.34)) { this.loot(S.depth + rng.between(-0.3, pack.boss ? 2.2 : 1.1)); this.sound("clink1", 0.4); yield 1.1; }
    if (pack.boss && S.depth === 10) yield* this.vault();
  }
  strike(f, pack, amount, m, title) {
    f.hp = Math.max(0, f.hp - amount); f.hit = this.next;
    if (f.hp === 0) { f.gone = this.next; m.kills++; const { S } = this; S.slain ??= {}; S.slain[f.id] = (S.slain[f.id] ?? 0) + 1; if (pack.boss && S.depth === 10) S.last = f.id; this.say(`${title} dies`, "foe"); }
  }
  *act(m, pack, title, info) {
    const { rng } = this, r = ROLES[m.role], weak = [...this.alive].sort((a, b) => a.hp / a.max - b.hp / b.max)[0], foes = pack.foes.filter((f) => f.hp > 0), f = rng.pick(foes);
    this.fight.turn = m.name;
    if (r.heal && m.mp > 0 && weak.hp < weak.max * 0.5 && rng.chance(0.35 + r.heal * 0.55)) { m.mp--; const amount = Math.round((7 + m.level * 3.4) * (0.6 + r.heal * 0.5) * rng.between(0.8, 1.2)); weak.hp = Math.min(weak.max, weak.hp + amount); this.hurt[weak.name] = { at: this.next, amount: -amount }; this.say(`${m.name} heals ${weak === m ? "" : weak.name + " "}${amount}`, "green"); this.sound("healer", 0.4); yield 1.15; return; }
    if (r.magic && m.mp > 0) { m.mp--; const [name, art, noise, part] = rng.pick(foes.length > 1 ? SPELLS : SPELLS.filter((s) => s[3] === 1)), all = part < 1 ? foes : [f]; this.say(`${m.name}: ${name}`, "magic"); this.sound(noise, 0.5); this.spark(art, pack.foes.indexOf(f), { for: 0.9, fly: true, all: all.length > 1 }); yield 0.75; for (const q of all) { const amount = Math.max(1, Math.round((5 + m.level * 3 + (m.int - 10) * 0.35 + gearOf(m, "weapon") * 1.6) * part * rng.between(0.8, 1.25))); this.say(`${title} takes ${amount}`); this.strike(q, pack, amount, m, title); } this.sound("hit_01", 0.35); yield 0.8; return; }
    this.sound(m.role === "Hunter" ? "bowtwang" : rng.pick(["woosh1", "woosh2", "swing1"]), 0.42); yield 0.2;
    if (!rng.chance(0.86 + m.agi * 0.004)) { this.say(`${m.name} misses`); yield 0.75; return; }
    const crit = rng.chance(0.04 + m.luk * 0.002 + (r.crit ?? 0)), amount = Math.max(1, Math.round(attackOf(m) * rng.between(0.75, 1.25) * (crit ? 2.2 : 1)));
    this.say(`${m.name} hits for ${amount}${crit ? "!" : ""}`, crit ? "gold" : ""); this.sound(rng.pick(["hit_00", "hit_01", "hit_02"]), crit ? 0.6 : 0.42); this.spark(m.role === "Hunter" ? "arrow" : "slash", pack.foes.indexOf(f)); this.strike(f, pack, amount, m, title); yield 0.85;
  }
  *bite(f, pack, title, info, voice) {
    const { rng } = this, i = pack.foes.indexOf(f), living = this.alive, weights = living.map((_, k) => (k < 3 ? 3 : 1)), total = weights.reduce((a, b) => a + b, 0);
    let at = rng.between(0, total), m = living[0];
    for (let k = 0; k < living.length; k++) { at -= weights[k]; if (at <= 0) { m = living[k]; break; } }
    this.fight.turn = null; this.fight.swing = { i, from: this.next, for: 0.55 };
    if (rng.chance(0.35)) this.sound("voice", 0.4, voice);
    if (info.mage && rng.chance(0.3)) { const [name, art, noise] = rng.pick(SPELLS); this.say(`${title}: ${name}`, "foe"); this.sound(noise, 0.45); this.spark(art, i, { for: 0.9, toward: true }); yield 0.8; for (const q of living.length > 1 ? rng.shuffle(living).slice(0, rng.int(1, 3)) : living) this.harm(q, Math.max(1, Math.round((pack.power * 0.72 - guardOf(q) * 0.35) * rng.between(0.7, 1.25)))); this.sound("hit_02", 0.4); yield 0.75; return; }
    this.sound("whammy1", 0.18); yield 0.3;
    if (rng.chance(0.1 + m.agi * 0.004)) { this.say(`${title} misses ${m.name}`); this.sound("miss7", 0.35); yield 0.7; return; }
    const amount = Math.max(1, Math.round((pack.power * rng.between(0.75, 1.35) - guardOf(m)) * (rng.chance(0.06) ? 1.8 : 1)));
    this.say(`${title} hits ${m.name} for ${amount}`, "foe"); this.sound(rng.pick(["hit_00", "hit_02"]), 0.45); this.harm(m, amount, title); yield 0.8;
  }
}
