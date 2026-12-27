// touch.js
import { Blips, Drift, Pops, Reverb, Svf, between, expo, hold, noise, sine, source } from "./dsp.js";

const BLOCK = 128;
const NOTES = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];

export class Touch {
  constructor(fs) {
    this.fs = fs; this.blips = new Blips(fs); this.pops = new Pops(fs); this.room = new Reverb(fs, 1.2);
    this.near = [new Float32Array(BLOCK), new Float32Array(BLOCK)]; this.echo = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
    this.want = 0; this.amount = 0; this.turn = 0; this.x = 0; this.y = 0.5;
    this.tape = [new Float32Array(8192), new Float32Array(8192)]; this.at = 0; this.lag = [0, 0];
    this.thick = [new Svf(fs, 18000, 0.7), new Svf(fs, 18000, 0.7)];
    this.air = 0; this.airWant = 0; this.airSide = 0; this.airTone = 0.5; this.winds = [new Svf(fs, 500, 1.1), new Svf(fs, 540, 1.1)]; this.pinks = [source("pink"), source("pink")];
    this.rolls = []; this.deep = [new Svf(fs, 140, 0.7), new Svf(fs, 150, 0.7)]; this.browns = [source("brown"), source("brown")]; this.shake = new Drift(fs, 0.08, 0.5); this.rollNow = 0;
    this.quiet = 0;
  }

  // ─── EVENTS ───

  hear({ kind, size = 0.5, pan = 0, far = 0, ...more }) {
    const { fs, blips, pops } = this, side = hold(pan, -0.9, 0.9), loud = 1 / (1 + far * 0.07), later = (secs) => secs * fs;
    this.quiet = 0;
    if (kind === "stir") { this.want = Math.max(this.want, hold(size, 0, 1)); this.turn = more.turn; this.x = side; this.y = more.y; }
    if (kind === "plop") {
      const pitch = 330 / (0.45 + size * 0.75) * between(0.88, 1.12);
      pops.add(between(500, 800), 0.6 * size * loud, 0.16, { pan: side, q: 0.8, attack: 0.002 });
      blips.add(pitch, 0.66 * (0.35 + size * 0.65) * loud, 0.34, { at: later(0.045), pan: side, rise: 1.25, attack: 0.006 });
      blips.add(pitch * 1.55, 0.25 * size * loud, 0.22, { at: later(between(0.12, 0.17)), pan: side, rise: 1.0, attack: 0.004 });
      for (let i = 0; i < 6 * size; i++) blips.add(between(800, 1900), between(0.02, 0.07) * loud, between(0.06, 0.13), { at: later(between(0.24, 0.75)), pan: hold(side + noise() * 0.25, -1, 1), rise: 0.6, attack: 0.002 });
    }
    if (kind === "pop") {
      const pitch = expo(1050, 170, hold(size, 0, 1));
      blips.add(pitch, 0.24 + size * 0.14, 0.16 + size * 0.22, { pan: side, rise: 1.5, attack: 0.003 });
      pops.add(pitch * 2.4, 0.13, 0.05, { pan: side, q: 1, attack: 0.001 });
    }
    if (kind === "join") blips.add(expo(420, 95, hold(size, 0, 1)), 0.13, 0.55, { pan: side, rise: -0.45, attack: 0.03 });
    if (kind === "tone") { const pitch = 146.8 * 2 ** (NOTES[Math.floor(hold(more.note ?? Math.random(), 0, 0.999) * NOTES.length)] / 12); for (const [times, part] of [[1, 0.13], [2.003, 0.045], [3.01, 0.014]]) blips.add(pitch * times, part * size * 2, 5 / times, { pan: side, attack: more.soft ?? 0.03 }); }
    if (kind === "chirp") { let when = 0; const pitch = (more.pitch ?? 520) * between(0.92, 1.08); for (let i = 0; i < 2 + Math.random() * 3; i++) { const secs = between(0.16, 0.3); for (const [times, part] of [[1, 0.13], [2, 0.05], [3, 0.018]]) blips.add(pitch * times * (1 + i * 0.07 * noise()), part * 1.5 * loud, secs, { at: later(when), pan: side, rise: between(-0.45, 0.55), attack: 0.018 }); when += between(0.09, 0.17); } }
    if (kind === "sparks") {
      for (let i = 0; i < 8 + size * 26; i++) pops.add(between(700, 3200), between(0.08, 0.5) * size, between(0.03, 0.09), { at: later(Math.random() ** 1.8 * 1.3), pan: hold(side + noise() * 0.3, -1, 1), q: 2 });
      pops.add(130, 1.8 * size, 0.7, { pan: side, q: 0.7, attack: 0.03 });
    }
    if (kind === "knock") { blips.add(between(105, 135), 0.3 * size * 2 * loud, 0.18, { pan: side, attack: 0.002 }); pops.add(480, 0.22 * size * loud, 0.09, { pan: side, q: 1.4, attack: 0.001 }); }
    if (kind === "leaf") for (let i = 0; i < 9; i++) pops.add(between(1100, 3000), between(0.08, 0.26) * size * 2, between(0.05, 0.14), { at: later(between(0, 0.4)), pan: side, q: 1.1, attack: 0.008 });
    if (kind === "gust") { this.airWant = Math.max(this.airWant, hold(size, 0, 1)); this.airSide = side; this.airTone = more.tone ?? 0.5; }
    if (kind === "thunder" && this.rolls.length < 3) this.rolls.push({ age: -(more.wait ?? 0.6), secs: 5 + far * 0.5, loud: size * loud * 0.4 });
  }

