// song.js
import { OCTAVES, PACES, WAYS, writeArp } from "./arp.js";
import { SCALES } from "./data.js";
import { growBeat, makeGroove, ROLLED } from "./beats.js";
import { beatHits, keyOf } from "./drums.js";
import { newEffects } from "./effects.js";
import { makeRandom, newSeed } from "./random.js";
import { barSteps, defaultGroups, groupingsOf, groupStarts, notesOf, rollRhythm, stepsPerBeat } from "./rhythm.js";
import { ALIEN_BAR_ODDS, ALIEN_SAME_BARS, BAR_ODDS, beatFor, FORMS, METER_ODDS, PLAYERS, rollFeel, SAME_BARS, SCALE_ODDS, sizeFor, suits } from "./taste.js";
import { chordOf, chordPerBar, pitchOf, rollProgression, scaleById } from "./theory.js";
import { SHAPES } from "./shapes.js";
import { baseOf, eventsOf, moveNotes, refit, writeShape, writeTune } from "./tune.js";

export const TITLES = { intro: "Intro", verse: "Verse", prechorus: "Pre-chorus", chorus: "Chorus", bridge: "Bridge", final: "Final chorus", outro: "Outro" };
export const ROLES = Object.keys(TITLES);
const FORM = ["verse", "chorus", "verse", "chorus", "bridge", "chorus"];
const LONGEST = 24;
export const BARS = 8;
const SIDES = ["intro", "prechorus", "bridge", "outro"];

const DENSITY = { intro: [["sparse", 5], ["medium", 3]], outro: [["sparse", 5], ["medium", 2]], prechorus: [["sparse", 1], ["medium", 5], ["busy", 3]], final: [["medium", 5], ["busy", 4]], verse: [["sparse", 2], ["medium", 5], ["busy", 2]], chorus: [["sparse", 2], ["medium", 5], ["busy", 3]], bridge: [["sparse", 5], ["medium", 3], ["busy", 1]] };

const ARP = { way: "up", pace: 2, octaves: 1, seed: 1, touched: false };

export const VOICES = ["tune", "chord", "bass", "drums"];
const BACKING = { chord: "ring", chordShift: 0, chordMuted: true, bass: "follow", bassShift: 0, bassMuted: true, drums: "Rock", hits: null, drumsMuted: true };
const STARTING = { verse: { chord: "pick", drums: "Ballad" }, chorus: { chord: "strum", drums: "Pop" }, bridge: { chord: "ring", drums: "Folk" } };
const SMALL = 1024;
const LANES = {
  chords: ["chords", "chord", "chordShift", "chordMuted"],
  tune: ["density", "tune", "shape", "mode", "arp", "way", "pace", "octaves", "seed", "touched", "shift", "tuneMuted"],
  bass: ["bass", "bassShift", "bassMuted"],
  drums: ["drums", "hits", "drumsMuted"],
};
const SPREAD = { tune: ["mode", "shift", "tuneMuted"], chord: ["chord", "chordShift", "chordMuted"], bass: LANES.bass, drums: LANES.drums };
const ARPS = ["arp", "way", "pace", "octaves", "seed", "touched"];
const newBand = (sound) => ({ tune: { sound, level: 1, used: true }, chord: { sound, level: 1 }, bass: { sound, level: 1 }, drums: { sound: "kit/0", level: 1, wet: false } });

export const rolesOf = (song) => ROLES.filter((role) => song.parts[role]);

export const scaleName = (song) => (song.scale === "custom" ? "Custom" : scaleById(song.scale).names[0]);

export function newSong() {
  const song = {
    tonic: 0,
    scale: "major",
    notes: scaleById("major").notes,
    meter: { beats: 4, unit: 4, groups: defaultGroups(4, 4) },
    speed: 104,
    band: { tune: { sound: "gm/73", level: 1, used: true }, chord: { sound: "guitar", level: 1, used: true }, bass: { sound: "gm/32", level: 1, used: true }, drums: { sound: "kit/0", level: 1, used: true, wet: false } },
    fx: newEffects(),
    locks: {},
    form: FORM,
    parts: Object.fromEntries([...new Set(FORM)].map((role) => [role, { ...blank(role), ...STARTING[role], chordMuted: false, bassMuted: false, drumsMuted: false }])),
  };
  return rolesOf(song).reduce((made, role) => rollPart(made, role, true), song);
}

