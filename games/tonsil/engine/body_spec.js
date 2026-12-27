// body_spec.js
const FILLINGS = ["air", "helium", "heavy gas", "water", "honey", "foam"];

// ─── SLIDERS ───

const BODY_SECTIONS = [
  { title: "Voice", controls: [
    { key: "pitch", label: "Pitch", low: 12, high: 2400, inc: 1, start: 110, unit: "Hz", log: true },
    { key: "length", label: "Length", low: 40, high: 8000, inc: 10, start: 1600, unit: "ms", log: true },
    { key: "strain", label: "Strain", low: 0, high: 1, inc: 0.01, start: 0.3 },
    { key: "breath", label: "Breath", low: -60, high: 6, inc: 1, start: -26, unit: "dB" },
    { key: "mouth", label: "Mouth open", low: 0, high: 1, inc: 0.01, start: 0.5 },
    { key: "attack", label: "Swell in", low: 3, high: 1500, inc: 1, start: 80, unit: "ms", log: true },
    { key: "release", label: "Die away", low: 3, high: 2500, inc: 1, start: 250, unit: "ms", log: true } ] },
  { title: "Throat", controls: [
    { key: "throat", label: "Length", low: 4, high: 90, inc: 0.5, start: 20, unit: "cm", log: true },
    { key: "living", label: "Filled with", choices: FILLINGS, start: "air" },
    { key: "sponge", label: "Sponge", low: 0, high: 1, inc: 0.01, start: 0 },
    { key: "hair", label: "Hairs", low: 0, high: 1, inc: 0.01, start: 0 },
    { key: "flesh", label: "Flabby", low: 0, high: 1, inc: 0.01, start: 0.2 },
    { key: "writhe", label: "Writhe", low: 0, high: 1, inc: 0.01, start: 0 },
    { key: "writheSpeed", label: "Writhe speed", low: 0.2, high: 16, inc: 0.1, start: 2, unit: "Hz", log: true } ] },
  { title: "Nerves", controls: [
    { key: "chaos", label: "Chaos", low: 0, high: 0.35, inc: 0.005, start: 0.06 },
    { key: "breaks", label: "Voice breaks", low: 0, high: 1, inc: 0.01, start: 0 },
    { key: "gasp", label: "Gasps", low: 0, high: 1, inc: 0.01, start: 0 },
    { key: "vibrato", label: "Waver", low: 0, high: 5, inc: 0.05, start: 0, unit: "st" },
    { key: "vibratoSpeed", label: "Waver speed", low: 1, high: 20, inc: 0.1, start: 5.2, unit: "Hz" },
    { key: "trill", label: "Trill", low: 0, high: 24, inc: 0.5, start: 0, unit: "st" },
    { key: "trillSpeed", label: "Trill speed", low: 2, high: 60, inc: 0.5, start: 12, unit: "Hz", log: true } ] },
  { title: "Melody and repeats", controls: [
    { key: "notes", label: "Notes", low: 0, high: 24, inc: 1, start: 0 },
    { key: "noteRange", label: "Note range", low: 1, high: 24, inc: 1, start: 7, unit: "st" },
    { key: "glide", label: "Glide", low: 1, high: 400, inc: 1, start: 60, unit: "ms", log: true },
    { key: "tuned", label: "Notes are", choices: ["in tune", "free"], start: "in tune" },
    { key: "count", label: "Bursts", low: 1, high: 24, inc: 1, start: 1 },
    { key: "gap", label: "Gap", low: 0, high: 1000, inc: 5, start: 90, unit: "ms" },
    { key: "uneven", label: "Uneven", low: 0, high: 1, inc: 0.01, start: 0.2 },
    { key: "slowdown", label: "Wind down", low: 0, high: 2, inc: 0.05, start: 0 },
    { key: "fade", label: "Tire out", low: 0, high: 30, inc: 1, start: 0, unit: "dB" } ] },
];

