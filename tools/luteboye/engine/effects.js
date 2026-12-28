// effects.js
import { makeRandom } from "./random.js";

const hertz = (value) => (value >= 9950 ? `${Math.round(value / 1000)} kHz` : value >= 1000 ? `${(value / 1000).toFixed(1)} kHz` : value >= 10 ? `${Math.round(value)} Hz` : `${value.toFixed(2)} Hz`);
const percent = (value) => `${Math.round(value)}%`;
const curve = (low, high) => (value) => low * (high / low) ** (value / 100);
const cutoff = curve(60, 16000);
const chorusRate = curve(0.08, 6);
const phaserRate = curve(0.04, 5);
const decayTime = curve(0.3, 6);

export const EFFECTS = {
  filter: { name: "Filter", knobs: [{ key: "type", name: "Type", options: [["lowpass", "Low pass"], ["bandpass", "Band pass"], ["highpass", "High pass"]] }, { key: "cutoff", name: "Cutoff", show: (v) => hertz(cutoff(v)) }, { key: "reso", name: "Resonance", show: percent }] },
  drive: { name: "Drive", knobs: [{ key: "drive", name: "Drive", show: percent }, { key: "tone", name: "Tone", show: (v) => hertz(cutoff(v)) }, { key: "level", name: "Level", show: percent }] },
  chorus: { name: "Chorus", knobs: [{ key: "rate", name: "Rate", show: (v) => hertz(chorusRate(v)) }, { key: "depth", name: "Depth", show: percent }, { key: "mix", name: "Mix", show: percent }] },
  phaser: { name: "Phaser", knobs: [{ key: "rate", name: "Rate", show: (v) => hertz(phaserRate(v)) }, { key: "depth", name: "Depth", show: percent }, { key: "mix", name: "Mix", show: percent }] },
  delay: { name: "Delay", knobs: [{ key: "time", name: "Time", options: [["1", "1/4 beat"], ["2", "1/2 beat"], ["3", "3/4 beat"], ["4", "1 beat"], ["6", "1 1/2 beats"], ["8", "2 beats"]] }, { key: "feedback", name: "Feedback", show: percent }, { key: "mix", name: "Mix", show: percent }] },
  reverb: { name: "Reverb", knobs: [{ key: "type", name: "Type", options: [["room", "Room"], ["hall", "Hall"], ["plate", "Plate"]] }, { key: "decay", name: "Decay", show: (v) => `${decayTime(v).toFixed(1)} s` }, { key: "mix", name: "Mix", show: percent }] },
};

export const newEffects = () => ({
  order: Object.keys(EFFECTS),
  filter: { on: false, type: "lowpass", cutoff: 60, reso: 25 },
  drive: { on: false, drive: 35, tone: 70, level: 60 },
  chorus: { on: false, rate: 40, depth: 45, mix: 50 },
  phaser: { on: false, rate: 35, depth: 65, mix: 80 },
  delay: { on: false, time: "3", feedback: 35, mix: 30 },
  reverb: { on: true, type: "hall", decay: 69, mix: 32 },
});

// ─── REVERB ───

const SPACES = {
  room: { fade: 0.55, open: (t) => 0.14 + 0.4 * Math.exp(-t * 9), rise: 0.003, seed: 31 },
  hall: { fade: 1, open: (t) => 0.08 + 0.42 * Math.exp(-t * 3), rise: 0.012, seed: 11 },
  plate: { fade: 0.85, open: () => 0.62, rise: 0.001, seed: 51 },
};

export function makeSpace(rate, type, decay) {
  const { fade, open, rise, seed } = SPACES[type];
  const seconds = decayTime(decay) * fade;
  const length = Math.round(rate * Math.min(6, seconds * 1.02));
  return [0, 1].map((side) => {
    const rand = makeRandom(side + seed);
    const data = new Float32Array(length);
    let low = 0;
    let power = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      low += open(t) * (rand.next() * 2 - 1 - low);
      data[i] = low * Math.exp((-t * 6.91) / seconds) * Math.min(1, t / rise);
      power += data[i] * data[i];
    }
    const scale = 1 / Math.sqrt(power);
    for (let i = 0; i < length; i++) data[i] *= scale;
    return data;
  });
}

// ─── UNITS ───

const SOFT = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(((i - 1024) / 1024) * 8));

