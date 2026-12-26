// modifiers.js
const HZ = 44100;
const MAX_SAMPLES = HZ * 20;

// ─── HELPERS ───

function seeded(seed) {
  let state = (seed * 7919 + 13) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const clampTo = (v, low, high) => Math.min(high, Math.max(low, v));
const toSamples = (ms) => Math.max(1, Math.round((ms * HZ) / 1000));
const capped = (count) => Math.max(1, Math.min(MAX_SAMPLES, Math.round(count)));

function readAt(wave, place) {
  if (place < 0 || place > wave.length - 1) return 0;
  const i = Math.floor(place);
  const t = place - i;
  return wave[i] + ((i + 1 < wave.length ? wave[i + 1] : 0) - wave[i]) * t;
}

function resample(wave, speed) {
  const source = speed > 1.01 ? lowpass(lowpass(wave, (HZ / 2.2) / speed, 0.6), (HZ / 2.2) / speed, 0.6) : wave;
  const out = new Float32Array(capped(wave.length / speed));
  for (let i = 0; i < out.length; i++) out[i] = readAt(source, i * speed);
  return out;
}

function stretchTime(wave, factor) {
  if (Math.abs(factor - 1) < 0.005) return wave.slice();
  const grain = 1764;
  const half = grain / 2;
  const search = 440;
  const out = new Float32Array(capped(wave.length * factor) + grain);
  const at = (i) => (i >= 0 && i < wave.length ? wave[i] : 0);
  let from = 0;
  for (let to = 0; to + grain <= out.length; to += half) {
    const target = Math.round(to / factor);
    if (to > 0) {
      const natural = from + half;
      let best = -Infinity;
      let pick = target;
      for (let shift = -search; shift <= search; shift += 4) {
        let score = 0;
        for (let i = 0; i < half; i += 8) score += at(target + shift + i) * at(natural + i);
        if (score > best) { best = score; pick = target + shift; }
      }
      from = pick;
    }
    for (let i = 0; i < grain; i++) {
      const fade = to === 0 && i < half ? 1 : 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / grain);
      out[to + i] += at(from + i) * fade;
    }
  }
  return out.slice(0, capped(wave.length * factor));
}

