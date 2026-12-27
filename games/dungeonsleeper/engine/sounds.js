// sounds.js
import { Bands, Blips, Drift, Hum, Pops, Reverb, Sprinkle, Svf, Timer, between, expo, hold, mix, noise, pick, rand, sine, smooth, source, wait } from "./dsp.js";

const spread = () => between(-0.8, 0.8);

// ─── NOISE COLOURS ───

class Colour {
  constructor(fs, { from, tone = "low", low, high, q = 0.6, shelf = 0 }) {
    this.fs = fs; this.range = [low, high]; this.tone = tone; this.shelf = shelf;
    this.a = source(from); this.b = source(from); this.fl = new Svf(fs, low, q); this.fr = new Svf(fs, low, q);
    this.sl = new Svf(fs, 900, 0.5); this.sr = new Svf(fs, 900, 0.5);
    this.swell = new Drift(fs, 4, 9); this.now = 1;
  }
  run(L, R, n, d) {
    const wave = this.swell.move(n);
    const freq = expo(this.range[0], this.range[1], d.tone) * 2 ** (wave * d.waves * 0.8);
    this.fl.set(freq); this.fr.set(freq);
    const goal = 1 + wave * d.waves * 0.75;
    const inc = (goal - this.now) / n;
    const same = 1 - d.width;
    const { fl, fr, sl, sr, a, b, tone, shelf } = this;
    let v = this.now;
    for (let i = 0; i < n; i++) {
      v += inc;
      const x = a.next();
      const y = b.next() * d.width + x * same;
      let l = fl.run(x)[tone], r = fr.run(y)[tone];
      if (shelf) { l -= sl.run(l).band * shelf; r -= sr.run(r).band * shelf; }
      L[i] += l * v * 0.5; R[i] += r * v * 0.5;
    }
    this.now = goal;
  }
}

// ─── RAIN ───

const SURFACES = {
  rain: { bed: 4200, bedLoud: 0.2, tick: 2600, tickQ: 0.6, ticks: 2600, near: "pop", nearFreq: [900, 2800], nearSecs: [0.004, 0.012], nearLoud: 0.5, nearRate: 26 },
  leaves_rain: { bed: 2600, bedLoud: 0.13, tick: 1900, tickQ: 0.8, ticks: 900, near: "pop", nearFreq: [500, 1900], nearSecs: [0.008, 0.025], nearLoud: 0.8, nearRate: 34 },
  window_rain: { bed: 1100, bedLoud: 0.22, tick: 3000, tickQ: 1.6, ticks: 340, near: "pop", nearFreq: [1500, 3600], nearSecs: [0.004, 0.012], nearLoud: 0.7, nearRate: 24 },
  tin_rain: { bed: 2400, bedLoud: 0.12, tick: 1900, tickQ: 2.4, ticks: 1500, thud: 420, thudQ: 5, near: "ping", nearFreq: [600, 2300], nearSecs: [0.03, 0.09], nearLoud: 0.13, nearRate: 40 },
  tent_rain: { bed: 1200, bedLoud: 0.12, tick: 950, tickQ: 1, ticks: 750, thud: 260, thudQ: 2, near: "pop", nearFreq: [260, 800], nearSecs: [0.012, 0.035], nearLoud: 1.1, nearRate: 32 },
  car_rain: { bed: 850, bedLoud: 0.16, tick: 1150, tickQ: 1.8, ticks: 800, thud: 230, thudQ: 4, near: "pop", nearFreq: [300, 1100], nearSecs: [0.01, 0.03], nearLoud: 1, nearRate: 30 },
  umbrella_rain: { bed: 2200, bedLoud: 0.08, tick: 1300, tickQ: 1.4, ticks: 420, thud: 380, thudQ: 2, near: "pop", nearFreq: [450, 1400], nearSecs: [0.01, 0.025], nearLoud: 1, nearRate: 30 },
  puddle_rain: { bed: 3000, bedLoud: 0.1, tick: 2300, tickQ: 0.8, ticks: 700, near: "bubble", nearFreq: [650, 2300], nearSecs: [0.02, 0.06], nearLoud: 0.16, nearRate: 40 },
  shower: { bed: 3400, bedLoud: 0.28, tick: 2100, tickQ: 0.7, ticks: 2400, thud: 520, thudQ: 1.5, near: "pop", nearFreq: [350, 1200], nearSecs: [0.01, 0.04], nearLoud: 0.9, nearRate: 30 },
};

class Rain {
  constructor(fs, id) {
    const s = (this.s = SURFACES[id]);
    this.bed = new Bands(fs, [{ from: "pink", freq: s.bed, q: 0.5, loud: s.bedLoud, gusts: 0.5, sweep: 0.5, pace: [2, 7] }, { from: "pink", tone: "band", freq: s.bed * 0.3, q: 0.5, loud: s.bedLoud * 0.8, gusts: 0.4, pace: [3, 9] }]);
    this.fine = new Sprinkle(fs, s.tick, s.tickQ);
    this.thud = s.thud ? new Sprinkle(fs, s.thud, s.thudQ) : null;
    this.hits = s.near === "pop" ? new Pops(fs) : new Blips(fs);
    this.timer = new Timer(fs, 0); this.gust = new Drift(fs, 2, 8);
  }
  run(L, R, n, d) {
    const { s } = this;
    const heavy = hold(d.heavy + this.gust.move(n) * d.gusts * 0.35, 0.02, 1);
    this.bed.run(L, R, n, heavy ** 1.25 * 1.6, expo(0.6, 1.3, heavy), d.gusts);
    const many = expo(0.04, 2.6, heavy);
    this.fine.run(L, R, n, s.ticks * many, 2.2 * (0.5 + heavy * 0.5));
    this.thud?.run(L, R, n, s.ticks * many * 0.25, 5 * d.drops);
    const rate = s.nearRate * expo(0.15, 2.4, heavy) * d.drops * 2;
    if (rate > 0.05) this.timer.tick(n, () => wait(rate), (at) => {
      const size = rand() ** 3;
      const freq = expo(s.nearFreq[1], s.nearFreq[0], size * 0.6 + rand() * 0.4);
      const secs = mix(s.nearSecs[0], s.nearSecs[1], rand()) * (s.near === "pop" ? 2.5 : 1.8);
      const loud = s.nearLoud * (0.1 + size * 0.9) * (0.4 + d.drops * 0.6);
      this.hits.add(freq, loud, secs, { at, pan: spread(), rise: s.near === "bubble" ? between(0.1, 0.7) : 0, q: 1.4 });
    });
    else this.timer.left = 0;
    this.hits.run(L, R, n);
  }
}

class Thunder {
  constructor(fs) {
    this.fs = fs; this.timer = new Timer(fs, 2); this.rolls = [];
    this.room = new Reverb(fs, 2.2); this.dl = new Float32Array(128); this.dr = new Float32Array(128); this.pops = new Pops(fs);
  }
  strike(d) {
    const near = hold(d.close + between(-0.25, 0.25), 0, 1);
    const secs = mix(4, 16, d.long) * between(0.6, 1.4);
    const lumps = Array.from({ length: 3 + Math.floor(secs * 0.7) }, (_, i) => ({ at: i === 0 ? 0 : rand() ** 1.5 * secs * 0.7, loud: between(0.25, 1), rise: between(0.05, 0.6) * (1.3 - near), fall: between(0.6, 2.6) }));
    this.rolls.push({ t: 0, secs, lumps, near, pan: between(-0.6, 0.6), a: source("brown"), b: source("brown"), fl: new Svf(this.fs, 100, 0.6), fr: new Svf(this.fs, 100, 0.6), loud: between(0.5, 1) * mix(0.45, 1, near), now: 0 });
    if (near > 0.55) for (let i = 0; i < 14; i++) this.pops.add(between(300, 1700), (near - 0.45) * between(0.8, 2.5), between(0.2, 1.1), { at: rand() ** 2 * 0.5 * this.fs, pan: spread(), q: 0.7 });
  }
  run(L, R, n, d) {
    this.timer.tick(n, () => mix(75, 7, d.often) * between(0.5, 1.6), () => { if (this.rolls.length < 4) this.strike(d); });
    const { dl, dr } = this;
    dl.fill(0); dr.fill(0);
    for (let k = this.rolls.length - 1; k >= 0; k--) {
      const r = this.rolls[k];
      let level = 0;
      for (const l of r.lumps) { const t = r.t - l.at; if (t > 0) level += l.loud * (t < l.rise ? smooth(t / l.rise) : Math.exp(-(t - l.rise) / l.fall)); }
      const age = r.t / r.secs;
      const goal = level * r.loud * (age > 0.7 ? Math.max(0, 1 - (age - 0.7) / 0.6) : 1) * 0.5;
      const freq = expo(70, mix(160, 900, r.near), hold(level * 0.55 * Math.exp(-r.t / (r.secs * 0.4)), 0, 1));
      r.fl.set(freq); r.fr.set(freq);
      const inc = (goal - r.now) / n;
      for (let i = 0; i < n; i++) { r.now += inc; dl[i] += r.fl.run(r.a.next()).low * r.now * (1 - r.pan * 0.5); dr[i] += r.fr.run(r.b.next()).low * r.now * (1 + r.pan * 0.5); }
      r.t += n / this.fs;
      if (age > 1.3) this.rolls.splice(k, 1);
    }
    this.pops.run(dl, dr, n);
    for (let i = 0; i < n; i++) { L[i] += dl[i]; R[i] += dr[i]; }
    this.room.run(dl, dr, L, R, n, 3.5, 0.12, 0.5);
  }
}