const blank = (role) => ({ density: ["intro", "bridge", "outro"].includes(role) ? "sparse" : "medium", chords: [0], tune: [], shape: "", mode: "tune", arp: [], ...ARP, shift: 0, tuneMuted: false, ...BACKING });

const locked = (song, key) => Boolean(song.locks[key]);
const withPart = (song, role, change) => ({ ...song, parts: { ...song.parts, [role]: { ...song.parts[role], ...change } } });

// ─── LENGTH ───

export const barsOf = (part) => part.bars ?? BARS;
const totalOf = (song, part) => barsOf(part) * barSteps(song.meter);

export function setBars(song, role, count) {
  const { bars, ...part } = song.parts[role];
  return { ...song, parts: { ...song.parts, [role]: count === BARS ? part : { ...part, bars: count } } };
}

export function spreadBars(song, role) {
  const count = barsOf(song.parts[role]);
  return rolesOf(song).filter((other) => barsOf(song.parts[other]) !== count).reduce((next, other) => setBars(next, other, count), song);
}

function within(notes, total) {
  return notes.filter((note) => note.at < total).map((note) => (note.at + note.length > total ? { ...note, length: total - note.at } : note));
}

export const shownLine = (song, part) => within(lineOf(part), totalOf(song, part));
export const shownChords = (part, chords = part.chords) => new Set(chordPerBar(chords.map((_, i) => i)).slice(0, barsOf(part))).size;

export function lessChords(part) {
  const wanted = shownChords(part) - 1;
  let chords = part.chords;
  while (shownChords(part, chords) > wanted) chords = chords.slice(0, -1);
  return chords;
}

export function moreChords(part) {
  const wanted = shownChords(part) + 1;
  let chords = part.chords;
  while (shownChords(part, chords) < wanted) chords = [...chords, 0];
  return chords;
}

// ─── ROLLING ───

const settle = (song, role) => (locked(song, `${role}.tune`) ? song : withPart(song, role, { tune: refit(song, song.parts[role].chords, song.parts[role].tune) }));

function rollProgress(song, role) {
  const others = rolesOf(song).filter((other) => other !== role).map((other) => song.parts[other].chords);
  return setChords(song, role, rollProgression(makeRandom(newSeed()), song.notes, role, [...others, song.parts[role].chords]));
}

function rollNotes(song, role) {
  const part = song.parts[role];
  const rhythm = rollRhythm(makeRandom(newSeed()), song.meter, part.density);
  return withPart(song, role, { tune: writeTune(song, part.chords, rhythm, role, newSeed()), shape: "" });
}

export function rollChords(song, role, alien = song.wild) {
  const rand = makeRandom(newSeed());
  const next = alien ? setChords(song, role, Array.from({ length: 1 + Math.floor(rand.next() * 8) }, () => Math.floor(rand.next() * 7))) : rollProgress(song, role);
  return withPart(next, role, { chord: rand.pick(["ring", "strum", "pick"]) });
}

export function rollTune(song, role, alien = song.wild) {
  const rand = makeRandom(newSeed());
  if (alien) return rollAlienTune(song, role, rand);
  const density = rand.weighted(DENSITY[role]);
  const next = rand.chance(0.3) ? setShape(withPart(song, role, { density }), role, rand.pick(SHAPES)) : setDensity(song, role, density);
  if (!rand.chance(0.25)) return setArp(setMode(next, role, "tune"), role, ARP);
  const pace = rand.weighted([[4, 2], [2, 5], [1, song.speed <= 100 ? 2 : 0]]);
  return setArp(setMode(next, role, "arp"), role, { way: rand.pick(WAYS)[0], pace, octaves: rand.weighted([[1, 3], [2, 4]]), seed: Math.floor(rand.next() * SMALL) });
}

