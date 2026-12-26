// sound.js
const MOODS = {
  idle: { pitch: 0.82, length: 700, count: 2, gap: 420, loud: [-16, -6, -8, -12, -20], bend: [0, 1, -1, 0, -3], harm: 0.4, mouth: 0.55, gasp: 0.3 },
  alert: { pitch: 1.18, length: 380, count: 2, gap: 130, loud: [-8, 0, 0, -2, -6], bend: [-5, 0, 4, 7, 9], harm: 0.6, mouth: 0.9 },
  attack: { pitch: 1.12, length: 1100, count: 1, loud: [-10, 0, 0, 0, -8], bend: [-9, 5, 8, 4, -7], harm: 1.7, mouth: 1.4 },
  hurt: { pitch: 1.5, length: 330, count: 1, loud: [0, 0, -2, -8, -18], bend: [4, 9, 2, -5, -10], harm: 1.4, mouth: 1.2, breaks: 0.45, attack: 6 },
  death: { pitch: 1.05, length: 2600, count: 1, loud: [0, -1, -4, -10, -24], bend: [6, 7, 1, -8, -20], harm: 1.5, mouth: 1, breaks: 0.35, gasp: 0.5, release: 1200 },
};

const anySeed = () => 1 + Math.floor(Math.random() * 999999);

function actOut(voice, act) {
  const next = structuredClone(voice);
  Object.assign(next, { say: "", acted: null, seed: anySeed() });
  const quick = hold((voice.throat / 22) ** 0.4, 0.5, 1.25);
  next.pitch = Math.round(voice.pitch * act.pitch);
  next.length = Math.round(act.length * quick);
  next.count = act.count;
  next.gap = act.gap || voice.gap;
  next.curveLoud = act.loud;
  next.curvePitch = act.bend;
  next.curveMouth = [0.4, 1, 1.2, 1, 0.4].map((v) => v * act.mouth);
  next.breaks = Math.max(voice.breaks, act.breaks || 0);
  next.gasp = Math.max(voice.gasp * 0.6, act.gasp || 0);
  next.attack = act.attack || Math.min(120, voice.attack);
  next.release = act.release || Math.min(300, voice.release);
  next.strain = Math.min(1, voice.strain * act.harm + (act.harm > 1 ? 0.12 : 0));
  return next;
}

// ─── VOICE THREADS ───

class Larynx {
  constructor() {
    this.waiting = [];
    this.threads = Array.from({ length: 3 }, () => {
      const thread = { worker: new Worker("engine/voice_thread.js"), job: null };
      thread.worker.onmessage = ({ data }) => {
        const { settle, fail } = thread.job;
        thread.job = null;
        if (data.error) fail(new Error(data.error)); else settle({ wave: this.polish(data.wave), motion: data.motion });
        this.next();
      };
      return thread;
    });
    this.audio = new AudioContext({ sampleRate: 44100, latencyHint: "interactive" });
    this.volume = this.audio.createGain();
    this.ear = this.audio.createAnalyser();
    this.ear.fftSize = 2048;
    this.shape = new Float32Array(2048);
    this.volume.connect(this.ear).connect(this.audio.destination);
    this.mode = "off";
    this.meter = 0;
  }

  polish(wave) {
    const cut = newModifier("muffle");
    cut.settings.freq = 9000;
    return runStack(wave, [cut]);
  }

  next() {
    for (const thread of this.threads) {
      if (thread.job || !this.waiting.length) continue;
      thread.job = this.waiting.shift();
      thread.worker.postMessage({ id: 0, voice: thread.job.voice });
    }
  }

  render(voice) {
    return new Promise((settle, fail) => { this.waiting.push({ voice, settle, fail }); this.next(); });
  }

  // ─── PLAYING ───

  play(sound) {
    this.stop();
    if (this.mode !== "off") this.live("off");
    this.audio.resume();
    const buffer = this.audio.createBuffer(1, sound.wave.length, 44100);
    buffer.copyToChannel(sound.wave, 0);
    const source = this.audio.createBufferSource();
    const gain = this.audio.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(this.volume);
    source.start();
    const token = { source, gain, motion: sound.motion, from: this.audio.currentTime, length: buffer.duration };
    this.playing = token;
    return new Promise((done) => { source.onended = () => { if (this.playing === token) this.playing = null; done(); }; });
  }

  stop() {
    if (!this.playing) return;
    const { source, gain } = this.playing;
    this.playing = null;
    gain.gain.setTargetAtTime(0, this.audio.currentTime, 0.008);
    source.stop(this.audio.currentTime + 0.05);
  }

  frame() {
    if (this.mode !== "off") return this.liveFrame;
    if (!this.playing) return null;
    const { motion, from, length } = this.playing;
    const size = BodyEngine.FRAME_SIZE;
    const many = motion.length / size;
    const i = hold(Math.floor(((this.audio.currentTime - from) / length) * many), 0, many - 1);
    return motion.subarray(i * size, (i + 1) * size);
  }

  wave() {
    if (!this.playing && this.mode === "off") return null;
    this.ear.getFloatTimeDomainData(this.shape);
    return this.shape;
  }

  // ─── LIVE THROAT ───

  throat() {
    this.opening ||= (async () => {
      await this.audio.audioWorklet.addModule("engine/live_worklet.js");
      const node = new AudioWorkletNode(this.audio, "live-throat", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      const soft = this.audio.createBiquadFilter();
      soft.type = "lowpass";
      soft.frequency.value = 9000;
      node.connect(soft).connect(this.volume);
      node.port.onmessage = ({ data }) => { if (data.frame) this.liveFrame = data.frame; if (data.meter !== undefined) this.meter = data.meter; };
      return node;
    })();
    return this.opening;
  }

  async live(mode, voice) {
    this.audio.resume();
    if (mode === "mic" && !this.mic) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).catch((problem) => {
        throw new Error(problem.name === "NotFoundError" ? "No microphone found. Plug one in and try again." : "The browser blocked the microphone. Allow it with the icon in the address bar.");
      });
      this.mic = { stream, source: this.audio.createMediaStreamSource(stream) };
      this.mic.source.connect(await this.throat());
    }
    const node = await this.throat();
    if (mode !== "off") this.stop();
    this.mode = mode;
    this.liveFrame = null;
    node.port.postMessage({ mode, voice: voice ? structuredClone(voice) : undefined });
    if (mode !== "mic" && this.mic) { this.mic.source.disconnect(); this.mic.stream.getTracks().forEach((track) => track.stop()); this.mic = null; }
  }

  async retune(voice) {
    if (this.mode !== "off") (await this.throat()).port.postMessage({ voice: structuredClone(voice) });
  }
}
