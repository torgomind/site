// player.js
import { nearestTo, samplerFor } from "./banks.js";
import { Effects } from "./effects.js";
import { renderNote, SOUNDS } from "./pluck.js";
import { compilePart, mutedAll, mutedIn, rolesOf, stepSeconds, VOICES } from "./song.js";
import { TUNINGS } from "./theory.js";

const LEVELS = { tune: 0.95, chord: 0.62, bass: 0.8, drums: 0.7 };

export class Player {
  constructor() {
    this.context = null;
    this.playing = false;
    this.pending = null;
    this.looping = true;
    this.place = 0;
    this.lanes = Object.fromEntries(VOICES.map((name) => [name, { voice: name === "drums" ? null : "harpsichord", sampler: null, ready: Promise.resolve() }]));
    this.ready = Promise.resolve();
    this.changed = () => {};
    this.ended = () => {};
    this.tuning = TUNINGS.equal12;
    this.buffers = new Map();
    this.compiled = new Map();
    this.marks = [];
    this.live = new Map();
    this.spent = [];
    this.sweeping = null;
    this.volume = 0.8;
  }

  // ─── SETUP ───

  open() {
    if (this.context) return;
    this.wire(new AudioContext({ latencyHint: "interactive" }));
  }

  wire(context) {
    this.context = context;
    this.input = context.createGain();
    const soften = new BiquadFilterNode(context, { type: "highshelf", frequency: 5200, gain: -4 });
    const squash = new DynamicsCompressorNode(context, { threshold: -14, knee: 12, ratio: 3, attack: 0.004, release: 0.2 });
    this.master = new GainNode(context, { gain: this.volume });
    this.effects = new Effects(context);
    this.dry = new GainNode(context);
    for (const name of VOICES) {
      this.lanes[name].bus = new GainNode(context, { gain: this.song.band[name].level * LEVELS[name] });
      this.lanes[name].bus.connect(this.input);
    }
    this.input.connect(soften).connect(this.effects.input);
    this.effects.output.connect(squash);
    this.dry.connect(squash);
    squash.connect(this.master).connect(context.destination);
    this.mix();
  }

  setVolume(value) {
    this.volume = value;
    if (this.master) this.master.gain.setTargetAtTime(value, this.context.currentTime, 0.02);
  }

  // ─── NOTES ───

  buffer(sound, pitch) {
    const key = `${sound}:${pitch}`;
    if (!this.buffers.has(key)) {
      const data = renderNote(sound, this.tuning.frequency(pitch), this.context.sampleRate);
      const buffer = this.context.createBuffer(1, data.length, this.context.sampleRate);
      buffer.copyToChannel(data, 0);
      this.buffers.set(key, buffer);
    }
    return this.buffers.get(key);
  }

  async tuneTo(name, sound) {
    const lane = this.lanes[name];
    lane.wanted = sound;
    lane.missing = false;
    lane.loading = !SOUNDS[sound];
    let sampler = null;
    let voice = sound;
    if (lane.loading) {
      sampler = await samplerFor(sound).catch(() => null);
      if (!sampler) {
        voice = name === "drums" ? null : "harpsichord";
        const other = nearestTo(sound);
        if (other !== sound) sampler = await samplerFor(other).catch(() => null);
      }
    }
    if (lane.wanted !== sound) return lane.ready;
    lane.missing = voice !== sound;
    lane.loading = false;
    lane.voice = voice;
    lane.sampler = sampler;
    if (this.context) this.warm();
    this.changed();
  }

  tuneAll() {
    for (const name of VOICES) {
      const lane = this.lanes[name];
      const { sound } = this.song.band[name];
      if (sound === lane.wanted || mutedAll(this.song, name)) continue;
      lane.ready = this.tuneTo(name, sound);
    }
    this.ready = Promise.all(VOICES.map((name) => this.lanes[name].ready));
  }

  mix(song = this.song) {
    this.song = song;
    if (!this.context) return;
    for (const name of VOICES) this.lanes[name].bus.gain.setTargetAtTime(song.band[name].level * LEVELS[name], this.context.currentTime, 0.02);
    const { wet } = song.band.drums;
    if (this.wetDrums !== wet) {
      this.lanes.drums.bus.disconnect();
      this.lanes.drums.bus.connect(wet ? this.input : this.dry);
      this.wetDrums = wet;
    }
    this.effects.apply(song.fx, song.speed);
  }

  note(note, when, seconds) {
    const lane = this.lanes[note.voice];
    const drum = note.voice === "drums";
    if (lane.sampler) {
      const gain = new GainNode(this.context);
      gain.connect(lane.bus);
      this.live.set(gain, note.voice);
      if (drum && "ho".includes(note.drum)) {
        this.ringing?.gain.setTargetAtTime(0, when, 0.012);
        this.ringing = note.drum === "o" ? gain : null;
      }
      const end = lane.sampler.strike(this.context, gain, note.pitch, note.loud, when, drum ? 1.2 : seconds);
      this.spent.push([gain, end + 0.2]);
      if (!this.sweeping && this.context instanceof AudioContext) this.sweeping = setInterval(() => this.sweep(), 500);
      return;
    }
    const kind = SOUNDS[lane.voice];
    if (!kind) return;
    const source = new AudioBufferSourceNode(this.context, { buffer: this.buffer(lane.voice, note.pitch + (kind.up ?? 0)) });
    const gain = new GainNode(this.context, { gain: note.loud });
    const off = when + seconds;
    gain.gain.setValueAtTime(note.loud, off);
    gain.gain.setTargetAtTime(0, off, kind.release);
    source.connect(gain).connect(lane.bus);
    source.start(when);
    source.stop(off + kind.release * 7);
    this.live.set(gain, note.voice);
    source.onended = () => {
      this.live.delete(gain);
      gain.disconnect();
    };
  }

