// body_engine.js
globalThis.BodyEngine = (() => {
  const OUT_RATE = 44100;
  const TICK = 64;
  const TICK_SECONDS = TICK / OUT_RATE;
  const MOST_SECTIONS = 84;
  const MOST_BRANCH = 120;
  const SHAPE_POINTS = 24;
  const FRAME_HEAD = 8;
  const MOST_ORGANS = 10;
  const FRAME_SIZE = FRAME_HEAD + SHAPE_POINTS + MOST_ORGANS;
  const FRAME_TICKS = 8;

  // ─── MATERIALS ───

  const MEDIA = {
    air: { speed: 1, thick: 1, dull: 0, drag: 0 },
    helium: { speed: 2.6, thick: 0.45, dull: 0, drag: 0 },
    "heavy gas": { speed: 0.42, thick: 1.9, dull: 0.02, drag: 0.001 },
    water: { speed: 3.3, thick: 3.6, dull: 0.05, drag: 0.004 },
    honey: { speed: 1.7, thick: 5.5, dull: 0.32, drag: 0.012 },
    foam: { speed: 0.24, thick: 2.6, dull: 0.1, drag: 0.004 },
  };
  const LIQUIDS = {
    water: { gulps: 13, shut: 0.45, bubbles: 38, low: 420, high: 2100, ring: 0.022, loud: 0.5 },
    slime: { gulps: 7, shut: 0.55, bubbles: 15, low: 190, high: 850, ring: 0.035, loud: 0.8 },
    honey: { gulps: 3.2, shut: 0.7, bubbles: 6, low: 80, high: 330, ring: 0.06, loud: 1.3 },
    foam: { gulps: 24, shut: 0.3, bubbles: 170, low: 1300, high: 5200, ring: 0.006, loud: 0.3 },
  };
  const REEDS = ["cords", "wild cords", "bird", "whistle", "scraper", "flap"];

  // ─── MATHS ───

  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  function dice(seed) {
    let state = (seed * 2654435761) >>> 0;
    const uniform = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const normal = () => Math.sqrt(-2 * Math.log(uniform() + 1e-12)) * Math.cos(2 * Math.PI * uniform());
    const between = (low, high) => low + (high - low) * uniform();
    return { uniform, normal, between, pick: (list) => list[Math.floor(uniform() * list.length)] };
  }

  function along(points, t) {
    const place = clamp(t, 0, 1) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(place));
    const part = place - i;
    const ease = part * part * (3 - 2 * part);
    return points[i] + (points[i + 1] - points[i]) * ease;
  }

  function straight(points, t) {
    const place = clamp(t, 0, 1) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(place));
    return points[i] + (points[i + 1] - points[i]) * (place - i);
  }

  // ─── VOICE BOXES ───

  class VoiceBox {
    constructor(random) {
      this.random = random;
      this.phase = random.uniform();
      this.cycle = 0;
      this.cyclePitch = 1;
      this.cycleLoud = 1;
      this.tilt = 0;
      this.before = 0;
      this.ring1 = 0;
      this.ring2 = 0;
      this.puff = 0;
      this.under = 0;
      this.wander = 0;
      this.wanderGoal = 0;
      this.level = 0;
      this.mass = new Float64Array([0.01, 0, 0.012, 0, 0.011, 0, 0.009, 0]);
      this.flow = 0;
      this.freq = 100;
    }

    set(organ, freq, level, strain, chaos) {
      if (this.random.uniform() < 0.012) this.wanderGoal = this.random.normal() * 4;
      this.wander += (this.wanderGoal - this.wander) * 0.02;
      this.organ = organ;
      this.freq = clamp(freq * 2 ** ((organ.shift + this.wander * organ.will) / 12), 3, 7000);
      this.goal = level * organ.level;
      this.edge = clamp(organ.edge + strain * 0.35, 0, 1);
      this.unstable = clamp(organ.unstable + strain * 0.55, 0, 1);
      this.jitter = chaos * 0.06 + this.unstable * 0.035;
      this.tiltKeep = 1 - Math.exp((-2 * Math.PI * Math.min(19000, 380 * 2 ** (this.edge * 5.6))) / OUT_RATE);
      this.ringFreq = 900 * 2 ** (this.edge * 2.9);
    }

    newCycle(shake) {
      const wrapped = this.phase >= 1;
      if (!wrapped) return false;
      this.phase -= Math.floor(this.phase);
      this.cycle++;
      const odd = this.cycle % 2 ? 1 : -1;
      const split = clamp(this.unstable * 1.6 - 0.25, 0, 1);
      this.cyclePitch = clamp(1 + this.random.normal() * shake + odd * split * 0.09, 0.4, 1.9);
      this.cycleLoud = clamp(1 + this.random.normal() * shake * 3 - (odd > 0 ? split * 0.6 : 0), 0.05, 1.8);
      return true;
    }

    sample(noise, breath) {
      this.level += (this.goal - this.level) * 0.004;
      if (this.level < 1e-5) return 0;
      const make = this[this.organ.reed] || this.cords;
      return make.call(this, noise, breath) * this.level;
    }

    cords(noise, breath) {
      const rise = (this.freq * this.cyclePitch) / OUT_RATE;
      this.phase += rise;
      this.newCycle(this.jitter);
      const open = 0.92 - 0.5 * this.edge;
      const x = this.phase / open;
      let pulse = x < 1 ? x * (2 - 3 * x) : 0;
      const past = (this.phase - open) / rise;
      if (past >= 0 && past < 1) pulse += -0.5 * (1 - past) ** 2;
      else if (past < 0 && past > -1) pulse += 0.5 * (1 + past) ** 2;
      this.tilt += (pulse * this.cycleLoud - this.tilt) * this.tiltKeep;
      const airy = x < 1 ? 6.75 * x * x * (1 - x) : 0;
      return this.tilt * (1.5 - 0.6 * this.edge) + noise * breath * (0.25 + airy);
    }

    "wild cords"(noise, breath) {
      const m = this.mass;
      const lean = 1 - this.unstable * 0.56;
      const push = 0.0045 + 0.007 * Math.min(1, this.level) + 0.02 * this.unstable * this.edge;
      const span = (this.freq / 144) * (1000 / OUT_RATE);
      const parts = Math.max(1, Math.ceil(span / 0.12));
      const dt = span / parts;
      let least = 0;
      for (let n = 0; n < parts; n++) {
        const a1 = 1.4 * (m[0] + m[4]) + 0.05;
        const a2 = 1.4 * (m[2] + m[6]) + 0.05;
        least = Math.max(0, Math.min(a1, a2));
        const press = a1 > 0 ? push * (1 - (least / a1) ** 2) : 0;
        for (let side = 0; side < 8; side += 4) {
          const q = side ? lean : 1;
          const hit1 = a1 < 0 ? (0.24 * q * a1) / 2.8 : 0;
          const hit2 = a2 < 0 ? (0.024 * q * a2) / 2.8 : 0;
          const f1 = 0.35 * press - 0.02 * m[side + 1] - 0.08 * q * m[side] - hit1 - 0.025 * q * (m[side] - m[side + 2]);
          const f2 = -0.02 * m[side + 3] - 0.008 * q * m[side + 2] - hit2 - 0.025 * q * (m[side + 2] - m[side]);
          m[side + 1] += (f1 * q * dt) / 0.125;
          m[side + 3] += (f2 * q * dt) / 0.025;
        }
        for (let k = 0; k < 8; k += 2) {
          m[k] = clamp(m[k] + m[k + 1] * dt, -1, 1);
          if (!Number.isFinite(m[k + 1])) m[k + 1] = 0;
        }
      }
      m[1] += noise * 0.0002;
      const change = (least - this.flow) / span;
      this.flow = least;
      this.tilt += (change * 3.4 - this.tilt) * Math.max(0.15, this.tiltKeep);
      return this.tilt + noise * breath * (0.2 + least * 6);
    }

    bird(noise, breath) {
      this.under = (this.under + (this.freq * 0.382) / OUT_RATE) % 1;
      const shove = this.unstable > 0.15 ? (this.unstable - 0.15) * 3.2 * Math.sin(2 * Math.PI * this.under) : 0;
      this.phase += (this.freq * (1 + shove * 0.3)) / OUT_RATE;
      if (this.phase >= 1) this.phase -= Math.floor(this.phase);
      const turn = 2 * Math.PI * this.phase;
      return Math.sin(turn + this.edge * 1.9 * Math.sin(turn) + shove) * 0.62 + noise * breath * 0.3;
    }

    whistle(noise, breath) {
      this.puff += (noise - this.puff) * 0.006;
      this.phase = (this.phase + (this.freq * (1 + this.puff * (0.12 + this.unstable * 1.6))) / OUT_RATE) % 1;
      const w = 2 * Math.sin((Math.PI * Math.min(7000, this.freq)) / OUT_RATE);
      this.ring1 += w * this.ring2;
      this.ring2 += w * (noise * 0.6 - this.ring1 - (0.03 + 0.1 * this.unstable) * this.ring2);
      return Math.sin(2 * Math.PI * this.phase) * (0.5 + this.puff * 1.5) * (1 - this.unstable * 0.75) + this.ring2 * (0.06 + this.unstable * 0.3) + noise * (0.02 + breath * 0.35);
    }

    scraper(noise, breath) {
      this.phase += (this.freq * this.cyclePitch) / OUT_RATE;
      let tap = noise * breath * 0.2;
      if (this.newCycle(0.02 + this.jitter * 5 + this.unstable * 0.25)) tap += this.cycleLoud * 2.2;
      const w = 2 * Math.sin((Math.PI * Math.min(7000, this.ringFreq)) / OUT_RATE);
      this.ring1 += w * this.ring2;
      this.ring2 += w * (tap - this.ring1 - 0.09 * this.ring2);
      return this.ring2 * 1.6;
    }

    flap(noise, breath) {
      this.phase += (this.freq * this.cyclePitch) / OUT_RATE;
      if (this.newCycle(0.07 + this.unstable * 0.3)) this.puff = this.cycleLoud;
      this.puff *= 1 - (this.freq * 5 + 60) / OUT_RATE;
      const slap = this.puff * (1 + noise * (0.35 + breath));
      const change = slap - this.before;
      this.before = slap;
      this.tilt += (change - this.tilt) * Math.max(0.04, this.tiltKeep * 0.3);
      return this.tilt * 7 + noise * this.puff * (0.08 + breath * 0.4);
    }
  }

  // ─── SIDE TUBES ───

  class SideTube {
    constructor() {
      this.out = new Float64Array(MOST_BRANCH + 1);
      this.back = new Float64Array(MOST_BRANCH + 1);
      this.outNext = new Float64Array(MOST_BRANCH + 1);
      this.backNext = new Float64Array(MOST_BRANCH + 1);
      this.bend = new Float64Array(MOST_BRANCH + 1);
      this.count = 2;
      this.power = 0;
    }

    shape(organ, inflate, mouth, dt, walls) {
      const medium = MEDIA[organ.fill] || MEDIA.air;
      const sac = organ.type === "sac";
      const size = organ.size * (sac ? Math.max(0.12, inflate) : 1);
      const lengthCm = sac ? 0.8 + organ.size * 1.7 : organ.size;
      const count = Math.round(clamp(lengthCm / (35000 * medium.speed * dt), 2, MOST_BRANCH));
      if (count > this.count) for (let i = this.count; i < count; i++) this.out[i] = this.back[i] = 0;
      this.count = count;
      const neckSpan = Math.max(1, Math.round((count * 0.8) / lengthCm));
      let before = 0;
      const open = sac ? 1 : clamp(0.15 + mouth * 1.1, 0.05, 1.5);
      for (let i = 0; i < count; i++) {
        let radius = organ.neck;
        if (sac && i >= neckSpan) {
          const t = ((i - neckSpan + 0.5) / Math.max(1, count - neckSpan)) * 2 - 1;
          radius = Math.max(organ.neck * 0.5, size * Math.sqrt(1 - t * t * 0.96));
        } else if (!sac) radius = organ.neck * (1 + (i / count) * 0.7) * (i > count * 0.6 ? open : 1);
        const ease = (Math.PI * radius * radius + 1e-4) / medium.thick;
        if (i === 0) this.ease = ease;
        else this.bend[i] = (before - ease) / (before + ease);
        before = ease;
      }
      this.keep = 1 - clamp(medium.dull + walls.dull * 0.6, 0, 0.75);
      this.hold = 1 - (0.002 + medium.drag + walls.drag);
      this.end = sac ? 0.985 - organ.skin * 0.35 : -(0.96 - 0.2 * Math.min(1, organ.neck * open));
      this.leak = sac ? organ.skin * 0.9 + 0.02 : 0.5;
    }

    run(entering) {
      const { out, back, outNext, backNext, bend, count, keep, hold } = this;
      outNext[0] = entering;
      for (let i = 1; i < count; i++) {
        const w = bend[i] * (out[i - 1] + back[i]);
        outNext[i] = out[i - 1] - w;
        backNext[i - 1] = back[i] + w;
      }
      const last = out[count - 1];
      backNext[count - 1] = last * this.end;
      for (let i = 0; i < count; i++) {
        out[i] += (outNext[i] * hold - out[i]) * keep;
        back[i] += (backNext[i] * hold - back[i]) * keep;
      }
      return last * (1 - this.end) * this.leak;
    }
  }

  // ─── LIQUID ───

  class Puddle {
    constructor(random) {
      this.random = random;
      this.shut = 0;
      this.goal = 0;
      this.bubbles = Array.from({ length: 28 }, () => ({ loud: 0, phase: 0, freq: 0, fall: 0 }));
      this.next = 0;
    }

    tick(organ, flow) {
      const kind = LIQUIDS[organ.liquid] || LIQUIDS.water;
      this.kind = kind;
      if (this.random.uniform() < kind.gulps * TICK_SECONDS * 2) this.goal = this.random.uniform() < kind.shut ? this.random.between(0.6, 1) : this.random.between(0, 0.35);
      this.shut += (this.goal - this.shut) * clamp(kind.gulps * TICK_SECONDS * 7, 0.02, 0.6);
      const chance = kind.bubbles * organ.size * TICK_SECONDS * Math.min(1.3, flow * 1.6);
      if (this.random.uniform() < chance) {
        const bubble = this.bubbles[this.next = (this.next + 1) % this.bubbles.length];
        bubble.freq = kind.low * (kind.high / kind.low) ** this.random.uniform();
        bubble.phase = 0;
        bubble.loud = kind.loud * this.random.between(0.25, 1) * Math.min(1, flow + 0.2);
        bubble.fall = Math.exp(-1 / (OUT_RATE * kind.ring * this.random.between(0.6, 1.6)));
        bubble.climb = 1 + this.random.between(0.2, 1.1) / (OUT_RATE * kind.ring * 4);
      }
    }

    sample() {
      let sum = 0;
      for (const bubble of this.bubbles) {
        if (bubble.loud < 0.0005) continue;
        bubble.phase += bubble.freq / OUT_RATE;
        bubble.freq *= bubble.climb;
        bubble.loud *= bubble.fall;
        sum += Math.sin(2 * Math.PI * bubble.phase) * bubble.loud;
      }
      return sum;
    }
  }

  // ─── BODY ───

  const AT_REST = () => ({ f0: 100, level: 0, air: 0, mouth: 0.5, scale: 1, strain: 0, inflate: 1, speech: null, boost: 0 });

  class Body {
    constructor(voice, seed = 1) {
      this.random = dice(seed);
      const waves = () => new Float64Array(MOST_SECTIONS + 2);
      Object.assign(this, { right: waves(), left: waves(), rightNext: waves(), leftNext: waves(), bend: waves(), bendGoal: waves(), bendStep: waves(), ease: waves(), base: waves() });
      this.parts = [];
      this.clock = 0;
      this.time = 0;
      this.sinceTick = TICK;
      this.heardBefore = 0;
      this.heard = 0;
      this.dc = 0;
      this.dcIn = 0;
      this.skinHum = 0;
      this.lips = 1;
      this.tongueAt = 0.5;
      this.tongueUp = 0;
      this.gapAt = 0.8;
      this.gap = 0;
      this.voiced = 1;
      this.hiss = 0;
      this.trillPart = 0;
      this.hairLow = 0;
      this.noiseLow = 0;
      this.noiseSoft = 0;
      this.bass = 0;
      this.past = Array.from({ length: 512 }, () => ({ f0: 100, level: 0 }));
      this.pastAt = 0;
      this.control = AT_REST();
      this.frame = new Float32Array(FRAME_SIZE);
      this.power = 0;
      this.load(voice);
    }

    load(voice) {
      this.voice = voice;
      this.medium = MEDIA[voice.living] || MEDIA.air;
      const speed = 35000 * this.medium.speed;
      const count = Math.round(clamp((voice.throat * OUT_RATE * 1.45) / speed, 16, MOST_SECTIONS));
      if (count !== this.count) {
        if (this.count) { this.right.fill(0); this.left.fill(0); }
        this.count = count;
        this.fresh = true;
      }
      for (let i = 0; i < count; i++) this.base[i] = along(voice.radii, (i + 0.5) / count);
      this.walls = { dull: voice.sponge * 0.42 + voice.flesh * 0.05 + 0.006, drag: 0.0015 + voice.flesh * 0.022 + voice.sponge * 0.012 };
      const taken = new Set();
      this.parts = voice.organs.slice(0, MOST_ORGANS).map((organ, i) => {
        const old = this.parts[i];
        const part = old && old.type === organ.type ? old : { type: organ.type, tube: null, box: null, puddle: null, glow: 0, last: 0, now: 0 };
        part.organ = organ;
        let spot = Math.round(organ.at * count);
        if (organ.type === "sac" || organ.type === "mouth") {
          part.tube ||= new SideTube();
          spot = clamp(spot, 1, count - 2);
          while (taken.has(spot) && spot < count - 2) spot++;
          while (taken.has(spot) && spot > 1) spot--;
          taken.add(spot);
        } else if (organ.type === "box") {
          part.box ||= new VoiceBox(this.random);
          spot = clamp(spot, 0, count - 3);
        } else if (organ.type === "liquid") {
          part.puddle ||= new Puddle(this.random);
          spot = clamp(spot, 1, count - 2);
        }
        part.spot = spot;
        return part;
      });
      this.boxes = this.parts.filter((p) => p.box);
      this.tubes = this.parts.filter((p) => p.tube);
      this.puddles = this.parts.filter((p) => p.puddle);
      this.tongues = this.parts.filter((p) => p.type === "tongue");
    }

    tick(control) {
      const { voice, count, random } = this;
      this.control = control;
      this.time += TICK_SECONDS;
      this.past[this.pastAt = (this.pastAt + 1) % 512] = { f0: control.f0, level: control.level };
      this.dt = (voice.throat * control.scale) / count / (35000 * this.medium.speed);
      this.ratio = clamp(1 / this.dt / OUT_RATE, 0.12, 6);

      const spoken = control.speech;
      const quick = spoken ? 0.13 * clamp(voice.pace, 0.6, 2) : 0.05;
      const to = (key, goal, pace = quick) => { this[key] += (goal - this[key]) * pace; };
      to("lips", spoken ? spoken.lips ?? 0.9 : 1, spoken && spoken.lips === 0 ? 0.3 : quick);
      if (spoken && spoken.at !== undefined) { to("tongueAt", spoken.at); to("tongueUp", spoken.up); }
      if (!spoken) to("tongueUp", 0);
      to("gap", spoken && spoken.close ? spoken.close : 0, 0.22);
      if (spoken && spoken.gapAt) to("gapAt", spoken.gapAt, 0.4);
      to("voiced", spoken ? spoken.voiced ?? 1 : 1, 0.16);
      to("hiss", spoken ? spoken.hiss || 0 : 0, 0.16);
      to("trillPart", spoken && spoken.trill ? 1 : 0, 0.2);

      const level = control.level * this.voiced;
      const open = clamp(control.mouth * voice.mouth * 2, 0, 2.4) * this.lips;
      const trill = this.trillPart * (0.5 + 0.5 * Math.sin(this.time * 2 * Math.PI * 27));
      const flowing = clamp(control.level + control.air, 0, 1.4);
      for (const part of this.puddles) part.puddle.tick(part.organ, flowing);

      let narrow = 9;
      let narrowAt = count - 2;
      const ease = this.ease;
      for (let i = 0; i < count; i++) {
        const x = (i + 0.5) / count;
        let radius = this.base[i];
        if (voice.writhe > 0) radius *= 1 + voice.writhe * 0.75 * Math.sin(2 * Math.PI * (x * 1.7 - this.time * voice.writheSpeed));
        const front = clamp((x - 0.55) / 0.45, 0, 1);
        radius *= 1 + (Math.min(1.6, open) - 1) * 0.35 * front;
        if (x > 0.91) radius *= clamp(open, 0, 1.6);
        let squeeze = 1;
        for (const part of this.tongues) {
          const organ = part.organ;
          const flap = 1 - organ.flap * (0.5 - 0.5 * Math.cos(2 * Math.PI * this.time * organ.flapSpeed + part.spot)) * Math.min(1, flowing * 2);
          part.glow = organ.height * flap;
          squeeze *= 1 - 0.95 * part.glow * Math.exp(-(((x - organ.at) / (0.03 + organ.size * 0.16)) ** 2));
        }
        if (this.tongueUp > 0.01) {
          const hump = Math.exp(-(((x - this.tongueAt) / 0.17) ** 2));
          squeeze *= (1 - this.tongueUp * 0.88 * hump) * (1 + this.tongueUp * 0.5 * (1 - hump) * (x < 0.93 ? 1 : 0));
        }
        if (this.gap > 0.01) squeeze *= 1 - this.gap * (1 - trill * 0.9) * Math.exp(-(((x - this.gapAt) / 0.055) ** 4));
        for (const part of this.puddles) {
          const wet = part.puddle.shut * part.organ.size * Math.min(1, flowing * 3);
          part.glow = part.puddle.shut;
          squeeze *= 1 - wet * 0.96 * Math.exp(-(((x - part.organ.at) / 0.07) ** 2));
        }
        radius = Math.max(0.004, radius * Math.max(0, squeeze));
        const relative = radius / Math.max(0.3, this.base[i]);
        if (i > 1 && i < count - 1 && relative < narrow) { narrow = relative; narrowAt = i; }
        ease[i] = Math.PI * radius * radius + 1e-5;
      }
      const lipSize = Math.sqrt(ease[count - 1] / Math.PI);
      this.end = lipSize < 0.03 ? 0.9 : -(0.965 - 0.28 * Math.min(1, lipSize / 3.2)) * (voice.living === "water" ? 0.82 : 1);
      this.exit = lipSize < 0.03 ? 0 : 1;
      this.keep = 1 - clamp(this.walls.dull + this.medium.dull, 0, 0.8);
      this.hold = 1 - this.walls.drag - this.medium.drag;
      const steps = Math.max(1, TICK * this.ratio);
      for (let i = 1; i < count; i++) {
        const goal = (ease[i - 1] - ease[i]) / (ease[i - 1] + ease[i]);
        if (this.fresh) this.bend[i] = goal;
        this.bendStep[i] = (goal - this.bend[i]) / steps;
        this.bendGoal[i] = goal;
      }
      this.fresh = false;
      for (const part of this.tubes) {
        part.tube.shape(part.organ, control.inflate, open, this.dt, this.walls);
        const thick = this.medium.thick;
        part.under = ease[part.spot - 1] / thick;
        part.over = ease[part.spot] / thick;
        part.sum = part.under + part.over + part.tube.ease;
      }
      const chaos = voice.chaos;
      for (const part of this.boxes) {
        const late = this.past[(this.pastAt - Math.round(clamp(part.organ.late / 1000 / TICK_SECONDS, 0, 500)) + 512) % 512];
        part.box.set(part.organ, late.f0, late.level * this.voiced, control.strain * (1 + control.boost), chaos);
        const a = part.spot;
        part.up = a ? ease[a] / (ease[a - 1] + ease[a]) : 1;
        part.down = a ? 1 - part.up : 0;
        part.glow = part.box.level;
      }
      const breath = 10 ** (voice.breath / 20);
      this.breath = voice.breath <= -60 ? 0 : breath * 1.6;
      this.draught = control.air * 0.35 + this.hiss * 0.32 * Math.min(1, control.level * 1.5);
      const tight = clamp((0.42 - narrow) / 0.35, 0, 1) * (narrow > 0.03 ? 1 : 0);
      this.spit = tight * flowing * (0.05 + this.hiss * 0.6 + control.air * 0.15) * (0.4 + Math.min(1.4, breath * 6));
      this.spitAt = clamp(narrowAt + 1, 1, count - 1);
      this.hairy = voice.hair * 0.9;
      this.hairAt = Math.floor(count * 0.6);
      this.bassPace = 1 - Math.exp((-2 * Math.PI * clamp(9000 / voice.throat, 160, 700)) / OUT_RATE);
      this.loudness = 1 / (0.5 + 0.12 * Math.sqrt(voice.throat));
    }

    fillFrame() {
      const { frame, control, count } = this;
      frame[0] = this.power;
      frame[1] = clamp(control.mouth * this.voice.mouth * 2, 0, 2.4) * this.lips;
      frame[2] = control.inflate;
      frame[3] = control.scale;
      frame[4] = control.strain;
      frame[5] = control.f0;
      frame[6] = this.time;
      frame[7] = control.level;
      for (let i = 0; i < SHAPE_POINTS; i++) {
        const spot = Math.min(count - 1, Math.floor(((i + 0.5) / SHAPE_POINTS) * count));
        frame[FRAME_HEAD + i] = Math.sqrt(this.ease[spot] / Math.PI);
      }
      for (let i = 0; i < MOST_ORGANS; i++) frame[FRAME_HEAD + SHAPE_POINTS + i] = this.parts[i] ? this.parts[i].glow : 0;
      return frame;
    }

    move(part) {
      const { right, left, rightNext, leftNext, bend, bendStep, count, keep, hold } = this;
      for (let a = 1; a < count; a++) {
        bend[a] += bendStep[a];
        const w = bend[a] * (right[a - 1] + left[a]);
        rightNext[a] = right[a - 1] - w;
        leftNext[a - 1] = left[a] + w;
      }
      rightNext[0] = left[0] * 0.78;
      leftNext[count - 1] = right[count - 1] * this.end;
      let heard = right[count - 1] * (1 - this.end) * 0.5 * this.exit;
      for (const side of this.tubes) {
        const a = side.spot;
        const press = (2 * (right[a - 1] + left[a] + side.tube.back[0])) / side.sum;
        rightNext[a] = side.over * press - left[a];
        leftNext[a - 1] = side.under * press - right[a - 1];
        const escaped = side.tube.run(side.tube.ease * press - side.tube.back[0]);
        heard += escaped * (side.type === "mouth" ? 1 : 0.8);
        side.tube.power += (Math.abs(escaped) - side.tube.power) * 0.0005;
      }
      for (const { spot, up, down, last, now } of this.boxes) {
        const push = last + (now - last) * part;
        rightNext[spot] += push * up;
        if (spot) leftNext[spot - 1] += push * down;
      }
      rightNext[this.spitAt] += this.spitNow;
      rightNext[this.hairAt] += this.hairNow;
      for (const { spot, now } of this.puddles) { rightNext[spot] += now * 0.5; leftNext[spot - 1] += now * 0.5; }
      for (let i = 0; i < count; i++) {
        right[i] += (rightNext[i] * hold - right[i]) * keep;
        left[i] += (leftNext[i] * hold - left[i]) * keep;
      }
      this.skinHum += (right[count >> 1] + left[count >> 1] - this.skinHum) * 0.03;
      return heard + this.skinHum * 0.045;
    }

    sample() {
      const white = (this.random.uniform() + this.random.uniform() - 1) * 1.6;
      this.noiseLow += (white - this.noiseLow) * 0.42;
      this.noiseSoft += (this.noiseLow - this.noiseSoft) * 0.5;
      const noise = this.noiseSoft * 1.5;
      for (const part of this.boxes) {
        part.last = part.now;
        part.now = part.box.sample(noise, this.breath + this.draught) + (part === this.boxes[0] ? noise * this.draught : 0);
      }
      for (const part of this.puddles) part.now = part.puddle.sample() * part.organ.size * 0.6;
      this.spitNow = noise * this.spit;
      const passing = this.right[this.hairAt];
      this.hairLow += (Math.abs(passing) - this.hairLow) * 0.02;
      const brush = passing > this.hairLow * 1.1 ? passing - this.hairLow * 1.1 : 0;
      this.hairNow = this.hairy * (noise * this.hairLow * 0.8 + brush * (white > 0 ? 0.5 : -0.2));
      this.clock += this.ratio;
      const moves = Math.floor(this.clock);
      this.clock -= moves;
      let sum = 0;
      for (let n = 0; n < moves; n++) sum += this.move((n + 1) / moves);
      if (moves) { this.heardBefore = this.heard; this.heard = sum / moves; }
      let y = this.ratio >= 1 ? this.heard : this.heardBefore + (this.heard - this.heardBefore) * this.clock;
      if (!Number.isFinite(y) || Math.abs(y) > 1e4) { this.right.fill(0); this.left.fill(0); for (const { tube } of this.tubes) { tube.out.fill(0); tube.back.fill(0); } this.heard = this.heardBefore = this.skinHum = this.bass = y = 0; }
      this.bass += (y - this.bass) * this.bassPace;
      y = (y - this.bass * 0.8) * 1.5;
      this.dc = y - this.dcIn + 0.9965 * this.dc;
      this.dcIn = y;
      const loud = this.dc * this.loudness;
      this.power += (Math.abs(loud) - this.power) * 0.002;
      return loud;
    }
  }

  // ─── PERFORMANCE ───

  const SCALE = [0, 2, 4, 7, 9];

  function writeScore(voice, random) {
    const parts = [];
    const spoken = voice.say && voice.say.trim() ? globalThis.Speech.read(voice.say, voice.reads, voice.pace) : null;
    const acted = voice.acted && voice.acted.pitch.length > 1 ? voice.acted : null;
    const bursts = Math.round(clamp(voice.count, 1, 24));
    let time = 0.012;
    const gasp = (after) => {
      if (voice.gasp <= 0) return;
      const seconds = (0.16 + 0.38 * voice.gasp) * random.between(0.8, 1.2);
      parts.push({ gasp: true, from: time, to: time + seconds, pitch: random.between(5, 11), gain: 1 });
      time += seconds + (after ? 0.03 : 0.05);
    };
    if (bursts === 1) gasp(false);
    for (let i = 0; i < bursts && time < 20; i++) {
      const at = bursts > 1 ? i / (bursts - 1) : 0;
      const stretch = 1 + voice.slowdown * at;
      const wide = 0.55 * voice.uneven;
      const wanted = (acted ? acted.seconds : spoken && spoken.seconds ? spoken.seconds : (voice.length / 1000) * random.between(1 - wide, 1 + wide)) * stretch;
      const seconds = clamp(wanted, 0.03, 20);
      const notes = [];
      const many = Math.round(voice.notes);
      if (many > 0) {
        let place = 0;
        let step = random.between(0, 5);
        const reach = voice.noteRange;
        for (let n = 0; n <= many; n++) {
          const free = random.between(-reach, reach);
          step += random.pick([-3, -2, -1, -1, 1, 1, 2, 4]);
          let tuned = 12 * Math.floor(step / 5) + SCALE[((Math.floor(step) % 5) + 5) % 5];
          while (tuned > reach) { tuned -= 12; step -= 5; }
          while (tuned < -reach) { tuned += 12; step += 5; }
          notes.push({ from: place, st: voice.tuned === "free" ? free : Math.abs(tuned) <= reach ? tuned : 0 });
          place += random.between(1 - voice.uneven * 0.8, 1 + voice.uneven * 0.8);
        }
        for (const note of notes) note.from *= seconds / place;
      }
      const breaks = [];
      if (voice.breaks > 0) for (let t = 0; t < seconds;) {
        t += -Math.log(random.uniform() + 1e-6) / (voice.breaks * 7);
        const lasts = random.between(0.025, 0.05 + 0.2 * voice.breaks);
        breaks.push({ from: t, to: t + lasts, st: random.pick([12, 12, -12, 7, 19, -7, 24, -24]), rough: random.uniform() < 0.5 ? 0.7 : 0 });
        t += lasts;
      }
      parts.push({
        from: time, to: time + seconds, notes, breaks, acted, spoken, stretch,
        gain: 10 ** ((-voice.fade * at - random.between(0, 8) * voice.uneven) / 20),
        bend: random.between(-7, 7) * voice.uneven * (bursts > 1 ? 1 : 0.15) + (bursts > 1 ? straight(voice.curveBout, at) : 0),
        accents: spoken ? spoken.events.map(() => random.normal() * (0.8 + voice.chaos * 12)) : null,
      });
      time += seconds;
      if (i < bursts - 1) {
        if (voice.gasp > 0) gasp(true);
        time += (voice.gap / 1000) * stretch * random.between(1 - 0.9 * voice.uneven, 1 + 0.9 * voice.uneven);
      }
    }
    return { parts, seconds: Math.min(time, 24) };
  }

  class Performer {
    constructor(voice, seed) {
      this.random = dice(seed * 7 + 3);
      this.voice = voice;
      this.score = writeScore(voice, this.random);
      this.partAt = 0;
      this.noteSt = 0;
      this.drift = 0;
      this.driftGoal = 0;
      this.event = 0;
      this.wave = 0;
      this.shake = 0;
    }

    at(time) {
      const { voice, score, random } = this;
      const control = AT_REST();
      this.wave += voice.vibratoSpeed * TICK_SECONDS;
      this.shake += voice.trillSpeed * TICK_SECONDS;
      if (random.uniform() < 0.02) this.driftGoal = random.normal() * voice.chaos * 14;
      this.drift += (this.driftGoal - this.drift) * 0.012;
      while (this.partAt < score.parts.length - 1 && time >= score.parts[this.partAt].to) { this.partAt++; this.event = 0; }
      const part = score.parts[this.partAt];
      control.f0 = this.lastPitch || voice.pitch;
      if (time < part.from || time >= part.to) { control.mouth = this.lastMouth ?? 0.3; control.inflate = this.lastSwell ?? 1; return control; }
      const span = part.to - part.from;
      const t = (time - part.from) / span;
      if (part.gasp) {
        const shape = Math.sin(Math.PI * t) ** 0.7;
        control.f0 = voice.pitch * 2 ** ((part.pitch + 5 * t) / 12);
        control.level = shape * 0.1 * voice.gasp;
        control.air = shape * (0.35 + 0.5 * voice.gasp);
        control.mouth = 0.5 + 0.5 * shape;
        control.strain = 0.35;
        control.inflate = 0.5 + 0.7 * t;
        return control;
      }
      let st = straight(voice.curvePitch, t) + part.bend + this.drift;
      let loud = 10 ** (straight(voice.curveLoud, t) / 20);
      let mouth = Math.max(0, straight(voice.curveMouth, t));
      if (part.acted) {
        st = straight(part.acted.pitch, t) + part.bend + this.drift;
        loud = straight(part.acted.loud, t);
        mouth = straight(part.acted.open, t) * 1.6;
        control.air = straight(part.acted.air, t) * loud * 0.8;
      }
      if (part.notes.length) {
        let note = part.notes[0];
        for (const one of part.notes) if (one.from <= t * span) note = one;
        this.noteSt += (note.st - this.noteSt) * (1 - Math.exp(-TICK_SECONDS / Math.max(0.0015, voice.glide / 2500)));
        st += this.noteSt;
      }
      const settle = clamp((t * span - 0.12) / 0.3, 0, 1);
      st += voice.vibrato * Math.sin(2 * Math.PI * this.wave) * (span > 0.4 ? settle : 1);
      if (voice.trill > 0) st += voice.trill * Math.tanh(2.5 * Math.sin(2 * Math.PI * this.shake)) * 0.5;
      control.strain = clamp(voice.strain * straight(voice.curveDamage, t), 0, 1);
      for (const crack of part.breaks) {
        const now = t * span;
        if (now >= crack.from && now < crack.to) { st += crack.st; control.strain = clamp(control.strain + crack.rough, 0, 1); }
      }
      const swellIn = voice.attack / 1000;
      const dieAway = voice.release / 1000;
      const squeeze = Math.min(1, (span * 0.92) / (swellIn + dieAway));
      const rise = clamp((t * span) / Math.max(0.002, swellIn * squeeze), 0, 1);
      const fall = clamp(((1 - t) * span) / Math.max(0.002, dieAway * squeeze), 0, 1);
      loud *= Math.sin((rise * Math.PI) / 2) * Math.sin((fall * Math.PI) / 2) ** 1.3;
      if (part.spoken && part.spoken.seconds) {
        const now = (t * span) / (part.stretch || 1);
        const events = part.spoken.events;
        while (this.event < events.length - 1 && now >= events[this.event].to) this.event++;
        const event = events[this.event];
        const spec = globalThis.Speech.SOUNDS[event.sound];
        const into = clamp((now - event.from) / (event.to - event.from), 0, 1);
        if (spec.rest) { loud = 0; control.speech = { voiced: 0, lips: 0.6 }; } else {
          control.speech = spec;
          if (spec.stop && into > 0.8) { control.speech = { voiced: spec.voiced, hiss: 0.7, lips: 0.5 }; }
        }
        st += part.accents[this.event] + event.tilt + (event.rise || 0) * into;
        if (event.loud) { loud *= 1.7; st += 3; mouth *= 1.3; control.strain = clamp(control.strain + 0.3, 0, 1); } else loud *= 0.8;
      }
      control.f0 = clamp(voice.pitch * 2 ** (st / 12), 3, 6000);
      control.level = clamp(loud * part.gain, 0, 2);
      control.mouth = mouth;
      control.scale = clamp(straight(voice.curveThroat, t), 0.3, 2.5);
      control.inflate = clamp(straight(voice.curveSwell, t), 0, 2);
      this.lastPitch = control.f0;
      this.lastMouth = mouth * 0.6;
      this.lastSwell = control.inflate;
      return control;
    }
  }

  // ─── RENDER ───

  function render(voice) {
    const performer = new Performer(voice, voice.seed);
    const body = new Body(voice, voice.seed);
    const count = Math.round((performer.score.seconds + 0.35) * OUT_RATE);
    const wave = new Float32Array(count);
    const ticks = Math.ceil(count / TICK);
    const motion = new Float32Array(Math.ceil(ticks / FRAME_TICKS) * FRAME_SIZE);
    let peak = 0;
    for (let n = 0; n < ticks; n++) {
      body.tick(performer.at(n * TICK_SECONDS));
      const last = Math.min(count, (n + 1) * TICK);
      for (let i = n * TICK; i < last; i++) {
        const y = body.sample();
        wave[i] = y;
        if (Math.abs(y) > peak) peak = Math.abs(y);
      }
      if (n % FRAME_TICKS === 0) motion.set(body.fillFrame(), (n / FRAME_TICKS) * FRAME_SIZE);
    }
    if (peak > 0) for (let i = 0; i < count; i++) wave[i] /= peak;
    for (let i = 0; i < motion.length; i += FRAME_SIZE) motion[i] /= peak || 1;
    return { wave, motion };
  }

  // ─── LISTENING ───

  class Listener {
    constructor(rate) {
      this.rate = rate;
      this.skip = Math.max(1, Math.round(rate / 11025));
      this.slow = rate / this.skip;
      this.ring = new Float32Array(512);
      this.at = 0;
      this.hold = 0;
      this.held = 0;
      this.sum = 0;
      this.edge = 0;
      this.before = 0;
      this.seen = 0;
      this.now = { pitch: 0, loud: 0, open: 0.5, air: 0 };
    }

    feed(x) {
      this.sum += x * x;
      this.edge += (x - this.before) ** 2;
      this.before = x;
      this.seen++;
      this.held += x;
      if (++this.hold < this.skip) return;
      this.ring[this.at = (this.at + 1) & 511] = this.held / this.skip;
      this.hold = 0;
      this.held = 0;
    }

    hear() {
      const loud = Math.sqrt(this.sum / Math.max(1, this.seen));
      const bright = Math.sqrt(this.edge / Math.max(1e-12, this.sum)) * (this.rate / 44100);
      this.sum = this.edge = this.seen = 0;
      const buffer = new Float32Array(512);
      for (let i = 0; i < 512; i++) buffer[i] = this.ring[(this.at + 1 + i) & 511];
      const low = Math.floor(this.slow / 900);
      const high = Math.min(230, Math.ceil(this.slow / 55));
      let running = 0;
      const curve = new Float32Array(high + 2);
      for (let lag = 1; lag <= high + 1; lag++) {
        let gap = 0;
        for (let i = 0; i < 280; i++) { const d = buffer[511 - i] - buffer[511 - i - lag]; gap += d * d; }
        running += gap;
        curve[lag] = running > 0 ? (gap * lag) / running : 1;
      }
      let best = 0;
      for (let lag = low; lag <= high; lag++) if (curve[lag] < 0.22 && curve[lag] <= curve[lag + 1]) { best = lag; break; }
      const voiced = best > 1 && loud > 0.002;
      if (voiced) {
        const a = curve[best - 1];
        const b = curve[best];
        const c = curve[best + 1];
        const shift = a + c - 2 * b > 1e-9 ? (a - c) / (2 * (a + c - 2 * b)) : 0;
        this.now.pitch = this.slow / (best + clamp(shift, -0.5, 0.5));
      }
      this.now.loud = loud;
      this.now.voiced = voiced;
      this.now.open = clamp((bright - 0.05) / 0.22, 0.12, 1);
      this.now.air = voiced ? 0.05 : 0.7;
      return this.now;
    }
  }

  function traceSound(wave, rate) {
    const ear = new Listener(rate);
    const step = Math.round(rate / 80);
    const heard = [];
    for (let i = 0; i < wave.length; i++) {
      ear.feed(wave[i]);
      if ((i + 1) % step === 0) heard.push({ ...ear.hear() });
    }
    return shapeTrace(heard, step / rate);
  }

  function shapeTrace(heard, seconds) {
    const top = heard.reduce((m, h) => Math.max(m, h.loud), 0);
    if (top < 0.003) return null;
    const first = heard.findIndex((h) => h.loud > top * 0.05);
    const last = heard.findLastIndex((h) => h.loud > top * 0.05);
    const kept = heard.slice(Math.max(0, first - 2), last + 3);
    const pitches = kept.filter((h) => h.voiced).map((h) => h.pitch).sort((a, b) => a - b);
    const home = pitches.length ? pitches[pitches.length >> 1] : 150;
    let st = 0;
    const raw = kept.map((h) => (st = h.voiced ? 12 * Math.log2(h.pitch / home) : st));
    const pitch = raw.map((_, i) => [...raw.slice(Math.max(0, i - 2), i + 3)].sort((a, b) => a - b)[Math.min(2, i)]);
    const tidy = (list) => list.map((v) => Number(v.toFixed(3)));
    return {
      seconds: Number((kept.length * seconds).toFixed(3)), pitch: tidy(pitch),
      loud: tidy(kept.map((h) => (h.loud < top * 0.02 ? 0 : (h.loud / top) ** 0.8))),
      open: tidy(kept.map((h) => h.open)), air: tidy(kept.map((h) => h.air)),
    };
  }

  return { Body, Listener, render, traceSound, shapeTrace, MEDIA, LIQUIDS, REEDS, FRAME_SIZE, FRAME_HEAD, SHAPE_POINTS, MOST_ORGANS, TICK, AT_REST };
})();

if (typeof module !== "undefined") module.exports = globalThis.BodyEngine;
