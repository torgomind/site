// share.js
import { writeArp } from "./arp.js";
import { TABLES } from "./share_tables.js";
import { scaleById } from "./theory.js";

const VERSION = "4";
const KNOWN = ["1", "2", "3", "4"];
const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const MOST = 400000;
const FRESH = 8;
const LEARN = 24;

// ─── LISTS ───

const SCALE_IDS = "major dorian phrygian lydian mixolydian natural-minor locrian harmonic-minor melodic-minor super-locrian romanian-minor hungarian-minor neapolitan-minor spanish lydian-minor harmonic-major melodic-major enigmatic leading-whole-tone neapolitan-major locrian-major lydian-dominant minor-pentatonic major-pentatonic ritusen egyptian kumoi hirajoshi iwato chinese indian pelog prometheus scriabin jiao in-sen whole-tone augmented augmented-2 hex-major-7 hex-dorian hex-phrygian hex-sus hex-major-6 hex-aeolian blues major-blues todi purvi marva bhairav ahirbhairav murassah zamzam diminished diminished-2 chromatic".split(" ");
const ROLES = ["intro", "verse", "prechorus", "chorus", "bridge", "final", "outro"];
const VOICES = ["tune", "chord", "bass", "drums"];
const OWN_SOUNDS = ["harpsichord", "guitar", "musicbox"];
const KITS = [0, 8, 16, 24, 25, 32, 40, 48];
const DENSITIES = ["sparse", "medium", "busy"];
const WAYS = ["up", "down", "inclusive", "exclusive", "random"];
const PACES = [4, 2, 1];
const CHORD_STYLES = ["ring", "strum", "pick"];
const BASS_STYLES = ["follow", "drone"];
const BEATS = ["Rock", "Pop", "Ballad", "Half time", "Punk", "Hip hop", "Boom bap", "Trip hop", "Break", "Jungle", "Reggae", "Bossa", "Jazz", "Waltz", "March", "Toms", "Folk", "Shaker", "Heartbeat"];
const BEATS_NOW = [...BEATS, "Rolled"];
const SHAPES = ["Steps up", "Steps down", "Arch", "Valley", "Waves", "Echo", "Rocking", "Leaps", "Climbing pairs", "Falling pairs", "Low note", "Late", "Long notes"];
const SMALL = 1024;
const DRUMS = ["b", "c", "o", "h", "t", "l", "r", "s", "k"];
const FORCES = [0.95, 0.72, 0.38, 0.8];
const ORDER = ["filter", "drive", "chorus", "phaser", "delay", "reverb"];
const KNOBS = {
  filter: [["type", "lowpass", ["lowpass", "bandpass", "highpass"]], ["cutoff", 60], ["reso", 25]],
  drive: [["drive", 35], ["tone", 70], ["level", 60]],
  chorus: [["rate", 40], ["depth", 45], ["mix", 50]],
  phaser: [["rate", 35], ["depth", 65], ["mix", 80]],
  delay: [["time", "3", ["1", "2", "3", "4", "6", "8"]], ["feedback", 35], ["mix", 30]],
  reverb: [["type", "hall", ["room", "hall", "plate"]], ["decay", 69], ["mix", 32]],
};
const LONGEST = 24;
const BARS = 8;

// ─── CODER ───

class Coder {
  constructor(state, version = VERSION) {
    this.first = version === "1";
    this.third = Number(version) >= 3;
    this.fourth = Number(version) >= 4;
    this.reading = state !== undefined;
    this.state = state ?? 1n;
    this.steps = [];
    this.models = new Map();
    this.count = 0;
  }

  model(name, size, prior) {
    if (!this.models.has(name)) this.models.set(name, (prior ?? TABLES[name] ?? TABLES[name.split("|")[0]])?.slice() ?? new Array(size).fill(FRESH));
    return this.models.get(name);
  }

  choose(weights, value) {
    if (++this.count > MOST) throw new Error("Too long");
    let total = 0;
    for (const weight of weights) total += weight;
    if (!this.reading) {
      if (!(value >= 0 && value < weights.length) || !weights[value]) throw new Error("Out of range");
      let low = 0;
      for (let i = 0; i < value; i++) low += weights[i];
      this.steps.push([low, weights[value], total]);
      return value;
    }
    const whole = BigInt(total);
    const spot = Number(this.state % whole);
    let low = 0;
    let found = 0;
    while (low + weights[found] <= spot) low += weights[found++];
    this.state = BigInt(weights[found]) * (this.state / whole) + BigInt(spot - low);
    return found;
  }