// ─── WATER ───

class Ocean {
  constructor(fs) {
    this.fs = fs;
    this.bed = new Bands(fs, [{ from: "brown", freq: 170, loud: 0.22, gusts: 0.3 }, { from: "pink", tone: "band", freq: 500, q: 0.5, loud: 0.05, gusts: 0.4 }]);
    this.waves = [0, 0.36, 0.7].map((t) => ({ a: source("pink"), b: source("pink"), fl: new Svf(fs, 300, 0.5), fr: new Svf(fs, 300, 0.5), hl: new Svf(fs, 2200, 0.5), hr: new Svf(fs, 2200, 0.5), t, secs: between(9, 14), tall: between(0.6, 1), pan: spread() * 0.6, now: 0, foam: 0 }));
  }
  run(L, R, n, d) {
    this.bed.run(L, R, n, 0.5 + d.size);
    for (const w of this.waves) {
      w.t += n / (this.fs * w.secs * mix(1.5, 0.6, d.pace));
      if (w.t >= 1) { w.t = 0; w.secs = between(9, 15); w.tall = between(0.45, 1); w.pan = spread() * 0.6; }
      const crest = 0.38;
      const up = w.t < crest ? smooth(w.t / crest) ** 2 : 0;
      const after = Math.max(0, (w.t - crest) / (1 - crest));
      const body = w.t < crest ? up : (1 - after) ** 2.6;
      const wash = w.t < crest ? up ** 3 : (1 - after) ** 1.5 * (1 - 0.3 * after);
      const goal = body * w.tall * (0.25 + d.size * 0.6);
      const foam = wash * w.tall * d.foam * 0.3;
      const freq = expo(180, mix(1000, 3000, d.size), body * w.tall);
      w.fl.set(freq); w.fr.set(freq);
      const inc = (goal - w.now) / n, more = (foam - w.foam) / n;
      const gl = 1 - w.pan * 0.6, gr = 1 + w.pan * 0.6;
      for (let i = 0; i < n; i++) {
        w.now += inc; w.foam += more;
        const x = w.a.next(), y = w.b.next();
        L[i] += (w.fl.run(x).low * w.now + w.hl.run(x).band * w.foam) * gl;
        R[i] += (w.fr.run(y).low * w.now + w.hr.run(y).band * w.foam) * gr;
      }
    }
  }
}

class Flow {
  constructor(fs, { bed = 0.05, top = 1, slow = false }) {
    this.slow = slow; this.top = top;
    this.bed = new Bands(fs, [{ from: "pink", tone: "band", freq: 900, q: 0.5, loud: bed, gusts: 0.3, pace: [0.4, 2] }, { from: "brown", freq: 300, loud: bed * 1.6, gusts: 0.3, pace: [1, 4] }, { from: "pink", tone: "band", freq: 2600, q: 0.6, loud: bed * 0.6, gusts: 0.5, pace: [0.2, 1] }]);
    this.blips = new Blips(fs, 200); this.timer = new Timer(fs, 0); this.lap = new Drift(fs, 0.8, 2.6); this.eddy = new Drift(fs, 0.15, 0.7);
  }
  run(L, R, n, d) {
    const flow = this.slow ? d.size : d.flow;
    const lap = this.lap.move(n, this.slow ? mix(0.5, 1.8, d.pace) : 1);
    const eddy = this.eddy.move(n);
    const swell = this.slow ? Math.max(0.02, lap) ** 1.4 : 0.8 + 0.3 * lap + 0.35 * eddy;
    const pitch = expo(1.7, 0.5, d.depth) * this.top;
    const splash = this.slow ? 0.3 : d.splash;
    this.bed.run(L, R, n, (0.3 + flow * 1.6) * (this.slow ? 0.25 + swell * 1.6 : 1), pitch, 1, [1, 0.4 + d.depth, splash * 2]);
    const rate = expo(25, 420, flow) * Math.max(0.03, swell);
    this.timer.tick(n, () => wait(rate), (at) => {
      const size = rand() ** 2;
      const freq = expo(1900, 330, size) * pitch * between(0.8, 1.25);
      this.blips.add(freq, (0.015 + size * 0.075) * between(0.3, 1), mix(0.02, 0.13, size) * between(0.7, 1.5), { at, pan: spread(), rise: between(-0.05, 0.25 + splash), attack: 0.002 });
    });
    this.blips.run(L, R, n);
  }
}

class Waterfall {
  constructor(fs) {
    this.bands = new Bands(fs, [{ from: "brown", freq: 140, loud: 0.45, gusts: 0.35, pace: [0.3, 1.4] }, { from: "pink", freq: 900, q: 0.5, loud: 0.3, gusts: 0.15, pace: [0.3, 2] }, { from: "pink", tone: "band", freq: 2300, q: 0.5, loud: 0.3, gusts: 0.2, pace: [0.2, 1] }, { from: "pink", tone: "band", freq: 480, q: 1.4, loud: 0.25, gusts: 0.7, sweep: 0.4, pace: [0.12, 0.6] }]);
    this.spit = new Sprinkle(fs, 1500, 0.7);
  }
  run(L, R, n, d) {
    this.bands.run(L, R, n, 0.4 + d.size * 0.6, expo(1.35, 0.75, d.size), 0.4 + d.churn, [0.3 + d.size * 1.2, 1, d.spray * 1.6, d.churn * 1.5]);
    this.spit.run(L, R, n, 1200, d.spray * 1.4);
  }
}

class Echoed {
  constructor(fs, size) { this.fs = fs; this.room = new Reverb(fs, size); this.dl = new Float32Array(128); this.dr = new Float32Array(128); this.blips = new Blips(fs); this.pops = new Pops(fs); }
  run(L, R, n, d) {
    const { dl, dr } = this;
    dl.fill(0); dr.fill(0);
    this.play(dl, dr, n, d);
    this.blips.run(dl, dr, n); this.pops.run(dl, dr, n);
    for (let i = 0; i < n; i++) { L[i] += dl[i]; R[i] += dr[i]; }
    this.room.run(dl, dr, L, R, n, mix(0.4, 5, d.echo ?? 0.5), 0.4, (d.echo ?? 0.5) * 0.9);
  }
}

class Drips extends Echoed {
  constructor(fs) { super(fs, 2); this.spots = Array.from({ length: 6 }, () => ({ timer: new Timer(fs, between(0, 3)), freq: between(0.7, 1.5), pan: spread(), gap: between(0.7, 2) })); }
  play(L, R, n, d) {
    for (const s of this.spots) s.timer.tick(n, () => s.gap * mix(12, 0.9, d.often) * between(0.8, 1.25), (at) => {
      const freq = s.freq * expo(420, 1700, d.pitch) * between(0.95, 1.05);
      const loud = between(0.15, 0.4);
      this.blips.add(freq * 1.8, loud * 0.3, 0.012, { at, pan: s.pan });
      this.blips.add(freq, loud, between(0.1, 0.22), { at: at + 0.018 * this.fs, pan: s.pan, rise: between(0.25, 0.6), attack: 0.002 });
      if (rand() < 0.4) this.blips.add(freq * between(1.2, 1.6), loud * 0.3, 0.05, { at: at + between(0.07, 0.16) * this.fs, pan: s.pan, rise: 0.5 });
    });
  }
}

class Underwater {
  constructor(fs) {
    this.fs = fs; this.bands = new Bands(fs, [{ from: "brown", freq: 190, loud: 0.5, gusts: 0.4, sweep: 0.6, pace: [2, 6] }, { from: "pink", tone: "band", freq: 260, q: 2.5, loud: 0.3, gusts: 0.8, sweep: 0.7, pace: [1.5, 5] }, { from: "pink", tone: "band", freq: 480, q: 3, loud: 0.1, gusts: 0.9, sweep: 0.5, pace: [1, 4] }]);
    this.blips = new Blips(fs); this.timer = new Timer(fs, 1);
  }
  run(L, R, n, d) {
    this.bands.run(L, R, n, 1, expo(1.8, 0.55, d.depth), d.current * 1.4);
    if (d.bubbles > 0.01) this.timer.tick(n, () => mix(14, 1.2, d.bubbles) * between(0.4, 1.6), () => {
      const pan = spread(), base = expo(620, 220, d.depth) * between(0.7, 1.4), count = 3 + Math.floor(rand() * 16);
      let at = 0;
      for (let i = 0; i < count; i++) { at += between(0.02, 0.14) * this.fs; this.blips.add(base * between(0.7, 1.6), between(0.03, 0.13), between(0.05, 0.14), { at, pan: hold(pan + noise() * 0.2, -1, 1), rise: between(0.2, 0.7), attack: 0.006 }); }
    });
    this.blips.run(L, R, n);
  }
}

