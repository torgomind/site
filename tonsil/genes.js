// genes.js
const PLANS = ["pet", "biped", "bird", "blob", "slug", "worm", "stalker", "tentacles", "flower", "floater", "insect"];
const MOUTH_STYLES = ["cat", "smile", "beak", "slit", "lamprey", "maw", "lips"];
const GROWTH_KINDS = ["none", "hair", "quill", "polyp", "leaf", "frond", "barnacle", "bud", "sucker"];
const PATTERNS = ["plain", "belly", "spots", "stripes", "marble", "patches"];
const HATS = ["none", "pointed", "brimmed", "pot", "bonnet", "mitre", "stack", "mushroom"];
const ROBES = ["none", "cloak", "poncho", "robe"];

const TRAIT_DIALS = [
  { key: "plan", label: "Body", choices: PLANS, tip: "The basic build." },
  { key: "size", label: "Size", low: 0.55, high: 1.7, inc: 0.01, tip: "Follows the length of the throat." },
  { key: "plump", label: "Plumpness", low: 0.5, high: 1.7, inc: 0.01, tip: "Thin and leggy, or a dumpling." },
  { key: "head", label: "Head", low: 0.5, high: 1.8, inc: 0.01, tip: "Big heads look like babies." },
  { key: "limbs", label: "Limb pairs", low: 1, high: 6, inc: 1, tip: "How many legs, feelers or tentacles." },
  { key: "reach", label: "Limb length", low: 0.4, high: 2, inc: 0.01, tip: "Stubby or spindly." },
  { key: "lopsided", label: "Lopsided", low: 0, high: 1, inc: 0.01, tip: "Uneven limbs, lumps and a crooked head." },
  { key: "eyes", label: "Eyes", low: 0, high: 9, inc: 1, tip: "None is allowed." },
  { key: "eyeSize", label: "Eye size", low: 0.3, high: 2, inc: 0.01, tip: "Big is cute until it isn't." },
  { key: "eyeOpen", label: "Eyelids", low: 0.35, high: 1.25, inc: 0.01, tip: "Half asleep, or staring." },
  { key: "oddEyes", label: "Odd eyes", low: 0, high: 1, inc: 1, tip: "Every eye comes from a different animal." },
  { key: "stalks", label: "Eye stalks", low: 0, high: 1, inc: 0.01, tip: "Puts the eyes up on stalks." },
  { key: "mouthStyle", label: "Mouth", choices: MOUTH_STYLES, tip: "The shape of the main mouth." },
  { key: "mouthSize", label: "Mouth size", low: 0.4, high: 2, inc: 0.01, tip: "How wide it goes." },
  { key: "teeth", label: "Teeth", low: 0, high: 1, inc: 0.01, tip: "None, or far too many." },
  { key: "fur", label: "Fur", low: 0, high: 1, inc: 0.01, tip: "Soft fluff all over." },
  { key: "growth", label: "Growths", choices: GROWTH_KINDS, tip: "What sprouts from the skin." },
  { key: "growthAmount", label: "How many", low: 0, high: 1, inc: 0.01, tip: "How thickly they grow." },
  { key: "growthSize", label: "How long", low: 0.3, high: 2.5, inc: 0.01, tip: "How far they stick out." },
  { key: "wet", label: "Wetness", low: 0, high: 1, inc: 0.01, tip: "Dry and matte, or dripping." },
  { key: "bumpy", label: "Bumpiness", low: 0, high: 1, inc: 0.01, tip: "How deep the skin texture goes." },
  { key: "skinMix", label: "Weird skin", low: 0, high: 1, inc: 0.01, tip: "How much of the weird CD texture shows." },
  { key: "skinScale", label: "Skin scale", low: 0.4, high: 4, inc: 0.01, tip: "Large blotches or fine detail." },
  { key: "pattern", label: "Markings", choices: PATTERNS, tip: "How the second skin is laid out." },
  { key: "hue", label: "Hue", low: 0, high: 1, inc: 0.005, tip: "Turns every colour around the wheel." },
];
const CULTURE_DIALS = [
  { key: "hat", label: "Hat", choices: HATS, tip: "A sign of civilisation." },
  { key: "robe", label: "Robe", choices: ROBES, tip: "For the well dressed." },
  { key: "scarf", label: "Scarf", low: 0, high: 1, inc: 1, tip: "Off or on." },
  { key: "trousers", label: "Trousers", low: 0, high: 1, inc: 1, tip: "Off or on." },
  { key: "gloves", label: "Gloves", low: 0, high: 1, inc: 1, tip: "Off or on." },
  { key: "boots", label: "Boots", low: 0, high: 1, inc: 1, tip: "Off or on." },
  { key: "staff", label: "Lantern staff", low: 0, high: 1, inc: 1, tip: "Off or on." },
];