  // ─── NEW SOUNDS ───

  add(L, R) {
    const { near, echo, fs } = this, step = BLOCK / fs;
    if (this.quiet > 12) return;
    this.quiet += step;
    for (const b of [...near, ...echo]) b.fill(0);
    this.blips.run(near[0], near[1], BLOCK); this.pops.run(near[0], near[1], BLOCK);
    this.airWant *= Math.exp(-step / 0.8);
    const air = this.air + (this.airWant - this.air) * 0.012, airStep = (air - this.air) / BLOCK;
    if (air > 0.0005) {
      this.winds.forEach((w, i) => w.set(expo(240, 1100, this.airTone * 0.6 + air * 0.4) * (1 + i * 0.07)));
      for (let i = 0; i < BLOCK; i++) { this.air += airStep; near[0][i] += this.winds[0].run(this.pinks[0].next()).band * this.air * (0.62 - this.airSide * 0.3); near[1][i] += this.winds[1].run(this.pinks[1].next()).band * this.air * (0.62 + this.airSide * 0.3); }
    }
    this.air = air;
    let goal = 0;
    for (const r of this.rolls) { r.age += step; if (r.age > 0) { goal += r.loud * Math.min(1, r.age / 0.05) * Math.exp(-r.age / (r.secs * 0.3)); this.quiet = 0; } }
    this.rolls = this.rolls.filter((r) => r.age < r.secs);
    goal *= 1 + this.shake.move(BLOCK) * 0.6;
    if (goal > 1e-5 || this.rollNow > 1e-5) {
      const inc = (goal - this.rollNow) / BLOCK;
      this.deep.forEach((d) => d.set(90 + 380 * hold(goal, 0, 1)));
      for (let i = 0; i < BLOCK; i++) { this.rollNow += inc; near[0][i] += this.deep[0].run(this.browns[0].next()).low * this.rollNow * 1.5; near[1][i] += this.deep[1].run(this.browns[1].next()).low * this.rollNow * 1.5; }
    }
    this.room.run(near[0], near[1], echo[0], echo[1], BLOCK, 2.6, 0.3, 0.22);
    for (let i = 0; i < BLOCK; i++) { L[i] += near[0][i] + echo[0][i]; R[i] += near[1][i] + echo[1][i]; }
  }

  // ─── BENDING THE MIX ───

  bend(L, R) {
    const { fs, tape, lag } = this, step = BLOCK / fs, most = tape[0].length - 1;
    this.want *= Math.exp(-step / 1.4);
    this.amount += (this.want - this.amount) * (this.want > this.amount ? 0.02 : 0.006);
    const a = this.amount, wet = Math.min(1, a * 5), glide = 1 / (0.11 * fs);
    const top = expo(17000, expo(330, 1500, this.y), a * 0.95);
    [L, R].forEach((out, side) => {
      const data = tape[side], thick = this.thick[side], goal = a * (0.017 + 0.015 * sine(this.turn + side * 0.13)) * fs;
      let slow = lag[side];
      thick.set(top, 0.7 + a * 1.1);
      const lean = 1 + (side ? 1 : -1) * this.x * a * 0.35;
      for (let i = 0; i < BLOCK; i++) {
        const at = (this.at + i) & most, dry = out[i];
        data[at] = dry;
        slow += (goal - slow) * glide;
        if (a < 0.0008) continue;
        const whole = slow | 0, part = slow - whole, late = data[(at - whole) & most] * (1 - part) + data[(at - whole - 1) & most] * part;
        const heavy = thick.run(late).low * (1 + a * 0.35) * lean;
        out[i] = dry + (heavy - dry) * wet;
      }
      lag[side] = slow;
    });
    this.at = (this.at + BLOCK) & most;
  }
}
