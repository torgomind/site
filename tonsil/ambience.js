// ambience.js
const WEATHERS = {
  breeze: [{ tone: "lowpass", freq: 620, sharp: 0.3, loud: 0.08, gusts: 0.55, sweep: 260, pace: 0.09 }, { tone: "bandpass", freq: 340, sharp: 0.9, loud: 0.115, gusts: 0.7, sweep: 90, pace: 0.06 }],
  wind: [{ tone: "bandpass", freq: 300, sharp: 1.6, loud: 0.13, gusts: 0.7, sweep: 130, pace: 0.07 }, { tone: "bandpass", freq: 520, sharp: 4, loud: 0.05, gusts: 0.95, sweep: 170, pace: 0.045 }, { tone: "lowpass", freq: 160, sharp: 0.4, loud: 0.1, gusts: 0.4, sweep: 30, pace: 0.05 }],
  ocean: [{ tone: "lowpass", freq: 480, sharp: 0.3, loud: 0.075, gusts: 0.8, sweep: 240, pace: 0.105 }, { tone: "lowpass", freq: 260, sharp: 0.3, loud: 0.075, gusts: 0.6, sweep: 90, pace: 0.077 }],
  rumble: [{ tone: "lowpass", freq: 105, sharp: 1.2, loud: 0.12, gusts: 0.45, sweep: 25, pace: 0.05 }, { tone: "bandpass", freq: 190, sharp: 2.5, loud: 0.065, gusts: 0.85, sweep: 45, pace: 0.035 }],
};
const WEATHER_BY_MOOD = { sweet: { breeze: 3, ocean: 3, wind: 1 }, odd: { wind: 3, ocean: 2, rumble: 2, breeze: 1 }, horrid: { rumble: 3, wind: 3, ocean: 1 } };
const EXTRA_BY_MOOD = { sweet: { none: 2, whistle: 2, hum: 2 }, odd: { none: 1, whistle: 2, hum: 2, throb: 2 }, horrid: { none: 1, whistle: 1, hum: 2, throb: 3 } };
const CHORDS = { sweet: [[1, 1.5, 2], [1, 1.25, 1.5], [1, 1.5, 2.25]], odd: [[1, 1.4142, 2], [1, 1.5, 2.8], [1, 1.125, 1.5]], horrid: [[1, 1.0595, 1.5], [1, 1.4142, 1.5], [1, 1.19, 1.68]] };
const AMBIENCE_LEVEL = 0.028;

function planAmbience(mood, seed) {
  const dice = seededDice(seed * 3 + 29);
  const draw = (weights) => { let left = dice.uniform() * Object.values(weights).reduce((a, b) => a + b); for (const [key, weight] of Object.entries(weights)) if ((left -= weight) <= 0) return key; return Object.keys(weights)[0]; };
  const main = draw(WEATHER_BY_MOOD[mood]);
  const second = dice.odds(0.55) ? draw(WEATHER_BY_MOOD[mood]) : main;
  const layers = [];
  const include = (kind, share) => {
    const pitch = 2 ** dice.between(-0.85, 0.8);
    const pace = 2 ** dice.between(-0.9, 1.1);
    for (const layer of WEATHERS[kind]) layers.push({ ...layer, freq: hold(layer.freq * pitch, 70, 1100), sweep: layer.sweep * pitch * dice.between(0.6, 1.3), pace: layer.pace * pace, sharp: layer.sharp * dice.between(0.7, 1.9), loud: layer.loud * share * dice.between(0.5, 1.4), pan: dice.between(-0.6, 0.6), rate: dice.between(0.6, 1.5), start: dice.between(0, 13), wobble: dice.between(1.7, 3.1) });
  };
  include(main, 1);
  if (second !== main) include(second, dice.between(0.35, 0.8));
  const extra = draw(EXTRA_BY_MOOD[mood]);
  const tones = [];
  const chord = dice.pick(CHORDS[mood]);
  const root = { none: 0, whistle: dice.between(190, 420), hum: dice.between(62, 128), throb: dice.between(55, 100) }[extra];
  if (extra === "whistle") for (const step of chord.slice(0, 2)) layers.push({ tone: "bandpass", freq: root * step, sharp: 26, loud: 0.42, gusts: 0.95, sweep: root * 0.05, pace: dice.between(0.05, 0.16), pan: dice.between(-0.8, 0.8), rate: 1, start: dice.between(0, 13), wobble: 2.3 });
  if (extra === "hum") for (const step of chord) tones.push({ freq: root * step * dice.between(0.997, 1.003), loud: 0.028 / step, pace: dice.between(0.04, 0.15), pan: dice.between(-0.7, 0.7) });
  if (extra === "throb") tones.push({ freq: root, loud: 0.036, pace: dice.between(0.25, 0.8), pan: 0 }, { freq: root * chord[1], loud: 0.018, pace: dice.between(0.12, 0.4), pan: dice.between(-0.5, 0.5) });
  return { kinds: [...new Set([main, second])], extra, layers, tones };
}