// ─── WIND ───

const AIRS = {
  breeze: { bands: [[420, 0.5, 0.35], [260, 0.9, 0.35], [900, 0.6, 0.06]], rustle: 0, pace: [2, 6] },
  wind: { bands: [[170, 0.5, 0.45], [330, 1.4, 0.4], [620, 2.2, 0.16]], rustle: 0, pace: [1.5, 6] },
  howl: { bands: [[150, 0.5, 0.35], [380, 2.5, 0.4], [700, 4, 0.25]], rustle: 0, pace: [1.2, 5] },
  blizzard: { bands: [[200, 0.5, 0.45], [600, 0.8, 0.4], [1500, 0.7, 0.22]], rustle: 0.05, pace: [0.7, 3.5] },
  trees: { bands: [[220, 0.5, 0.2], [700, 0.7, 0.12]], rustle: 0.5, leaf: 2100, pace: [1.5, 5] },
  grass: { bands: [[260, 0.5, 0.18], [500, 0.8, 0.08]], rustle: 0.4, leaf: 3000, pace: [1, 4] },
  planet: { bands: [[160, 0.5, 0.35], [300, 1.6, 0.35], [520, 4, 0.2]], rustle: 0, pace: [2, 8] },
};

class Wind {
  constructor(fs, id) {
    const s = (this.s = AIRS[id]);
    this.main = new Drift(fs, ...s.pace); this.slow = new Drift(fs, 9, 25);
    this.bands = new Bands(fs, s.bands.map(([freq, q, loud], i) => ({ from: i === 0 ? "brown" : "pink", tone: i === 0 ? "low" : "band", freq, q, loud, gusts: 0.25, sweep: 0.2, pace: [0.8, 3] })));
    const ratios = id === "planet" ? pick([[1, 1.5, 2.25], [1, 1.4142, 2], [1, 1.19, 1.68]]) : [1, 1.33, 1.93];
    this.whistles = new Bands(fs, ratios.map((r, i) => ({ from: "pink", tone: "band", freq: 430 * r, q: id === "planet" ? 38 : 20, loud: 1.4 / (1 + i * 0.6), gusts: 0.9, sweep: id === "planet" ? 0.06 : 0.3, pace: [1.5, 6] })));
    this.leaves = s.rustle ? new Bands(fs, [{ from: "pink", tone: "band", freq: s.leaf ?? 2400, q: 0.5, loud: s.rustle, gusts: 0.5, pace: [0.15, 0.8] }, { from: "pink", tone: "band", freq: (s.leaf ?? 2400) * 0.5, q: 0.7, loud: s.rustle * 0.6, gusts: 0.5, pace: [0.2, 1.2] }]) : null;
    this.flutter = s.rustle > 0.1 ? new Sprinkle(fs, (s.leaf ?? 2400) * 0.9, 1) : null;
  }
  run(L, R, n, d) {
    const g = this.main.move(n) * 0.7 + this.slow.move(n) * 0.45;
    const push = hold(d.strength * (1 + g * d.gusts * 1.1), 0.02, 1.4);
    const pitch = expo(0.62, 1.55, push) * (d.pitch === undefined ? 1 : expo(0.6, 1.7, d.pitch));
    this.bands.run(L, R, n, 0.15 + push ** 0.8 * 1.1, pitch, d.gusts);
    if (d.whistle > 0.01) this.whistles.run(L, R, n, d.whistle * push ** 1.6 * 2, (d.pitch === undefined ? expo(0.75, 1.3, push) : expo(0.5, 1.8, d.pitch)), d.gusts);
    if (this.leaves) {
      const shake = push ** 1.6 * 1.5;
      this.leaves.run(L, R, n, shake, expo(0.8, 1.15, push), 1);
      this.flutter?.run(L, R, n, 60 + shake * 900, 1.2 * Math.min(1, shake + 0.1));
    }
  }
}

// ─── FIRE ───

const FIRES = {
  fireplace: { top: 3300, crackle: 1, roar: 1, hiss: 0.6, thump: 1 },
  campfire: { top: 4200, crackle: 1.5, roar: 0.8, hiss: 1, thump: 0.8 },
  stove: { top: 1500, crackle: 1, roar: 1.6, hiss: 0.2, thump: 1.4 },
  embers: { top: 3000, crackle: 0.8, roar: 0.5, hiss: 0.6, thump: 0.3 },
};

class Fire {
  constructor(fs, id) {
    this.fs = fs; this.s = FIRES[id];
    this.roar = new Bands(fs, [{ from: "brown", freq: 130, q: 0.8, loud: 0.5, gusts: 0.6, sweep: 0.5, pace: [0.08, 0.4] }, { from: "pink", tone: "band", freq: 330, q: 0.8, loud: 0.2, gusts: 0.7, sweep: 0.5, pace: [0.1, 0.6] }, { from: "pink", tone: "band", freq: 750, q: 0.7, loud: 0.05, gusts: 0.8, pace: [0.15, 0.9] }]);
    this.hiss = new Bands(fs, [{ from: "pink", tone: "band", freq: 2600, q: 0.6, loud: 0.05 }]);
    this.steam = new Drift(fs, 0.5, 3); this.busy = new Drift(fs, 0.4, 3.5); this.flare = new Drift(fs, 5, 16);
    this.pops = new Pops(fs); this.blips = new Blips(fs); this.tiny = new Timer(fs, 0); this.big = new Timer(fs, 1.5);
  }
  run(L, R, n, d) {
    const { s, fs } = this;
    const flare = 1 + this.flare.move(n) * 0.35;
    this.roar.run(L, R, n, d.roar * s.roar * flare * 0.7, flare);
    this.hiss.run(L, R, n, s.hiss * Math.max(0, this.steam.move(n)) ** 3 * 1.6 * (0.3 + d.crackle));
    const busy = (0.5 + 0.5 * this.busy.move(n)) ** 2.4;
    const rate = expo(4, 90, d.crackle) * s.crackle * (0.08 + busy * 1.7);
    if (d.crackle > 0.01) this.tiny.tick(n, () => wait(rate), (at) => {
      const size = rand() ** 4;
      this.pops.add(expo(s.top, 900, size * 0.7 + rand() * 0.3), 0.3 + size * 1.7, mix(0.004, 0.05, rand() ** 2), { at, pan: spread() * 0.7, q: between(0.8, 2.5) });
    });
    if (d.snaps > 0.01) this.big.tick(n, () => wait(expo(0.05, 1.1, d.snaps)), (at) => {
      const pan = spread() * 0.6, loud = between(0.4, 1.2), count = 1 + Math.floor(rand() ** 2 * 7);
      this.blips.add(between(90, 190), loud * 0.22 * s.thump, 0.25, { at, pan, rise: -0.4, attack: 0.001 });
      for (let i = 0; i < count; i++) this.pops.add(between(0.25, 0.85) * s.top, loud * (i ? between(0.4, 1.1) : 1.5), between(0.02, 0.12), { at: at + (i ? rand() ** 2 * 0.22 * fs : 0), pan, q: 0.9 });
    });
    this.pops.run(L, R, n); this.blips.run(L, R, n);
  }
}

// ─── MACHINES ───

const harmonics = (base, list, extra = {}) => list.map((loud, i) => ({ freq: base * (i + 1), loud, ...extra }));

