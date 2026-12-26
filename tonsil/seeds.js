// seeds.js
const SEED_LETTERS = "0123456789bcdfghjkmnpqrstvwxyz";
const SEED_KINDS = ["any", "cute", "strange", "horrid", "cultured"];
const SKIN_NAMES = [...new Set(Object.values(SKINS).flatMap((moods) => Object.values(moods).flat().map(([file]) => file)))].sort();
const CHANGE_SEEDS = SEED_LETTERS.length ** 4 - 1;

const sameCreature = (a, b) => JSON.stringify([a.voice, a.traits, a.seed]) === JSON.stringify([b.voice, b.traits, b.seed]);
const changeSeed = () => 1 + Math.floor(Math.random() * CHANGE_SEEDS);

function toLetters(number, size) {
  let left = number;
  let text = "";
  while (left > 0) {
    text = SEED_LETTERS[left % SEED_LETTERS.length] + text;
    left = Math.floor(left / SEED_LETTERS.length);
  }
  return text.padStart(size, "0");
}

function fromLetters(text) {
  return [...text].reduce((sum, letter) => {
    const place = SEED_LETTERS.indexOf(letter);
    if (place < 0) throw new Error("Not a seed letter.");
    return sum * SEED_LETTERS.length + place;
  }, 0);
}

const shortSeed = (kind, seed) => toLetters(seed * SEED_KINDS.length + SEED_KINDS.indexOf(kind), 5);

function readShortSeed(text) {
  const plain = text.toLowerCase();
  const old = /^([a-z]+)-(\d{1,7})$/.exec(plain);
  if (old && SEED_KINDS.includes(old[1])) return grow(old[1], Number(old[2]));
  if (!/^[0-9b-df-hjkmnp-tv-z]{5,6}$/.test(plain)) return null;
  const whole = fromLetters(plain);
  return grow(SEED_KINDS[whole % SEED_KINDS.length], Math.floor(whole / SEED_KINDS.length));
}

// ─── CHANGES ───

function mutated(one, seed, keep = "") {
  const dice = seededDice(seed);
  const next = structuredClone(one);
  next.seed = seed;
  if (keep !== "voice") { next.voice = jogVoice(one.voice, 0.3, dice); next.voice.say = one.voice.say; }
  if (keep !== "body") {
    const cousin = growTraits(next.voice, seed);
    const dressed = CULTURE_DIALS.some((dial) => next.traits[dial.key] && next.traits[dial.key] !== "none");
    for (const dial of [...TRAIT_DIALS, ...(dressed ? CULTURE_DIALS : [])]) {
      if (dial.choices || dial.inc === 1) { if (dice.odds(0.16)) next.traits[dial.key] = cousin[dial.key]; } else next.traits[dial.key] = Number(hold(next.traits[dial.key] + dice.bell() * 0.22 * (dial.high - dial.low), dial.low, dial.high).toFixed(3));
    }
    if (dice.odds(0.35)) next.traits.eye = cousin.eye;
    if (dice.odds(0.35)) next.traits.skinOne = cousin.skinOne;
    if (dice.odds(0.35)) next.traits.skinTwo = cousin.skinTwo;
    next.traits.colour = (next.traits.colour + dice.bell() * 0.12 + 1) % 1;
  }
  if (next.voice.say && next.voice.say === introduce(one)) next.voice.say = introduce(next);
  return next;
}

function told(one, text) {
  const next = structuredClone(one);
  next.voice.say = text.trim().replace(/\s+/g, " ");
  next.voice.reads = /[\u3040-\u30ff]/.test(text) ? "Japanese" : "English";
  if (next.voice.say) next.voice.mouth = Math.max(0.5, next.voice.mouth);
  return next;
}

function crossed(one, fresh, keep) {
  const next = structuredClone(fresh);
  const greetings = [introduce(one), introduce(fresh)];
  if (keep === "voice") { next.voice = structuredClone(one.voice); next.traits = growTraits(next.voice, next.seed); wakeEyes(next.traits, next.seed); }
  if (keep === "body") next.traits = structuredClone(one.traits);
  if (greetings.includes(next.voice.say)) next.voice.say = introduce(next);
  return next;
}

function withOrgan(one, kind, seed) {
  const dice = seededDice(seed);
  const next = structuredClone(one);
  next.voice.organs.push(newOrgan(kind, { side: dice.odds(0.5) ? 1 : -1, at: Number(dice.between(0.15, 0.9).toFixed(2)) }));
  return next;
}

function withoutOrgan(one, place) {
  const next = structuredClone(one);
  next.voice.organs.splice(place, 1);
  return next;
}

// ─── DIALS AS LETTERS ───

function dialSlots(one) {
  const list = (holder, specs) => specs.map((spec) => ({ holder, spec }));
  const picks = [["eye", EYES], ["skinOne", SKIN_NAMES], ["skinTwo", SKIN_NAMES]].map(([key, choices]) => ({ key, choices }));
  return [...list(one.traits, [...TRAIT_DIALS, ...CULTURE_DIALS, ...picks]), ...list(one.voice, BODY_SECTIONS.flatMap((section) => section.controls)), ...one.voice.organs.flatMap((organ) => list(organ, ORGANS[organ.type].dials))];
}

function dialPlace(spec, value) {
  if (spec.choices) return spec.choices.indexOf(value);
  const near = Math.round(toSlider(spec, value) * 1000);
  for (const step of [0, 1, -1, 2, -2, 3, -3]) if (near + step >= 0 && near + step <= 1000 && fromSlider(spec, (near + step) / 1000) === value) return near + step;
  return -1;
}

