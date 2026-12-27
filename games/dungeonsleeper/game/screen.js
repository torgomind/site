// screen.js
import { DATA } from "./data.js";
import { picture } from "./art.js";
import { AJAR, DOWN, SHUT, UP, walkable } from "./maze.js";
import { MONSTERS } from "./sim.js";
import { H, View, W } from "./view.js";
import { ZONES } from "./zones.js";
import { roll } from "./credits.js";

export const WIDE = 480, HIGH = 270, MENU = 144;
const VX = 9, VY = 10, RW = 140, TONES = { "": "#a8a298", gold: "#e0b95c", red: "#d0574a", foe: "#b98a6a", item: "#8fb0c8", green: "#84ae78", magic: "#b592d8", dim: "#6d6872", bright: "#e6dfd0" };
const sheets = new Map();

function ink(tone) {
  let sheet = sheets.get(tone);
  if (sheet) return sheet;
  const font = picture("ui/font.png");
  if (!font) return null;
  sheet = document.createElement("canvas"); sheet.width = font.w; sheet.height = font.h;
  const ctx = sheet.getContext("2d");
  ctx.drawImage(font.canvas, 0, 0); ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = TONES[tone] ?? tone; ctx.fillRect(0, 0, font.w, font.h); ctx.globalCompositeOperation = "destination-in"; ctx.drawImage(font.canvas, 0, 0);
  const bits = ctx.getImageData(0, 0, font.w, font.h);
  for (let i = 0; i < bits.data.length; i += 4) if (font.px[i >> 2] % 256 < 40) bits.data[i + 3] = 0;
  ctx.putImageData(bits, 0, 0);
  sheets.set(tone, sheet);
  return sheet;
}
const glyph = (ch, small) => (ch.charCodeAt(0) & 127) + (small ? 128 : 0);
export const wide = (text, small = true) => { let w = 0; for (const ch of text) w += DATA.font[glyph(ch, small)] || 4; return w; };

export function scribe(ctx, text, x, y, tone = "", small = true, max = 999) {
  const sheet = ink(tone);
  if (!sheet) return x;
  const end = x + max;
  for (const ch of text) { const g = glyph(ch, small), w = DATA.font[g] || 4; if (x + w > end) break; if (ch !== " ") ctx.drawImage(sheet, (g & 15) * 8, (g >> 4) * 8, 8, 8, x, y, 8, 8); x += w; }
  return x;
}

export function well(ctx, x, y, w, h, fill = "#0a090c") {
  ctx.fillStyle = "#050406"; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = "rgba(190,184,196,0.20)"; ctx.fillRect(x - 3, y + h + 2, w + 6, 1); ctx.fillRect(x + w + 2, y - 3, 1, h + 6);
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(x - 3, y - 3, w + 6, 1); ctx.fillRect(x - 3, y - 3, 1, h + 6);
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
}
export function cobble(ctx, w, h) {
  const stone = picture("ui/stone.png"), line = (x, y, lw, lh) => { ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(x, y, lw, lh); ctx.fillStyle = "rgba(200,190,210,0.12)"; if (lw > lh) ctx.fillRect(x, y + 1, lw, 1); else ctx.fillRect(x + 1, y, 1, lh); };
  for (let y = 0; y < h; y += stone.h) for (let x = 0; x < w; x += stone.w) ctx.drawImage(stone.canvas, x, y);
  ctx.fillStyle = "rgba(12,9,18,0.62)"; ctx.fillRect(0, 0, w, h);
  line(0, 0, w, 1); line(0, h - 1, w, 1); line(0, 0, 1, h); line(w - 1, 0, 1, h);
  for (let y = 22; y < h; y += 27) { line(1, y, 5, 1); line(w - 6, y + 9, 5, 1); }
  return line;
}