const MACHINES = {
  fan: { bands: [{ from: "pink", freq: 750, q: 0.5, loud: 0.5 }, { from: "pink", tone: "band", freq: 260, q: 1.2, loud: 0.3, gusts: 0.15 }, { from: "pink", tone: "band", freq: 1700, q: 0.6, loud: 0.12 }], hum: harmonics(58, [0.05, 0.07, 0.03, 0.02]), turn: 7.5, turnDepth: 0.3 },
  aircon: { bands: [{ from: "pink", freq: 520, q: 0.5, loud: 0.5 }, { from: "pink", tone: "band", freq: 1100, q: 0.6, loud: 0.14 }], hum: harmonics(50, [0.05, 0.09, 0.02, 0.03]), turn: 12, turnDepth: 0.25 },
  heater: { bands: [{ from: "pink", freq: 1100, q: 0.5, loud: 0.45 }, { from: "pink", tone: "band", freq: 420, q: 0.9, loud: 0.3 }], hum: harmonics(100, [0.05, 0.02, 0.015]), turn: 9, turnDepth: 0.2 },
  hairdryer: { bands: [{ from: "pink", tone: "band", freq: 1500, q: 0.5, loud: 0.55 }, { from: "pink", tone: "band", freq: 550, q: 1, loud: 0.35 }], hum: harmonics(210, [0.04, 0.05, 0.02, 0.012], { beat: 0.8 }), turn: 0.35, turnDepth: 0.35 },
  vacuum: { bands: [{ from: "pink", tone: "band", freq: 1000, q: 0.6, loud: 0.5 }, { from: "pink", freq: 420, loud: 0.4 }], hum: harmonics(165, [0.07, 0.06, 0.04, 0.02, 0.012], { beat: 0.6 }), turn: 0.28, turnDepth: 0.35 },
  fridge: { bands: [{ from: "brown", freq: 300, loud: 0.12 }], hum: harmonics(50, [0.07, 0.12, 0.03, 0.05, 0.012, 0.015], { beat: 0.08 }), turn: 25, turnDepth: 0.3 },
  servers: { bands: [{ from: "pink", freq: 1600, q: 0.5, loud: 0.45 }, { from: "pink", tone: "band", freq: 480, q: 3, loud: 0.25 }], hum: [{ freq: 118, loud: 0.05 }, { freq: 236, loud: 0.03, beat: 0.5 }, { freq: 251, loud: 0.022, beat: 0.7 }, { freq: 480, loud: 0.01, beat: 0.9 }], turn: 0.9, turnDepth: 0.15 },
  plane: { bands: [{ from: "brown", freq: 260, loud: 0.5, gusts: 0.12 }, { from: "pink", freq: 850, q: 0.5, loud: 0.42, gusts: 0.06 }, { from: "pink", tone: "band", freq: 1900, q: 0.5, loud: 0.12, air: true }], hum: [{ freq: 88, loud: 0.07, beat: 0.4 }, { freq: 91, loud: 0.05, beat: 0.3 }, { freq: 176, loud: 0.03, beat: 0.6 }, { freq: 264, loud: 0.012 }] },
  starship: { bands: [{ from: "brown", freq: 150, loud: 0.5, gusts: 0.15 }, { from: "pink", tone: "band", freq: 330, q: 1.5, loud: 0.16, gusts: 0.2 }, { from: "pink", freq: 1100, q: 0.5, loud: 0.12, air: true }], hum: [{ freq: 46, loud: 0.14, beat: 0.12 }, { freq: 69, loud: 0.1, beat: 0.18 }, { freq: 92.3, loud: 0.08, beat: 0.1 }, { freq: 138.4, loud: 0.045, beat: 0.25, sway: 0.6 }, { freq: 207, loud: 0.016, beat: 0.3, sway: 0.8 }] },
  engine_room: { bands: [{ from: "brown", freq: 190, loud: 0.6, gusts: 0.15 }, { from: "pink", tone: "band", freq: 420, q: 2, loud: 0.2, gusts: 0.2 }], hum: harmonics(41, [0.12, 0.12, 0.07, 0.06, 0.03, 0.03, 0.015], { beat: 0.2 }), turn: 1.15, turnDepth: 0.7 },
  warp: { bands: [{ from: "brown", freq: 170, loud: 0.4 }, { from: "pink", freq: 900, loud: 0.1, air: true }], hum: [{ freq: 52, loud: 0.15, beat: 0.1 }, { freq: 78, loud: 0.09 }, { freq: 104, loud: 0.09, beat: 0.25 }, { freq: 156, loud: 0.05, sway: 0.7 }, { freq: 234, loud: 0.02, sway: 0.9 }], pulse: true },
  life_support: { bands: [{ from: "pink", freq: 480, q: 0.6, loud: 0.45 }, { from: "pink", tone: "band", freq: 1300, q: 0.6, loud: 0.1 }], hum: [{ freq: 60, loud: 0.09 }, { freq: 120, loud: 0.07, beat: 0.2 }, { freq: 181, loud: 0.02 }], breathe: true, bleeps: true },
  station: { bands: [{ from: "brown", freq: 130, loud: 0.45, gusts: 0.3 }, { from: "pink", tone: "band", freq: 210, q: 5, loud: 0.3, gusts: 0.5, sweep: 0.12 }, { from: "pink", freq: 700, loud: 0.12, air: true }], hum: [{ freq: 37, loud: 0.12 }, { freq: 55.5, loud: 0.1, beat: 0.08 }, { freq: 83, loud: 0.05, sway: 0.8 }, { freq: 118, loud: 0.03, sway: 0.9 }], creak: "metal" },
  void: { bands: [{ from: "brown", freq: 100, loud: 0.4, gusts: 0.5 }, { from: "pink", tone: "band", freq: 420, q: 9, loud: 0.35, gusts: 0.9, sweep: 0.5, pace: [5, 14], air: true }, { from: "pink", tone: "band", freq: 760, q: 14, loud: 0.25, gusts: 0.95, sweep: 0.4, pace: [6, 16], air: true }], hum: [{ freq: 55, loud: 0.12, sway: 0.7, pace: [8, 20] }, { freq: 82.5, loud: 0.08, sway: 0.9, pace: [8, 20] }, { freq: 110.4, loud: 0.05, sway: 0.95, pace: [8, 20] }, { freq: 165, loud: 0.028, sway: 0.95, pace: [8, 20] }, { freq: 247.5, loud: 0.012, sway: 1, pace: [8, 20] }] },
  ship: { bands: [{ from: "brown", freq: 140, loud: 0.55, gusts: 0.15 }, { from: "pink", tone: "band", freq: 300, q: 1.5, loud: 0.12 }, { from: "pink", freq: 600, loud: 0.3, gusts: 0.8, sweep: 0.6, pace: [2, 5], water: true }], hum: harmonics(33, [0.1, 0.12, 0.05, 0.05, 0.02], { beat: 0.1 }), turn: 2.2, turnDepth: 0.25, creak: "wood" },
  sailboat: { bands: [{ from: "pink", freq: 420, loud: 0.3, gusts: 0.5, sweep: 0.5, wind: true }, { from: "pink", freq: 800, loud: 0.35, gusts: 0.8, sweep: 0.7, pace: [1, 3.5], water: true }, { from: "pink", tone: "band", freq: 1700, q: 0.7, loud: 0.12, gusts: 0.9, pace: [1, 3], water: true }], hum: [], creak: "wood", lap: true },
  submarine: { bands: [{ from: "brown", freq: 120, loud: 0.55, gusts: 0.2 }, { from: "pink", tone: "band", freq: 240, q: 3, loud: 0.16, gusts: 0.3 }], hum: harmonics(48, [0.13, 0.08, 0.05, 0.02], { beat: 0.1 }), turn: 1.6, turnDepth: 0.2, creak: "metal", ping: true },
  dryer: { bands: [{ from: "pink", freq: 480, loud: 0.45 }, { from: "brown", freq: 160, loud: 0.35 }], hum: harmonics(50, [0.06, 0.08, 0.03, 0.02]), turn: 0.85, turnDepth: 0.35, tumble: "clothes" },
  washer: { bands: [{ from: "brown", freq: 200, loud: 0.3 }, { from: "pink", tone: "band", freq: 600, q: 0.7, loud: 0.45, slosh: true }], hum: harmonics(50, [0.05, 0.07, 0.03, 0.02]), turn: 0.75, turnDepth: 0.2, tumble: "water" },
  dishwasher: { bands: [{ from: "brown", freq: 260, loud: 0.3 }, { from: "pink", tone: "band", freq: 850, q: 0.6, loud: 0.5, slosh: true }], hum: harmonics(50, [0.05, 0.08, 0.02, 0.03]), turn: 0.6, turnDepth: 0.15, tumble: "spray" },
};

class Creaker {
  constructor(fs, kind) { this.fs = fs; this.metal = kind === "metal"; this.left = 0; this.timer = new Timer(fs, 3); this.filters = [0, 1, 2].map(() => new Svf(fs, 300, 14)); this.pulse = 0; }
  run(L, R, n, loud) {
    if (loud < 0.01) return;
    this.timer.tick(n, () => mix(22, 4, loud) * between(0.4, 1.7), () => {
      this.secs = this.metal ? between(1.2, 3.5) : between(0.35, 1.5); this.left = this.secs; this.pan = spread();
      this.pace = this.metal ? between(50, 90) : between(22, 60); this.curve = between(-0.5, 0.8);
      const base = this.metal ? between(130, 280) : between(260, 520);
      this.filters.forEach((f, i) => f.set(base * [1, 1.72, 2.63][i] * between(0.95, 1.05), this.metal ? 22 : 9)); this.strength = between(0.3, 1);
    });
    if (this.left <= 0) return;
    const [a, b, c] = this.filters;
    for (let i = 0; i < n; i++) {
      const t = 1 - this.left / this.secs;
      const env = t < 1 ? Math.sin(Math.PI * hold(t, 0, 1)) : 0;
      this.pulse += (this.pace * (1 + this.curve * t) * (1 + noise() * 0.4)) / this.fs;
      let hit = 0;
      if (this.pulse >= 1) { this.pulse -= 1; hit = env * this.strength * between(0.5, 1) * loud * (this.metal ? 7 : 5); }
      const x = a.run(hit).band + b.run(hit).band * 0.6 + c.run(hit).band * 0.3;
      L[i] += x * (1 - this.pan * 0.6); R[i] += x * (1 + this.pan * 0.6);
      this.left -= 1 / this.fs;
    }
  }
}