const BODY_CURVES = [
  { key: "curvePitch", label: "Pitch", low: -24, high: 24, start: [0, 3, 1, -2, -6], unit: "st" },
  { key: "curveLoud", label: "Loudness", low: -40, high: 0, start: [0, 0, 0, 0, 0], unit: "dB" },
  { key: "curveMouth", label: "Mouth", low: 0, high: 2, start: [0.3, 1, 1.2, 1, 0.3], unit: "x" },
  { key: "curveThroat", label: "Throat length", low: 0.4, high: 2, start: [1, 1, 1, 1, 1], unit: "x" },
  { key: "curveDamage", label: "Strain", low: 0, high: 1, start: [0.4, 0.8, 1, 1, 1], unit: "x" },
  { key: "curveSwell", label: "Sacs inflate", low: 0, high: 2, start: [0.5, 1, 1.2, 1.1, 0.8], unit: "x" },
  { key: "curveBout", label: "Across bursts", low: -18, high: 18, start: [0, 0, 0, 0, 0], unit: "st" },
];

// ─── ORGANS ───

const AT = { key: "at", label: "Position", low: 0, high: 1, inc: 0.01, start: 0.5 };

const ORGANS = {
  box: { label: "Voice box", colour: "#f08a6c", dials: [
    { key: "reed", label: "Kind", choices: ["cords", "wild cords", "bird", "whistle", "scraper", "flap"], start: "cords" },
    { ...AT, start: 0 },
    { key: "shift", label: "Its pitch", low: -36, high: 36, inc: 0.5, start: 0, unit: "st" },
    { key: "level", label: "Loudness", low: 0, high: 1.5, inc: 0.01, start: 1 },
    { key: "edge", label: "Edge", low: 0, high: 1, inc: 0.01, start: 0.55 },
    { key: "unstable", label: "Unstable", low: 0, high: 1, inc: 0.01, start: 0.15 },
    { key: "will", label: "Own will", low: 0, high: 1, inc: 0.01, start: 0 },
    { key: "late", label: "Late", low: 0, high: 600, inc: 5, start: 0, unit: "ms" } ] },
  sac: { label: "Air sac", colour: "#e8c15a", dials: [
    { ...AT, start: 0.4 },
    { key: "size", label: "Size", low: 0.3, high: 16, inc: 0.1, start: 3, unit: "cm", log: true },
    { key: "neck", label: "Neck", low: 0.1, high: 3, inc: 0.05, start: 0.7, unit: "cm", log: true },
    { key: "fill", label: "Filled with", choices: FILLINGS, start: "air" },
    { key: "skin", label: "Thin skin", low: 0, high: 1, inc: 0.01, start: 0.3 } ] },
  mouth: { label: "Extra mouth", colour: "#6fc3b8", dials: [
    { ...AT, start: 0.6 },
    { key: "size", label: "Tube length", low: 1, high: 50, inc: 0.5, start: 6, unit: "cm", log: true },
    { key: "neck", label: "Width", low: 0.1, high: 4, inc: 0.05, start: 0.8, unit: "cm", log: true },
    { key: "fill", label: "Filled with", choices: FILLINGS, start: "air" } ] },
  tongue: { label: "Tongue", colour: "#e58fb0", dials: [
    { ...AT, start: 0.7 },
    { key: "height", label: "Height", low: 0, high: 1, inc: 0.01, start: 0.5 },
    { key: "size", label: "Fatness", low: 0, high: 1, inc: 0.01, start: 0.4 },
    { key: "flap", label: "Floppy", low: 0, high: 1, inc: 0.01, start: 0 },
    { key: "flapSpeed", label: "Flap speed", low: 1, high: 60, inc: 0.5, start: 22, unit: "Hz", log: true } ] },
  liquid: { label: "Puddle", colour: "#7fb2ea", dials: [
    { key: "liquid", label: "What", choices: ["water", "slime", "honey", "foam"], start: "slime" },
    { ...AT, start: 0.45 },
    { key: "size", label: "Amount", low: 0, high: 1, inc: 0.01, start: 0.6 } ] },
};

function newOrgan(kind, settings = {}) {
  const organ = { type: kind, side: 1 };
  for (const spec of ORGANS[kind].dials) organ[spec.key] = spec.start;
  return { ...organ, ...settings };
}

const box = (reed, settings) => newOrgan("box", { reed, ...settings });
const sac = (at, size, settings) => newOrgan("sac", { at, size, ...settings });
const mouthAt = (at, size, settings) => newOrgan("mouth", { at, size, ...settings });
const tongue = (at, height, settings) => newOrgan("tongue", { at, height, ...settings });
const puddle = (liquid, at, size, settings) => newOrgan("liquid", { liquid, at, size, ...settings });