  pick(name, size, value, prior) {
    const weights = this.model(name, size, prior);
    const found = this.choose(weights, value);
    weights[found] += LEARN;
    return found;
  }

  blend(name, size, other, kinds, value) {
    const weights = this.model(name, size);
    const tones = this.model(other, 4);
    const found = this.choose(weights.map((weight, i) => (kinds[i] < 0 ? weight * 16 : weight * tones[kinds[i]])), value);
    weights[found] += LEARN;
    return found;
  }

  flag(name, value, no = 15, yes = 1) {
    return this.pick(name, 2, value ? 1 : 0, [no * 16, yes * 16]) === 1;
  }

  flat(size, value) {
    if (++this.count > MOST) throw new Error("Too long");
    if (!this.reading) {
      if (!Number.isInteger(value) || value < 0 || value >= size) throw new Error("Out of range");
      this.steps.push([value, 1, size]);
      return value;
    }
    const whole = BigInt(size);
    const found = Number(this.state % whole);
    this.state /= whole;
    return found;
  }

  finish() {
    for (const [low, wide, total] of this.steps.reverse()) {
      const part = BigInt(wide);
      this.state = (this.state / part) * BigInt(total) + BigInt(low) + (this.state % part);
    }
    return this.state;
  }
}

// ─── SONG ───

const listed = (coder, name, list, value, usual, odds) => {
  if (!coder.flag(`${name}?`, value !== usual, ...(coder.first || !odds ? [] : odds))) return usual;
  return list[coder.flat(list.length, list.indexOf(value))];
};

function walkScale(coder, song) {
  const known = SCALE_IDS.includes(song?.scale);
  const spot = coder.pick("scale", SCALE_IDS.length + 1, known ? SCALE_IDS.indexOf(song.scale) : SCALE_IDS.length);
  if (spot < SCALE_IDS.length) return { scale: SCALE_IDS[spot], notes: null };
  const notes = [0];
  for (let i = 1; i < 12; i++) if (coder.flat(2, song?.notes.includes(i) ? 1 : 0)) notes.push(i);
  if (notes.length < 2) throw new Error("No scale");
  return { scale: "custom", notes };
}

function walkMeter(coder, meter) {
  const unit = coder.pick("unit", 2, meter?.unit === 8 ? 1 : 0) ? 8 : 4;
  const beats = coder.pick(`beats${unit}`, 14, meter?.beats - 2) + 2;
  if (beats < 4) return { beats, unit, groups: [beats] };
  const groups = [];
  for (let left = beats; left > 0; left -= groups.at(-1)) {
    if (left < 5 && left !== 4) groups.push(left);
    else groups.push(left === 4 ? 2 : coder.pick(`group${unit}${beats}`, 2, meter?.groups[groups.length] - 2) + 2);
  }
  return { beats, unit, groups };
}

function walkSpeed(coder, speed) {
  const tidy = speed % 5 === 0 && speed >= 80 && speed <= 140;
  if (!coder.flag("speed", !tidy, 3, 1)) return coder.flat(13, (speed - 80) / 5) * 5 + 80;
  return coder.flat(151, speed - 50) + 50;
}

function walkText(coder, text) {
  const bytes = text === undefined ? null : new TextEncoder().encode(text);
  const count = coder.flat(256, bytes?.length);
  const found = Uint8Array.from({ length: count }, (_, i) => coder.flat(256, bytes?.[i]));
  return new TextDecoder("utf-8", { fatal: true }).decode(found);
}