// ─── READING THE VOICE ───

function readVoice(voice) {
  const boxes = voice.organs.filter((organ) => organ.type === "box");
  const reed = (kind) => boxes.filter((organ) => organ.reed === kind).reduce((sum, organ) => sum + Math.min(1, organ.level), 0);
  const count = (kind) => voice.organs.filter((organ) => organ.type === kind).length;
  const spouts = voice.organs.filter((organ) => organ.type === "mouth" && organ.neck >= 0.34);
  const wetness = voice.organs.filter((organ) => organ.type === "liquid").reduce((sum, organ) => sum + organ.size, 0);
  const shaky = boxes.reduce((most, organ) => Math.max(most, organ.unstable * Math.min(1, organ.level)), 0);
  const thickFill = { air: 0, helium: -0.1, "heavy gas": 0.22, water: 0.05, honey: 0.18, foam: 0.26 }[voice.living] || 0;
  const pure = hold(1 - shaky * 2.2 - voice.strain * 1.2, 0, 1) * (reed("cords") + reed("bird") > 0.5 ? 1 : 0);
  let horror = 0.18 + shaky * 0.75 + voice.strain * 0.4 + wetness * 0.2 + voice.writhe * 0.3 + voice.breaks * 0.2 + spouts.length * 0.09 + thickFill;
  horror += reed("wild cords") * 0.22 + reed("flap") * 0.16 + reed("scraper") * 0.14 + voice.sponge * 0.12 + voice.hair * 0.1 + (voice.pitch < 110 ? 0.16 : 0) - pure * 0.4 - (voice.pitch > 200 ? 0.12 : 0);
  horror = hold(horror, 0, 1);
  const human = hold(1 - voice.radii.reduce((sum, r, i) => sum + Math.abs(r - HUMAN[i]), 0) / 3, 0, 1) * (voice.throat > 10 && voice.throat < 20 ? 1 : 0.3) * (reed("cords") > 0.5 ? 1 : 0);
  return { horror, human, reed, spouts, wetness, sacs: voice.organs.filter((organ) => organ.type === "sac"), tongues: count("tongue"), speaks: Boolean(voice.say && voice.say.trim()) };
}

const moodOf = (horror) => (horror < 0.3 ? "sweet" : horror < 0.62 ? "odd" : "horrid");

function chooseSkin(dice, mood) {
  return dice.pick(dice.odds(0.5) ? SKINS.hand[mood] : SKINS.all[mood])[0];
}

const GRISLY_EYES = ["beast_08", "beast_24", "beast_26", "beast_47", "beast_50", "beast_54", "beast_58", "beast_62", "glass_22", "human_06", "human_07", "human_08", "human_09"];

function chooseEye(dice, mood, plan) {
  if (plan === "insect" && dice.odds(0.6)) return dice.pick(EYES.filter((eye) => eye.startsWith("insect")));
  return dice.pick(mood === "sweet" ? EYES.filter((eye) => !GRISLY_EYES.includes(eye)) : EYES);
}

// ─── GROWING A GENOME ───

