// dsp.js
export const TAU = Math.PI * 2;
export const rand = Math.random;
export const noise = () => Math.random() * 2 - 1;
export const between = (a, b) => a + (b - a) * Math.random();
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const mix = (a, b, t) => a + (b - a) * t;
export const expo = (a, b, t) => a * (b / a) ** t;
export const hold = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (t) => t * t * (3 - 2 * t);
export const wait = (rate) => -Math.log(1 - Math.random()) / Math.max(1e-6, rate);

const SINE_SIZE = 4096;
const SINE = Float32Array.from({ length: SINE_SIZE + 1 }, (_, i) => Math.sin((i / SINE_SIZE) * TAU));
export const sine = (turn) => { const at = (turn - Math.floor(turn)) * SINE_SIZE; const i = at | 0; return SINE[i] + (SINE[i + 1] - SINE[i]) * (at - i); };

// ─── NOISE SOURCES ───

class White { next() { return Math.random() * 2 - 1; } }

class Pink {
  constructor() { this.a = this.b = this.c = this.d = this.e = this.f = this.g = 0; }
  next() {
    const w = Math.random() * 2 - 1;
    this.a = 0.99886 * this.a + w * 0.0555179;
    this.b = 0.99332 * this.b + w * 0.0750759;
    this.c = 0.969 * this.c + w * 0.153852;
    this.d = 0.8665 * this.d + w * 0.3104856;
    this.e = 0.55 * this.e + w * 0.5329522;
    this.f = -0.7616 * this.f - w * 0.016898;
    const out = this.a + this.b + this.c + this.d + this.e + this.f + this.g + w * 0.5362;
    this.g = w * 0.115926;
    return out * 0.32;
  }
}

class Brown {
  constructor() { this.v = 0; }
  next() { this.v = this.v * 0.996 + (Math.random() * 2 - 1) * 0.09; return this.v; }
}

export const source = (kind) => (kind === "white" ? new White() : kind === "brown" ? new Brown() : new Pink());

// ─── FILTERS ───