function walkSound(coder, sound, voice, before) {
  const drums = voice === "drums";
  const [family, number] = sound?.split("/") ?? [];
  const kinds = drums ? [["kit"], [160, 16]] : [[...OWN_SOUNDS, "same", "gm"], [96, 32, 32, 32, 128, 16]];
  let kind = -1;
  if (sound) kind = !drums && sound === before ? 3 : kinds[0].indexOf(family);
  if (sound && kind < 0) kind = kinds[0].length;
  const found = kinds[0][coder.pick(drums ? "kit" : `sound${before === undefined}`, kinds[1].length, kind, before === undefined && !drums ? [160, 32, 32, 0, 128, 16] : coder.first || drums ? kinds[1] : [8, 8, 8, 8, 160, 16])];
  if (found === "same") return before;
  if (found === "kit") return `kit/${KITS[coder.pick("kits", KITS.length, KITS.indexOf(Number(number)), [coder.first ? 128 : 32, 16, 16, 16, 16, 16, 16, 16])]}`;
  if (found === "gm") return `gm/${coder.flat(128, Number(number))}`;
  if (found) return found;
  const text = walkText(coder, sound);
  if (!/^sf2\/.+\/\d+\/\d+$/.test(text)) throw new Error("No sound");
  return text;
}

function walkBand(coder, band) {
  const made = {};
  let before;
  for (const voice of VOICES) {
    const own = band?.[voice];
    const sound = walkSound(coder, own?.sound, voice, before);
    const level = Math.round((own?.level ?? 1) * 100);
    made[voice] = { sound, level: coder.flag("level", level !== 100, 3, 1) ? coder.flat(151, level) / 100 : 1 };
    if (coder.flag(`used${voice}`, own?.used, ...(voice === "tune" || !coder.first ? [1, 31] : [1, 1]))) made[voice].used = true;
    if (voice === "drums") made[voice].wet = coder.flag("wet", own?.wet, 5, 1);
    else before = sound;
  }
  return made;
}

function walkEffects(coder, fx) {
  const made = { order: ORDER };
  if (coder.flag("order", fx && fx.order.join() !== ORDER.join())) {
    const left = ORDER.slice();
    made.order = ORDER.map((_, i) => left.splice(coder.flat(left.length, left.indexOf(fx?.order[i])), 1)[0]);
  }
  for (const id of ORDER) {
    const own = fx?.[id];
    made[id] = { on: coder.flag(`on${id}`, own?.on, ...(id === "reverb" ? [1, 7] : [5, 1])) };
    const changed = coder.flag(`knobs${id}`, own && KNOBS[id].some(([key, usual]) => own[key] !== usual), ...(made[id].on && id !== "reverb" ? [1, 1] : [7, 1]));
    for (const [key, usual, options] of KNOBS[id]) {
      if (!changed || !coder.flag("knob", own?.[key] !== usual, 1, 1)) made[id][key] = usual;
      else made[id][key] = options ? options[coder.flat(options.length, options.indexOf(own?.[key]))] : coder.flat(101, own?.[key]);
    }
  }
  return made;
}

function walkForm(coder, form) {
  const made = [];
  let last = "start";
  while (made.length < LONGEST) {
    const spot = coder.pick(`form${last}`, ROLES.length + 1, form && (made.length < form.length ? ROLES.indexOf(form[made.length]) : ROLES.length));
    if (spot === ROLES.length) break;
    last = ROLES[spot];
    made.push(last);
  }
  if (!made.length) throw new Error("No form");
  return made;
}

function walkChords(coder, chords) {
  const made = [];
  let last = "s";
  while (made.length < 8) {
    const spot = coder.pick(`chord${last}|${made.length === 4}`, 8, chords && (chords[made.length] ?? 7));
    if (spot === 7) break;
    last = spot;
    made.push(spot);
  }
  if (!made.length) throw new Error("No chords");
  return made;
}

// ─── NOTES ───

const barOf = (list, bar) => (list.length <= 4 ? (list.length === 1 ? list[0] : list.length === 2 ? list[Math.floor((bar % 4) / 2)] : list[Math.min(bar % 4, list.length - 1)]) : list[Math.min(bar, list.length - 1)]);
const BACK = [0, 4, 1, 2, 3, 5, 6, 7];
const near = (value, most) => Math.max(-most, Math.min(most, value));
const WIDE = 12;