// ─── CREATURES ───

const HUMAN = [0.75, 0.8, 1.15, 1.25, 1.2, 1.25, 1.3, 1.25];
const NOSE = mouthAt(0.52, 9, { neck: 0.28, side: 1 });

const BODY_CREATURES = {
  "two throated bittern": { pitch: 150, length: 2400, throat: 32, mouth: 0.45, strain: 0.35, breath: -24, attack: 200, release: 500, vibrato: 0.3, radii: [1, 1.4, 2.4, 1.6, 1.8, 2.6, 2, 1.6],
    organs: [box("cords", { edge: 0.4 }), box("wild cords", { shift: 6.5, will: 0.7, level: 0.8, unstable: 0.35, side: -1 }), sac(0.3, 6, { neck: 1.4 }), sac(0.55, 3, { neck: 0.9, side: -1 })], curvePitch: [-7, 2, 5, 1, -10] },
  "bullfrog bladder": { pitch: 95, length: 420, throat: 13, mouth: 0.04, strain: 0.4, breath: -36, attack: 25, release: 140, count: 3, gap: 170, radii: [0.8, 1, 1.4, 1.6, 1.8, 1.8, 1.2, 0.8], flesh: 0.3,
    organs: [box("cords", { edge: 0.75, unstable: 0.35 }), sac(0.55, 5.5, { neck: 1.6, skin: 1 }), sac(0.3, 2.4, { neck: 0.9, skin: 0.8, side: -1 })], curvePitch: [-3, 2, 3, 1, -5], curveSwell: [0.2, 1, 1.7, 1.8, 0.9] },
  "honey windpipe": { pitch: 74, length: 2800, throat: 27, mouth: 0.55, strain: 0.3, breath: -22, attack: 120, release: 400, radii: [1.2, 1.6, 2.2, 2.4, 2, 1.8, 2, 1.8],
    organs: [box("wild cords", { edge: 0.6, unstable: 0.3 }), puddle("honey", 0.42, 0.95), puddle("slime", 0.68, 0.5), tongue(0.75, 0.35, { flap: 0.6, flapSpeed: 9 })], curvePitch: [-2, 3, -1, 2, -7] },
  "drowned calf": { pitch: 130, length: 2600, throat: 40, living: "water", mouth: 0.6, strain: 0.2, breath: -34, attack: 260, release: 700, radii: [1.2, 1.6, 2.4, 3, 2.6, 2.2, 2.4, 2.8], vibrato: 0.5, vibratoSpeed: 3,
    organs: [box("cords", { edge: 0.35 }), sac(0.35, 7, { neck: 1.6, skin: 0.7 }), puddle("water", 0.6, 0.6)], curvePitch: [-9, 2, 6, 3, -14], curveThroat: [1.3, 1, 0.8, 1, 1.6] },
  "helium orphan": { pitch: 340, length: 1500, throat: 12, living: "helium", mouth: 0.6, strain: 0.25, breath: -22, breaks: 0.35, attack: 60, release: 260, radii: HUMAN, gasp: 0.4,
    organs: [box("cords", { edge: 0.5, unstable: 0.2 }), tongue(0.6, 0.45, { size: 0.5 }), NOSE], curvePitch: [-3, 5, 2, 6, -4], writhe: 0.25, writheSpeed: 1.6 },
  "foam leech": { pitch: 60, length: 2600, throat: 22, living: "foam", mouth: 0.7, strain: 0.5, breath: -12, attack: 150, release: 500, radii: [1, 2, 1.2, 2.4, 1.2, 2.4, 1.4, 2], writhe: 0.5, writheSpeed: 1.3,
    organs: [box("flap", { edge: 0.8, unstable: 0.4 }), puddle("foam", 0.5, 0.8), sac(0.7, 3, { fill: "air" })], curvePitch: [0, 7, -2, 5, -9] },
  "hairy cricket": { pitch: 46, length: 520, throat: 7, mouth: 0.6, strain: 0.15, breath: -30, hair: 0.7, count: 5, gap: 120, uneven: 0.25, attack: 40, release: 90, flesh: 0, radii: [0.4, 0.8, 0.5, 1, 0.5, 0.9, 0.6, 1.1],
    organs: [box("scraper", { edge: 0.62 }), box("scraper", { edge: 0.4, shift: 5, at: 0.4, side: -1, level: 0.7 }), sac(0.5, 1.2, { skin: 0.9 })], curvePitch: [-10, 0, 6, 9, 2] },
  "muffled bishop": { pitch: 82, length: 3000, throat: 34, mouth: 0.5, sponge: 0.75, strain: 0.25, breath: -14, attack: 300, release: 700, radii: [1.4, 2, 2.8, 2.6, 2.2, 2.6, 2.4, 1.8], notes: 5, noteRange: 7, glide: 220, vibrato: 0.35,
    organs: [box("cords", { edge: 0.6 }), box("cords", { shift: 7, edge: 0.45, level: 0.7, late: 140, side: -1 }), sac(0.4, 6, { neck: 1.8 })], curvePitch: [0, 1, 1, 0, -3] },
  "many mouthed eel": { pitch: 105, length: 2400, throat: 48, mouth: 0.6, strain: 0.55, breath: -20, attack: 90, release: 420, radii: [1, 1.4, 1.2, 2, 1.3, 2, 1.4, 1.8], writhe: 0.45, writheSpeed: 3.2,
    organs: [box("wild cords", { edge: 0.7, unstable: 0.45 }), box("wild cords", { at: 0.45, shift: -5, unstable: 0.6, will: 0.8, side: -1 }), mouthAt(0.25, 9, { neck: 0.9 }), mouthAt(0.45, 4, { neck: 0.7, side: -1 }), mouthAt(0.7, 15, { neck: 1.1 })], curvePitch: [-5, 6, 1, 8, -8] },
  "heavy gas sow": { pitch: 88, length: 520, throat: 24, living: "heavy gas", mouth: 0.6, strain: 0.7, breath: -16, count: 4, gap: 130, uneven: 0.6, attack: 20, release: 120, gasp: 0.55, radii: [1.2, 1.8, 2.4, 2, 2.4, 2.2, 1.6, 1.8],
    organs: [box("wild cords", { edge: 0.75, unstable: 0.5 }), tongue(0.66, 0.6, { flap: 0.9, flapSpeed: 28, size: 0.5 }), sac(0.35, 4)], curvePitch: [-4, 4, 6, 2, -6] },
  "wriggling grub": { pitch: 240, length: 130, throat: 8, mouth: 0.5, strain: 0.35, breath: -24, count: 11, gap: 50, uneven: 0.8, attack: 6, release: 40, radii: [0.5, 1, 0.6, 1.3, 0.6, 1.2, 0.7, 1], writhe: 0.8, writheSpeed: 7,
    organs: [box("flap", { edge: 0.7 }), box("bird", { shift: 19, level: 0.35, will: 1 }), puddle("slime", 0.5, 0.8), tongue(0.72, 0.5, { flap: 0.8, flapSpeed: 14 })], curvePitch: [-8, 5, 9, 0, 6] },
  "porpoise chorus": { pitch: 176, length: 4200, throat: 26, mouth: 0.4, strain: 0.12, breath: -20, attack: 900, release: 1500, notes: 4, noteRange: 5, glide: 380, vibrato: 0.25, vibratoSpeed: 3.6, radii: [1, 1.6, 2.2, 1.8, 2.4, 1.8, 2.2, 1.4],
    organs: [box("cords", { edge: 0.35 }), box("cords", { shift: 7, late: 260, edge: 0.3, will: 0.12, side: -1 }), box("cords", { shift: 14, late: 480, edge: 0.3, will: 0.15, level: 0.6 }), sac(0.3, 5, { skin: 0.8 }), sac(0.6, 3, { skin: 0.8, side: -1 }), mouthAt(0.5, 11)], curvePitch: [0, 0, 0, 0, -1] },
};