class Machine {
  constructor(fs, id) {
    const s = (this.s = MACHINES[id]);
    this.fs = fs; this.dl = new Float32Array(128); this.dr = new Float32Array(128);
    this.bands = new Bands(fs, s.bands); this.each = s.bands.map(() => 1);
    this.hum = new Hum(fs, s.hum); this.turn = 0; this.cycle = 0; this.gain = 1;
    this.creaker = s.creak ? new Creaker(fs, s.creak) : null;
    this.blips = new Blips(fs); this.pops = new Pops(fs); this.timer = new Timer(fs, 0.5); this.other = new Timer(fs, 3); this.lapping = new Drift(fs, 0.6, 2.4);
    this.room = s.ping || s.creak === "metal" ? new Reverb(fs, 2) : null;
    this.wl = new Float32Array(128); this.wr = new Float32Array(128);
  }
  run(L, R, n, d) {
    const { s, fs, dl, dr } = this;
    const speed = expo(0.7, 1.45, d.speed);
    dl.fill(0); dr.fill(0);
    const lap = 0.5 + 0.5 * this.lapping.move(n);
    this.cycle = (this.cycle + (n * expo(0.14, 0.4, d.speed)) / fs) % 1;
    this.turn = (this.turn + (n * (s.turn ?? 0) * speed) / fs) % 1;
    const spin = sine(this.turn);
    const breath = s.breathe ? 0.35 + 0.65 * Math.sin(Math.PI * this.cycle) ** 2 : 1;
    s.bands.forEach((b, i) => { this.each[i] = b.air ? (d.air ?? 0.4) * 2.2 : b.water ? (d.water ?? 0.5) * 2 : b.wind ? 0.3 + d.speed * 1.4 : b.slosh ? d.tumble * (s.tumble === "spray" ? 1.1 + 0.55 * spin : 0.35 + 1.3 * Math.max(0, spin) ** 1.5) * 1.5 : breath; });
    this.bands.run(dl, dr, n, 1, s.wind ? 1 : speed, 1, this.each);
    this.hum.run(dl, dr, n, (d.hum ?? 0) * 2, speed);
    let goal = 1;
    if (s.turn) goal = 1 + spin * s.turnDepth * hold((d.wobble ?? d.throb ?? 0.4) * 1.6, 0, 1.3);
    if (s.pulse) { this.turn = (this.turn + (n * expo(0.25, 1.1, d.speed)) / fs) % 1; goal = 0.55 + 0.75 * (Math.exp(-this.turn * 4) * smooth(hold(this.turn * 8, 0, 1)) + 0.5 * smooth(hold((this.turn - 0.8) * 5, 0, 1))); }
    const inc = (goal - this.gain) / n;
    for (let i = 0; i < n; i++) { this.gain += inc; L[i] += dl[i] * this.gain; R[i] += dr[i] * this.gain; }
    this.gain = goal;
    this.extras(L, R, n, d, speed, lap);
  }
  extras(L, R, n, d, speed, lap) {
    const { s, fs, wl, wr } = this;
    wl.fill(0); wr.fill(0);
    if (s.tumble === "clothes") this.timer.tick(n, () => between(0.45, 0.75) / speed, (at) => { if (rand() < 0.85) { this.blips.add(between(60, 95), d.tumble * between(0.15, 0.5), 0.5, { at, pan: spread() * 0.4, rise: -0.3, attack: 0.008 }); this.pops.add(between(250, 600), d.tumble * between(0.3, 1), 0.32, { at, pan: spread() * 0.4, q: 0.7, attack: 0.01 }); if (rand() < 0.06) this.pops.add(2300, d.tumble * 0.25, 0.02, { at: at + 900, q: 6 }); } });
    if (s.tumble === "water" || s.tumble === "spray") this.timer.tick(n, () => wait((s.tumble === "spray" ? 60 : 45) * (0.1 + d.tumble)), (at) => this.blips.add(between(260, 1100), between(0.01, 0.06) * d.tumble * 1.5, between(0.02, 0.06), { at, pan: spread(), rise: between(0, 0.5), attack: 0.002 }));
    if (s.lap || s.bands.some((b) => b.water)) if (d.water > 0.01) this.other.tick(n, () => wait(1 + 60 * lap ** 4 * d.water), (at) => this.blips.add(between(240, 800), between(0.01, 0.07) * d.water, between(0.03, 0.09), { at, pan: spread(), rise: between(0.1, 0.5), attack: 0.004 }));
    if (s.bleeps && d.bleeps > 0.01) this.other.tick(n, () => mix(24, 4, d.bleeps) * between(0.5, 1.5), () => { const base = pick([523, 587, 659, 784]), count = pick([1, 2, 2, 3]), pan = spread(); for (let i = 0; i < count; i++) this.blips.add(base * pick([1, 1, 1.5]), 0.035 * (0.4 + d.bleeps), 0.16, { at: i * 0.17 * fs, pan, attack: 0.008 }); });
    if (s.ping && d.ping > 0.01) this.other.tick(n, () => mix(26, 6, d.ping) * between(0.9, 1.1), () => { this.blips.add(740, 0.12 * (0.3 + d.ping), 1.8, { attack: 0.01 }); this.blips.add(743, 0.05 * (0.3 + d.ping), 2.4, { at: 0.9 * fs, pan: 0.4, attack: 0.05 }); });
    this.creaker?.run(wl, wr, n, d.creak);
    this.blips.run(wl, wr, n); this.pops.run(wl, wr, n);
    for (let i = 0; i < n; i++) { L[i] += wl[i]; R[i] += wr[i]; }
    this.room?.run(wl, wr, L, R, n, 3.5, 0.25, 0.7);
  }
}

// ─── ROADS AND RAILS ───

class Car {
  constructor(fs) {
    this.bands = new Bands(fs, [{ from: "brown", freq: 150, loud: 0.7, gusts: 0.2, sweep: 0.15 }, { from: "pink", freq: 420, q: 0.6, loud: 0.3, gusts: 0.2, sweep: 0.25, pace: [2, 8] }, { from: "pink", tone: "band", freq: 1000, q: 0.6, loud: 0.07, gusts: 0.4 }]);
    this.hum = new Hum(fs, [{ freq: 44, loud: 0.12 }, { freq: 88, loud: 0.1, beat: 0.3 }, { freq: 132, loud: 0.035 }, { freq: 176, loud: 0.02 }]);
    this.gear = new Drift(fs, 6, 20); this.blips = new Blips(fs); this.pops = new Pops(fs); this.timer = new Timer(fs, 2); this.fs = fs;
  }
  run(L, R, n, d) {
    const pace = 1 + this.gear.move(n) * 0.06;
    this.bands.run(L, R, n, 0.35 + d.speed * 0.9, expo(0.65, 1.4, d.speed) * pace, 1, [1, 1, d.speed * 2]);
    this.hum.run(L, R, n, d.engine * 1.7, expo(0.7, 1.35, d.speed) * pace);
    if (d.bumps > 0.01) this.timer.tick(n, () => mix(9, 0.9, d.bumps) * between(0.3, 1.8), (at) => {
      const loud = d.bumps * between(0.15, 0.55), gap = mix(0.24, 0.09, d.speed) * this.fs;
      for (const late of [0, gap]) { this.blips.add(between(55, 75), loud, 0.45, { at: at + late, rise: -0.3, attack: 0.004 }); this.pops.add(230, loud * 2, 0.3, { at: at + late, q: 0.8, attack: 0.003 }); }
    });
    this.blips.run(L, R, n); this.pops.run(L, R, n);
  }
}