function walkLine(coder, line, { size, beat, density, chords, scaleSize, first }) {
  const total = size * BARS;
  const own = coder.flag("own", line?.some((note) => note.own), 7, 1);
  const bars = line && Array.from({ length: BARS }, () => []);
  line?.forEach((note) => {
    const bar = Math.floor(note.at / size);
    if (!bars[bar]) throw new Error("Out of range");
    bars[bar].push({ in: note.at - bar * size, length: note.length, step: note.step, own: Boolean(note.own) });
  });
  const made = [];
  const key = (bar, whole) => bar.map((note) => (whole ? [note.in, note.length, note.step, note.own] : [note.in, note.length]).join()).join(";");
  const twin = (bar, whole) => (bars ? Math.max(0, BACK.findIndex((back) => back && bar >= back && key(made[bar - back], whole) === key(bars[bar], whole))) : undefined);
  const refer = (name, bar, whole) => {
    if (!bar) return null;
    const back = BACK[coder.pick(`${name}${bar}`, BACK.length, twin(bar, whole))];
    if (back > bar) throw new Error("Out of range");
    return back ? made[bar - back] : null;
  };
  let last = first;
  let move = 0;
  let spill = 0;
  for (let bar = 0; bar < BARS; bar++) {
    const same = refer("same", bar, true);
    const base = bar * size;
    if (same) {
      if (same.some((note) => base + note.in + note.length > total)) throw new Error("Out of range");
      made.push(same);
    } else {
      const wanted = bars?.[bar];
      const pattern = refer("rhythm", bar, false);
      if (pattern?.some((note) => base + note.in + note.length > total)) throw new Error("Out of range");
      const notes = pattern ? pattern.map((note) => ({ in: note.in, length: note.length })) : walkRhythm(coder, wanted, { size, beat, density, total: total - base, spill });
      const root = barOf(chords, bar);
      notes.forEach((note, i) => {
        const strong = note.in === 0 ? "a" : note.in % beat === 0 ? "b" : "c";
        const echo = pattern && i ? near(pattern[i].step - pattern[i - 1].step, 4) : null;
        const range = last < first - 3 ? "l" : last > first + 3 ? "h" : "m";
        const kinds = Array.from({ length: WIDE * 2 + 2 }, (_, spot) => (spot > WIDE * 2 || scaleSize !== 7 ? -1 : [0, 2, 4].indexOf((((last + spot - WIDE - root) % 7) + 7) % 7) + 1));
        const step = wanted?.[i].step;
        const far = wanted && Math.abs(step - last) > WIDE;
        const spot = coder.blend(echo === null ? `move${near(move, 2)}|${range}` : `echo${echo}|${near(move, 1)}`, WIDE * 2 + 2, `tone${strong}`, kinds, wanted && (far ? WIDE * 2 + 1 : step - last + WIDE));
        note.step = spot > WIDE * 2 ? coder.flat(128, step + 64) - 64 : last + spot - WIDE;
        note.own = own && coder.flag("mine", wanted?.[i].own, 1, 1);
        move = note.step - last;
        last = note.step;
      });
      made.push(notes);
    }
    const end = made[bar].at(-1);
    if (end) last = end.step;
    spill = end ? Math.max(0, end.in + end.length - size) : Math.max(0, spill - size);
  }
  return made.flatMap((notes, bar) => notes.map((note) => ({ at: bar * size + note.in, length: note.length, step: note.step, ...(note.own ? { own: true } : {}) })));
}

const END = 13;
const ELSEWHERE = 14;
const LONG = 16;

function walkRhythm(coder, wanted, { size, beat, density, total, spill }) {
  const notes = [];
  let cursor = Math.min(size, spill);
  let before = 0;
  while (true) {
    const next = wanted?.[notes.length];
    const left = size - cursor;
    const gap = next ? next.in - cursor : 0;
    const mark = `${cursor % beat}${left === 0 ? "x" : left <= beat ? "s" : "l"}`;
    const token = coder.pick(`gap${mark}|${density[0]}`, ELSEWHERE + 1, wanted && (!next ? END : gap >= 0 && gap < END ? gap : ELSEWHERE));
    if (token === END) return notes;
    const at = token === ELSEWHERE ? coder.flat(size, next?.in) : cursor + token;
    if (at >= size) throw new Error("Out of range");
    const room = Math.min(size - at, 2 * beat);
    const long = coder.pick(`long${beat}.${at % beat}.${room}|${density[0]}${Math.min(before, 9)}`, LONG + 1, next && (next.length <= LONG ? next.length - 1 : LONG));
    const length = long === LONG ? coder.flat(total - at, next?.length - 1) + 1 : long + 1;
    if (at + length > total) throw new Error("Out of range");
    notes.push({ in: at, length });
    before = length;
    cursor = Math.min(size, at + length);
  }
}