export class Svf {
  constructor(fs, freq = 1000, q = 0.7) { this.fs = fs; this.x1 = this.x2 = 0; this.low = this.band = this.high = 0; this.set(freq, q); }
  set(freq, q = this.q) {
    if (freq === this.freq && q === this.q) return;
    this.freq = freq; this.q = q;
    const g = Math.tan(Math.PI * hold(freq, 8, this.fs * 0.45) / this.fs);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  run(x) {
    const v3 = x - this.x2;
    const v1 = this.a1 * this.x1 + this.a2 * v3;
    const v2 = this.x2 + this.a2 * this.x1 + this.a3 * v3;
    this.x1 = 2 * v1 - this.x1;
    this.x2 = 2 * v2 - this.x2;
    this.low = v2;
    this.band = v1 * this.k;
    this.high = x - this.band - v2;
    return this;
  }
}

// ─── SLOW RANDOM MOVEMENT ───

export class Drift {
  constructor(fs, short = 4, long = 12) { this.fs = fs; this.short = short; this.long = long; this.from = noise(); this.to = noise(); this.t = Math.random(); this.span = between(short, long); this.value = 0; }
  move(n, speed = 1) {
    this.t += (n * speed) / (this.fs * this.span);
    if (this.t >= 1) { this.t = 0; this.from = this.to; this.to = noise(); this.span = between(this.short, this.long); }
    return (this.value = mix(this.from, this.to, smooth(this.t)));
  }
}

export class Timer {
  constructor(fs, first = 1) { this.left = first * fs; this.fs = fs; }
  tick(n, next, fire) {
    this.left -= n;
    let guard = 0;
    while (this.left <= 0 && guard++ < 400) { fire(Math.max(0, Math.floor(n + this.left))); this.left += next() * this.fs; }
  }
}

// ─── NOISE BANDS ───

export class Bands {
  constructor(fs, specs) {
    this.items = specs.map((s) => ({ gusts: 0, sweep: 0, q: 0.7, tone: "low", ...s, fl: new Svf(fs, s.freq, s.q ?? 0.7), fr: new Svf(fs, s.freq, s.q ?? 0.7), a: source(s.from), b: source(s.from), drift: new Drift(fs, ...(s.pace ?? [3, 9])), now: 0 }));
  }
  run(L, R, n, loud = 1, pitch = 1, gust = 1, each = null) {
    for (let k = 0; k < this.items.length; k++) {
      const s = this.items[k];
      const g = s.drift.move(n) * gust;
      const goal = Math.max(0, s.loud * loud * (each ? each[k] : 1) * (1 + s.gusts * g));
      const freq = s.freq * pitch * 2 ** (s.sweep * g);
      s.fl.set(freq); s.fr.set(freq);
      const inc = (goal - s.now) / n;
      let v = s.now;
      const { fl, fr, a, b, tone } = s;
      if (goal > 1e-7 || v > 1e-7) for (let i = 0; i < n; i++) {
        v += inc;
        L[i] += fl.run(a.next())[tone] * v;
        R[i] += fr.run(b.next())[tone] * v;
      }
      s.now = goal;
    }
  }
}

// ─── STEADY TONES ───

export class Hum {
  constructor(fs, parts) { this.fs = fs; this.parts = parts.map((p) => ({ beat: 0.15, sway: 0.3, ...p, pl: rand(), pr: rand(), drift: new Drift(fs, ...(p.pace ?? [4, 14])), now: 0 })); }
  run(L, R, n, loud = 1, pitch = 1) {
    for (const p of this.parts) {
      const goal = p.loud * loud * (1 + p.sway * p.drift.move(n));
      const inc = (goal - p.now) / n;
      const stepL = (p.freq * pitch) / this.fs;
      const stepR = (p.freq * pitch + p.beat) / this.fs;
      let v = p.now;
      for (let i = 0; i < n; i++) { v += inc; L[i] += sine(p.pl) * v; R[i] += sine(p.pr) * v; p.pl += stepL; p.pr += stepR; }
      p.pl %= 1; p.pr %= 1;
      p.now = goal;
    }
  }
}

// ─── SHORT EVENTS ───

export class Blips {
  constructor(fs, most = 160) { this.fs = fs; this.most = most; this.live = []; this.spare = []; }
  add(freq, loud, secs, { at = 0, pan = 0, rise = 0, attack = 0.0006 } = {}) {
    if (this.live.length >= this.most) return;
    const v = this.spare.pop() ?? {};
    const { fs } = this;
    v.at = at | 0; v.turn = 0; v.inc = freq / fs; v.bend = 1 + rise / (secs * fs); v.amp = loud; v.floor = Math.abs(loud) * 0.001; v.fade = Math.exp(-6.9 / (secs * fs)); v.up = 0; v.grow = 1 / Math.max(1, attack * fs);
    v.gl = Math.cos((pan + 1) * Math.PI / 4); v.gr = Math.sin((pan + 1) * Math.PI / 4);
    this.live.push(v);
  }
  run(L, R, n) {
    const { live } = this;
    for (let k = live.length - 1; k >= 0; k--) {
      const v = live[k];
      if (v.at >= n) { v.at -= n; continue; }
      let { turn, inc, amp, up } = v;
      const { bend, fade, grow, gl, gr } = v;
      for (let i = v.at; i < n; i++) {
        if (up < 1) up = Math.min(1, up + grow);
        const x = sine(turn) * amp * up;
        L[i] += x * gl; R[i] += x * gr;
        turn += inc; inc *= bend; amp *= fade;
      }
      v.at = 0; v.turn = turn % 1; v.inc = Math.min(inc, 0.45); v.amp = amp; v.up = up;
      if (Math.abs(amp) < v.floor) { live[k] = live[live.length - 1]; live.pop(); this.spare.push(v); }
    }
  }
}

export class Pops {
  constructor(fs, most = 90) { this.fs = fs; this.most = most; this.live = []; this.spare = []; }
  add(freq, loud, secs, { at = 0, pan = 0, q = 1.2, attack = 0.0003 } = {}) {
    if (this.live.length >= this.most) return;
    const v = this.spare.pop() ?? { filter: new Svf(this.fs) };
    v.filter.x1 = v.filter.x2 = 0; v.filter.set(freq, q);
    v.at = at | 0; v.amp = loud; v.floor = loud * 0.001; v.fade = Math.exp(-6.9 / (secs * this.fs)); v.up = 0; v.grow = 1 / Math.max(1, attack * this.fs);
    v.gl = Math.cos((pan + 1) * Math.PI / 4); v.gr = Math.sin((pan + 1) * Math.PI / 4);
    this.live.push(v);
  }
  run(L, R, n) {
    const { live } = this;
    for (let k = live.length - 1; k >= 0; k--) {
      const v = live[k];
      if (v.at >= n) { v.at -= n; continue; }
      const { filter, fade, grow, gl, gr } = v;
      let { amp, up } = v;
      for (let i = v.at; i < n; i++) {
        if (up < 1) up = Math.min(1, up + grow);
        const x = filter.run(noise() * amp * up).band;
        L[i] += x * gl; R[i] += x * gr;
        amp *= fade;
      }
      v.at = 0; v.amp = amp; v.up = up;
      if (amp < v.floor) { live[k] = live[live.length - 1]; live.pop(); this.spare.push(v); }
    }
  }
}

export class Sprinkle {
  constructor(fs, freq, q) { this.fs = fs; this.fl = new Svf(fs, freq, q); this.fr = new Svf(fs, freq, q); }
  run(L, R, n, rate, loud, freq = this.fl.freq) {
    const chance = Math.min(0.5, rate / this.fs);
    this.fl.set(freq); this.fr.set(freq);
    for (let i = 0; i < n; i++) {
      let l = 0, r = 0;
      if (rand() < chance) { const size = rand(); const hit = (rand() < 0.5 ? -1 : 1) * (0.12 + size * size * size * size) * loud; const side = rand(); l = hit * side; r = hit * (1 - side); }
      L[i] += this.fl.run(l).band; R[i] += this.fr.run(r).band;
    }
  }
}

// ─── ROOM ───

export class Reverb {
  constructor(fs, size = 1) {
    this.lines = [1117, 1481, 1867, 2293, 2791, 3301].map((v) => ({ data: new Float32Array(Math.ceil(v * size * fs / 44100)), at: 0, soft: 0 }));
    this.size = size; this.fs = fs; this.seen = new Float32Array(6);
  }
  run(L, R, OL, OR, n, secs, bright, loud) {
    const { lines, seen } = this;
    const count = lines.length;
    const damp = hold(bright, 0.02, 1);
    const keep = lines.map((d) => 10 ** ((-3 * d.data.length) / (this.fs * secs)));
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let k = 0; k < count; k++) { const d = lines[k]; d.soft += (d.data[d.at] - d.soft) * damp; seen[k] = d.soft * keep[k]; sum += seen[k]; }
      sum *= 2 / count;
      for (let k = 0; k < count; k++) { const d = lines[k]; d.data[d.at] = seen[k] - sum + (k & 1 ? R[i] : L[i]) * 0.5 + 1e-20; if (++d.at === d.data.length) d.at = 0; }
      OL[i] += (seen[0] - seen[2] + seen[4]) * loud;
      OR[i] += (seen[1] - seen[3] + seen[5]) * loud;
    }
  }
}
