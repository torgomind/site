// pluck.js
import { makeRandom } from "./random.js";

export const SOUNDS = {
  harpsichord: { label: "Harpsichord", strings: [[1, 1, 0], [2.0015, 0.34, 7]], pluck: 0.13, slope: 0.62, damp: 0.2, ring: 3.6, seconds: 4, release: 0.09, body: [[240, 2.5, 1.2], [620, 2, 1.4], [2100, 2.5, 1.2]], gain: 0.8 },
  guitar: { label: "Guitar", strings: [[1, 1, 0]], pluck: 0.23, slope: 1.25, damp: 0.42, ring: 4.2, seconds: 4.5, release: 0.22, body: [[105, 4, 1.4], [215, 4, 1.8], [420, 2, 1.1]], gain: 1 },
  musicbox: { label: "Music box", partials: [[1, 1, 2.6], [2.003, 0.22, 1.5], [3.01, 0.1, 0.7], [6.24, 0.16, 0.28], [11.1, 0.05, 0.09]], seconds: 3.5, release: 0.6, up: 12, gain: 0.7 },
};

function string(out, rate, frequency, level, late, sound, rand) {
  const damp = sound.damp * Math.min(1, (300 / frequency) ** 1.2);
  const period = rate / frequency - damp;
  const whole = Math.floor(period - 0.3);
  const rest = period - whole;
  const allpass = (1 - rest) / (1 + rest);
  const comb = new Float32Array(whole);
  let power = 0;
  for (let k = 1; k <= Math.min(60, Math.floor(whole / 2) - 1); k++) {
    const size = (Math.abs(Math.sin(Math.PI * k * sound.pluck)) + 0.08) * k ** -sound.slope;
    const phase = rand.next() * Math.PI * 2;
    for (let i = 0; i < whole; i++) comb[i] += size * Math.sin((2 * Math.PI * k * i) / whole + phase);
  }
  for (const value of comb) power += value * value;
  const scale = level / Math.sqrt(power / whole);
  for (let i = 0; i < whole; i++) comb[i] *= scale;
  const ring = Math.max(0.5, Math.min(1.5, (220 / frequency) ** 0.45)) * sound.ring;
  const loss = 10 ** (-3 / (frequency * ring));
  let at = 0;
  let last = 0;
  let held = 0;
  let before = 0;
  const start = Math.round((late / 1000) * rate);
  for (let i = start; i < out.length; i++) {
    const value = comb[at];
    out[i] += value;
    const soft = loss * ((1 - damp) * value + damp * last);
    last = value;
    held = allpass * soft + before - allpass * held;
    before = soft;
    comb[at] = held;
    at = at + 1 === whole ? 0 : at + 1;
  }
}

function peak(data, rate, [frequency, quality, gain]) {
  const a = Math.sqrt(gain);
  const w = (2 * Math.PI * frequency) / rate;
  const alpha = Math.sin(w) / (2 * quality);
  const cos = Math.cos(w);
  const a0 = 1 + alpha / a;
  const b0 = (1 + alpha * a) / a0;
  const b1 = (-2 * cos) / a0;
  const b2 = (1 - alpha * a) / a0;
  const a2 = (1 - alpha / a) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    data[i] = y;
  }
}

export function renderNote(name, frequency, rate) {
  const sound = SOUNDS[name];
  const out = new Float32Array(Math.round(sound.seconds * rate));
  if (sound.partials) {
    for (const [ratio, level, ring] of sound.partials) {
      const f = frequency * ratio;
      if (f > rate * 0.42) continue;
      const fall = Math.log(1000) / (ring * Math.min(1.4, (520 / frequency) ** 0.4));
      for (let i = 0; i < out.length; i++) out[i] += level * Math.sin((2 * Math.PI * f * i) / rate) * Math.exp((-fall * i) / rate);
    }
  } else {
    const rand = makeRandom(Math.round(frequency * 100));
    for (const [ratio, level, late] of sound.strings) string(out, rate, frequency * ratio, level, late, sound, rand);
    for (const band of sound.body) peak(out, rate, band);
  }
  const attack = Math.round(rate * 0.0012);
  const fade = Math.round(rate * 0.3);
  for (let i = 0; i < attack; i++) out[i] *= i / attack;
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  let power = 0;
  const window = Math.round(rate * 0.25);
  for (let i = 0; i < window; i++) power += out[i] * out[i];
  let top = 0;
  for (const value of out) top = Math.max(top, Math.abs(value));
  const scale = Math.min((0.13 * sound.gain) / Math.sqrt(power / window), 0.85 / top);
  for (let i = 0; i < out.length; i++) out[i] *= scale;
  return out;
}