// ─── DRUMS ───

function walkHits(coder, hits, { size, beat }) {
  const grid = hits && new Map(hits.map((hit) => [`${hit.at}${hit.drum}`, hit.loud]));
  const made = [];
  const set = new Map();
  const used = DRUMS.filter((drum) => coder.flag("kitused", hits?.some((hit) => hit.drum === drum), 1, 1));
  for (const drum of used) {
    for (let at = 0; at < size * BARS; at++) {
      const loud = grid?.get(`${at}${drum}`);
      const past = (back) => (at < back ? "n" : (set.get(`${at - back}${drum}`) ?? "o"));
      const near = `${at % beat === 0 ? 2 : at % 2 === 0 ? 1 : 0}${past(size)}${past(size * 2)}`;
      if (!coder.flag(`hit${near}${past(size) === "n" ? past(beat) : ""}`, loud !== undefined, past(size) === "n" ? 3 : past(size) === "o" ? 15 : 1, past(size) === "n" ? 1 : past(size) === "o" ? 1 : 15)) continue;
      const force = coder.pick(`force${drum}${typeof past(size) === "number" ? past(size) : ""}`, FORCES.length, loud && Math.max(0, FORCES.indexOf(loud)));
      set.set(`${at}${drum}`, force);
      made.push({ at, drum, loud: FORCES[force] });
    }
  }
  return made.sort((a, b) => a.at - b.at || DRUMS.indexOf(a.drum) - DRUMS.indexOf(b.drum));
}

// ─── SECTIONS ───

function walkPart(coder, part, song, before) {
  const { meter, scaleSize } = song;
  const beat = meter.unit === 8 ? 2 : 4;
  const size = meter.beats * beat;
  const past = before.at(-1);
  const twin = (key) => {
    if (!before.length) return null;
    const spot = coder.reading ? undefined : before.findIndex((other) => JSON.stringify(other[key]) === JSON.stringify(part[key]));
    if (!coder.flag(`twin${key}`, spot >= 0, 15, 1)) return null;
    return before[coder.flat(before.length, spot)][key];
  };
  const made = {};
  made.density = DENSITIES[coder.pick("density", 3, part && DENSITIES.indexOf(part.density))];
  made.chords = twin("chords") ?? walkChords(coder, part?.chords);
  const settings = { size, beat, chords: made.chords, scaleSize, density: made.density };
  made.tune = twin("tune") ?? walkLine(coder, part?.tune, { ...settings, first: scaleSize });
  if (!coder.first) made.shape = coder.flag("shape", part?.shape, 3, 1) ? SHAPES[coder.flat(SHAPES.length, SHAPES.indexOf(part?.shape))] : "";
  made.mode = coder.flag("mode", part?.mode === "arp", coder.first ? 7 : 3, 1) ? "arp" : "tune";
  const plain = !coder.flag("arp", part && (part.way !== "up" || part.pace !== 2 || part.octaves !== 1 || part.touched), made.mode === "arp" ? 1 : 15, made.mode === "arp" && !coder.first ? 15 : 1);
  made.way = plain ? "up" : WAYS[coder.flat(WAYS.length, WAYS.indexOf(part?.way))];
  made.pace = plain ? 2 : PACES[coder.flat(PACES.length, PACES.indexOf(part?.pace))];
  made.octaves = plain ? 1 : coder.flat(4, part?.octaves - 1) + 1;
  made.touched = !plain && coder.flag("touched", part?.touched, 3, 1);
  const small = !coder.first && made.way === "random" && !made.touched && coder.flag("small", part?.seed < SMALL, 1, 3);
  if (small) made.seed = coder.flat(SMALL, part?.seed);
  else made.seed = made.way === "random" && !made.touched ? coder.flat(65536, part && Math.floor(part.seed / 65536)) * 65536 + coder.flat(65536, part?.seed % 65536) : 1;
  made.arp = made.touched ? walkLine(coder, part?.arp, { ...settings, first: 0 }) : writeArp(made, scaleSize, size);
  for (const key of ["shift", "chordShift", "bassShift"]) made[key] = listed(coder, "shift", [-2, -1, 0, 1, 2], part?.[key], past?.[key] ?? 0);
  made.chord = listed(coder, "chordstyle", CHORD_STYLES, part?.chord, past?.chord ?? "ring", [1, 1]);
  made.bass = listed(coder, "bassstyle", BASS_STYLES, part?.bass, past?.bass ?? "follow", [2, 1]);
  made.drums = coder.fourth
    ? listed(coder, "beat", BEATS_NOW, part?.drums, past?.drums ?? "Rolled", [3, 1])
    : listed(coder, "beat", BEATS, part?.drums, past?.drums ?? "Rock", [1, 7]);
  made.hits = coder.flag("hits", part?.hits, ...(made.drums === "Rolled" ? [1, 15] : [7, 1])) ? (twin("hits") ?? walkHits(coder, part?.hits, settings)) : null;
  for (const voice of VOICES) {
    const usual = past ? past[`${voice}Muted`] : coder.first && voice !== "tune";
    made[`${voice}Muted`] = coder.flag(past ? "mute" : `mute${voice}`, part && part[`${voice}Muted`] !== usual, ...(past || voice === "tune" || !coder.first ? [7, 1] : [1, 1])) ? !usual : usual;
  }
  return made;
}