const BUILD = {
  filter(context, input, wet) {
    const filter = new BiquadFilterNode(context);
    input.connect(filter).connect(wet);
    return ({ type, cutoff: cut, reso }, glide) => {
      filter.type = type;
      glide(filter.frequency, cutoff(cut));
      glide(filter.Q, type === "bandpass" ? 0.4 + (reso / 100) * 9 : (reso / 100) * 20);
      return [0, 1];
    };
  },
  drive(context, input, wet) {
    const push = new GainNode(context);
    const shape = new WaveShaperNode(context, { curve: SOFT, oversample: "2x" });
    const tone = new BiquadFilterNode(context, { type: "lowpass", Q: -3 });
    input.connect(push).connect(shape).connect(tone).connect(wet);
    return ({ drive, tone: cut, level }, glide) => {
      const gain = 10 ** ((drive / 100) * 1.9);
      glide(push.gain, gain / 8);
      glide(tone.frequency, cutoff(cut));
      return [0, ((level / 60) * 0.2) / Math.tanh(gain * 0.2)];
    };
  },
  chorus(context, input, wet) {
    const lfo = new OscillatorNode(context);
    const sweeps = [-1, 1].map((side) => {
      const line = new DelayNode(context, { maxDelayTime: 0.05, delayTime: side < 0 ? 0.013 : 0.017 });
      const sweep = new GainNode(context, { gain: 0 });
      lfo.connect(sweep).connect(line.delayTime);
      input.connect(line).connect(new StereoPannerNode(context, { pan: side * 0.8 })).connect(wet);
      return [sweep, side];
    });
    lfo.start();
    return ({ rate, depth, mix }, glide) => {
      const speed = chorusRate(rate);
      glide(lfo.frequency, speed);
      for (const [sweep, side] of sweeps) glide(sweep.gain, side * Math.min(0.009, (depth / 100) * (0.0035 / Math.max(0.35, speed))));
      return [1 - mix / 200, mix / 110];
    };
  },
  phaser(context, input, wet) {
    const lfo = new OscillatorNode(context, { type: "triangle" });
    const sweep = new GainNode(context, { gain: 0 });
    lfo.connect(sweep);
    let last = input;
    for (const frequency of [300, 480, 760, 1200, 1900, 3000]) {
      const stage = new BiquadFilterNode(context, { type: "allpass", frequency, Q: 0.6 });
      sweep.connect(stage.detune);
      last = last.connect(stage);
    }
    last.connect(wet);
    lfo.start();
    return ({ rate, depth, mix }, glide) => {
      glide(lfo.frequency, phaserRate(rate));
      glide(sweep.gain, depth * 20);
      return [1 - mix / 250, mix / 165];
    };
  },
  delay(context, input, wet) {
    const line = new DelayNode(context, { maxDelayTime: 4 });
    const again = new GainNode(context, { gain: 0 });
    const dull = new BiquadFilterNode(context, { type: "lowpass", frequency: 4200, Q: -3 });
    const thin = new BiquadFilterNode(context, { type: "highpass", frequency: 120, Q: -3 });
    input.connect(line).connect(dull).connect(thin).connect(wet);
    thin.connect(again).connect(line);
    return ({ time, feedback, mix }, glide, speed) => {
      glide(line.delayTime, Math.min(3.9, (Number(time) * 15) / speed));
      glide(again.gain, feedback * 0.0088);
      return [1, mix / 100];
    };
  },
  reverb(context, input, wet) {
    const room = new ConvolverNode(context);
    input.connect(room).connect(wet);
    let made = "";
    let timer = 0;
    const make = (type, decay) => {
      const sides = makeSpace(context.sampleRate, type, decay);
      const buffer = new AudioBuffer({ length: sides[0].length, numberOfChannels: 2, sampleRate: context.sampleRate });
      sides.forEach((data, side) => buffer.copyToChannel(data, side));
      room.buffer = buffer;
    };
    return ({ type, decay, mix }) => {
      const wanted = `${type}:${decay}`;
      if (made !== wanted) {
        clearTimeout(timer);
        if (made) timer = setTimeout(make, 150, type, decay);
        else make(type, decay);
        made = wanted;
      }
      return [1, mix / 100];
    };
  },
};

// ─── CHAIN ───

export class Effects {
  constructor(context) {
    this.context = context;
    this.input = new GainNode(context);
    this.output = new GainNode(context);
    this.units = Object.fromEntries(Object.entries(BUILD).map(([id, build]) => {
      const [front, feed, dry, wet, back] = Array.from({ length: 5 }, () => new GainNode(context));
      wet.gain.value = 0;
      front.connect(dry).connect(back);
      wet.connect(back);
      return [id, { front, feed, dry, wet, back, set: build(context, feed, wet), on: false }];
    }));
    this.order = "";
  }

  glide(param, value) {
    if (this.fresh) param.value = value;
    else param.setTargetAtTime(value, this.context.currentTime, 0.02);
  }

  wire(order) {
    this.input.disconnect();
    for (const id of order) this.units[id].back.disconnect();
    let last = this.input;
    for (const id of order) {
      last.connect(this.units[id].front);
      last = this.units[id].back;
    }
    last.connect(this.output);
  }

  apply(settings, speed) {
    this.fresh = !this.order;
    const glide = (param, value) => this.glide(param, value);
    for (const [id, unit] of Object.entries(this.units)) {
      const own = settings[id];
      if (own.on !== unit.on) {
        unit.on = own.on;
        clearTimeout(unit.timer);
        if (own.on) unit.front.connect(unit.feed);
        else unit.timer = setTimeout(() => unit.front.disconnect(unit.feed), 250);
      }
      if (!own.on) {
        glide(unit.dry.gain, 1);
        glide(unit.wet.gain, 0);
        continue;
      }
      const [dry, wet] = unit.set(own, glide, speed);
      glide(unit.dry.gain, dry);
      glide(unit.wet.gain, wet);
    }
    const order = settings.order.join();
    if (order === this.order) return;
    const first = !this.order;
    this.order = order;
    if (first) return this.wire(settings.order);
    this.output.gain.setTargetAtTime(0, this.context.currentTime, 0.008);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.wire(settings.order);
      this.output.gain.setTargetAtTime(1, this.context.currentTime, 0.015);
    }, 45);
  }
}