function dialChanges(from, to) {
  if (from.voice.organs.map((organ) => organ.type).join() !== to.voice.organs.map((organ) => organ.type).join()) return null;
  const before = dialSlots(from);
  const changes = dialSlots(to).flatMap(({ holder, spec }, i) => (holder[spec.key] === before[i].holder[spec.key] ? [] : [[i, dialPlace(spec, holder[spec.key])]]));
  return changes.some(([, place]) => place < 0) ? null : changes.map(([i, place]) => toLetters(i, 2) + toLetters(place, 3)).join("");
}

function dialled(one, letters) {
  if (!letters || letters.length % 5) throw new Error("Not whole.");
  const next = structuredClone(one);
  const slots = dialSlots(next);
  for (let i = 0; i < letters.length; i += 5) {
    const { holder, spec } = slots[fromLetters(letters.slice(i, i + 2))];
    const place = fromLetters(letters.slice(i + 2, i + 5));
    const value = spec.choices ? spec.choices[place] : fromSlider(spec, place / 1000);
    if (value === undefined) throw new Error("No such choice.");
    holder[spec.key] = value;
  }
  return next;
}

// ─── RECIPES ───

const packText = (text) => text.replace(/[%_-]/g, (letter) => ({ "%": "%25", _: "%5F", "-": "%2D" })[letter]).replaceAll(" ", "_") || "_";
const unpackText = (text) => (text === "_" ? "" : text.replaceAll("_", " ").replace(/%(25|5F|2D)/gi, (all, code) => String.fromCharCode(parseInt(code, 16))));

function change(one, step) {
  const mark = step[0].toLowerCase();
  const rest = step.slice(1);
  if (mark === "a") return told(one, rest ? unpackText(rest) : introduce(one));
  const plain = step.toLowerCase();
  if (mark === "e") return dialled(one, plain.slice(1));
  if (mark === "i" || mark === "o") return crossed(one, readShortSeed(rest), mark === "i" ? "voice" : "body");
  if (/^uo\d$/.test(plain)) {
    if (Number(plain[2]) >= one.voice.organs.length) throw new Error("No such organ.");
    return withoutOrgan(one, Number(plain[2]));
  }
  if (/^ui.{5}$/.test(plain)) return withOrgan(one, Object.keys(ORGANS)[fromLetters(plain[2])], fromLetters(plain.slice(3)));
  if (/^[lu]?[^aeioul]{4}$/.test(plain)) return mutated(one, fromLetters(plain.slice(-4)), mark === "l" ? "voice" : mark === "u" ? "body" : "");
  throw new Error("No such change.");
}

const recipes = new Map();

function readRecipe(code) {
  if (recipes.has(code)) return structuredClone(recipes.get(code));
  const whole = readShortSeed(code);
  const cut = code.lastIndexOf("-");
  if (!whole && cut < 0) return null;
  const parent = whole ? null : readRecipe(code.slice(0, cut));
  if (!whole && !parent) return null;
  let made = whole;
  try { made ||= change(parent, code.slice(cut + 1)); } catch { return null; }
  if (!whole) made.code = `${parent.code}-${/^a/i.test(code.slice(cut + 1)) ? `a${code.slice(cut + 2)}` : code.slice(cut + 1).toLowerCase()}`;
  if (recipes.size > 60) recipes.clear();
  recipes.set(code, structuredClone(made));
  return made;
}

function recipeFor(one) {
  if (!one.code) return null;
  const known = readRecipe(one.code);
  if (known && sameCreature(known, one)) return one.code;
  for (const start of new Set([one.code.replace(/-e[^-]*$/, ""), one.code])) {
    const from = readRecipe(start);
    if (!from) continue;
    if (sameCreature(from, one)) return start;
    const changes = dialChanges(from, one);
    if (!changes) continue;
    const code = `${start}-e${changes}`;
    const back = readRecipe(code);
    if (back && sameCreature(back, one)) return code;
  }
  return null;
}

function after(one, next, step, replaces = null) {
  const code = recipeFor(one);
  next.code = null;
  if (!code) return next;
  const tries = [...(replaces && replaces.test(code) ? [`${code.replace(replaces, "")}-${step}`] : []), `${code}-${step}`];
  next.code = tries.find((text) => { const back = readRecipe(text); return back && sameCreature(back, next); }) || null;
  return next;
}

async function seedFor(one) {
  const recipe = recipeFor(one);
  if (recipe) return recipe;
  const { voice, traits, seed } = one;
  const packed = await new Response(new Blob([JSON.stringify({ voice, traits, seed })]).stream().pipeThrough(new CompressionStream("deflate-raw"))).bytes();
  return `own-${btoa(Array.from(packed, (b) => String.fromCharCode(b)).join("")).replaceAll("+", "_").replaceAll("/", ".").replaceAll("=", "")}`;
}

async function readSeed(text) {
  const plain = text.replace(/\s+/g, "");
  const recipe = plain.startsWith("own-") ? null : readRecipe(plain);
  if (recipe) return recipe;
  try {
    if (!plain.startsWith("own-")) throw new Error();
    const packed = Uint8Array.from(atob(plain.slice(4).replaceAll("_", "+").replaceAll(".", "/")), (letter) => letter.charCodeAt(0));
    const { voice, traits, seed } = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).json();
    if (!voice?.organs || !traits?.plan || !Number.isFinite(seed)) throw new Error();
    return { voice, traits, seed };
  } catch {
    throw new Error(`That is not a whole seed. They look like ${shortSeed("cute", 48213)}.`);
  }
}