export class Screen {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext("2d", { alpha: false }); this.view = new View(); this.resize(WIDE, HIGH);
  }
  resize(wide, high) {
    if (this.wide === wide && this.high === high) return;
    this.wide = wide; this.high = high; this.canvas.width = wide; this.canvas.height = high; this.ctx.imageSmoothingEnabled = false;
    this.view.resize(wide - 168, high - 90);
    this.rx = wide - 149; this.pitch = Math.min(66, Math.floor(W / 6)); this.px = VX + Math.floor((W - this.pitch * 6) / 2) + ((this.pitch - 48) >> 1); this.py = high - 67;
    this.frame = null; this.panelAt = -1;
  }
  write(text, x, y, tone, small, max) { return scribe(this.ctx, text, x, y, tone, small, max); }
  right(text, x, y, tone) { this.write(text, x - wide(text), y, tone); }

  // ─── FRAME ───
  well(...given) { well(...given); }
  build() {
    const stone = picture("ui/stone.png"), back = picture("ui/back.png"), { wide: w, high: h, rx } = this;
    if (!stone || !back || !picture("ui/gargoyle.png")) return;
    const frame = document.createElement("canvas"), over = document.createElement("canvas");
    frame.width = over.width = w; frame.height = over.height = h;
    const ctx = frame.getContext("2d"), top = over.getContext("2d");
    const line = cobble(ctx, w, h);
    line(rx - 6, 2, 1, h - 4);
    for (let x = 31; x < rx - 11; x += 37) line(x, 1, 1, 6);
    this.well(ctx, VX, VY, W, H, "#000"); this.well(ctx, rx, 9, 85, 85); this.well(ctx, rx + 91, 9, RW - 91, 85); this.well(ctx, rx, 101, RW, 58); this.well(ctx, rx, 166, RW, h - 175);
    for (let i = 0; i < 6; i++) this.well(ctx, this.px + i * this.pitch, this.py, 48, 58);
    const dark = (sx, sy, dw, dh, x, y, shade) => { const bit = document.createElement("canvas"); bit.width = dw; bit.height = dh; const c = bit.getContext("2d"); c.drawImage(back.canvas, sx, sy, dw, dh, 0, 0, dw, dh); c.globalCompositeOperation = "source-atop"; c.fillStyle = `rgba(8,5,14,${shade})`; c.fillRect(0, 0, dw, dh); top.drawImage(bit, x, y); };
    dark(24, 137, 182, 13, VX + ((W - 182) >> 1), VY + H - 1, 0.4);
    for (const [x, y] of [[2, 3], [VX + W - 9, 3], [2, VY + H - 8], [VX + W - 9, VY + H - 8]]) dark(0, 0, 16, 15, x, y, 0.3);
    this.frame = frame; this.over = over;
  }

  // ─── EACH FRAME ───
  draw(game, time) {
    if (!this.frame) { this.build(); if (!this.frame) return; }
    const { ctx } = this, tick = Math.floor(time * 8);
    if (tick !== this.panelAt) { this.panelAt = tick; ctx.drawImage(this.frame, 0, 0); this.map(game, time); this.facts(game); this.member(game, time); this.log(game); this.party(game, time); }
    this.view.draw(game, time);
    ctx.putImageData(this.view.buffer, VX, VY);
    const f = game.fade, dark = f ? f.to === 1 ? Math.min(1, (game.clock - f.from) / f.for) : 1 - Math.min(1, (game.clock - f.from) / f.for) : 0;
    if (dark > 0) { ctx.fillStyle = `rgba(${f.white ? "255,255,250" : "0,0,0"},${Math.round(dark * 10) / 10})`; ctx.fillRect(VX, VY, W, H); }
    if (game.credits) roll(ctx, game, VX, VY, W, H);
    ctx.drawImage(this.over, 0, 0);
    const bat = picture("ui/gargoyle.png"), roar = game.fight && game.clock - game.fight.from < 1.2 ? game.clock - game.fight.from : (time % 23) - 20;
    ctx.drawImage(bat.canvas, roar > 0 && roar < 1.2 ? Math.floor(roar * 10) * 101 : 0, 0, 101, 24, VX + ((W - 101) >> 1), 0, 101, 24);
    if (game.fight) this.foes(game);
    if (game.banner && game.clock < game.banner.until) { const t = game.banner.text, w = wide(t, false), x = Math.round(VX + (W - w) / 2); ctx.fillStyle = "rgba(4,3,8,0.78)"; ctx.fillRect(x - 10, VY + 28, w + 20, 16); ctx.fillStyle = "#4a4050"; ctx.fillRect(x - 10, VY + 28, w + 20, 1); ctx.fillRect(x - 10, VY + 43, w + 20, 1); this.write(t, x, VY + 32, "gold", false); }
  }
  foes(game) {
    const { pack } = game.fight, { ctx } = this, title = MONSTERS[pack.foes[0].id].name, many = pack.foes.length, w = Math.max(70, wide(title) + 12), x = Math.round(VX + (W - w) / 2), y = VY + 21;
    ctx.fillStyle = "rgba(4,3,8,0.7)"; ctx.fillRect(x, y, w, 17);
    this.write(title, Math.round(x + (w - wide(title)) / 2), y + 2, pack.boss ? "red" : "bright");
    const each = Math.floor((w - 8 - (many - 1) * 3) / many);
    pack.foes.forEach((f, i) => this.bar(x + 4 + i * (each + 3), y + 11, each, 3, f.hp / f.max, "#b03a30"));
  }
  bar(x, y, w, h, part, colour) { const { ctx } = this; ctx.fillStyle = "#1b1820"; ctx.fillRect(x, y, w, h); const full = Math.ceil(Math.max(0, Math.min(1, part)) * w); ctx.fillStyle = colour; ctx.fillRect(x, y, full, h); ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(x, y, full, 1); }

  // ─── PANELS ───
  map(game, time) {
    if (game.S.depth > 11) return;
    const { ctx } = this, f = game.floor, { n } = f, S = game.S, off = Math.floor((85 - n * 3) / 2), ox = this.rx + off, oy = 9 + off;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const m = y * n + x, c = f.grid[m];
      if (!f.seen[m]) continue;
      ctx.fillStyle = walkable(c) ? "#4a4550" : c === DOWN ? "#ffffff" : c === UP ? "#7f7a90" : "#1c1a22";
      ctx.fillRect(ox + x * 3, oy + y * 3, 3, 3);
      if (c !== SHUT && c !== AJAR) continue;
      const along = walkable(f.grid[m - 1]) && walkable(f.grid[m + 1]);
      ctx.fillStyle = "#a8622c";
      for (let k = 0; k < 3; k++) if (c === SHUT || k !== 1) ctx.fillRect(ox + x * 3 + (along ? 1 : k), oy + y * 3 + (along ? k : 1), 1, 1);
    }
    const dot = (x, y, colour) => { ctx.fillStyle = colour; ctx.fillRect(ox + x * 3 + 1, oy + y * 3 + 1, 1, 1); ctx.globalAlpha = 0.45; ctx.fillRect(ox + x * 3, oy + y * 3, 3, 3); ctx.globalAlpha = 1; };
    for (const t of f.things) if (t.use && f.seen[t.y * n + t.x]) dot(t.x, t.y, "#28c4e0");
    for (const c of f.chests) if (!c.open && f.seen[c.y * n + c.x]) dot(c.x, c.y, "#ffe030");
    for (const r of S.remains) if (r.depth === S.depth) dot(r.x, r.y, "#c070f0");
    for (const p of f.packs) if (f.seen[p.y * n + p.x]) dot(p.x, p.y, p.boss ? "#ff4030" : "#b83428");
    const x = ox + S.x * 3 + 1, y = oy + S.y * 3 + 1, [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][S.d];
    ctx.fillStyle = "#0a090c"; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = time % 1 < 0.75 ? "#8ff088" : "#4a9a48"; ctx.fillRect(x - Math.abs(dy), y - Math.abs(dx), 1 + 2 * Math.abs(dy), 1 + 2 * Math.abs(dx)); ctx.fillRect(x + dx, y + dy, 1, 1);
  }
  facts(game) {
    const S = game.S, x = this.rx + 94, r = this.rx + RW - 3;
    let y = 12;
    for (const [label, value] of [["Floor", `${Math.min(10, S.depth)}/10`], ["Party", S.parties], ["Kills", S.kills], ["Gold", S.gold], ["Wins", S.wins]]) { this.write(label, x, y, "dim"); this.right(String(value), r, y + 7, "bright"); y += 16; }
  }
  member(game, time) {
    const list = game.alive;
    if (!list.length) return;
    const m = list[Math.floor(time / 9) % list.length], x = this.rx + 3, r = this.rx + RW - 3;
    this.write(m.name, x, 104, "gold"); this.right(`Level ${m.level}`, r, 104, "bright"); this.write(`${m.race} ${m.role}`, x, 113);
    this.right(`${m.hp}/${m.max}`, r, 113, "green");
    ["str", "int", "vit", "agi", "luk"].forEach((k, i) => { const at = x + i * 27; this.write(k.toUpperCase(), at, 124, "dim"); this.write(String(m[k]), at + 1, 131, "bright"); });
    this.write(m.gear.weapon?.title ?? "", x, 142, "item", true, RW - 6); this.write(m.gear.armour?.title ?? "", x, 150, "item", true, RW - 6);
  }
  log(game) {
    const lines = [];
    for (const [text, tone] of game.S.log.slice(-40)) { let line = ""; for (const word of text.split(" ")) { const next = line ? `${line} ${word}` : word; if (wide(next) > RW - 6 && line) { lines.push([line, tone]); line = ` ${word}`; } else line = next; } lines.push([line, tone]); }
    lines.slice(-Math.floor((this.high - 180) / 8)).forEach(([line, tone], i) => this.write(line, this.rx + 3, 169 + i * 8, tone, true, RW - 4));
  }
  party(game) {
    const { ctx } = this;
    game.S.party.forEach((m, i) => {
      const x = this.px + i * this.pitch, y = this.py, face = picture(`faces/${m.face}.png`), dead = m.hp <= 0, hurt = game.hurt[m.name], since = hurt ? game.clock - hurt.at : 9;
      if (game.fight?.turn === m.name && !dead) { ctx.fillStyle = "#7a6434"; ctx.fillRect(x, y, 48, 58); }
      if (face) { ctx.filter = dead ? "grayscale(1) brightness(0.35)" : "none"; ctx.drawImage(face.canvas, x + 4, y + 2); ctx.filter = "none"; }
      if (dead) { const skull = picture("faces/skull.png"); if (skull) ctx.drawImage(skull.canvas, x + 8, y + 6); }
      else if (since < 0.9 && since >= 0) { ctx.fillStyle = hurt.amount > 0 ? "rgba(190,20,12,0.42)" : "rgba(60,190,90,0.32)"; if (since < 0.45) ctx.fillRect(x + 4, y + 2, 40, 40); const t = String(Math.abs(hurt.amount)), w = wide(t, false), tx = x + 24 - (w >> 1); ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.fillRect(tx - 2, y + 17, w + 3, 10); this.write(t, tx, y + 18, hurt.amount > 0 ? "bright" : "green", false); }
      const part = m.hp / m.max;
      this.bar(x + 4, y + 43, 40, 3, part, part > 0.5 ? "#4f9a48" : part > 0.25 ? "#c09a34" : "#b8362c");
      if (m.magic) this.bar(x + 4, y + 47, 40, 2, m.mp / m.magic, "#4468b8");
      this.write(m.name, Math.max(x - 1, Math.round(x + 24 - wide(m.name) / 2)), y + 50, dead ? "dim" : "bright", true, 51);
    });
  }
}