function growTraits(voice, seed) {
  const dice = seededDice(seed * 31 + 7);
  const heard = readVoice(voice);
  const { horror, reed } = heard;
  const mood = moodOf(horror);
  const sweet = mood === "sweet";
  const weights = {
    pet: sweet ? 3 : 0.6, biped: 0.7 + heard.human * 1.5 + (heard.speaks ? 6 : 0), bird: reed("bird") * 5 + 0.1, blob: (sweet ? 2.4 : 0.7) + heard.wetness * 0.5,
    slug: 0.4 + heard.wetness * 1.6 + (voice.living === "honey" ? 4 : 0), worm: horror * 1.3 + voice.writhe * 3.5, stalker: horror * 2 + (voice.throat > 30 ? 1 : 0),
    tentacles: horror * 1.6 + (voice.living === "water" ? 2 : 0), flower: heard.spouts.length * 1.1 + horror * 0.8, floater: voice.living === "helium" ? 7 : voice.living === "water" ? 3 : 0.12, insect: reed("scraper") * 8 + 0.1,
  };
  let left = dice.between(0, Object.values(weights).reduce((a, b) => a + b));
  const plan = PLANS.find((one) => (left -= weights[one]) <= 0) || "blob";
  const eyeless = horror > 0.6 && dice.odds(0.45);
  const growth = voice.hair > 0.15 ? "hair" : voice.sponge > 0.3 ? "barnacle" : sweet ? dice.pick(["none", "none", "bud", "leaf", "frond"]) : dice.pick(GROWTH_KINDS);
  const traits = {
    plan, horror: Number(horror.toFixed(3)), mood,
    size: hold(0.62 + Math.log2(voice.throat / 5) * 0.24, 0.6, 1.6),
    plump: hold(dice.between(0.85, 1.3) + (sweet ? 0.15 : 0) - (horror > 0.6 ? dice.between(0, 0.45) : 0), 0.5, 1.7),
    head: hold(sweet ? dice.between(1.1, 1.5) : dice.between(0.65, 1.15), 0.5, 1.8),
    limbs: plan === "stalker" ? dice.whole(2, 4) : plan === "tentacles" || plan === "floater" ? dice.whole(3, 5) : plan === "flower" ? dice.whole(2, 4) : plan === "pet" && horror > 0.4 ? dice.whole(2, 4) : plan === "worm" ? dice.whole(1, 6) : sweet ? 2 : dice.whole(1, 3),
    reach: sweet ? dice.between(0.6, 0.95) : dice.between(0.75, 1.55),
    lopsided: hold((horror - 0.3) * 1.1 + dice.bell() * 0.15, 0, 1),
    eyes: eyeless ? 0 : sweet ? 2 : dice.pick(horror > 0.6 ? [1, 3, 4, 5, 7, 9] : [1, 2, 2, 2, 3, 4]),
    eyeSize: sweet ? dice.between(0.85, 1.65) : dice.between(0.45, 1.4), eye: chooseEye(dice, mood, plan), eyeOpen: sweet ? dice.between(0.8, 1.2) : dice.between(0.55, 1.2), oddEyes: mood === "horrid" && dice.odds(0.35) ? 1 : 0,
    stalks: plan === "slug" || (!sweet && dice.odds(0.22)) ? dice.between(0.4, 1) : 0,
    mouthStyle: plan === "bird" || (reed("bird") > 0.5 && plan !== "biped") ? "beak" : sweet ? dice.pick(["cat", "cat", "smile"]) : reed("flap") > 0.4 ? "lips" : heard.speaks ? dice.pick(["smile", "lips", "slit"]) : dice.pick(horror > 0.6 ? ["lamprey", "maw", "slit", "lips"] : ["smile", "slit", "lips", "beak", "cat"]),
    mouthSize: hold(0.55 + voice.mouth * 0.8 + dice.bell() * 0.2, 0.4, 2), teeth: sweet ? (dice.odds(0.3) ? 0.15 : 0) : hold(horror * dice.between(0.3, 1.3), 0, 1),
    fur: sweet && dice.odds(0.55) ? dice.between(0.35, 0.8) : dice.odds(0.16) ? dice.between(0.3, 0.9) : 0,
    growth, growthAmount: growth === "hair" ? Math.max(voice.hair, 0.4) : dice.between(0.25, 0.85), growthSize: dice.between(0.6, sweet ? 1.1 : 1.8),
    wet: hold(heard.wetness * 0.5 + (voice.living === "water" || voice.living === "honey" ? 0.6 : 0) + dice.between(0, sweet ? 0.45 : 0.9), 0, 1),
    bumpy: sweet ? dice.between(0.15, 0.4) : dice.between(0.5, 1), skinMix: sweet ? dice.between(0.5, 0.85) : dice.between(0.7, 1), skinScale: dice.between(0.8, 2.2),
    pattern: dice.pick(sweet ? ["belly", "belly", "spots", "patches"] : PATTERNS), hue: 0,
    skinOne: chooseSkin(dice, mood), skinTwo: chooseSkin(dice, dice.odds(0.3) ? "odd" : mood), colour: Number(dice.uniform().toFixed(3)),
    hat: "none", robe: "none", scarf: 0, trousers: 0, gloves: 0, boots: 0, staff: 0,
  };
  if (heard.speaks) dressUp(traits, dice);
  for (const dial of TRAIT_DIALS) if (dial.inc) traits[dial.key] = Number(hold(traits[dial.key], dial.low, dial.high).toFixed(3));
  return traits;
}

function dressUp(traits, dice) {
  traits.hat = dice.pick(HATS.slice(1));
  traits.robe = dice.pick(["none", "cloak", "cloak", "poncho", "robe"]);
  traits.scarf = dice.odds(0.45) ? 1 : 0;
  traits.trousers = traits.robe !== "robe" && dice.odds(0.6) ? 1 : 0;
  traits.gloves = dice.odds(0.5) ? 1 : 0;
  traits.boots = dice.odds(0.55) ? 1 : 0;
  traits.staff = dice.odds(0.35) ? 1 : 0;
}