function walkSong(coder, song) {
  const made = { tonic: coder.flat(12, song?.tonic) };
  const { scale, notes } = walkScale(coder, song);
  Object.assign(made, { scale, notes: notes ?? scaleById(scale)?.notes });
  made.meter = walkMeter(coder, song?.meter);
  made.speed = walkSpeed(coder, song?.speed);
  made.band = walkBand(coder, song?.band);
  made.fx = walkEffects(coder, song?.fx);
  made.form = walkForm(coder, song?.form);
  made.parts = {};
  const roles = ROLES.filter((role) => made.form.includes(role));
  const done = [];
  for (const role of roles) {
    made.parts[role] = walkPart(coder, song?.parts[role], { meter: made.meter, scaleSize: made.notes.length }, done);
    done.push(made.parts[role]);
  }
  made.locks = {};
  if (coder.flag("locks", song && Object.values(song.locks).some(Boolean), coder.first ? 7 : coder.third ? 3 : 1, 1)) {
    const pieces = coder.first ? ["chords", "tune"] : ["chords", "tune", "bass", "drums"];
    const sounds = coder.first ? [] : VOICES.map((voice) => `sound.${voice}`);
    const whole = coder.third ? ["form", "effects"] : [];
    for (const key of ["key", "scale", "time", "speed", ...whole, ...sounds, ...roles.flatMap((role) => pieces.map((piece) => `${role}.${piece}`))]) {
      const started = !coder.first && !coder.third && ["scale", "time"].includes(key);
      if (coder.flag(started ? `lock${key}` : "lock", song?.locks[key], coder.first || started ? 1 : 7, started ? 3 : 1)) made.locks[key] = true;
    }
  }
  if (coder.third && coder.flag("wild", song?.wild, 3, 1)) made.wild = coder.flat(255, song?.wild - 1) + 1;
  if (coder.flag("lengths", song && roles.some((role) => song.parts[role].bars), 3, 1)) {
    for (const role of roles) {
      const bars = coder.flat(BARS, (song?.parts[role].bars ?? BARS) - 1) + 1;
      if (bars !== BARS) made.parts[role] = { ...made.parts[role], bars };
    }
  }
  return made;
}

// ─── CODE ───

function check(text) {
  let sum = 7;
  for (const letter of text) sum = (sum * 67 + letter.charCodeAt(0)) % 3844;
  return LETTERS[Math.floor(sum / 62)] + LETTERS[sum % 62];
}

export function writeCode(song) {
  const coder = new Coder();
  walkSong(coder, song);
  let state = coder.finish();
  let body = "";
  for (; state; state /= 62n) body = LETTERS[Number(state % 62n)] + body;
  return VERSION + body + check(VERSION + body);
}

export function readCode(code) {
  const version = code[0];
  const body = code.slice(1, -2);
  if (!/^[0-9A-Za-z]{4,}$/.test(code) || !KNOWN.includes(version) || check(version + body) !== code.slice(-2)) throw new Error("Bad code");
  let state = 0n;
  for (const letter of body) state = state * 62n + BigInt(LETTERS.indexOf(letter));
  const coder = new Coder(state, version);
  const song = walkSong(coder);
  if (coder.state !== 1n) throw new Error("Bad code");
  return song;
}

export { Coder, walkSong };