function rollAlienTune(song, role, rand) {
  const whole = withPart(song, role, { density: rand.pick(["sparse", "medium", "busy"]) });
  const next = rand.chance(0.25) ? setShape(whole, role, rand.pick(SHAPES)) : withPart(whole, role, { tune: scatter(song, rand), shape: "" });
  const arp = { way: rand.pick(WAYS)[0], pace: rand.pick(PACES)[0], octaves: rand.pick(OCTAVES)[0], seed: Math.floor(rand.next() * SMALL) };
  return rand.chance(0.4) ? setArp(setMode(next, role, "arp"), role, arp) : setArp(setMode(next, role, "tune"), role, ARP);
}

function scatter(song, rand) {
  const total = barSteps(song.meter) * 4;
  const wide = song.notes.length;
  const rest = rand.next() * 0.5;
  const notes = [];
  for (let at = 0; at < total;) {
    const length = Math.min(total - at, rand.pick([1, 2, 2, 3, 4, 4, 5, 6, 8]));
    if (!notes.length || !rand.chance(rest)) notes.push({ at, length, step: Math.floor(rand.next() * (wide * 2 + 1)) });
    at += length;
  }
  return [...notes, ...notes.map((note) => ({ ...note, at: note.at + total }))];
}

function rollBass(song, role, alien = song.wild) {
  return withPart(song, role, { bass: makeRandom(newSeed()).weighted([["follow", 3], ["drone", alien ? 3 : 1]]) });
}

export function rollDrums(song, role, alien = song.wild, feel = null) {
  const rand = makeRandom(newSeed());
  return grown(song, role, feel ?? feelFor(song, rand, alien), alien, rand);
}

const feelFor = (song, rand = makeRandom(newSeed()), alien = song.wild) => ({ ...rollFeel(rand, song, alien) });

function grown(song, role, feel, alien = song.wild, rand = makeRandom(newSeed())) {
  const part = song.parts[role];
  const size = barSteps(song.meter);
  const wild = Boolean(alien);
  const accents = part.tuneMuted ? [] : [...new Set(lineOf(part).filter(({ at }) => at < size * 2).map(({ at }) => at % size))];
  feel.groove ??= makeGroove(rand, feel.main, song, accents, wild);
  return withPart(song, role, { drums: ROLLED, hits: growBeat(rand, beatFor(feel, role), song, accents, wild, feel.groove, sizeFor(role)) });
}

export function rollPart(song, role, fresh = false, alien = song.wild, feel = null) {
  if (fresh) return setArp(rollNotes(rollProgress(song, role), role), role, {});
  const rolls = { chords: rollChords, tune: rollTune, bass: rollBass, drums: rollDrums };
  return Object.entries(rolls).reduce((next, [piece, roll]) => (locked(song, `${role}.${piece}`) ? next : roll(next, role, alien, feel)), song);
}

// ─── ROLLING A SONG ───

const PIECE = { tune: "tune", chord: "chords", bass: "bass", drums: "drums" };
const held = (song, role) => Object.values(PIECE).some((piece) => locked(song, `${role}.${piece}`));

function rollForm(song, rand, alien) {
  const needed = [...new Set(song.form)].filter((role) => held(song, role));
  let form = song.form;
  if (!locked(song, "form") && alien) {
    form = Array.from({ length: 3 + Math.floor(rand.next() * 8) }, () => rand.pick(ROLES));
    for (const role of needed) if (!form.includes(role)) form.splice(Math.floor(rand.next() * (form.length + 1)), 0, role);
  } else if (!locked(song, "form")) {
    const fitting = FORMS.filter(([list]) => needed.every((role) => list.includes(role)));
    if (fitting.length) form = rand.weighted(fitting);
  }
  const parts = Object.fromEntries(ROLES.filter((role) => form.includes(role) || (song.parts[role] && held(song, role))).map((role) => [role, song.parts[role] ?? { ...blank(role), ...backingOf(song) }]));
  return { ...song, form, parts };
}

