// credits.js
import { picture } from "./art.js";
import { MONSTERS } from "./sim.js";
import { scribe, wide } from "./screen.js";

const stones = new WeakMap();
const middle = (ctx, text, x, y, tone, small = true) => scribe(ctx, text, Math.round(x - wide(text, small) / 2), Math.round(y), tone, small);
function wrap(text, most) { const lines = []; let line = ""; for (const word of text.split(" ")) { const next = line ? `${line} ${word}` : word; if (wide(next) > most && line) { lines.push(line); line = word; } else line = next; } return [...lines, line].slice(0, 2); }

function tomb(m) {
  const ready = stones.get(m);
  if (ready) return ready;
  const slab = picture("ui/stone.png"), face = picture(`faces/${m.face}.png`);
  if (!slab || !face) return null;
  const c = document.createElement("canvas"), w = 88, h = 116; c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  const arch = (inset) => { for (let y = inset; y < h - 6; y++) { const top = 30, x = y < top ? Math.round(w / 2 - Math.sqrt(Math.max(0, 1 - ((top - y) / (top - inset)) ** 2)) * (w / 2 - inset)) : inset; if (w - x * 2 > 0) ctx.fillRect(x, y, w - x * 2, 1); } };
  ctx.fillStyle = "#0b0a0e"; arch(0);
  ctx.fillStyle = "#8d8893"; arch(1); ctx.fillStyle = "#3a3640"; ctx.save(); ctx.translate(1, 1); arch(2); ctx.restore();
  ctx.globalCompositeOperation = "source-atop"; ctx.globalAlpha = 0.55; ctx.drawImage(slab.canvas, 0, 0); ctx.drawImage(slab.canvas, slab.w, 0); ctx.drawImage(slab.canvas, 0, slab.h); ctx.drawImage(slab.canvas, slab.w, slab.h); ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(16,12,22,0.62)"; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#121016"; ctx.fillRect(23, 11, 42, 42); ctx.fillStyle = "rgba(210,204,216,0.3)"; ctx.fillRect(23, 53, 43, 1); ctx.fillRect(65, 11, 1, 43);
  ctx.filter = "grayscale(0.8) brightness(0.85)"; ctx.drawImage(face.canvas, 24, 12); ctx.filter = "none";
  middle(ctx, m.name, w / 2, 57, "gold"); middle(ctx, `Level ${m.level} ${m.role}`, w / 2, 66, "bright");
  if (m.by) { middle(ctx, "Killed by", w / 2, 79, ""); wrap(m.by, 80).forEach((line, i) => middle(ctx, line, w / 2, 88 + i * 8, "red")); }
  for (let x = 0; x < w; x++) { const tall = 3 + ((x * 7919) % 11) % 7; ctx.fillStyle = ["#1c1a20", "#2b2830", "#38343c"][(x * 31) % 3]; ctx.fillRect(x, h - tall, 1, tall); }
  stones.set(m, c);
  return c;
}

function horde(g) {
  const ready = stones.get(g);
  if (ready) return ready;
  const art = picture(`monsters/${g.id}.png`), info = MONSTERS[g.id];
  if (!art) return null;
  const c = document.createElement("canvas"), left = (g.w - (info.w + g.step * (g.per - 1) + (g.lines > 1 ? 12 : 0))) / 2; c.width = Math.ceil(g.w); c.height = g.h;
  const ctx = c.getContext("2d");
  for (let line = g.lines - 1; line >= 0; line--) {
    const inLine = Math.min(g.per, g.count - line * g.per);
    ctx.filter = line ? `brightness(${Math.max(0.45, 0.94 - line * 0.13).toFixed(2)})` : "none";
    for (let k = 0; k < inLine; k++) ctx.drawImage(art.canvas, 0, 0, info.w, art.h, Math.round(left + (k + (g.per - inLine) / 2) * g.step + (line % 2) * 12), g.h - 14 - art.h - line * 13, info.w, art.h);
  }
  ctx.filter = "none";
  middle(ctx, `${g.count} x ${info.name}`, g.w / 2, g.h - 9, "bright");
  stones.set(g, c);
  return c;
}

export function roll(ctx, game, vx, vy, w, h) {
  const c = game.credits, { S } = game, mid = vx + w / 2, t = game.clock - c.from;
  if (t < 0) return;
  ctx.save(); ctx.beginPath(); ctx.rect(vx, vy, w, h); ctx.clip();
  const veil = (most) => { ctx.fillStyle = `rgba(8,6,14,${(Math.min(1, t / 2) * most).toFixed(2)})`; ctx.fillRect(vx, vy, w, h); };
  if (c.part === "party") {
    const n = c.living.length, step = Math.min(66, w / Math.max(1, n)), y = vy + h / 2 - 34;
    for (const m of (S.fallen ?? []).slice(-150, -141)) picture(`faces/${m.face}.png`);
    veil(0.6); ctx.globalAlpha = Math.round(Math.min(1, t / 1.5) * 8) / 8;
    middle(ctx, `Party ${S.parties}`, mid, y - 22, "gold", false);
    c.living.forEach((m, i) => { const x = Math.round(mid + (i - (n - 1) / 2) * step), face = picture(`faces/${m.face}.png`); ctx.fillStyle = "#050406"; ctx.fillRect(x - 22, y - 2, 44, 44); if (face) ctx.drawImage(face.canvas, x - 20, y); middle(ctx, m.name, x, y + 46, "bright"); middle(ctx, `Level ${m.level}`, x, y + 55, "bright"); middle(ctx, m.role, x, y + 63, ""); middle(ctx, `${m.kills} kills`, x, y + 71, "foe"); });
    const dark = game.fade?.to === 1 ? Math.min(1, Math.max(0, (game.clock - game.fade.from) / game.fade.for)) : 0;
    if (dark) { ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${dark.toFixed(1)})`; ctx.fillRect(vx, vy, w, h); }
  } else if (c.part === "roll") {
    veil(0.3);
    for (const g of c.items) {
      const y = Math.round(vy + h + g.y - t * c.speed);
      if (y > vy + h + 260 || y + g.h < vy) continue;
      const slab = g.m ? tomb(g.m) : horde(g);
      if (slab && y < vy + h) ctx.drawImage(slab, Math.round(mid + g.x - slab.width / 2), y);
    }
  } else {
    const lines = [["Parties", S.parties], ["Fallen", (S.fallen ?? []).length], ["Monsters", S.kills], ["Gold", S.gold]];
    veil(0.45); ctx.globalAlpha = Math.round(Math.min(1, t / 1.5) * 8) / 8;
    middle(ctx, `Dungeon ${S.dungeon}`, mid, vy + h / 2 - 44, "gold", false);
    lines.forEach(([label, value], i) => { const y = Math.round(vy + h / 2 - 20 + i * 13), text = String(value); scribe(ctx, label, Math.round(mid) - 48, y, ""); scribe(ctx, text, Math.round(mid) + 48 - wide(text), y, "bright"); });
  }
  ctx.restore();
}
