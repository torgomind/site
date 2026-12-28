// sampler.js
const far = (value, [low, high]) => Math.max(0, low - value, value - high);
const LEVEL = 0.12;

export class Sampler {
  constructor(zones, waves, kit = false) {
    this.kit = kit;
    this.zones = zones;
    this.waves = waves;
    this.gain = 1;
    this.gain = this.balance();
  }

  static async load(zones, read, kit) {
    const waves = new Map();
    await Promise.all(
      zones.map(async (zone) => {
        const key = `${zone.from}:${zone.count}`;
        if (waves.has(key)) return;
        waves.set(key, null);
        const whole = await read(zone.from, zone.count);
        const wave = new Float32Array(whole.length);
        for (let i = 0; i < wave.length; i++) wave[i] = whole[i] / 32768;
        waves.set(key, wave);
      }),
    );
    return new Sampler(zones, waves, kit);
  }

  wave(zone) {
    return this.waves.get(`${zone.from}:${zone.count}`);
  }

  pick(pitch, loud) {
    const force = Math.max(1, Math.min(127, Math.round(loud * 115)));
    const near = Math.min(...this.zones.map((zone) => far(pitch, zone.keys)));
    const keyed = this.zones.filter((zone) => far(pitch, zone.keys) === near);
    const close = Math.min(...keyed.map((zone) => far(force, zone.vels)));
    return keyed.filter((zone) => far(force, zone.vels) === close);
  }

  balance() {
    const levels = (this.kit ? [36, 38, 42] : [57, 69, 81]).map((pitch) => {
      let power = 0;
      let top = 0;
      for (const zone of this.pick(pitch, 0.7)) {
        const wave = this.wave(zone);
        const cut = 10 ** (-zone.cut / 20);
        const window = Math.min(wave.length, Math.round(zone.rate * 0.4));
        let sum = 0;
        for (let i = 0; i < window; i++) {
          sum += wave[i] * wave[i];
          top = Math.max(top, Math.abs(wave[i]) * cut);
        }
        power += (sum / window) * cut * cut * 0.5;
      }
      if (this.kit) return 0.5 / (top + 1e-6);
      return Math.min(LEVEL / Math.sqrt(power + 1e-9), 0.8 / (top + 1e-6));
    });
    levels.sort((a, b) => a - b);
    return Math.max(0.1, Math.min(12, levels[this.kit ? 0 : 1]));
  }

  buffer(zone) {
    this.buffers ??= new Map();
    const key = `${zone.from}:${zone.count}`;
    if (!this.buffers.has(key)) {
      const wave = this.wave(zone);
      const rate = Math.max(8000, Math.min(96000, zone.rate));
      const buffer = new AudioBuffer({ length: wave.length, numberOfChannels: 1, sampleRate: rate });
      buffer.copyToChannel(wave, 0);
      this.buffers.set(key, buffer);
    }
    return this.buffers.get(key);
  }

  strike(context, out, pitch, loud, when, length) {
    let last = when;
    for (const zone of this.pick(pitch, loud)) {
      const buffer = this.buffer(zone);
      const cents = (pitch - zone.root) * zone.track + zone.cents;
      const source = new AudioBufferSourceNode(context, { buffer, playbackRate: (2 ** (cents / 1200) * zone.rate) / buffer.sampleRate });
      if (zone.loop) Object.assign(source, { loop: true, loopStart: zone.loop[0] / buffer.sampleRate, loopEnd: zone.loop[1] / buffer.sampleRate });

      const [delay, attack, hold, decay, drop, release] = zone.shape;
      const full = this.gain * 10 ** (-zone.cut / 20);
      const slope = Math.max(0.002, decay * 2 ** (((60 - pitch) * zone.lean[1]) / 1200));
      const begin = when + (delay > 0.002 ? delay : 0);
      const top = begin + Math.max(0.001, attack);
      const flat = top + (hold > 0.002 ? hold * 2 ** (((60 - pitch) * zone.lean[0]) / 1200) : 0);
      const settled = flat + (slope * drop) / 100;
      const off = when + length;
      const level = (time) => {
        if (time <= begin) return 0;
        if (time < top) return (full * (time - begin)) / (top - begin);
        if (time <= flat) return full;
        return full * 10 ** (-Math.min(drop, (100 * (time - flat)) / slope) / 20);
      };
      const gain = new GainNode(context, { gain: 0 });
      gain.gain.setValueAtTime(0, begin);
      gain.gain.linearRampToValueAtTime(level(Math.min(top, off)), Math.min(top, off));
      if (off > flat) {
        gain.gain.setValueAtTime(full, flat);
        if (drop > 0) gain.gain.exponentialRampToValueAtTime(Math.max(1e-6, level(Math.min(settled, off))), Math.min(settled, off));
      }
      const fall = Math.max(0.012, Math.min(3, release) / 11.5);
      gain.gain.setValueAtTime(Math.max(1e-6, level(off)), Math.max(off, begin + 0.001));
      gain.gain.setTargetAtTime(0, Math.max(off, begin + 0.001), fall);

      let end = source.connect(gain);
      if (zone.tone < 13000 || (zone.sweep && zone.tone < 13500)) end = end.connect(this.filter(context, zone, when, off));
      if (zone.pan) end = end.connect(new StereoPannerNode(context, { pan: zone.pan * 0.7 }));
      end.connect(out);
      source.start(when);
      last = Math.max(last, off + fall * 8);
      source.stop(off + fall * 8);
    }
    return last;
  }

  filter(context, zone, when, off) {
    const pitch = (cents) => Math.max(20, Math.min(context.sampleRate * 0.45, 8.176 * 2 ** (cents / 1200)));
    const node = new BiquadFilterNode(context, { type: "lowpass", frequency: pitch(zone.tone), Q: zone.peak - 3 });
    if (!zone.sweep) return node;
    const [attack, hold, decay, rest] = zone.bend;
    node.frequency.setValueAtTime(pitch(zone.tone), when);
    node.frequency.exponentialRampToValueAtTime(pitch(zone.tone + zone.sweep), when + attack);
    if (rest < 1) {
      node.frequency.setValueAtTime(pitch(zone.tone + zone.sweep), when + attack + hold);
      node.frequency.exponentialRampToValueAtTime(pitch(zone.tone + zone.sweep * rest), when + attack + hold + Math.max(0.002, decay * (1 - rest)));
    }
    return node;
  }
}