function filterCoefficients(kind, freq, q, gainDb = 0) {
  const w = (2 * Math.PI * clampTo(freq, 10, HZ * 0.45)) / HZ;
  const c = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a = 10 ** (gainDb / 40);
  const r = 2 * Math.sqrt(a) * alpha;
  const sets = {
    low: () => [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha],
    high: () => [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha],
    band: () => [alpha, 0, -alpha, 1 + alpha, -2 * c, 1 - alpha],
    peak: () => [1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a],
    lowShelf: () => [a * (a + 1 - (a - 1) * c + r), 2 * a * (a - 1 - (a + 1) * c), a * (a + 1 - (a - 1) * c - r), a + 1 + (a - 1) * c + r, -2 * (a - 1 + (a + 1) * c), a + 1 + (a - 1) * c - r],
    highShelf: () => [a * (a + 1 + (a - 1) * c + r), -2 * a * (a - 1 + (a + 1) * c), a * (a + 1 + (a - 1) * c - r), a + 1 - (a - 1) * c + r, 2 * (a - 1 - (a + 1) * c), a + 1 - (a - 1) * c - r],
  };
  const [b0, b1, b2, a0, a1, a2] = sets[kind]();
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

function runFilter(wave, kind, freqAt, q, gainDb) {
  const moving = typeof freqAt === "function";
  let k = filterCoefficients(kind, moving ? freqAt(0) : freqAt, q, gainDb);
  const out = new Float32Array(wave.length);
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let i = 0; i < wave.length; i++) {
    if (moving && i % 32 === 0) k = filterCoefficients(kind, freqAt(i / HZ), q, gainDb);
    const x = wave[i];
    const y = k[0] * x + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

const lowpass = (wave, freq, q) => runFilter(wave, "low", freq, q);

function follow(wave, attackMs, releaseMs) {
  const up = Math.exp(-1 / toSamples(attackMs));
  const down = Math.exp(-1 / toSamples(releaseMs));
  const out = new Float32Array(wave.length);
  let level = 0;
  for (let i = 0; i < wave.length; i++) {
    const v = Math.abs(wave[i]);
    level = v + (level - v) * (v > level ? up : down);
    out[i] = level;
  }
  return out;
}

function peakOf(wave) {
  let peak = 0;
  for (const v of wave) if (Math.abs(v) > peak) peak = Math.abs(v);
  return peak;
}

function matchPeak(wave, reference) {
  const now = peakOf(wave);
  const gain = now > 0 ? peakOf(reference) / now : 0;
  return wave.map((v) => v * gain);
}

function reverberate(wave, size, damp) {
  const tail = Math.round(HZ * (0.4 + size * 4.5));
  const count = capped(wave.length + tail);
  const out = new Float32Array(count);
  const feedback = 0.7 + size * 0.27;
  const scale = 0.7 + size * 0.9;
  for (const base of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) {
    const line = new Float32Array(Math.round(base * scale));
    let held = 0;
    for (let i = 0, p = 0; i < count; i++) {
      const v = line[p];
      out[i] += v;
      held = v * (1 - damp) + held * damp;
      line[p] = (i < wave.length ? wave[i] : 0) + held * feedback;
      if (++p === line.length) p = 0;
    }
  }
  for (const base of [556, 441, 341, 225]) {
    const line = new Float32Array(base);
    for (let i = 0, p = 0; i < count; i++) {
      const v = line[p];
      line[p] = out[i] + v * 0.5;
      out[i] = v - out[i];
      if (++p === base) p = 0;
    }
  }
  return matchPeak(out, wave);
}

function delayWobble(wave, delayAt) {
  const out = new Float32Array(wave.length);
  for (let i = 0; i < wave.length; i++) out[i] = readAt(wave, i - delayAt(i / HZ) * HZ);
  return out;
}

function mixWaves(dry, wet, amount) {
  if (amount >= 1) return wet;
  const out = new Float32Array(Math.max(dry.length, wet.length));
  for (let i = 0; i < out.length; i++) out[i] = (dry[i] || 0) * (1 - amount) + (wet[i] || 0) * amount;
  return out;
}

// ─── CATALOGUE ───

const dial = (key, label, low, high, inc, start, unit = "", log = false) => ({ key, label, low, high, inc, start, unit, log });
const SEED = dial("seed", "Shuffle", 1, 99, 1, 1);

const MODIFIERS = {
  pitch: { label: "Pitch and speed", family: "Shape", tip: "Slower and deeper, or faster and higher, like tape.", dials: [dial("st", "Shift", -24, 24, 0.5, -5, "st")],
    run: (w, p) => resample(w, 2 ** (p.st / 12)) },
  shift: { label: "Pitch only", family: "Shape", tip: "Changes pitch and keeps the length.", dials: [dial("st", "Shift", -24, 24, 0.5, -5, "st")],
    run: (w, p) => resample(stretchTime(w, 2 ** (p.st / 12)), 2 ** (p.st / 12)) },
  stretch: { label: "Stretch time", family: "Shape", tip: "Changes the length and keeps the pitch. Extreme settings smear nicely.", dials: [dial("factor", "Length", 0.25, 4, 0.05, 1.6, "x", true)],
    run: (w, p) => stretchTime(w, p.factor) },
  reverse: { label: "Reverse", family: "Shape", tip: "Plays it backwards.", dials: [], run: (w) => w.slice().reverse() },
  trim: { label: "Trim", family: "Shape", noMix: true, tip: "Cuts the start and end off.", dials: [dial("from", "Start", 0, 95, 1, 0, "%"), dial("to", "End", 5, 100, 1, 100, "%")],
    run: (w, p) => w.slice(Math.floor((w.length * p.from) / 100), Math.max(Math.floor((w.length * p.from) / 100) + 64, Math.floor((w.length * p.to) / 100))) },
  fade: { label: "Fade", family: "Shape", noMix: true, tip: "Fades the start and end.", dials: [dial("fadeIn", "In", 0, 2000, 10, 50, "ms"), dial("fadeOut", "Out", 0, 3000, 10, 400, "ms")],
    run: (w, p) => {
      const first = toSamples(p.fadeIn);
      const last = toSamples(p.fadeOut);
      return w.map((v, i) => v * Math.min(1, i / first) * Math.min(1, (w.length - 1 - i) / last));
    } },

  tremolo: { label: "Tremble", family: "Movement", tip: "Shakes the loudness.", dials: [dial("rate", "Speed", 0.5, 60, 0.5, 9, "Hz", true), dial("depth", "Depth", 0, 1, 0.01, 0.7), dial("chop", "Choppy", 0, 1, 0.01, 0.2)],
    run: (w, p) => w.map((v, i) => {
      const s = Math.sin((2 * Math.PI * p.rate * i) / HZ);
      const shaped = Math.tanh(s * (1 + p.chop * 12)) / Math.tanh(1 + p.chop * 12);
      return v * (1 - p.depth * (0.5 - 0.5 * shaped));
    }) },
  wobble: { label: "Wobble", family: "Movement", tip: "Swims the pitch up and down.", dials: [dial("rate", "Speed", 0.3, 20, 0.1, 4, "Hz", true), dial("depth", "Depth", 0.1, 12, 0.1, 3, "ms")],
    run: (w, p) => delayWobble(w, (t) => (p.depth / 1000) * (0.5 - 0.5 * Math.cos(2 * Math.PI * p.rate * t))) },
  sweep: { label: "Moving mouth", family: "Movement", tip: "A resonant filter that opens and closes, like a slow wah.", dials: [dial("rate", "Speed", 0.1, 20, 0.1, 2, "Hz", true), dial("low", "Closed", 80, 2000, 10, 250, "Hz", true), dial("high", "Open", 200, 8000, 10, 2200, "Hz", true), dial("q", "Sharpness", 0.5, 12, 0.1, 3)],
    run: (w, p) => matchPeak(runFilter(w, "band", (t) => p.low * (p.high / p.low) ** (0.5 - 0.5 * Math.cos(2 * Math.PI * p.rate * t)), p.q), w) },
  chorus: { label: "Chorus", family: "Movement", tip: "Thickens with three drifting copies.", dials: [dial("rate", "Speed", 0.1, 5, 0.1, 0.8, "Hz"), dial("depth", "Depth", 0.5, 12, 0.5, 4, "ms")],
    run: (w, p) => {
      const out = w.map((v) => v / 2);
      for (let k = 0; k < 3; k++) {
        const copy = delayWobble(w, (t) => 0.012 + k * 0.005 + (p.depth / 1000) * (0.5 + 0.5 * Math.sin(2 * Math.PI * p.rate * (1 + k * 0.17) * t + k * 2.1)));
        for (let i = 0; i < out.length; i++) out[i] += copy[i] * 0.4;
      }
      return out;
    } },

  drive: { label: "Distort", family: "Damage", tip: "Overdrives it. More body and grit.", dials: [dial("amount", "Amount", 1, 40, 0.5, 6, "x", true), dial("lean", "Lopsided", 0, 1, 0.01, 0.2)],
    run: (w, p) => {
      const top = peakOf(w) || 1;
      const offset = Math.tanh(p.lean);
      return matchPeak(runFilter(w.map((v) => Math.tanh((v / top) * p.amount + p.lean) - offset), "high", 25, 0.7), w);
    } },
  ring: { label: "Ring modulate", family: "Damage", tip: "Multiplies it by a tone. Metallic and inhuman; low settings growl.", dials: [dial("freq", "Tone", 5, 1500, 1, 55, "Hz", true)], mixStart: 0.6,
    run: (w, p) => w.map((v, i) => v * Math.sin((2 * Math.PI * p.freq * i) / HZ)) },
  crush: { label: "Crush", family: "Damage", tip: "Old console style. Lowers the quality.", dials: [dial("bits", "Bits", 2, 12, 1, 6), dial("rate", "Sample rate", 1000, 22050, 50, 8000, "Hz", true)],
    run: (w, p) => {
      const levels = 2 ** (p.bits - 1);
      const hold = HZ / p.rate;
      const top = peakOf(w) || 1;
      return w.map((_, i) => (Math.round((w[Math.floor(Math.floor(i / hold) * hold)] / top) * levels) / levels) * top);
    } },
  stutter: { label: "Stutter", family: "Damage", tip: "Catches on little slices and repeats them.", dials: [dial("slice", "Slice", 15, 300, 5, 70, "ms", true), dial("chance", "Chance", 0, 1, 0.01, 0.4), dial("repeats", "Repeats", 1, 8, 1, 3), SEED],
    run: (w, p) => {
      const random = seeded(p.seed);
      const slice = toSamples(p.slice);
      const edge = Math.min(120, slice >> 2);
      const pieces = [];
      let total = 0;
      for (let from = 0; from < w.length && total < MAX_SAMPLES; from += slice) {
        const times = random() < p.chance ? 1 + Math.ceil(random() * p.repeats) : 1;
        for (let k = 0; k < times; k++) { pieces.push(w.subarray(from, from + slice)); total += Math.min(slice, w.length - from); }
      }
      const out = new Float32Array(capped(total));
      let to = 0;
      for (const piece of pieces) {
        for (let i = 0; i < piece.length && to + i < out.length; i++) out[to + i] = piece[i] * Math.min(1, (i + 1) / edge, (piece.length - i) / edge);
        to += piece.length;
      }
      return out;
    } },
  scramble: { label: "Scramble", family: "Damage", tip: "Cuts it up and shuffles nearby pieces. Turns moans into speech from nowhere.", dials: [dial("slice", "Slice", 20, 400, 5, 90, "ms", true), dial("reach", "Shuffle distance", 1, 12, 1, 3), dial("flip", "Backwards", 0, 1, 0.01, 0.25), SEED],
    run: (w, p) => {
      const random = seeded(p.seed);
      const slice = toSamples(p.slice);
      const edge = Math.min(160, slice >> 2);
      const order = [];
      for (let from = 0, i = 0; from < w.length; from += slice, i++) order.push({ from, rank: i + random() * p.reach, flip: random() < p.flip });
      order.sort((a, b) => a.rank - b.rank);
      const out = new Float32Array(w.length);
      let to = 0;
      for (const { from, flip } of order) {
        const piece = w.slice(from, from + slice);
        if (flip) piece.reverse();
        for (let i = 0; i < piece.length; i++) out[to + i] = piece[i] * Math.min(1, (i + 1) / edge, (piece.length - i) / edge);
        to += piece.length;
      }
      return out;
    } },

  crowd: { label: "Crowd", family: "Layers", tip: "Many of the same creature at once.", dials: [dial("voices", "How many", 2, 14, 1, 5), dial("detune", "Different sizes", 0, 12, 0.5, 4, "st"), dial("spread", "Spread out", 0, 1500, 10, 250, "ms"), SEED],
    run: (w, p) => {
      const random = seeded(p.seed);
      const copies = [];
      for (let k = 0; k < p.voices; k++) copies.push({ wave: resample(w, 2 ** (((random() * 2 - 1) * p.detune) / 12)), late: k === 0 ? 0 : Math.round((random() * p.spread * HZ) / 1000), gain: 0.5 + random() * 0.5 });
      const out = new Float32Array(capped(Math.max(...copies.map((c) => c.wave.length + c.late))));
      for (const { wave, late, gain } of copies) for (let i = 0; i < wave.length && late + i < out.length; i++) out[late + i] += wave[i] * gain;
      return matchPeak(out, w);
    } },
  rumble: { label: "Chest rumble", family: "Layers", tip: "Adds a deep tone that follows the voice. Makes it feel huge.", dials: [dial("freq", "Depth", 22, 110, 1, 42, "Hz", true), dial("amount", "Amount", 0, 1.5, 0.01, 0.6)], noMix: true,
    run: (w, p) => {
      const loud = follow(w, 15, 90);
      const top = peakOf(loud) || 1;
      const peak = peakOf(w);
      let phase = 0;
      return w.map((v, i) => {
        phase += (p.freq * (0.85 + (0.3 * loud[i]) / top)) / HZ;
        return v + Math.tanh(1.6 * Math.sin(2 * Math.PI * phase)) * (loud[i] / top) * peak * p.amount;
      });
    } },
  slime: { label: "Slime", family: "Layers", tip: "Wet pops and bubbles wherever the voice is loud.", dials: [dial("density", "Bubbles", 2, 90, 1, 26, "/s", true), dial("tone", "Tone", 150, 2500, 10, 550, "Hz", true), dial("amount", "Amount", 0, 1.5, 0.01, 0.5), SEED], noMix: true,
    run: (w, p) => {
      const random = seeded(p.seed);
      const loud = follow(w, 8, 60);
      const top = peakOf(loud) || 1;
      const peak = peakOf(w);
      const out = w.slice();
      const count = Math.round((w.length / HZ) * p.density);
      for (let k = 0; k < count; k++) {
        const from = Math.floor(random() * w.length);
        const freq = p.tone * 2 ** (random() * 2 - 1);
        const span = toSamples(8 + random() * 45);
        const rise = 0.4 + random() * 2.2;
        const gain = (loud[from] / top) * peak * p.amount * (0.3 + random() * 0.7);
        let phase = 0;
        for (let i = 0; i < span && from + i < out.length; i++) {
          const t = i / span;
          phase += (freq * (1 + rise * t * t)) / HZ;
          out[from + i] += Math.sin(2 * Math.PI * phase) * Math.min(1, t * 12) * (1 - t) ** 2 * gain;
        }
      }
      return out;
    } },

  muffle: { label: "Muffle", family: "Tone", tip: "Removes the top. Behind a wall, or just less hiss.", dials: [dial("freq", "Cutoff", 100, 16000, 10, 1200, "Hz", true), dial("q", "Edge", 0.5, 8, 0.1, 0.7)],
    run: (w, p) => lowpass(lowpass(w, p.freq, p.q), p.freq, 0.6) },
  thin: { label: "Thin", family: "Tone", tip: "Removes the bottom.", dials: [dial("freq", "Cutoff", 20, 3000, 5, 300, "Hz", true)],
    run: (w, p) => runFilter(w, "high", p.freq, 0.7) },
  eq: { label: "Tone balance", family: "Tone", noMix: true, tip: "Turn the low, middle and high parts up or down.", dials: [dial("low", "Low", -18, 18, 0.5, 4, "dB"), dial("mid", "Middle", -18, 18, 0.5, 0, "dB"), dial("high", "High", -18, 18, 0.5, -4, "dB")],
    run: (w, p) => runFilter(runFilter(runFilter(w, "lowShelf", 220, 0.7, p.low), "peak", 1000, 0.7, p.mid), "highShelf", 3500, 0.7, p.high) },
  pipe: { label: "Drain pipe", family: "Tone", tip: "Makes it resonate as if stuck in a tube.", dials: [dial("freq", "Pipe note", 30, 800, 1, 110, "Hz", true), dial("ringing", "Ringing", 0, 0.97, 0.01, 0.8)], mixStart: 0.6,
    run: (w, p) => {
      const line = new Float32Array(Math.max(2, Math.round(HZ / p.freq)));
      const out = new Float32Array(capped(w.length + HZ * p.ringing));
      let held = 0;
      for (let i = 0, k = 0; i < out.length; i++) {
        held = held * 0.35 + line[k] * 0.65;
        out[i] = (i < w.length ? w[i] : 0) + held * p.ringing;
        line[k] = out[i];
        if (++k === line.length) k = 0;
      }
      return matchPeak(out, w);
    } },
  squash: { label: "Squash", family: "Tone", tip: "Evens out loud and quiet. Closer and more menacing.", dials: [dial("amount", "Amount", 0, 1, 0.01, 0.6)],
    run: (w, p) => {
      const loud = follow(w, 4, 110);
      const top = peakOf(loud) || 1;
      return matchPeak(w.map((v, i) => v * (Math.max(0.02, loud[i] / top)) ** -(p.amount * 0.85)), w);
    } },

  cave: { label: "Cave", family: "Space", tip: "Reverb, from a small tunnel to a huge cavern.", dials: [dial("size", "Size", 0, 1, 0.01, 0.5), dial("damp", "Darkness", 0, 0.95, 0.01, 0.5)], mixStart: 0.3,
    run: (w, p) => reverberate(w, p.size, p.damp) },
  echo: { label: "Echo", family: "Space", tip: "Distinct repeats.", dials: [dial("time", "Time", 30, 1000, 5, 280, "ms", true), dial("feedback", "Repeats", 0, 0.9, 0.01, 0.45)], mixStart: 0.4,
    run: (w, p) => {
      const gap = toSamples(p.time);
      const repeats = Math.min(20, Math.ceil(Math.log(0.01) / Math.log(Math.max(0.05, p.feedback))));
      const out = new Float32Array(capped(w.length + gap * repeats));
      out.set(w.subarray(0, out.length));
      for (let i = gap; i < out.length; i++) out[i] += out[i - gap] * p.feedback;
      return out;
    } },
  ghost: { label: "Reverse swell", family: "Space", tip: "The echo arrives before the voice does.", dials: [dial("size", "Size", 0, 1, 0.01, 0.35), dial("damp", "Darkness", 0, 0.95, 0.01, 0.5), dial("amount", "Amount", 0, 1, 0.01, 0.5)], noMix: true,
    run: (w, p) => {
      const back = reverberate(w.slice().reverse(), p.size, p.damp).reverse();
      const lead = back.length - w.length;
      return back.map((v, i) => v * p.amount + (i >= lead ? w[i - lead] : 0));
    } },
};

// ─── STACK ───

function newModifier(kind) {
  const spec = MODIFIERS[kind];
  const settings = Object.fromEntries(spec.dials.map((d) => [d.key, d.start]));
  if (!spec.noMix) settings.mix = spec.mixStart ?? 1;
  return { kind, on: true, settings };
}

function runStack(wave, stack) {
  let now = wave;
  for (const item of stack) {
    if (!item.on || !MODIFIERS[item.kind]) continue;
    const spec = MODIFIERS[item.kind];
    const wet = spec.run(now, item.settings);
    now = spec.noMix ? wet : mixWaves(now, wet, item.settings.mix);
  }
  return finish(now);
}

function finish(wave) {
  let mean = 0;
  for (const v of wave) mean += v / wave.length;
  const out = new Float32Array(wave.length);
  let peak = 0;
  for (let i = 0; i < wave.length; i++) {
    out[i] = Number.isFinite(wave[i]) ? wave[i] - mean : 0;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  if (peak === 0) return out;
  let last = out.length;
  while (last > 1 && Math.abs(out[last - 1]) < peak * 0.001) last--;
  const trimmed = out.slice(0, Math.min(out.length, last + 441));
  const edge = Math.min(132, trimmed.length >> 1);
  const gain = 0.708 / peak;
  for (let i = 0; i < trimmed.length; i++) trimmed[i] *= gain * Math.min(1, i / edge, (trimmed.length - 1 - i) / edge);
  return trimmed;
}

if (typeof module !== "undefined") module.exports = { MODIFIERS, newModifier, runStack };