class Traffic {
  constructor(fs, id) {
    this.fs = fs; this.fast = id === "highway" ? 1.5 : 1;
    this.bed = new Bands(fs, [{ from: "brown", freq: 210, loud: 0.3, gusts: 0.3 }, { from: "pink", tone: "band", freq: 600, q: 0.5, loud: 0.08, gusts: 0.4 }]);
    this.cars = []; this.timer = new Timer(fs, 0.3);
  }
  run(L, R, n, d) {
    const { fs } = this;
    this.bed.run(L, R, n, 0.3 + d.busy * 1.3);
    this.timer.tick(n, () => wait(expo(0.05, 0.75, d.busy)), () => {
      if (this.cars.length >= 7) return;
      const truck = rand() < d.trucks * 0.5;
      this.cars.push({ truck, t: 0, secs: (truck ? between(9, 14) : between(5, 10)) / this.fast, side: rand() < 0.5 ? 1 : -1, near: between(0.25, 1), rev: truck ? between(38, 52) : between(60, 105), turn: 0, a: source("pink"), b: source("brown"), f: new Svf(fs, 400, 0.6), g: new Svf(fs, 1500, 0.5), now: 0 });
    });
    for (let k = this.cars.length - 1; k >= 0; k--) {
      const c = this.cars[k];
      const x = (c.t / c.secs) * 2 - 1;
      const gap = Math.sqrt(x * x * 14 + 0.12);
      const edge = smooth(hold((1 - Math.abs(x)) * 2.2, 0, 1));
      const goal = (0.3 / (gap + 0.35)) * edge * c.near;
      const shift = 1 - 0.05 * Math.tanh(x * 4);
      const pan = Math.tanh(x * 2.2) * c.side * 0.75;
      c.f.set(expo(260, 1100, hold(goal * 2.4, 0, 1)) * shift); c.g.set(expo(900, 2300, hold(goal * 2, 0, 1)));
      const inc = (goal - c.now) / n, spin = (c.rev * shift) / fs, gl = 1 - pan * 0.8, gr = 1 + pan * 0.8, growl = c.truck ? 0.4 : 0.13, tyre = 0.1 + d.wet * 1.1;
      for (let i = 0; i < n; i++) {
        c.now += inc; c.turn += spin;
        const p = c.a.next();
        const v = (c.f.run(p * 0.9 + c.b.next() * (c.truck ? 1 : 0.4)).low + c.g.run(p).band * tyre + (sine(c.turn) + sine(c.turn * 2) * 0.6 + sine(c.turn * 3) * 0.3) * growl) * c.now;
        L[i] += v * gl; R[i] += v * gr;
      }
      c.t += n / fs;
      if (c.t >= c.secs) this.cars.splice(k, 1);
    }
  }
}

class Train {
  constructor(fs) {
    this.fs = fs; this.timer = new Timer(fs, 0.5); this.blips = new Blips(fs); this.pops = new Pops(fs); this.lean = new Drift(fs, 1, 3);
    this.bands = new Bands(fs, [{ from: "brown", freq: 170, loud: 0.65, gusts: 0.25, pace: [0.5, 2.5] }, { from: "pink", freq: 480, loud: 0.25, gusts: 0.25, pace: [1, 5] }, { from: "pink", tone: "band", freq: 1300, q: 0.8, loud: 0.05, gusts: 0.6 }]);
    this.hum = new Hum(fs, harmonics(47, [0.06, 0.05, 0.02]));
  }
  run(L, R, n, d) {
    this.bands.run(L, R, n, 0.18 + d.sway * 0.85, expo(0.75, 1.35, d.speed), 1);
    this.hum.run(L, R, n, d.sway, expo(0.7, 1.4, d.speed));
    const gap = expo(1.9, 0.75, d.speed);
    this.timer.tick(n, () => gap * between(0.985, 1.015), (at) => {
      if (d.clack < 0.01) return;
      const axle = gap * 0.13, pan = this.lean.move(n) * 0.4;
      for (const [late, loud] of [[0, 1], [axle, 0.8], [gap * 0.42, 0.55], [gap * 0.42 + axle, 0.45]]) {
        const hit = d.clack * loud * between(0.75, 1.1), when = at + late * this.fs;
        this.blips.add(between(82, 92), hit * 0.85, 0.42, { at: when, pan, rise: -0.25, attack: 0.002 });
        this.pops.add(420, hit * 2.6, 0.26, { at: when, pan, q: 1.2, attack: 0.001 });
        this.pops.add(1250, hit * 0.9, 0.12, { at: when, pan, q: 2 });
      }
    });
    this.blips.run(L, R, n); this.pops.run(L, R, n);
  }
}

// ─── HOME ───

class Clock extends Echoed {
  constructor(fs) { super(fs, 0.7); this.timer = new Timer(fs, 0.2); this.tock = false; }
  play(L, R, n, d) {
    this.timer.tick(n, () => expo(1.6, 0.42, d.speed), (at) => {
      this.tock = !this.tock;
      const freq = expo(900, 2600, d.pitch) * (this.tock ? 0.82 : 1);
      this.pops.add(freq, 0.7, 0.012, { at, q: 4 }); this.pops.add(freq * 0.45, 0.5, 0.07, { at, q: 5 }); this.blips.add(freq * 0.21, 0.07, 0.05, { at });
      this.pops.add(freq * 1.1, 0.2, 0.008, { at: at + 0.022 * this.fs, q: 4 });
    });
  }
}

class Cat {
  constructor(fs) { this.fs = fs; this.t = 0; this.turn = 0; this.a = source("pink"); this.f = new Svf(fs, 160, 1.4); this.g = new Svf(fs, 420, 1); this.h = new Svf(fs, 1200, 0.7); this.vary = new Drift(fs, 2, 6); this.pulse = 0; }
  run(L, R, n, d) {
    const secs = expo(4.2, 1.9, d.speed) * (1 + this.vary.move(n) * 0.12);
    for (let i = 0; i < n; i++) {
      this.t += 1 / (this.fs * secs); if (this.t >= 1) this.t -= 1;
      const inward = this.t < 0.46;
      const part = inward ? this.t / 0.46 : (this.t - 0.46) / 0.54;
      const env = Math.min(1, Math.sin(Math.PI * part) * 1.8) * (inward ? 0.8 : 1);
      this.turn += ((inward ? 26.5 : 23) * (0.9 + d.speed * 0.25)) / this.fs;
      if (this.turn >= 1) { this.turn -= 1; this.pulse = between(0.75, 1.1); }
      this.pulse *= 0.9955;
      const w = this.a.next();
      const x = w * this.pulse * env;
      const y = this.f.run(x).low * mix(0.8, 2.6, d.rumble) + this.g.run(x).band * (inward ? 0.9 : 0.6) + this.h.run(w).band * env * d.breath * (inward ? 0.16 : 0.1);
      L[i] += y; R[i] += y;
    }
  }
}

class Heart {
  constructor(fs, id) { this.fs = fs; this.womb = id === "womb"; this.timer = new Timer(fs, 0.3); this.blips = new Blips(fs); this.pops = new Pops(fs); this.flow = new Bands(fs, [{ from: "brown", freq: 240, loud: 0.7, gusts: 0.2 }, { from: "pink", tone: "band", freq: 380, q: 0.8, loud: 0.22, gusts: 0.3 }]); this.beat = 1; }
  run(L, R, n, d) {
    const gap = 60 / mix(46, 92, d.speed);
    this.timer.tick(n, () => gap * between(0.97, 1.03), (at) => {
      this.beat = 0;
      const base = expo(74, 42, d.deep);
      for (const [late, loud, up] of [[0, 0.7, 1], [gap * 0.31, 0.5, 1.25]]) {
        this.blips.add(base * up, loud, 0.5, { at: at + late * this.fs, rise: -0.35, attack: 0.012 });
        this.blips.add(base * up * 2.1, loud * 0.25, 0.3, { at: at + late * this.fs, rise: -0.3, attack: 0.008 });
        this.pops.add(130, loud * 0.5, 0.3, { at: at + late * this.fs, q: 0.8, attack: 0.01 });
      }
    });
    this.beat += n / (this.fs * gap);
    if (this.womb) this.flow.run(L, R, n, d.flow * (0.75 + 0.75 * Math.exp(-(((this.beat - 0.3) / 0.2) ** 2))), expo(1.4, 0.6, d.deep));
    this.blips.run(L, R, n); this.pops.run(L, R, n);
  }
}

const VOWELS = [[700, 1150], [480, 1700], [320, 2000], [540, 950], [360, 800], [600, 1400]];