export function rollBars(song, rand, alien) {
  const roles = rolesOf(song);
  const main = rand.weighted(alien ? ALIEN_BAR_ODDS : BAR_ODDS);
  const same = rand.chance(alien ? ALIEN_SAME_BARS : SAME_BARS);
  let next = roles.reduce((made, role) => setBars(made, role, alien && !same ? rand.weighted(ALIEN_BAR_ODDS) : main), song);
  if (alien) return next;
  const sides = roles.filter((role) => SIDES.includes(role));
  if (!same && sides.length) next = setBars(next, rand.pick(sides), rand.weighted(BAR_ODDS.filter(([bars]) => bars !== main)));
  return next.parts.final && next.parts.chorus ? setBars(next, "final", barsOf(next.parts.chorus)) : next;
}

function rollMeter(song, rand, alien) {
  if (locked(song, "time") || rolesOf(song).some((role) => locked(song, `${role}.tune`) || (locked(song, `${role}.drums`) && song.parts[role].hits))) return song;
  let meter;
  if (alien) {
    const beats = 2 + Math.floor(rand.next() * 14);
    meter = { beats, unit: rand.pick([4, 8]), groups: rand.pick(groupingsOf(beats)) };
  } else {
    const [beats, unit] = rand.weighted(METER_ODDS);
    meter = { beats, unit, groups: defaultGroups(beats, unit) };
  }
  return rolesOf(song).reduce((next, role) => withPart(next, role, { tune: [], shape: "", arp: [], touched: false, hits: null }), { ...song, meter });
}

function rollScale(song, rand, alien) {
  if (locked(song, "scale")) return song;
  if (!alien) return setScale(song, rand.weighted(SCALE_ODDS));
  if (rand.chance(0.75)) return setScale(song, rand.pick(SCALES).id);
  const odds = 0.2 + rand.next() * 0.5;
  const notes = [0, ...Array.from({ length: 11 }, (_, i) => i + 1).filter(() => rand.chance(odds))];
  while (notes.length < 3) notes.push(notes.at(-1) + 1 + Math.floor(rand.next() * 5));
  return setScale(song, "custom", notes);
}

function rollEffects(rand) {
  const fx = newEffects();
  const between = (low, high) => low + Math.floor(rand.next() * (high - low + 1));
  const order = fx.order.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const other = Math.floor(rand.next() * (i + 1));
    [order[i], order[other]] = [order[other], order[i]];
  }
  const type = rand.pick(["lowpass", "bandpass", "highpass"]);
  const [low, high] = { lowpass: [45, 100], bandpass: [40, 70], highpass: [0, 50] }[type];
  return {
    order,
    filter: { on: rand.chance(0.3), type, cutoff: between(low, high), reso: between(0, 80) },
    drive: { on: rand.chance(0.3), drive: between(10, 90), tone: between(45, 100), level: between(40, 65) },
    chorus: { on: rand.chance(0.4), rate: between(0, 100), depth: between(20, 100), mix: between(20, 100) },
    phaser: { on: rand.chance(0.4), rate: between(0, 100), depth: between(20, 100), mix: between(20, 100) },
    delay: { on: rand.chance(0.4), time: rand.pick(["1", "2", "3", "4", "6", "8"]), feedback: between(10, 80), mix: between(15, 75) },
    reverb: { on: rand.chance(0.7), type: rand.pick(["room", "hall", "plate"]), decay: between(10, 100), mix: between(10, 80) },
  };
}

