// mixer.js
import { PLACES, SOUNDS } from "./catalogue.js";
import { Drift, Reverb, Svf, expo, hold } from "./dsp.js";
import { LEVELS } from "./levels.js";
import { makeSound } from "./sounds.js";
import { Touch } from "./touch.js";

const BLOCK = 128;
const buffers = () => [new Float32Array(BLOCK), new Float32Array(BLOCK)];

class Layer {
  constructor(fs, id) {
    this.fs = fs; this.id = id; this.voice = makeSound(id, fs); this.wet = buffers(); this.gain = 0; this.goal = 0; this.muffled = false; this.hush = null;
    this.far = [0, 1, 2, 3].map(() => new Svf(fs, 18000, 0.55));
    this.dials = Object.fromEntries(SOUNDS[id].dials.map((d) => [d.key, d.start])); this.live = { ...this.dials };
    this.wander = Object.fromEntries([...SOUNDS[id].dials.map((d) => d.key), "volume"].map((key) => [key, new Drift(fs, 25, 90)])); this.distance = 0;
  }
  run([clearL, clearR], [wallL, wallR], drift) {
    this.hush ??= Number(this.muffled);
    const turn = (Number(this.muffled) - this.hush) * 0.03 / BLOCK;
    const [L, R] = this.wet;
    L.fill(0); R.fill(0);
    for (const key in this.dials) { this.wander[key].move(BLOCK); this.live[key] = key === "pitch" || drift === 0 ? this.dials[key] : hold(this.dials[key] + this.wander[key].value * drift * 0.45, this.dials[key] === 0 ? 0 : 0.02, 1) * (this.dials[key] === 0 ? 0 : 1); }
    this.voice.run(L, R, BLOCK, this.live);
    const swing = 10 ** ((this.wander.volume.move(BLOCK) * drift * 7) / 20);
    const goal = this.goal * swing * (LEVELS[this.id] ?? 1) * (1 - this.distance * 0.45);
    const inc = (goal - this.gain) * 0.012 / BLOCK;
    const top = expo(18000, 380, this.distance);
    const [a, b, c, d] = this.far;
    const dull = this.distance > 0.005;
    if (dull) for (const f of this.far) f.set(top);
    const narrow = this.distance * 0.35;
    for (let i = 0; i < BLOCK; i++) {
      this.gain += inc;
      let l = L[i], r = R[i];
      if (dull) { l = c.run(a.run(l).low).low; r = d.run(b.run(r).low).low; const m = (l + r) * 0.5; l += (m - l) * narrow; r += (m - r) * narrow; }
      l *= this.gain; r *= this.gain;
      if (l !== l || r !== r) { this.voice = makeSound(this.id, this.fs); this.far = this.far.map(() => new Svf(this.fs, top, 0.55)); return; }
      this.hush += turn;
      wallL[i] += l * this.hush; wallR[i] += r * this.hush; clearL[i] += l * (1 - this.hush); clearR[i] += r * (1 - this.hush);
    }
  }
}

export class Mixer {
  constructor(fs) {
    this.fs = fs; this.layers = new Map(); this.outside = buffers(); this.inside = buffers(); this.send = buffers(); this.drift = 0; this.warmth = 0;
    this.now = { ...PLACES.house, room: 0 }; this.place = PLACES.open; this.wall = PLACES.house; this.room = new Reverb(fs, 1.4);
    this.walls = [0, 1].map(() => ({ a: new Svf(fs, 20000, 0.55), b: new Svf(fs, 20000, 0.8), low: new Svf(fs, 10, 0.7), peak: new Svf(fs, 400, 1.6) }));
    this.warm = [0, 1].map(() => [new Svf(fs, 20000, 0.55), new Svf(fs, 20000, 0.7)]); this.warmNow = 0;
    this.touch = new Touch(fs);
  }
  set({ layers, place, drift, warmth }) {
    this.place = PLACES[place] ?? PLACES.open; this.wall = this.place === PLACES.open ? PLACES.house : this.place; this.drift = drift; this.warmth = warmth;
    const wanted = new Set(layers.map((l) => l.id));
    for (const [id, layer] of this.layers) if (!wanted.has(id)) layer.goal = 0;
    for (const l of layers) {
      if (!SOUNDS[l.id]) continue;
      if (!this.layers.has(l.id)) this.layers.set(l.id, new Layer(this.fs, l.id));
      const layer = this.layers.get(l.id);
      layer.goal = l.volume ** 2 * 2.8; layer.distance = l.far; layer.muffled = l.muffled; Object.assign(layer.dials, l.dials);
    }
    this.wanted = wanted;
  }
  run(outL, outR) {
    const [ol, or] = this.outside, [il, ir] = this.inside, [sl, sr] = this.send, { now, place, wall } = this;
    for (const b of [ol, or, il, ir]) b.fill(0);
    outL.fill(0); outR.fill(0);
    for (const [id, layer] of this.layers) {
      layer.run(this.inside, this.outside, this.drift);
      if (layer.goal === 0 && layer.gain < 1e-5 && !this.wanted.has(id)) this.layers.delete(id);
    }
    for (const key of ["top", "floor", "peak"]) now[key] *= (wall[key] / now[key]) ** 0.006;
    for (const key of ["boost", "loud"]) now[key] += (wall[key] - now[key]) * 0.006;
    for (const key of ["room", "secs", "bright"]) now[key] += (place[key] - now[key]) * 0.006;
    this.warmNow += (this.warmth - this.warmNow) * 0.02;
    this.walls.forEach((w, side) => {
      const out = side ? or : ol;
      w.a.set(now.top); w.b.set(now.top); w.low.set(now.floor); w.peak.set(now.peak);
      for (let i = 0; i < BLOCK; i++) { const x = w.low.run(out[i]).high; const y = w.b.run(w.a.run(x).low).low; out[i] = (y + w.peak.run(y).band * now.boost) * now.loud; }
    });
    for (let i = 0; i < BLOCK; i++) { outL[i] = ol[i] + il[i]; outR[i] = or[i] + ir[i]; sl[i] = ol[i] + il[i] * 0.6; sr[i] = or[i] + ir[i] * 0.6; }
    if (now.room > 0.003) this.room.run(sl, sr, outL, outR, BLOCK, now.secs, now.bright, now.room);
    this.touch.bend(outL, outR);
    this.touch.add(outL, outR);
    const top = expo(20000, 420, this.warmNow);
    this.warm.forEach(([a, b], side) => {
      const out = side ? outR : outL;
      a.set(top); b.set(top);
      const lift = 1 + this.warmNow * 0.5;
      for (let i = 0; i < BLOCK; i++) {
        let x = out[i];
        if (this.warmNow > 0.004) x = b.run(a.run(x).low).low * lift;
        const size = Math.abs(x);
        out[i] = size > 0.6 ? Math.sign(x) * (0.6 + 0.38 * Math.tanh((size - 0.6) / 0.38)) : x;
      }
    });
  }
}