class Cafe extends Echoed {
  constructor(fs) {
    super(fs, 1.1); this.timer = new Timer(fs, 1);
    this.people = Array.from({ length: 11 }, () => ({ pitch: rand() < 0.5 ? between(95, 135) : between(170, 225), pan: spread(), turn: 0, a: new Svf(fs, 500, 5), b: new Svf(fs, 1300, 7), left: 0, secs: 0.2, talk: rand() < 0.6, until: between(0.5, 4), loud: between(0.5, 1), tune: 1, hush: false, near: rand() }));
    this.bed = new Bands(fs, [{ from: "pink", tone: "band", freq: 420, q: 0.5, loud: 0.07, gusts: 0.3 }]); this.soft = [new Svf(fs, 1200, 0.5), new Svf(fs, 1200, 0.5)]; this.vl = new Float32Array(128); this.vr = new Float32Array(128);
  }
  play(L, R, n, d) {
    const { fs, vl, vr } = this;
    vl.fill(0); vr.fill(0);
    this.bed.run(vl, vr, n, 0.4 + d.crowd);
    const many = 1 + d.crowd * 10;
    this.people.forEach((p, index) => {
      if (index >= many) return;
      p.until -= n / fs;
      if (p.until <= 0) { p.talk = !p.talk; p.until = p.talk ? between(1, 5) : between(0.6, 5); }
      p.left -= n / fs;
      if (p.left <= 0) { p.secs = between(0.11, 0.3); p.left = p.secs; const [f1, f2] = pick(VOWELS); p.a.set(f1 * between(0.9, 1.1)); p.b.set(f2 * between(0.9, 1.1)); p.tune = between(0.88, 1.14); p.hush = !p.talk || rand() < 0.12; p.force = between(0.5, 1); }
      if (p.hush) return;
      const gl = (1 - p.pan * 0.7) * p.loud * 0.12, gr = (1 + p.pan * 0.7) * p.loud * 0.12;
      for (let i = 0; i < n; i++) {
        const t = hold(1 - (p.left - (i - n) / fs) / p.secs, 0, 1);
        p.turn += (p.pitch * p.tune * (1.04 - 0.1 * t)) / fs; if (p.turn >= 1) p.turn -= 1;
        const x = (0.5 - p.turn + noise() * 0.08) * Math.sin(Math.PI * t) * p.force;
        const y = p.a.run(x).band * 1.6 + p.b.run(x).band;
        vl[i] += y * gl; vr[i] += y * gr;
      }
    });
    const cut = expo(480, 3000, d.close);
    this.soft.forEach((f) => f.set(cut));
    for (let i = 0; i < n; i++) { L[i] += this.soft[0].run(vl[i]).low; R[i] += this.soft[1].run(vr[i]).low; }
    if (d.cups > 0.01) this.timer.tick(n, () => wait(expo(0.08, 1.1, d.cups)), () => {
      const freq = between(1500, 2900), pan = spread(), count = pick([1, 1, 2, 3]);
      for (let i = 0; i < count; i++) for (const [ratio, loud] of [[1, 1], [2.32, 0.35], [0.41, 0.3]]) this.blips.add(freq * ratio * between(0.99, 1.01), 0.03 * loud * between(0.3, 1), 0.5, { at: i * between(0.07, 0.15) * fs, pan });
    });
  }
}

class Keyboard {
  constructor(fs) { this.fs = fs; this.pops = new Pops(fs); this.blips = new Blips(fs); this.timer = new Timer(fs, 0.3); this.keys = 12; }
  run(L, R, n, d) {
    this.timer.tick(n, () => { if (this.keys-- > 0) return between(0.07, 0.24) * expo(1.7, 0.6, d.speed); this.keys = 4 + rand() * 45; return between(0.4, 5) * (0.2 + d.pauses * 2); }, (at) => {
      const thick = rand() < 0.14, freq = expo(900, 2600, d.pitch) * between(0.85, 1.15) * (thick ? 0.6 : 1), pan = spread() * 0.5, loud = between(0.5, 1);
      this.pops.add(freq, loud, 0.014, { at, pan, q: 1.8 }); this.pops.add(freq * 0.3, loud * 0.8, 0.03, { at, pan, q: 1.5 }); this.blips.add(freq * 0.11, loud * 0.07, 0.04, { at, pan });
      this.pops.add(freq * 1.2, loud * 0.35, 0.01, { at: at + between(0.05, 0.09) * this.fs, pan, q: 2 });
    });
    this.pops.run(L, R, n); this.blips.run(L, R, n);
  }
}

class Vinyl {
  constructor(fs) { this.fs = fs; this.turn = 0; this.bands = new Bands(fs, [{ from: "brown", freq: 110, loud: 0.03 }, { from: "pink", tone: "band", freq: 1900, q: 0.5, loud: 0.12 }]); this.pops = new Pops(fs); this.timer = new Timer(fs, 0); this.scratch = rand(); }
  run(L, R, n, d) {
    this.bands.run(L, R, n, 1, 1, 1, [1, d.hiss * 1.4]);
    const before = this.turn;
    this.turn = (this.turn + (n * expo(0.42, 1, d.speed)) / this.fs) % 1;
    if (before < this.scratch && this.turn >= this.scratch) this.pops.add(900, 0.5 * d.crackle, 0.01, { q: 1 });
    if (d.crackle > 0.01) this.timer.tick(n, () => wait(expo(3, 45, d.crackle)), (at) => { const size = rand() ** 6; this.pops.add(between(1200, 3600), 0.07 + size * 0.7, 0.004, { at, pan: spread(), q: 1 }); });
    this.pops.run(L, R, n);
  }
}

// ─── TONES ───

class Drone {
  constructor(fs, id) {
    this.fs = fs; this.id = id;
    this.sets = { drone: [[1, 0.2], [1.5, 0.12], [2, 0.1], [3, 0.05], [4, 0.03], [5, 0.02], [6, 0.012]], hum: [[1, 0.2], [1.25, 0.12], [1.5, 0.12], [2, 0.06]], throb: [[1, 0.24], [1.5, 0.09], [2, 0.07], [3, 0.03]] }[id];
    this.parts = this.sets.map(([ratio, loud], i) => ({ ratio, loud, pl: rand(), pr: rand(), drift: new Drift(fs, 4, 14), now: 0, i })); this.cycle = 0;
    this.air = new Bands(fs, [{ from: "pink", tone: "band", freq: 300, q: 6, loud: 0.08, gusts: 0.8 }]);
  }
  run(L, R, n, d) {
    const root = this.id === "throb" ? expo(45, 110, d.pitch) : expo(52, 175, d.pitch);
    this.cycle = (this.cycle + (n * expo(0.15, 1.3, d.speed ?? 0)) / this.fs) % 1;
    const beat = this.id === "throb" ? 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(this.cycle * Math.PI * 2)) : 1;
    for (const p of this.parts) {
      const sway = 1 + p.drift.move(n) * (d.sway ?? 0.3) * 0.95;
      const colour = p.i < 1 ? 1 : (d.colour ?? 0.5) * 1.8;
      const ratio = this.id === "hum" && (p.i === 1 || p.i === 2) ? p.ratio * 2 ** ((d.strange * (p.i === 1 ? -2 : -1)) / 12) : p.ratio;
      const goal = p.loud * sway * colour * beat;
      const inc = (goal - p.now) / n, a = (root * ratio * 0.9992) / this.fs, b = (root * ratio * 1.0008) / this.fs;
      for (let i = 0; i < n; i++) { p.now += inc; L[i] += sine(p.pl) * p.now; R[i] += sine(p.pr) * p.now; p.pl += a; p.pr += b; }
      p.pl %= 1; p.pr %= 1;
    }
    this.air.run(L, R, n, 1, root / 100);
  }
}

const PENTATONIC = [1, 1.125, 1.25, 1.5, 1.6667, 2, 2.25, 2.5];

class Struck extends Echoed {
  constructor(fs, id) { super(fs, 2); this.bowl = id === "bowls"; this.timer = new Timer(fs, 0.4); this.gust = new Drift(fs, 2, 9); this.last = -1; }
  play(L, R, n, d) {
    const g = 0.5 + 0.5 * this.gust.move(n);
    this.timer.tick(n, () => (this.bowl ? mix(22, 4, d.often) * between(0.7, 1.4) : Math.min(9, wait(expo(0.15, 2.4, d.often) * (0.1 + g * g * 2.2)))), (at) => {
      let note = Math.floor(rand() * (this.bowl ? 5 : 8));
      if (note === this.last) note = (note + 1) % 5;
      this.last = note;
      const base = PENTATONIC[note] * (this.bowl ? expo(95, 320, d.pitch) : expo(420, 1150, d.pitch));
      const loud = between(0.4, 1), pan = spread() * 0.7, ring = this.bowl ? mix(6, 26, d.ring) : mix(1, 7, d.ring);
      const parts = this.bowl ? [[1, 0.2, 1], [2.71, 0.08, 0.6], [5.15, 0.022, 0.35], [8.1, 0.006, 0.2]] : [[1, 0.09, 1], [2.756, 0.025, 0.4], [5.404, 0.006, 0.15]];
      for (const [ratio, strength, last] of parts) for (const off of this.bowl ? [-1, 1] : [0]) this.blips.add(base * ratio + off * 0.35 * ratio, strength * loud * (off ? 0.6 : 1), ring * last, { at, pan: hold(pan + off * 0.25, -1, 1), attack: this.bowl ? 0.05 : 0.002 });
    });
  }
  run(L, R, n, d) { super.run(L, R, n, { ...d, echo: 0.5 }); }
}

class Binaural {
  constructor(fs) { this.fs = fs; this.pl = 0; this.pr = 0; }
  run(L, R, n, d) {
    const freq = expo(70, 260, d.pitch), beat = expo(1, 30, d.beat);
    for (let i = 0; i < n; i++) { L[i] += sine(this.pl) * 0.3; R[i] += sine(this.pr) * 0.3; this.pl += freq / this.fs; this.pr += (freq + beat) / this.fs; }
    this.pl %= 1; this.pr %= 1;
  }
}

// ─── CALLS ───