function rollMutes(song, rand, alien, off) {
  const usable = VOICES.filter((voice) => !off.includes(voice));
  if (!usable.length) return song;
  const plain = !alien && rand.chance(0.2);
  const free = (role, voice) => !locked(song, `${role}.${PIECE[voice]}`);
  const mute = (next, role, voice, muted) => withPart(next, role, { [`${voice}Muted`]: muted });
  let next = song;
  for (const role of rolesOf(song)) {
    const playing = alien ? usable.filter(() => rand.chance(0.7)) : plain ? VOICES : rand.weighted(PLAYERS[role]);
    for (const voice of usable) if (free(role, voice)) next = mute(next, role, voice, !playing.includes(voice));
    for (const voice of off) next = mute(next, role, voice, true);
    const open = usable.filter((voice) => free(role, voice));
    if (open.length && usable.every((voice) => mutedIn(next.parts[role], voice))) next = mute(next, role, rand.pick(open), false);
  }
  for (const voice of usable) {
    const roles = [...new Set(next.form)];
    const open = roles.filter((role) => free(role, voice));
    if (open.length && roles.every((role) => mutedIn(next.parts[role], voice))) next = mute(next, rand.pick(open), voice, false);
    next = setVoice(next, voice, { used: true });
  }
  return next;
}

export function freeUp(song) {
  const loose = rolesOf(song).reduce((next, role) => withPart(next, role, Object.fromEntries(VOICES.map((voice) => [`${voice}Muted`, false]))), { ...song, locks: {} });
  return VOICES.reduce((next, voice) => (next.band[voice].level < 0.2 ? setVoice(next, voice, { level: 1 }) : next), loose);
}

export function rollAll(song, pool = {}, alien = false) {
  const rand = makeRandom(newSeed());
  const off = VOICES.filter((voice) => song.form.every((role) => mutedIn(song.parts[role], voice)));
  const { wild, ...rest } = song;
  let next = rollForm(alien ? { ...rest, wild: 1 + (((wild ?? 0) + Math.floor(rand.next() * 254)) % 255) } : rest, rand, alien);
  next = rollBars(next, rand, alien);
  if (!locked(song, "key")) next = { ...next, tonic: Math.floor(rand.next() * 12) };
  next = rollMeter(rollScale(next, rand, alien), rand, alien);
  if (!locked(song, "speed")) next = { ...next, speed: alien ? 50 + Math.floor(rand.next() * 151) : 80 + Math.floor(rand.next() * 13) * 5 };
  for (const voice of VOICES) {
    const sounds = (pool[voice === "drums" ? "drums" : "voices"] ?? []).filter((sound) => alien || suits(sound, voice));
    if (sounds.length && !locked(song, `sound.${voice}`)) next = setVoice(next, voice, { sound: rand.pick(sounds) });
  }
  const feel = feelFor(next, rand, alien);
  next = rolesOf(next).reduce((made, role) => rollPart(made, role, false, alien, feel), next);
  if (!alien && next.form.includes("final") && next.form.includes("chorus")) {
    if (!held(next, "final")) next = withPart(next, "final", next.parts.chorus);
    else for (const piece of Object.values(PIECE)) if (!locked(next, `final.${piece}`)) next = copyPiece(next, "chorus", "final", piece);
  }
  next = rollMutes(next, rand, alien, off);
  if (!alien && !wild) return next;
  for (const role of rolesOf(next)) {
    for (const voice of ["tune", "chord", "bass"]) if (!locked(next, `${role}.${PIECE[voice]}`)) next = setShift(next, role, alien ? Math.floor(rand.next() * 5) - 2 : 0, voice);
  }
  if (locked(next, "effects")) return next;
  return setVoice({ ...next, fx: alien ? rollEffects(rand) : newEffects() }, "drums", { wet: alien && rand.chance(0.5) });
}

// ─── CHANGING ───

export function setScale(song, id, custom) {
  const notes = id === "custom" ? custom : scaleById(id).notes;
  let next = { ...song, scale: id, notes };
  for (const role of rolesOf(song)) {
    const part = song.parts[role];
    next = settle(withPart(next, role, { tune: moveNotes(part.tune, song.notes, notes) }), role);
    next = part.touched ? withPart(next, role, { arp: moveNotes(part.arp, song.notes, notes) }) : setArp(next, role, {});
  }
  return next;
}

