// view.js
import { THINGS, picture } from "./art.js";
import { AJAR, DIRS, DOWN, LIT, OPEN, SHUT, UP, WALL, flood, walkable } from "./maze.js";
import { hash } from "./rng.js";
import { ZONES } from "./zones.js";

export let W = 312, H = 180;
let FOCAL = 216, MID = 90, K = 1;
const TALL = 0.703, BACK = 0.4, NEAR = 0.08;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
const solid = (c) => !walkable(c);

const BURN = [0.95, 0.95, 0.95];
export class View {
  resize(w, h) { W = w; H = h; K = Math.min(h / 180, (w / 312) * 1.1); FOCAL = 216 * K; MID = h / 2; this.buffer = new ImageData(W, H); this.px = new Uint32Array(this.buffer.data.buffer); this.depth = new Float32Array(W); }
  constructor() { this.resize(312, 180); this.shade = new Float32Array(3); this.floorOf = null; }

  // ─── LIGHT ───
  lamps(floor) {
    if (this.floorOf === floor) return;
    this.floorOf = floor;
    const { n, grid } = floor, light = new Float32Array(n * n);
    const pour = (x, y, power) => { const { dist, queue } = flood(floor, x, y, (m) => walkable(grid[m]) && grid[m] !== SHUT); for (const m of queue) { if (dist[m] > 5) break; light[m] += power / (1 + dist[m] * dist[m] * 0.55); } };
    for (let m = 0; m < n * n; m++) if (grid[m] === LIT || (floor.vault && grid[m] === DOWN)) { const x = m % n, y = (m - x) / n; for (const [dx, dy] of DIRS) if (walkable(grid[(y + dy) * n + x + dx] ?? WALL)) pour(x + dx, y + dy, 0.85); }
    for (let pass = 0; pass < 1; pass++) for (let m = 0; m < n * n; m++) if (solid(grid[m])) { const x = m % n, y = (m - x) / n; let sum = 0, count = 0; for (const [dx, dy] of DIRS) { const i = x + dx, j = y + dy; if (i >= 0 && j >= 0 && i < n && j < n && walkable(grid[j * n + i])) { sum += light[j * n + i]; count++; } } light[m] = count ? -sum / count : 0; }
    for (let m = 0; m < n * n; m++) light[m] = Math.min(1.1, Math.abs(light[m]));
    this.light = light;
  }
  lampAt(x, y) {
    const { n } = this.floorOf, fx = x - 0.5, fy = y - 0.5, i = Math.max(0, Math.min(n - 2, Math.floor(fx))), j = Math.max(0, Math.min(n - 2, Math.floor(fy))), u = fx - i, v = fy - j, L = this.light, m = j * n + i;
    return (L[m] * (1 - u) + L[m + 1] * u) * (1 - v) + (L[m + n] * (1 - u) + L[m + n + 1] * u) * v;
  }
  tint(dist, x, y, side = 1) {
    const z = this.zone, near = (this.torch * side) / (1 + (dist * 0.74) ** 2.3), lamp = this.lampAt(x, y) * this.flicker, far = z.day ? Math.max(0.74, 1 - dist / 40) : this.outside ? Math.max(0.25, 1 - dist / 13) : Math.max(0, 1 - dist / 9), s = this.shade;
    for (let k = 0; k < 3; k++) s[k] = z.dim * (z.dark[k] * 2.2 * far + near * this.torchHue[k] + lamp * z.light[k] * Math.max(0.15, 1 - dist / 14));
    return s;
  }
  put(at, colour, s, x, y) {
    const d = 1 + BAYER[(y & 3) * 4 + (x & 3)] * 0.16, band = 22, l = Math.max(s[0], s[1], s[2]), q = l > 0 ? Math.min(1.45, Math.round(l * d * band) / band) / l : 0;
    const r = Math.min(255, (colour & 255) * s[0] * q), g = Math.min(255, ((colour >> 8) & 255) * s[1] * q), b = Math.min(255, ((colour >> 16) & 255) * s[2] * q);
    this.px[at] = (255 << 24) | (b << 16) | (g << 8) | r;
  }