  sweep() {
    const now = this.context.currentTime;
    this.spent = this.spent.filter(([gain, end]) => {
      if (end > now) return true;
      this.live.delete(gain);
      gain.disconnect();
      return false;
    });
    if (this.spent.length) return;
    clearInterval(this.sweeping);
    this.sweeping = null;
  }

  hush(voices = VOICES) {
    const now = this.context.currentTime;
    for (const [gain, voice] of this.live) {
      if (!voices.includes(voice)) continue;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.03);
    }
  }

  async preview(pitches, voice = "tune", gap = 0.03) {
    this.open();
    const lane = this.lanes[voice];
    const { sound } = this.song.band[voice];
    if (sound !== lane.wanted) lane.ready = this.tuneTo(voice, sound);
    await Promise.all([this.context.resume(), lane.ready]);
    const now = this.context.currentTime + 0.02;
    pitches.forEach((pitch, i) => this.note({ pitch, loud: 0.6, voice }, now + i * gap, 0.7));
  }

  // ─── SONG ───

  load(song, place = this.place) {
    if (this.playing) this.fill(0.4);
    this.song = song;
    this.place = Math.min(place, song.form.length - 1);
    this.compiled.clear();
    this.tuneAll();
    this.mix();
    if (this.playing) this.hush(VOICES.filter((name) => mutedIn(song.parts[this.role()], name)));
    if (this.context) this.warm();
  }

  part(role) {
    if (!this.compiled.has(role)) this.compiled.set(role, compilePart(this.song, role));
    return this.compiled.get(role);
  }

  warm() {
    const wanted = new Map();
    for (const role of [this.role(), ...rolesOf(this.song)]) {
      for (const { voice, pitch } of this.part(role).heard) {
        const lane = this.lanes[voice];
        if (lane.sampler || !SOUNDS[lane.voice]) continue;
        const real = pitch + (SOUNDS[lane.voice].up ?? 0);
        const key = `${lane.voice}:${real}`;
        if (!this.buffers.has(key)) wanted.set(key, [lane.voice, real]);
      }
    }
    const left = [...wanted.values()];
    clearTimeout(this.warming);
    const next = () => {
      if (!left.length) return;
      this.buffer(...left.shift());
      this.warming = setTimeout(next, 5);
    };
    next();
  }

  role() {
    return this.song.form[this.place];
  }

  get doing() {
    if (this.pending) return this.pending;
    if (!this.playing) return null;
    return this.looping ? "loop" : "song";
  }

  async play(place, looping, step = 0) {
    this.open();
    const turn = (this.turn = (this.turn ?? 0) + 1);
    this.pending = looping ? "loop" : "song";
    await Promise.all([this.context.resume(), this.ready]);
    if (turn !== this.turn) return;
    this.pending = null;
    this.looping = looping;
    this.hush();
    this.place = place;
    this.step = step;
    this.warm();
    this.when = this.context.currentTime + 0.12;
    this.marks = [];
    this.playing = true;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.fill(), 30);
    this.fill();
  }

  stop() {
    this.turn = (this.turn ?? 0) + 1;
    this.pending = null;
    this.playing = false;
    clearInterval(this.timer);
    this.marks = [];
    if (this.context) this.hush();
  }

  fill(least = 0) {
    const now = this.context.currentTime;
    const ahead = Math.max(least, document.hidden ? 1.6 : 0.16);
    if (this.when < now - 0.3) this.when = now + 0.05;
    while (this.when < now + ahead) {
      const part = this.part(this.role());
      if (this.step >= part.total) {
        this.step = 0;
        if (this.looping) continue;
        if (this.place + 1 < this.song.form.length) {
          this.place++;
          continue;
        }
        this.finish();
        return;
      }
      const seconds = stepSeconds(this.song);
      this.marks.push({ when: this.when, place: this.place, role: this.role(), step: this.step, seconds });
      for (const note of part.heard) if (note.at === this.step) this.strike(note, seconds, note.voice === "tune" ? 0.006 : 0.004);
      this.step++;
      this.when += seconds;
    }
  }

  finish() {
    clearInterval(this.timer);
    const turn = this.turn;
    setTimeout(() => {
      if (turn !== this.turn) return;
      this.playing = false;
      this.marks = [];
      this.changed();
      this.ended();
    }, (this.when - this.context.currentTime) * 1000);
  }

  strike(note, seconds, wander) {
    const late = Math.random() * wander + (note.roll ?? 0) * 0.022;
    const touch = { ...note, loud: note.loud * (0.93 + Math.random() * 0.12) };
    this.note(touch, this.when + late, Math.max(0.06, note.length * seconds - 0.01));
  }

  now() {
    if (!this.playing) return null;
    const time = this.context.currentTime;
    while (this.marks.length > 1 && this.marks[1].when <= time) this.marks.shift();
    const mark = this.marks[0];
    if (!mark || mark.when > time) return null;
    return { ...mark, exact: mark.step + Math.min(1, (time - mark.when) / mark.seconds) };
  }
}