export function setMeter(song, meter) {
  const feel = feelFor({ ...song, meter });
  const rewrite = (next, role) => {
    const shape = SHAPES.find(({ name }) => name === next.parts[role].shape);
    return shape ? setShape(next, role, shape) : rollNotes(next, role);
  };
  return rolesOf(song).reduce((next, role) => {
    const made = setArp(rewrite(withPart(next, role, { hits: null }), role), role, {});
    return made.parts[role].drums === ROLLED ? grown(made, role, feel) : made;
  }, { ...song, meter });
}

export const setChords = (song, role, chords) => settle(withPart(song, role, { chords }), role);
export const setDensity = (song, role, density) => rollNotes(withPart(song, role, { density }), role);
export const FARTHEST = 2;
const SHIFTS = { tune: "shift", chord: "chordShift", bass: "bassShift" };
export const shiftIn = (part, voice) => part[SHIFTS[voice]] ?? 0;
export const setShift = (song, role, shift, voice = "tune") => withPart(song, role, { [SHIFTS[voice]]: Math.max(-FARTHEST, Math.min(FARTHEST, shift)) });

export function setStyle(song, role, voice, style) {
  if (voice === "drums" && style === ROLLED) {
    const feel = feelFor(song);
    return roleOrAll(song, role, voice).reduce((next, other) => grown(next, other, feel), song);
  }
  const change = voice === "drums" ? { drums: style, hits: null } : { [voice]: style };
  return roleOrAll(song, role, voice).reduce((next, other) => withPart(next, other, change), song);
}

const roleOrAll = (song, role, voice) => (song.band[voice].used ? [role] : rolesOf(song));
export const mutedIn = (part, voice) => part[`${voice}Muted`];
export const mutedAll = (song, voice) => rolesOf(song).every((role) => mutedIn(song.parts[role], voice));

export function toggleMute(song, role, voice) {
  const muted = !mutedIn(song.parts[role], voice);
  const next = roleOrAll(song, role, voice).reduce((made, other) => withPart(made, other, { [`${voice}Muted`]: muted }), song);
  return muted ? next : setVoice(next, voice, { used: true });
}

export const setVoice = (song, voice, change) => ({ ...song, band: { ...song.band, [voice]: { ...song.band[voice], ...change } } });
export const setEffect = (song, id, change) => ({ ...song, fx: { ...song.fx, [id]: { ...song.fx[id], ...change } } });

export function moveEffect(song, from, to) {
  const order = song.fx.order.slice();
  order.splice(to, 0, ...order.splice(from, 1));
  return { ...song, fx: { ...song.fx, order } };
}

export const hitsOf = (song, part) => part.hits ?? (part.drums === ROLLED ? growBeat(makeRandom(7), "Rock", song) : beatHits(part.drums, song.meter));

export function toggleHit(song, role, at, drum) {
  const hits = hitsOf(song, song.parts[role]);
  const rest = hits.filter((hit) => hit.at !== at || hit.drum !== drum);
  return withPart(song, role, { hits: rest.length < hits.length ? rest : [...hits, { at, drum, loud: 0.8 }] });
}

export function shifted(pitch, octaves) {
  let moved = pitch + octaves * 12;
  while (moved > 108) moved -= 12;
  while (moved < 24) moved += 12;
  return moved;
}

export const setMode = (song, role, mode) => withPart(song, role, { mode });
export const setShape = (song, role, shape) => withPart(song, role, { tune: writeShape(song, song.parts[role].chords, role, shape), shape: shape.name });

export function setArp(song, role, settings) {
  const part = { ...song.parts[role], ...settings, touched: false };
  return withPart(song, role, { ...part, arp: writeArp(part, song.notes.length, barSteps(song.meter)) });
}

export const lineOf = (part) => (part.mode === "arp" ? part.arp : part.tune);