class Caller extends Echoed {
  constructor(fs, size) { super(fs, size); this.calls = []; }
  call(notes, pan, loud, at = 0) { this.calls.push({ notes, pan, loud, t: -at, k: 0, turn: 0 }); }
  sing(L, R, n) {
    const { fs } = this;
    for (let c = this.calls.length - 1; c >= 0; c--) {
      const v = this.calls[c];
      const gl = Math.cos((v.pan + 1) * Math.PI / 4) * v.loud, gr = Math.sin((v.pan + 1) * Math.PI / 4) * v.loud;
      for (let i = 0; i < n; i++) {
        v.t += 1 / fs;
        if (v.t < 0) continue;
        const s = v.notes[v.k];
        if (!s) break;
        const t = v.t / s.secs;
        if (t >= 1) { v.t = -(s.gap ?? 0); v.k++; continue; }
        const freq = s.from * (s.to / s.from) ** t * (1 + (s.shake ?? 0) * sine(v.t * (s.rate ?? 6))) * (1 + (s.arch ?? 0) * Math.sin(Math.PI * t));
        v.turn += freq / fs;
        const env = Math.min(1, t / (s.up ?? 0.15), (1 - t) / (s.down ?? 0.3));
        const buzz = s.buzz ? 0.5 + 0.5 * sine(v.t * s.buzz) : 1;
        const x = (sine(v.turn) + sine(v.turn * 2) * (s.second ?? 0.1) + sine(v.turn * 3) * (s.third ?? 0)) * env * env * buzz * (s.loud ?? 1);
        L[i] += x * gl; R[i] += x * gr;
      }
      v.turn %= 1;
      if (!v.notes[v.k]) this.calls.splice(c, 1);
    }
  }
}

class Birds extends Caller {
  constructor(fs) { super(fs, 1.6); this.flock = Array.from({ length: 8 }, () => ({ timer: new Timer(fs, between(0, 6)), pan: spread(), base: between(0.7, 1.35), loud: between(0.25, 1), song: Array.from({ length: 2 + Math.floor(rand() * 4) }, () => ({ from: between(0.8, 1.4), to: between(0.8, 1.4), arch: between(-0.12, 0.2), secs: between(0.05, 0.2), gap: between(0.03, 0.14), shake: rand() < 0.3 ? 0.05 : 0, rate: between(18, 34) })) })); }
  play(L, R, n, d) {
    this.flock.slice(0, 1 + Math.floor(d.many * 7.99)).forEach((b) => b.timer.tick(n, () => mix(16, 3, d.speed) * between(0.4, 1.8), () => {
      const base = b.base * expo(1500, 3400, d.pitch);
      const notes = Array.from({ length: pick([1, 1, 2, 3]) }, () => b.song).flat().map((s) => ({ ...s, from: s.from * base, to: s.to * base }));
      this.call(notes, b.pan, 0.09 * b.loud);
    }));
    this.sing(L, R, n);
  }
  run(L, R, n, d) { super.run(L, R, n, { ...d, echo: 0.4 }); }
}

class Frogs extends Caller {
  constructor(fs) { super(fs, 1.2); this.pond = Array.from({ length: 9 }, () => ({ timer: new Timer(fs, between(0, 4)), pan: spread(), base: rand() < 0.3 ? between(0.3, 0.5) : between(0.8, 1.6), loud: between(0.3, 1), buzz: between(24, 60), secs: between(0.12, 0.4), times: pick([1, 2, 2, 3, 5]) })); }
  play(L, R, n, d) {
    this.pond.slice(0, 1 + Math.floor(d.many * 8.99)).forEach((f) => f.timer.tick(n, () => mix(9, 1.6, d.speed) * between(0.5, 1.6), () => {
      const base = f.base * expo(280, 850, d.pitch);
      this.call(Array.from({ length: f.times }, () => ({ from: base, to: base * between(1.05, 1.25), secs: f.secs, gap: 0.12, buzz: f.buzz, second: 0.6, third: 0.35, up: 0.1, down: 0.2 })), f.pan, 0.1 * f.loud);
    }));
    this.sing(L, R, n);
  }
  run(L, R, n, d) { super.run(L, R, n, { ...d, echo: 0.3 }); }
}

class Owl extends Caller {
  constructor(fs) { super(fs, 2.4); this.timer = new Timer(fs, 1); }
  play(L, R, n, d) {
    this.timer.tick(n, () => mix(50, 8, d.often) * between(0.6, 1.5), () => {
      const base = expo(260, 520, d.pitch), pan = spread(), hoot = (secs, gap, loud) => ({ from: base, to: base * 0.95, arch: 0.05, secs, gap, loud, second: 0.05, up: 0.25, down: 0.35 });
      this.call(rand() < 0.5 ? [hoot(0.35, 0.5, 0.8), hoot(0.14, 0.12, 0.6), hoot(0.14, 0.12, 0.7), hoot(0.8, 0, 1)] : [hoot(0.3, 0.25, 0.8), hoot(0.7, 0, 1)], pan, between(0.1, 0.22));
    });
    this.sing(L, R, n);
  }
}

class Whales extends Caller {
  constructor(fs) { super(fs, 2.6); this.timer = new Timer(fs, 0.6); }
  play(L, R, n, d) {
    this.timer.tick(n, () => mix(28, 4, d.often) * between(0.6, 1.5), () => {
      const base = expo(90, 330, d.pitch), notes = Array.from({ length: 1 + Math.floor(rand() * 3) }, () => { const from = base * between(0.7, 1.8); return { from, to: from * between(0.55, 1.9), arch: between(-0.2, 0.35), secs: between(1.2, 3.8), gap: between(0.1, 0.9), shake: between(0, 0.02), rate: between(3, 7), second: 0.3, third: 0.12, up: 0.3, down: 0.4 }; });
      if (this.calls.length < 4) this.call(notes, spread(), between(0.08, 0.2));
    });
    this.sing(L, R, n);
  }
}

class Foghorn extends Caller {
  constructor(fs) { super(fs, 2.8); this.timer = new Timer(fs, 0.6); }
  play(L, R, n, d) {
    this.timer.tick(n, () => mix(80, 12, d.often), () => { const base = expo(62, 150, d.pitch); this.call([{ from: base, to: base * 0.985, secs: 3.4, second: 0.6, third: 0.4, up: 0.08, down: 0.12 }], 0.2, 0.2); });
    this.sing(L, R, n);
  }
}

class Crickets {
  constructor(fs) { this.fs = fs; this.field = Array.from({ length: 10 }, () => ({ t: rand(), turn: 0, freq: between(0.94, 1.07), pace: between(0.85, 1.2), pan: spread(), loud: between(0.2, 1), pulses: pick([3, 3, 4]), rest: new Drift(fs, 6, 20) })); }
  run(L, R, n, d) {
    this.field.slice(0, 1 + Math.floor(d.many * 9.99)).forEach((c) => {
      const awake = smooth(hold(c.rest.move(n) * 2 + 1.3, 0, 1));
      const inc = (expo(0.9, 2.6, d.speed) * c.pace) / this.fs, spin = (expo(2500, 4600, d.pitch) * c.freq) / this.fs, gl = (1 - c.pan) * c.loud * 0.05 * awake, gr = (1 + c.pan) * c.loud * 0.05 * awake;
      for (let i = 0; i < n; i++) {
        c.t += inc; if (c.t >= 1) c.t -= 1;
        c.turn += spin;
        const p = c.t * 12;
        if (p >= c.pulses) continue;
        const env = Math.sin(Math.PI * (p % 1)) ** 2;
        const x = sine(c.turn) * env;
        L[i] += x * gl; R[i] += x * gr;
      }
      c.turn %= 1;
    });
  }
}

// ─── MAKERS ───

const COLOURS = {
  white: { from: "white", low: 1200, high: 16000 }, pink: { from: "pink", low: 600, high: 14000 }, brown: { from: "brown", low: 120, high: 2500 },
  green: { from: "pink", tone: "band", low: 250, high: 1000, q: 0.8 }, grey: { from: "pink", low: 1500, high: 14000, shelf: 0.5 }, deep: { from: "brown", low: 50, high: 220 },
};
const SPECIAL = { thunder: Thunder, ocean: Ocean, waterfall: Waterfall, drips: Drips, underwater: Underwater, car: Car, traffic: Traffic, highway: Traffic, train: Train, clock: Clock, cat: Cat, heartbeat: Heart, womb: Heart, cafe: Cafe, keyboard: Keyboard, vinyl: Vinyl, drone: Drone, hum: Drone, throb: Drone, bowls: Struck, chimes: Struck, binaural: Binaural, birds: Birds, frogs: Frogs, owl: Owl, whales: Whales, foghorn: Foghorn, crickets: Crickets };
const FLOWS = { stream: { bed: 0.05 }, river: { bed: 0.13 }, fountain: { bed: 0.05, top: 1.15 }, lake: { bed: 0.09, slow: true } };

export function makeSound(id, fs) {
  if (COLOURS[id]) return new Colour(fs, COLOURS[id]);
  if (SURFACES[id]) return new Rain(fs, id);
  if (AIRS[id]) return new Wind(fs, id);
  if (FIRES[id]) return new Fire(fs, id);
  if (MACHINES[id]) return new Machine(fs, id);
  if (FLOWS[id]) return new Flow(fs, FLOWS[id]);
  return new SPECIAL[id](fs, id);
}
