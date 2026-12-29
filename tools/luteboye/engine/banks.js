// banks.js
import { KEYS } from "./drums.js";
import { SOUNDS } from "./pluck.js";
import { Sampler } from "./sampler.js";
import { openFont } from "./sf2.js";
import { unpack } from "./unpack.js";

export const HOME = "Lute Boye";
const FAMILIES = ["Piano", "Chromatic percussion", "Organ", "Guitar", "Bass", "Strings", "Ensemble", "Brass", "Reed", "Pipe", "Synth lead", "Synth pad", "Synth effects", "World", "Percussive", "Sound effects"];
const DRUMS = 128;

const files = new Map();
const opened = new Map();
const loaded = new Map();
let programs = [];
let kits = [];
let twins = {};

// ─── KEPT FILES ───

let shelf = null;
function store() {
  shelf ??= new Promise((done, fail) => {
    const asked = indexedDB.open("luteboye", 1);
    asked.onupgradeneeded = () => asked.result.createObjectStore("fonts");
    asked.onsuccess = () => done(asked.result);
    asked.onerror = () => fail(asked.error);
  });
  return shelf;
}

async function shelved(mode, work) {
  const base = await store();
  return new Promise((done, fail) => {
    const deal = base.transaction("fonts", mode);
    const asked = work(deal.objectStore("fonts"));
    deal.oncomplete = () => done(asked.result);
    deal.onerror = deal.onabort = () => fail(deal.error);
  });
}

async function openBanks() {
  programs = await fetch("sounds/list.json").then((reply) => (reply.ok ? reply.json() : []), () => []);
  kits = await fetch("sounds/kits.json").then((reply) => (reply.ok ? reply.json() : []), () => []);
  twins = await fetch("sounds/twins.json").then((reply) => (reply.ok ? reply.json() : {}), () => ({}));
  try {
    const names = await shelved("readonly", (box) => box.getAllKeys());
    for (const name of names) files.set(name, await shelved("readonly", (box) => box.get(name)));
  } catch {}
}

function forget(name) {
  for (const id of loaded.keys()) if (id.startsWith(`sf2/${name}/`)) loaded.delete(id);
}

export async function addBank(file) {
  const name = file.name.replace(/\.sf2$/i, "").replaceAll("/", " ");
  const font = await openFont(file);
  files.set(name, file);
  opened.set(name, font);
  forget(name);
  let kept = true;
  try {
    await shelved("readwrite", (box) => box.put(file, name));
    navigator.storage?.persist?.();
  } catch {
    kept = false;
  }
  return { name, kept };
}

export async function removeBank(name) {
  files.delete(name);
  opened.delete(name);
  forget(name);
  await shelved("readwrite", (box) => box.delete(name)).catch(() => {});
}

export const ready = openBanks();

// ─── LISTS ───

export const bankNames = () => [HOME, ...files.keys()];

export function readSound(sound) {
  if (SOUNDS[sound]) return { bank: HOME };
  const parts = sound.split("/");
  if (parts[0] === "kit") return { bank: HOME, program: Number(parts[1]), set: DRUMS };
  if (parts[0] === "gm") return { bank: HOME, program: Number(parts[1]), set: 0 };
  return { bank: parts.slice(1, -2).join("/"), set: Number(parts.at(-2)), program: Number(parts.at(-1)) };
}

async function fontOf(name) {
  if (!opened.has(name)) opened.set(name, await openFont(files.get(name)));
  return opened.get(name);
}

export async function soundsIn(name, drums = false) {
  await ready;
  const groups = new Map();
  const put = (title, sound) => groups.set(title, [...(groups.get(title) ?? []), sound]);
  if (name === HOME && drums) {
    for (const { program, name: label } of kits) put("Drums", [`kit/${program}`, label]);
    return groups;
  }
  if (name === HOME) {
    for (const [id, { label }] of Object.entries(SOUNDS)) put(HOME, [id, label]);
    for (const { program, name: label } of programs) put(FAMILIES[program >> 3], [`gm/${program}`, label]);
    return groups;
  }
  if (!files.has(name)) return groups;
  const { presets } = await fontOf(name);
  for (const { bank, program, name: label } of presets) {
    if (bank >= DRUMS !== drums) continue;
    const title = /^\d*$/.test(label) ? (programs[program]?.name ?? label) : label;
    put(drums ? "Drums" : bank ? `Bank ${bank}` : FAMILIES[program >> 3], [`sf2/${name}/${bank}/${program}`, title]);
  }
  return groups;
}

export async function everySound() {
  const pool = { voices: [], drums: [] };
  for (const name of bankNames()) {
    for (const kind of ["voices", "drums"]) {
      const groups = await soundsIn(name, kind === "drums").catch(() => new Map());
      for (const [title, sounds] of groups) if (title !== "Sound effects") pool[kind].push(...sounds.map(([id]) => id));
    }
  }
  return pool;
}

// ─── INSTRUMENTS ───

export function nearestTo(sound) {
  const { set, program } = readSound(sound);
  if (set >= DRUMS) return `kit/${kits.some((kit) => kit.program === program) ? program : 0}`;
  return `gm/${program}`;
}

async function fetchSampler(sound) {
  await ready;
  const { bank, set, program } = readSound(sound);
  const kit = set === DRUMS;
  if (bank === HOME) {
    const file = `${kit ? "kit" : ""}${program}`;
    const [zones, waves] = await Promise.all([fetch(`sounds/${file}.json`), fetch(`sounds/${twins[file] ?? file}.pack`)]);
    if (!zones.ok || !waves.ok) throw new Error("Missing");
    const whole = await unpack(waves);
    return Sampler.load(await zones.json(), (from, count) => whole.subarray(from, from + count), kit);
  }
  if (!files.has(bank)) throw new Error("Missing");
  const font = await fontOf(bank);
  const preset = font.presets.find((other) => other.bank === set && other.program === program);
  const zones = preset ? font.zones(preset, kit ? KEYS : undefined) : [];
  if (!zones.length) throw new Error("Empty");
  return Sampler.load(zones, font.read, kit);
}

export async function samplerFor(sound) {
  const made = loaded.get(sound) ?? (await fetchSampler(sound));
  loaded.delete(sound);
  loaded.set(sound, made);
  if (loaded.size > 6) loaded.delete(loaded.keys().next().value);
  return made;
}