// ─── HATCHING A VOICE ───

const locks = new Set();
const toSlider = (spec, v) => (spec.log ? Math.log(Math.max(spec.low, v) / spec.low) / Math.log(spec.high / spec.low) : (v - spec.low) / (spec.high - spec.low));

function fromSlider(spec, t) {
  const place = hold(t, 0, 1);
  const v = spec.log ? spec.low * (spec.high / spec.low) ** place : spec.low + (spec.high - spec.low) * place;
  return hold(Number((Math.round(v / spec.inc) * spec.inc).toFixed(4)), spec.low, spec.high);
}

function jogVoice(voice, amount, dice) {
  const next = structuredClone(voice);
  next.seed = dice.whole(1, 999999);
  const jog = (spec, v) => fromSlider(spec, toSlider(spec, v) + dice.bell() * amount * 0.4);
  for (const spec of BODY_SECTIONS.flatMap((section) => section.controls)) {
    if (spec.choices) { if (dice.odds(amount * 0.12)) next[spec.key] = dice.pick(spec.choices); continue; }
    if (next[spec.key] === 0 && !dice.odds(amount * 0.3)) continue;
    if (spec.key === "length" || spec.key === "mouth") next[spec.key] = jog(spec, next[spec.key]); else next[spec.key] = jog(spec, next[spec.key]);
  }
  for (const curve of BODY_CURVES) next[curve.key] = next[curve.key].map((v) => hold(v + dice.bell() * amount * 0.25 * (curve.high - curve.low), curve.low, curve.high));
  next.curveLoud[2] = Math.max(next.curveLoud[2], -4);
  next.curveMouth[2] = Math.max(next.curveMouth[2], 0.6);
  next.radii = next.radii.map((r) => hold(r * 2 ** (dice.bell() * amount * 0.8), 0.15, 5));
  for (const organ of next.organs) for (const spec of ORGANS[organ.type].dials) {
    if (spec.choices) { if (dice.odds(amount * 0.1)) organ[spec.key] = dice.pick(spec.choices); continue; }
    if (organ[spec.key] === 0 && !dice.odds(amount * 0.4)) continue;
    organ[spec.key] = jog(spec, organ[spec.key]);
  }
  if (dice.odds(amount * 0.8) && next.organs.length < 8) next.organs.push(newOrgan(dice.pick(["sac", "sac", "mouth", "tongue", "liquid", "box"]), { side: dice.pick([1, -1]) }));
  const singer = next.organs.filter((organ) => organ.type === "box").sort((a, b) => b.level - a.level)[0];
  if (singer) singer.level = Math.max(0.8, singer.level);
  next.length = hold(next.length, 90, 4200);
  return next;
}

const PARENTS = Object.entries({ ...BODY_CREATURES, ...BEAUTIFUL }).map(([label, creature]) => {
  const voice = freshBody(creature);
  return { label, voice, horror: readVoice(voice).horror };
});

function hatchVoice(wanted, civil, seed) {
  const dice = seededDice(seed);
  const near = [...PARENTS].sort((a, b) => Math.abs(a.horror - wanted) - Math.abs(b.horror - wanted)).slice(0, 7);
  let best = null;
  for (let tries = 0; tries < 14; tries++) {
    const mother = dice.pick(near).voice;
    const father = dice.pick(near).voice;
    const child = structuredClone(mother);
    if (dice.odds(0.7)) for (const key of ["living", "throat", "radii", "organs", "sponge", "hair", "writhe", "writheSpeed", "flesh"]) child[key] = structuredClone(father[key]);
    child.say = "";
    const voice = jogVoice(child, dice.between(0.12, 0.45), dice);
    if (civil) { voice.say = dice.pick(PHRASES); voice.pitch = hold(voice.pitch, 70, 520); voice.count = 1; voice.writhe = Math.min(voice.writhe, 0.15); voice.mouth = Math.max(0.5, voice.mouth); voice.attack = 20; voice.release = 90; voice.notes = 0; voice.organs = voice.organs.filter((organ) => organ.type !== "tongue" || organ.height < 0.6); }
    const miss = Math.abs(readVoice(voice).horror - wanted);
    if (!best || miss < best.miss) best = { voice, miss };
    if (miss < 0.08) break;
  }
  return best.voice;
}