export function setLine(song, role, notes) {
  const total = totalOf(song, song.parts[role]);
  const kept = lineOf(song.parts[role]).filter((note) => note.at + note.length > total);
  const whole = notes.map((note) => (note.at + note.length === total && kept.find((other) => other.at === note.at && other.step === note.step)) || note);
  const line = [...whole.filter((note) => note.at < total), ...kept.filter((note) => note.at >= total)].sort((a, b) => a.at - b.at || a.step - b.step);
  return withPart(song, role, song.parts[role].mode === "arp" ? { arp: line, touched: true } : { tune: line, shape: "" });
}

export function copyPiece(song, from, to, piece) {
  const copied = Object.fromEntries(LANES[piece].map((key) => [key, song.parts[from][key]]));
  return ["chords", "tune"].includes(piece) ? settle(withPart(song, to, copied), to) : withPart(song, to, copied);
}

export function spread(song, role, voice) {
  const from = song.parts[role];
  const keys = voice === "tune" && from.mode === "arp" ? [...SPREAD.tune, ...ARPS] : SPREAD[voice];
  const change = Object.fromEntries(keys.map((key) => [key, from[key]]));
  const apart = rolesOf(song).filter((other) => keys.some((key) => JSON.stringify(song.parts[other][key]) !== JSON.stringify(from[key])));
  if (!apart.length) return song;
  const next = apart.reduce((made, other) => withPart(made, other, change), song);
  return mutedIn(from, voice) ? next : setVoice(next, voice, { used: true });
}

// ─── ORDER ───

export function addSection(song, role) {
  if (song.form.length >= LONGEST) return song;
  let next = song;
  if (!song.parts[role]) {
    const { chorus } = song.parts;
    next = { ...song, parts: { ...song.parts, [role]: role === "final" && chorus ? chorus : { ...blank(role), ...backingOf(song) } } };
    if (next.parts[role] !== chorus) next = rollPart(next, role, true);
  }
  return { ...next, form: [...song.form, role] };
}

function backingOf(song) {
  const last = song.parts[song.form.at(-1)];
  return { ...Object.fromEntries(Object.keys(BACKING).map((key) => [key, last[key]])), hits: last.drums === ROLLED ? last.hits : null };
}

export const removeSection = (song, place) => (song.form.length > 1 ? { ...song, form: song.form.filter((_, i) => i !== place) } : song);

export function moveSection(song, from, to) {
  if (from === to) return song;
  const form = song.form.slice();
  form.splice(to, 0, ...form.splice(from, 1));
  return { ...song, form };
}

export const movedPlace = (place, from, to) => (place === from ? to : place - (from < place) + (to <= place - (from < place)));

// ─── OLD SONGS ───

export const upgrade = (song) => withMutes(withBand(withForm(song)));

function withMutes(song) {
  if (rolesOf(song).every((role) => "tuneMuted" in song.parts[role])) return song;
  let next = song;
  for (const role of rolesOf(song)) {
    const change = { tuneMuted: false };
    for (const voice of ["chord", "bass", "drums"]) {
      const muted = song.parts[role][voice] === "off";
      change[`${voice}Muted`] = muted;
      if (muted) change[voice] = BACKING[voice];
      else next = setVoice(next, voice, { used: true });
    }
    next = withPart(next, role, change);
  }
  return setVoice(next, "tune", { used: true });
}

function withBand(song) {
  if (song.band) return song;
  const { sound, chord, bass, ...rest } = song;
  const parts = Object.fromEntries(rolesOf(song).map((role) => [role, { ...BACKING, shift: 0, ...song.parts[role], chord, bass }]));
  return { ...rest, parts, band: newBand(sound), fx: newEffects() };
}

function withForm(song) {
  if (song.form) return song;
  const next = { ...withNotes(song), form: FORM };
  return rolesOf(next).reduce((made, role) => (made.parts[role].touched ? made : setArp(made, role, {})), next);
}