const BEAUTIFUL = {
  "singing widow": { pitch: 440, length: 4200, throat: 14.5, mouth: 0.55, strain: 0.05, breath: -25, attack: 160, release: 700, notes: 7, noteRange: 9, glide: 90, vibrato: 0.38, vibratoSpeed: 5.4, chaos: 0.02, uneven: 0.4, flesh: 0.25, radii: HUMAN,
    organs: [box("cords", { edge: 0.4, unstable: 0 }), tongue(0.33, 0.45, { size: 0.55 }), NOSE], curvePitch: [0, 0, 0, 0, 0], curveLoud: [-6, -1, 0, -2, -8], curveMouth: [0.6, 1, 1.2, 1, 0.6], curveThroat: [1, 1, 1, 1, 1] },
  "sighing lady": { pitch: 300, length: 1500, throat: 14.5, mouth: 0.45, strain: 0, breath: -9, attack: 130, release: 900, gasp: 0.35, chaos: 0.03, flesh: 0.35, radii: HUMAN,
    organs: [box("cords", { edge: 0.18, unstable: 0 }), tongue(0.35, 0.4, { size: 0.6 }), NOSE], curvePitch: [2, 5, 1, -4, -9], curveLoud: [-3, 0, -4, -10, -20], curveMouth: [0.6, 1.2, 1, 0.8, 0.4] },
  "humming nurse": { pitch: 262, length: 4600, throat: 15, mouth: 0, strain: 0, breath: -34, attack: 200, release: 600, notes: 9, noteRange: 7, glide: 130, vibrato: 0.2, chaos: 0.02, uneven: 0.35, flesh: 0.3, radii: HUMAN,
    organs: [box("cords", { edge: 0.36, unstable: 0 }), { ...NOSE, neck: 0.5 }], curvePitch: [0, 0, 0, 0, 0], curveLoud: [-4, 0, -1, 0, -8] },
  "whistling lark": { pitch: 2100, length: 420, throat: 5, mouth: 0.6, strain: 0.02, breath: -40, count: 7, gap: 70, uneven: 0.6, attack: 8, release: 50, notes: 5, noteRange: 10, glide: 14, tuned: "free", trill: 3, trillSpeed: 24, chaos: 0.04, flesh: 0.1, radii: [0.25, 0.3, 0.4, 0.45, 0.4, 0.45, 0.5, 0.6],
    organs: [box("bird", { edge: 0.12, unstable: 0 }), box("bird", { shift: 5, will: 0.8, level: 0.45, edge: 0.1, unstable: 0, late: 40, side: -1 })], curvePitch: [-5, 3, -2, 5, -4] },
  "blackbird bride": { pitch: 620, length: 1300, throat: 11, mouth: 0.55, strain: 0.03, breath: -24, count: 3, gap: 220, uneven: 0.4, attack: 50, release: 320, notes: 6, noteRange: 12, glide: 45, trill: 0, vibrato: 0.5, vibratoSpeed: 6.5, chaos: 0.03, radii: [0.5, 0.7, 0.9, 0.8, 1, 1, 1.1, 1.1],
    organs: [box("cords", { edge: 0.33, unstable: 0 }), box("bird", { shift: 12, level: 0.35, will: 0.3, late: 60, edge: 0.1, unstable: 0, side: -1 }), sac(0.4, 1.4)], curvePitch: [0, 2, 0, 1, -2] },
  "talking lady": { pitch: 225, throat: 14.5, mouth: 0.6, strain: 0.05, breath: -23, attack: 25, release: 120, chaos: 0.04, flesh: 0.25, radii: HUMAN, say: "hello, are you lost?", reads: "English",
    organs: [box("cords", { edge: 0.45, unstable: 0 }), NOSE], curvePitch: [1, 2, 0, -1, -2], curveMouth: [1, 1, 1, 1, 0.9] },
};

function freshBody(overrides = {}) {
  const voice = { engine: "body", seed: 1, say: "", reads: "English", pace: 1, acted: null, radii: [...HUMAN], organs: [box("cords"), sac(0.4, 3)] };
  for (const section of BODY_SECTIONS) for (const control of section.controls) voice[control.key] = control.start;
  for (const curve of BODY_CURVES) voice[curve.key] = [...curve.start];
  const made = structuredClone({ ...voice, ...overrides });
  made.organs = made.organs.filter((organ) => ORGANS[organ.type]).map((organ) => newOrgan(organ.type, organ));
  return made;
}

if (typeof module !== "undefined") module.exports = { BODY_SECTIONS, BODY_CURVES, BODY_CREATURES, BEAUTIFUL, ORGANS, HUMAN, freshBody, newOrgan, tongue };