function growAmbience(audio, plan, hum, into) {
  const sources = [];
  const swelling = (loud, depth, pace, wobble) => {
    const amount = audio.createGain();
    amount.gain.value = loud;
    const swells = [[1, 0.6], [wobble, 0.4]].map(([ratio, share]) => {
      const swell = audio.createOscillator();
      swell.frequency.value = pace * ratio;
      const louder = audio.createGain();
      louder.gain.value = loud * depth * share;
      swell.connect(louder).connect(amount.gain);
      swell.start();
      sources.push(swell);
      return [swell, share];
    });
    return { amount, swells };
  };
  const placed = (node, pan) => { const side = audio.createStereoPanner(); side.pan.value = pan; node.connect(side).connect(into); };
  for (const layer of plan.layers) {
    const source = audio.createBufferSource();
    source.buffer = hum;
    source.loop = true;
    source.playbackRate.value = layer.rate;
    const filter = audio.createBiquadFilter();
    filter.type = layer.tone;
    filter.frequency.value = layer.freq;
    filter.Q.value = layer.sharp;
    const { amount, swells } = swelling(layer.loud, layer.gusts, layer.pace, layer.wobble);
    for (const [swell, share] of swells) {
      const brighter = audio.createGain();
      brighter.gain.value = layer.sweep * share;
      swell.connect(brighter).connect(filter.frequency);
    }
    source.connect(filter).connect(amount);
    placed(amount, layer.pan);
    source.start(0, layer.start);
    sources.push(source);
  }
  for (const tone of plan.tones) {
    const source = audio.createOscillator();
    source.type = "triangle";
    source.frequency.value = tone.freq;
    const { amount } = swelling(tone.loud, 0.85, tone.pace, 1.7);
    source.connect(amount);
    placed(amount, tone.pan);
    source.start();
    sources.push(source);
  }
  return sources;
}

class Ambience {
  constructor(audio) {
    this.audio = audio;
    this.out = audio.createGain();
    this.out.gain.value = 0;
    this.out.connect(audio.destination);
    this.on = localStorage.getItem("ambience") !== "off";
    this.level = 0;
    this.now = null;
  }

  noise() {
    if (this.hum) return this.hum;
    const { sampleRate } = this.audio;
    const length = sampleRate * 14;
    const overlap = sampleRate * 2;
    this.hum = this.audio.createBuffer(2, length, sampleRate);
    for (let side = 0; side < 2; side++) {
      const raw = new Float32Array(length + overlap);
      let drift = 0;
      for (let i = 0; i < raw.length; i++) { drift = drift * 0.985 + (Math.random() * 2 - 1) * 0.12; raw[i] = drift; }
      const data = this.hum.getChannelData(side);
      for (let i = 0; i < length; i++) { const t = Math.min(1, i / overlap); data[i] = raw[i] * Math.sqrt(t) + (i < overlap ? raw[length + i] * Math.sqrt(1 - t) : 0); }
    }
    return this.hum;
  }

  async settle(mood, seed) {
    this.wanted = { mood, seed };
    if (this.audio.state !== "running" || this.now?.seed === seed) return;
    const { audio } = this;
    const plan = planAmbience(mood, seed);
    const old = this.now;
    const gain = audio.createGain();
    this.now = { seed, plan, gain, sources: [] };
    const mine = this.now;
    if (old) {
      old.gain.gain.setTargetAtTime(0, audio.currentTime, 0.7);
      for (const source of old.sources) source.stop(audio.currentTime + 5);
      setTimeout(() => old.gain.disconnect(), 5500);
    }
    const trial = new OfflineAudioContext(1, 8000 * 16, 8000);
    growAmbience(trial, plan, this.noise(), trial.destination);
    const heard = (await trial.startRendering()).getChannelData(0);
    if (this.now !== mine) return;
    const loudness = Math.sqrt(heard.reduce((sum, v) => sum + v * v, 0) / heard.length);
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(AMBIENCE_LEVEL / Math.max(0.002, loudness), audio.currentTime, 0.8);
    gain.connect(this.out);
    mine.sources = growAmbience(audio, plan, this.noise(), gain);
  }

  wake() {
    if (this.wanted) this.settle(this.wanted.mood, this.wanted.seed);
  }

  loudness(level = this.level) {
    this.level = level;
    this.out.gain.setTargetAtTime(this.on ? level : 0, this.audio.currentTime, 0.15);
  }

  toggle() {
    this.on = !this.on;
    localStorage.setItem("ambience", this.on ? "on" : "off");
    this.loudness();
  }
}