function withNotes(song) {
  if (!rolesOf(song).some((role) => song.parts[role].rhythm)) return song;
  let next = { ...song, locks: Object.fromEntries(Object.entries(song.locks).filter(([key]) => !key.endsWith(".rhythm"))) };
  for (const role of rolesOf(song)) {
    const { rhythm, tune, density, chords } = song.parts[role];
    const notes = notesOf([...rhythm, ...rhythm]).map((note, i) => ({ ...note, step: tune[i] }));
    const part = { density, chords, tune: refit(song, chords, notes), mode: "tune", arp: [], ...ARP };
    next = setArp({ ...next, parts: { ...next.parts, [role]: part } }, role, {});
  }
  return next;
}

// ─── PLAYING ───

function voicing(chord, previous) {
  const wanted = [...chord.tones, chord.colour];
  let best = null;
  let bestCost = Infinity;
  for (let low = 50; low <= 58; low++) {
    if (!wanted.includes(low % 12)) continue;
    const list = [];
    for (let pitch = low; list.length < wanted.length; pitch++) if (wanted.includes(pitch % 12)) list.push(pitch);
    const cost = previous ? list.reduce((sum, pitch, i) => sum + Math.abs(pitch - (previous[i] ?? pitch)), 0) : Math.abs(low - 53);
    const rub = list.some((pitch, i) => i && pitch - list[i - 1] === 1) ? 3 : 0;
    if (cost + rub < bestCost) {
      bestCost = cost + rub;
      best = list;
    }
  }
  return best;
}

export function compilePart(song, role) {
  const part = song.parts[role];
  const total = totalOf(song, part);
  const plan = eventsOf(song, part.chords, shownLine(song, part));
  const chords = plan.chords.slice(0, barsOf(part));
  const base = baseOf(song);
  const starts = groupStarts(song.meter);
  const beat = stepsPerBeat(song.meter);
  const melody = plan.events.map((event) => ({
    at: event.at,
    length: event.length,
    pitch: shifted(pitchOf(event.step, song.notes, base), shiftIn(part, "tune")),
    loud: (part.mode === "arp" ? [0.5, 0.58, 0.8, 1] : [0.62, 0.72, 0.84, 0.95])[event.strength],
    voice: "tune",
  }));
  const backing = [];
  let shape = null;
  chords.forEach((chord, bar) => {
    const from = bar * plan.size;
    shape = voicing(chord, shape);
    if (part.chord === "ring") {
      shape.forEach((pitch, i) => backing.push({ at: from, length: plan.size, pitch, loud: 0.42, roll: i, voice: "chord" }));
    } else if (part.chord === "strum") {
      starts.forEach((start, n) => {
        const end = starts[n + 1] ?? plan.size;
        const order = n % 2 ? shape.slice(1).reverse() : shape;
        order.forEach((pitch, i) => backing.push({ at: from + start, length: end - start, pitch, loud: n ? 0.3 : 0.42, roll: i, voice: "chord" }));
      });
    } else {
      const order = [0, 2, 1, 3];
      for (let step = 0, n = 0; step < plan.size; step += beat / (song.meter.unit === 8 ? 1 : 2), n++) {
        backing.push({ at: from + step, length: beat * 2, pitch: shape[order[n % 4]], loud: starts.includes(step) ? 0.4 : 0.3, roll: 0, voice: "chord" });
      }
    }
    const pc = part.bass === "drone" ? song.tonic : chord.root;
    const pitch = 36 + ((pc - 4 + 12) % 12) + 4;
    starts.forEach((start, n) => backing.push({ at: from + start, length: (starts[n + 1] ?? plan.size) - start, pitch, loud: n ? 0.42 : 0.6, roll: 0, voice: "bass" }));
  });
  for (const note of backing) note.pitch = shifted(note.pitch, shiftIn(part, note.voice));
  for (const { at, drum, loud } of hitsOf(song, part)) if (at < total) backing.push({ at, length: 1, pitch: keyOf[drum], loud, roll: 0, voice: "drums", drum });
  const heard = [...melody, ...backing].filter((note) => !mutedIn(part, note.voice));
  return { melody, backing, heard, chords, size: plan.size, total };
}

export const stepSeconds = (song) => 60 / song.speed / 4;

export const chordFor = (song, degree) => chordOf(degree, song.notes, song.tonic);