  // ─── FRAME ───
  draw(game, time) {
    const floor = game.floor, { n, grid } = floor, pose = game.pose(), z = ZONES[floor.zone], art = (name) => picture(`zones/${floor.zone}/${name}.png`);
    this.lamps(floor);
    this.zone = z; this.outside = Boolean(z.trees || z.open);
    this.flicker = 0.93 + 0.05 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 23.7 + 1);
    this.torch = (game.camp ? 1.25 : 0.92) * (0.97 + 0.03 * Math.sin(time * 7.3 + 2)); if (z.day) this.torch = 0; this.torchHue = game.camp ? [1.05, 0.72, 0.42] : [1, 0.86, 0.68];
    const angle = (pose.a - 1) * (Math.PI / 2), ca = Math.cos(angle), sa = Math.sin(angle), bob = pose.moving && !Number.isInteger(pose.x + pose.y) ? Math.sin(pose.t * Math.PI * 2) * 1.6 : 0;
    const cam = { x: pose.x + 0.5 - ca * BACK, y: pose.y + 0.5 - sa * BACK, ca, sa, mid: MID + Math.round(bob) };
    this.cam = cam; this.at = pose;
    this.ground(floor, art, time);
    const list = [], doors = new Map(), beat = Math.floor(time * 7) % 5;
    const jamb = art("door_open"), slab = art("door");
    for (let x = 0; x < W; x++) {
      const k = (x + 0.5 - W / 2) / FOCAL, rx = ca - sa * k, ry = sa + ca * k;
      let i = Math.floor(cam.x), j = Math.floor(cam.y), side = 0;
      const sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1, ax = Math.abs(1 / rx), ay = Math.abs(1 / ry);
      let tx = (rx < 0 ? cam.x - i : i + 1 - cam.x) * ax, ty = (ry < 0 ? cam.y - j : j + 1 - cam.y) * ay;
      this.depth[x] = 99;
      for (let guard = 0; guard < 40; guard++) {
        let d;
        if (tx < ty) { d = tx; tx += ax; i += sx; side = 0; } else { d = ty; ty += ay; j += sy; side = 1; }
        if (i < 0 || j < 0 || i >= n || j >= n) break;
        const c = grid[j * n + i];
        if (solid(c)) {
          if (z.trees) { if (d > 12) break; continue; }
          const hx = cam.x + rx * d, hy = cam.y + ry * d;
          let u = side ? hx - Math.floor(hx) : hy - Math.floor(hy);
          if (side ? sy > 0 : sx < 0) u = 1 - u;
          const fx = i - (side ? 0 : sx), fy = j - (side ? sy : 0), near = c === UP || c === DOWN, spot = c === UP ? floor.start : floor.exit;
          const h = hash(i * 3 + (side ? 0 : 1), j * 3 + (side ? sy : sx), floor.depth);
          let name;
          if (near && spot.x === fx && spot.y === fy) name = c === UP ? "up" : floor.vault ? "meadow" : "down";
          else if (c === LIT) name = `lit${1 + ((beat + i + j) % 5)}`;
          else if (h < 0.13) name = `extra${1 + Math.floor((h / 0.13) * z.extra)}`;
          else name = `wall${1 + Math.floor(((h - 0.13) / 0.87) ** 1.8 * z.walls)}`;
          this.depth[x] = d;
          const tex = art(name);
          if (tex) this.column(x, d, u, tex, name === "meadow" ? [1.12, 1.12, 1.12] : this.tint(d, hx - rx * 0.02, hy - ry * 0.02, side ? 1 : 0.86));
          break;
        }
        if (c === SHUT || c === AJAR) {
          const across = solid(grid[j * n + i - 1]) && solid(grid[j * n + i + 1]), t = across ? (j + 0.5 - cam.y) / ry : (i + 0.5 - cam.x) / rx, hx = cam.x + rx * t, hy = cam.y + ry * t;
          if (t > NEAR && Math.floor(hx) === i && Math.floor(hy) === j) {
            let u = across ? hx - i : hy - j;
            if (across ? sy > 0 : sx < 0) u = 1 - u;
            const m = j * n + i;
            if (!doors.has(m)) { const door = { far: (i + 0.5 - cam.x) * ca + (j + 0.5 - cam.y) * sa, cols: [], m, shut: c === SHUT }; doors.set(m, door); list.push(door); }
            doors.get(m).cols.push([x, t, u, hx, hy]);
          }
        }
      }
    }
    this.gather(game, list, art, time);
    list.sort((a, b) => b.far - a.far);
    for (const item of list) {
      if (!item.cols) { this.sprite(item); continue; }
      const moving = game.door?.m === item.m ? Math.max(0, Math.min(1, (game.clock - game.door.from) / game.door.for)) : 0;
      for (const [x, t, u, hx, hy] of item.cols) { if (t > this.depth[x]) continue; const s = this.tint(t, hx, hy); if (item.shut && slab) this.column(x, t, u, slab, s, moving * 78, jamb); if (jamb) this.column(x, t, u, jamb, s); }
    }
    this.effects(game, time);
  }
  column(x, d, u, tex, s, lift = 0, mask = null) {
    const h = (FOCAL * TALL) / d, top = this.cam.mid - h / 2, y0 = Math.max(0, Math.ceil(top - 0.5)), y1 = Math.min(H, Math.ceil(top + h - 0.5)), tx = Math.min(tex.w - 1, Math.floor(u * tex.w)), k = tex.h / h, shade = [s[0], s[1], s[2]];
    for (let y = y0; y < y1; y++) {
      const v = Math.min(tex.h - 1, Math.floor((y + 0.5 - top) * k)), from = v + Math.floor(lift);
      if (mask && mask.px[v * mask.w + tx] >>> 24 > 128) continue;
      if (from >= tex.h) continue;
      const c = tex.px[from * tex.w + tx];
      if (c >>> 24 > 128) this.put(y * W + x, c, shade, x, y);
    }
  }
  ground(floor, art, time) {
    const { cam } = this, tex = art("floor"), roof = art("ceiling"), sky = this.outside ? art("sky") : null, { mid } = cam;
    this.px.fill(0xff000000);
    if (sky) { const turn = Math.round((Math.atan2(cam.sa, cam.ca) / (Math.PI * 2)) * sky.w * 4 + time * 0.8); for (let y = 0; y < Math.min(H, mid); y++) { const v = Math.min(sky.h - 1, Math.floor((y / mid) * sky.h)); for (let x = 0; x < W; x++) this.px[y * W + x] = sky.px[v * sky.w + ((((x + turn) % sky.w) + sky.w) % sky.w)]; } }
    const s = [0, 0, 0], e = [0, 0, 0], cells = 12;
    for (let y = 0; y < H; y++) {
      const down = y >= mid;
      if (!down && !roof) continue;
      const p = Math.abs(y + 0.5 - mid), d = (FOCAL * TALL * 0.5) / p, image = down ? tex : roof;
      if (d > 14 || !image) continue;
      const lx = cam.x + cam.ca * d, ly = cam.y + cam.sa * d, stepX = (-cam.sa * d) / FOCAL, stepY = (cam.ca * d) / FOCAL;
      for (let x0 = 0; x0 < W; x0 += cells) {
        const k0 = x0 + 0.5 - W / 2, a = this.tint(d, lx + stepX * k0, ly + stepY * k0, down ? 0.95 : 0.7);
        s[0] = a[0]; s[1] = a[1]; s[2] = a[2];
        const b = this.tint(d, lx + stepX * (k0 + cells), ly + stepY * (k0 + cells), down ? 0.95 : 0.7);
        e[0] = (b[0] - s[0]) / cells; e[1] = (b[1] - s[1]) / cells; e[2] = (b[2] - s[2]) / cells;
        for (let x = x0; x < Math.min(W, x0 + cells); x++) { const k = x + 0.5 - W / 2, wx = lx + stepX * k, wy = ly + stepY * k, u = Math.floor((wx - Math.floor(wx)) * image.w), v = Math.floor((wy - Math.floor(wy)) * image.h); this.put(y * W + x, image.px[v * image.w + u], s, x, y); s[0] += e[0]; s[1] += e[1]; s[2] += e[2]; }
      }
    }
  }

  // ─── SPRITES ───
  gather(game, list, art, time) {
    const floor = game.floor, { n, grid } = floor, { cam } = this, z = this.zone;
    const add = (x, y, path, size, extra = {}) => { const dx = x - cam.x, dy = y - cam.y, far = dx * cam.ca + dy * cam.sa, across = -dx * cam.sa + dy * cam.ca; if (far < 0.25 || far > (z.day ? 30 : 12) || Math.abs(across) > far + 1.5) return; const tex = picture(path); if (tex) list.push({ far, across, tex, size, x, y, w: tex.w, sx: 0, ...extra }); };
    const thing = (x, y, kind, size = 0.0052, extra = {}, faces = 0) => { const t = THINGS[kind], side = ((Math.round(Math.atan2(cam.x - x, y - cam.y) / (Math.PI / 2) + 0.01) - faces) % 4 + 4) % 4, [first, final, flip] = t.turn?.[side] ?? [0, 0, 0], gone = Math.max(0, (0.95 - Math.hypot(x - 0.5 - this.at.x, y - 0.5 - this.at.y)) / 0.35); if (gone < 1) add(x, y, `things/${kind}.png`, size * (t.scale ?? 1), { w: t.w, sx: (first + (Math.floor(time * 6) % (final - first + 1))) * t.w, flip: flip === 1, gone, glow: t.glow, ...extra }); };
    const facing = (t) => { if (t.d !== undefined) return t.d; const open = ([dx, dy], k) => walkable(grid[(t.y + dy * k) * n + t.x + dx * k] ?? WALL); for (let d = 0; d < 4; d++) if (open(DIRS[d], 1) && !open(DIRS[d], -1)) return d; return Math.floor(hash(t.x, t.y, 6) * 4); };
    if (z.trees) {
      const reach = z.day ? 24 : 8, cx = Math.floor(cam.x), cy = Math.floor(cam.y);
      for (let j = Math.max(0, cy - reach); j <= Math.min(n - 1, cy + reach); j++) for (let i = Math.max(0, cx - reach); i <= Math.min(n - 1, cx + reach); i++) {
        const c = grid[j * n + i];
        if (walkable(c)) continue;
        if (c === UP || c === DOWN) { const spot = c === UP ? floor.start : floor.exit, d = spot.d; thing(i + 0.5 - DIRS[d][0] * 0.3, j + 0.5 - DIRS[d][1] * 0.3, "arch", 0.0062); if (c === DOWN) thing(i + 0.5 - DIRS[d][0] * 0.32, j + 0.5 - DIRS[d][1] * 0.32, "hole", 0.0045); }
        const open = DIRS.some(([dx, dy]) => walkable(grid[(j + dy) * n + i + dx] ?? WALL));
        if (!open && hash(i, j, 5) < 0.3) continue;
        const h = hash(i, j, 1), kind = 1 + Math.floor(hash(i, j, 2) * z.trees);
        add(i + 0.5 + (hash(i, j, 3) - 0.5) * 0.16, j + 0.5 + (hash(i, j, 4) - 0.5) * 0.16, `zones/${floor.zone}/tree${kind}.png`, 0.0077 + h * 0.0016, { flip: h > 0.5 });
      }
    }
    const either = (t) => { const set = [t.kind, ...(THINGS[t.kind].also ?? [])]; return set[Math.floor(hash(t.x, t.y, 7 + game.S.depth) * set.length)]; };
    for (const t of floor.things) thing(t.x + 0.5, t.y + 0.5, either(t), t.kind === "web" ? 0.0046 : 0.005, {}, facing(t));
    for (const c of floor.chests) thing(c.x + 0.5, c.y + 0.5, c.open ? "chest_open" : "chest", 0.0046, {}, facing(c));
    for (const r of game.S.remains) if (r.depth === game.S.depth) thing(r.x + 0.5, r.y + 0.5, "bones", 0.0048, { sx: 0 });
    if (game.camp) thing(cam.x + cam.ca * 1.35, cam.y + cam.sa * 1.35, "cookpot", 0.0034, { gone: 0 });
    const fight = game.fight;
    for (const p of floor.packs) {
      const now = fight?.pack === p, move = game.moves.get(p), went = move ? Math.max(0, Math.min(1, (game.clock - move.from) / move.for)) : 1, px = move ? move.x + (p.x - move.x) * went : p.x, py = move ? move.y + (p.y - move.y) * went : p.y, close = now ? Math.min(1, (game.clock - fight.from) / 0.8) * 0.16 : 0, many = p.foes.length;
      p.foes.forEach((f, i) => {
        const gone = f.gone ? (game.clock - f.gone) / 0.7 : 0;
        if ((f.hp <= 0 && !f.gone) || gone >= 1) return;
        const swing = now && fight.swing?.i === i ? Math.max(0, Math.min(1, (game.clock - fight.swing.from) / fight.swing.for)) : 0, lunge = Math.sin(swing * Math.PI) * 0.16, spread = many === 1 ? 0 : (i - (many - 1) / 2) * (many === 2 ? 0.42 : 0.36), back = many === 3 && i === 1 ? 0.14 : 0;
        const hitFor = f.hit ? game.clock - f.hit : 9, shake = hitFor < 0.25 ? Math.sin(hitFor * 70) * 0.02 : 0, o = spread + shake;
        add(px + 0.5 - cam.ca * (close + lunge - back) - cam.sa * o, py + 0.5 - cam.sa * (close + lunge - back) + cam.ca * o, `monsters/${f.id}.png`, 0.0061, { flash: hitFor < 0.14, gone, sway: Math.sin(time * (went < 1 ? 14 : 1.7) + i * 2 + p.x) * (went < 1 ? 0.03 : 0.012), foe: true });
      });
    }
  }
  sprite(o) {
    const { cam, depth } = this, scale = (FOCAL * o.size) / o.far, w = o.w * scale, h = o.tex.h * scale * (1 + (o.sway ?? 0)), base = Math.round(cam.mid + (FOCAL * TALL * 0.5) / o.far), left = Math.round(W / 2 + (FOCAL * o.across) / o.far - w / 2), x0 = Math.max(0, left), x1 = Math.min(W, Math.ceil(left + w)), top = base - h, y0 = Math.max(0, Math.ceil(top)), y1 = Math.min(H, base), s = [...this.tint(o.far, o.x, o.y)];
    if (o.foe) for (let k = 0; k < 3; k++) s[k] = (s[k] * 1.12) / this.zone.dim ** 0.75 + 0.03;
    for (let x = x0; x < x1; x++) {
      if (o.far - 0.05 > depth[x]) continue;
      let u = Math.floor((x + 0.5 - left) / scale);
      if (u < 0 || u >= o.w) continue;
      if (o.flip) u = o.w - 1 - u;
      for (let y = y0; y < y1; y++) {
        const v = Math.min(o.tex.h - 1, Math.floor(((y + 0.5 - top) / h) * o.tex.h)), c = o.tex.px[v * o.tex.w + o.sx + u];
        if (c >>> 24 < 128) continue;
        if (o.gone && hash(u >> 1, v >> 1, 9) < o.gone) continue;
        if (o.flash) this.px[y * W + x] = 0xffb8c8e0; else if (o.glow && (c & 255) > 175 && ((c >> 8) & 255) > 70 && (c & 255) > ((c >> 16) & 255) * 1.7) this.put(y * W + x, c, BURN, x, y); else this.put(y * W + x, c, s, x, y);
      }
    }
  }

  // ─── EFFECTS ───
  stamp(tex, cx, cy, scale, solidity = 1) {
    scale *= K; const w = Math.round(tex.w * scale), h = Math.round(tex.h * scale), left = Math.round(cx - w / 2), top = Math.round(cy - h / 2);
    for (let y = Math.max(0, top); y < Math.min(H, top + h); y++) for (let x = Math.max(0, left); x < Math.min(W, left + w); x++) { const c = tex.px[Math.floor((y - top) / scale) * tex.w + Math.floor((x - left) / scale)]; if (c >>> 24 > 128 && BAYER[(y & 3) * 4 + (x & 3)] + 0.5 < solidity) this.px[y * W + x] = c; }
  }
  effects(game, time) {
    const many = game.fight?.pack.foes.length ?? 1;
    for (const e of game.sparks) {
      const t = (game.clock - e.from) / e.for;
      if (t < 0 || t >= 1) continue;
      const spot = e.all ? 0 : (e.target - (many - 1) / 2) * (many === 2 ? 66 : 56) * K, cx = W / 2 + spot, cy = this.cam.mid + 8;
      if (e.kind === "slash") { const reach = Math.min(1, t * 3.2), off = Math.max(0, t * 2.4 - 1.1), side = e.from % 0.2 > 0.1 ? 1 : -1; if (off < 1) for (let k = Math.floor(off * 60); k < reach * 60; k++) { const f = k / 60, x = Math.round(cx + side * (f - 0.5) * 72 * K), y = Math.round(cy + (f * 58 - 30 - Math.sin(f * Math.PI) * 9) * K), thick = Math.ceil(Math.sin(f * Math.PI) * 3.4); for (let q = 0; q < thick; q++) { const at = (y + q) * W + x; if (x >= 0 && x < W && y + q >= 0 && y + q < H) this.px[at] = q === 0 ? 0xffffffff : q === 1 ? 0xffe6d8c8 : 0xffa08a80; } } continue; }
      if (e.kind === "arrow") { const tex = picture("effects/hit3.png"); if (tex && t < 0.6) this.stamp(tex, cx, cy, 0.8, 1 - t); continue; }
      const tex = picture(`effects/${e.kind}.png`);
      if (!tex) continue;
      if (e.toward) this.stamp(tex, cx, cy + t * 34, 0.8 + t * t * 5.2, t > 0.75 ? 1 - (t - 0.75) * 4 : 1);
      else if (t < 0.72) { const f = t / 0.72; this.stamp(tex, W / 2 + (cx - W / 2) * f, H + 10 + (cy - H - 10) * f, (3.1 - 1.9 * f) * (e.all ? 1.4 : 1)); }
      else this.stamp(tex, cx, cy, (1.3 + (t - 0.72) * 5) * (e.all ? 1.6 : 1), 1 - (t - 0.72) * 3.2);
    }
  }
}
