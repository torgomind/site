// app.js
import { Band } from "./band.js";
import { OCTAVES, PACES, WAYS } from "./engine/arp.js";
import * as Banks from "./engine/banks.js";
import { ROLLED } from "./engine/beats.js";
import { nameOf } from "./engine/names.js";
import { BEATS, PIECES as DRUMS } from "./engine/drums.js";
import { EFFECTS } from "./engine/effects.js";
import { SCALES } from "./engine/data.js";
import { writeMidi } from "./engine/midi.js";
import { writeMp3 } from "./engine/record.js";
import { readCode, writeCode } from "./engine/share.js";
import { Player } from "./engine/player.js";
import { barSteps, defaultGroups, groupingsOf, groupStarts, stepsPerBeat } from "./engine/rhythm.js";
import { SHAPES } from "./engine/shapes.js";
import * as Song from "./engine/song.js";
import { chordPerBar, likelihood, NOTE_NAMES, pitchOf, presetsFor } from "./engine/theory.js";
import { baseOf } from "./engine/tune.js";
import { FACES } from "./faces.js";
import { Roll } from "./roll.js";
import { Strip } from "./strip.js";
import { TIPS } from "./tips.js";

const $ = (id) => document.getElementById(id);
const { TITLES } = Song;
const PIECES = { chords: "Chords", tune: "Melody", bass: "Bass", drums: "Drums" };
const PICTURES = { chords: "harp", tune: "lute", bass: "keyboard0a", drums: "drums0a", effects: "mixer0c", dice: "dice_roll", die: "own_dice", alien: "alien_roll", probe: "own_alien", undo: "arrow2c", save: "disk3_8b", midi: "own_midi", mp3: "own_mp3", share: "envelope04a", copy: "b2_copy0b", copied: "b2_tick", tips: "question_mark1c", import: "install0d", endless: "endless_roll", spread: "arrows0g", open: "lock_open", shut: "lock_shut", heard: "speaker3a", muted: "speaker3f", play: "own_play", loop: "own_loop", stop: "own_stop", octave: "own_octave", way: "own_way", type: "b5_notes", density: "doc12_music", pace: "gauge0a" };
const SECTIONS = { intro: "sunset1b", verse: "quill0b", prechorus: "fireworks1b", chorus: "fireworks0a", bridge: "bridge0d", final: "trophy0c", outro: "sunset1a" };
const PEDALS = { filter: "funnel0b", drive: "flame0b", chorus: "bells", phaser: "swirl0d", delay: "stopwatch2a", reverb: "cave" };
const KIT = { b: "tambourine", c: "cymbol0b", o: "hat_open", h: "hat_shut", t: "drum0f", l: "drum0d", r: "drum0b", s: "drum0a", k: "drum0c" };
const STYLES = {
  chord: [["ring", "Ring"], ["strum", "Strum"], ["pick", "Pick"]],
  bass: [["follow", "Follow"], ["drone", "Drone"]],
  drums: [[ROLLED, ROLLED], ...Object.keys(BEATS).map((name) => [name, name])],
};
const ICONS = {
  cross: "M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2z",
  fold: "M2 5h3v2h2v2h2V7h2V5h3v3h-2v2h-2v2H6v-2H4V8H2z",
  star: "M7 1h2v4h6v2h-2v2h-1v2h1v4h-2v-2H9v-1H7v1H5v2H3v-4h1V9H3V7H1V5h6z",
  grip: "M4 2h3v3H4zM9 2h3v3H9zM4 7h3v3H4zM9 7h3v3H9zM4 12h3v3H4zM9 12h3v3H9z",
};
const KEEP = "luteboye";
const ROOM = 12;
const small = matchMedia("(max-width: 600px), (max-height: 500px) and (pointer: coarse)");
const touch = matchMedia("(pointer: coarse)");

const player = new Player();
const past = [];
const made = {};
const view = {};
const band = new Band($("boye"));
let store = read();
let song = store.song ?? Song.newSong();
let pool = {};
let place = Math.min(Number.isInteger(store.place) ? store.place : 0, song.form.length - 1);
let role = song.form[place];
let notice = "";
let endless = false;
let breath = 0;
let awake = null;

function read() {
  const fresh = { saves: [], stars: [], volume: 0.8, tips: true };
  let text = null;
  try {
    text = localStorage.getItem(KEEP);
    const kept = { ...fresh, ...JSON.parse(text) };
    if (text?.includes('"rhythm":[')) localStorage.setItem(`${KEEP}-before`, text);
    else if (text && !text.includes('"band":')) localStorage.setItem(`${KEEP}-before-band`, text);
    else if (text && !text.includes('"tuneMuted":')) localStorage.setItem(`${KEEP}-before-mute`, text);
    if (kept.song) kept.song = Song.upgrade(kept.song);
    kept.saves = kept.saves.map((saved) => ({ ...saved, song: Song.upgrade(saved.song) }));
    for (const saved of kept.saves) saved.face ??= newFace(kept.saves);
    const now = JSON.stringify(kept.song);
    const same = kept.saves.filter((saved) => JSON.stringify(saved.song) === now);
    if (same.length) kept.song = (same.find((saved) => saved.id === kept.opened) ?? same[0]).song;
    return kept;
  } catch {
    if (text) localStorage.setItem(`${KEEP}-unread`, text);
    return fresh;
  }
}

function newFace(saves) {
  const free = FACES.filter((face) => !saves.some((saved) => saved.face === face));
  const from = free.length ? free : FACES;
  return from[Math.floor(Math.random() * from.length)];
}

function keep() {
  store.song = song;
  store.place = place;
  try {
    localStorage.setItem(KEEP, JSON.stringify(store));
  } catch {}
}

function make(tag, props = {}, ...inside) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...inside);
  return node;
}

function icon(name) {
  const holder = document.createElement("template");
  holder.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="${ICONS[name]}"/></svg>`;
  return holder.content.firstChild;
}

const image = (file) => make("img", { src: `icons/${file}.${/^(lock|own)_/.test(file) ? "png" : "gif"}`, alt: "" });
const picture = (name) => image(PICTURES[name]);

function hint(node, tip) {
  node.dataset.tip = tip;
  return node;
}

function show(next, spot = place) {
  song = next;
  place = Math.min(spot, song.form.length - 1);
  role = song.form[place];
  player.load(song, player.looping ? place : player.place);
  keep();
  draw();
}

function change(next, remember = true, spot = place) {
  if (next === song) return;
  setEndless(false);
  if (remember) remind();
  show(next, spot);
}

function remind() {
  past.push(song);
  if (past.length > 200) past.shift();
}

// ─── TOP ───

function lockButton(key, title) {
  const button = make("button", { className: "lock", onclick: () => change({ ...song, locks: { ...song.locks, [button.dataset.key]: !song.locks[button.dataset.key] } }) });
  button.dataset.key = key;
  hint(button, "lock");
  button.setAttribute("aria-label", `Lock ${title}`);
  return button;
}

function setTime(beats, unit, groups = defaultGroups(beats, unit)) {
  change(Song.setMeter(song, { beats, unit, groups }));
}

function buildTop() {
  NOTE_NAMES.forEach((name, i) => $("tonic").append(new Option(name, i)));
  for (let beats = 2; beats <= 15; beats++) $("beats").append(new Option(beats, beats));
  $("file").onchange = () => {
    importFonts([...$("file").files]);
    $("file").value = "";
  };
  for (const [id, title] of Object.entries(TITLES)) $("add").append(new Option(title, id));
  $("add").onchange = () => {
    const wanted = $("add").value;
    $("add").value = "";
    change(Song.addSection(song, wanted), true, song.form.length);
  };
  $("whole").onclick = () => (endless || player.doing === "song" ? halt() : start(0, false));
  $("endless").onclick = () => {
    if (endless) return halt();
    setEndless(true);
    rollNext();
  };
  $("track").onclick = seek;
  for (const field of document.querySelectorAll("[data-lock]")) field.append(lockButton(field.dataset.lock, field.dataset.lock === "form" ? "arrangement" : field.dataset.lock));
  for (let i = 0; i < 12; i++) $("notes").append(make("button", { onclick: () => toggleNote(i) }));
  for (const button of document.querySelectorAll("[data-icon]")) button.prepend(icon(button.dataset.icon));
  for (const button of document.querySelectorAll("[data-picture]")) button.prepend(...button.dataset.picture.split(" ").map(picture));
  $("tips").onclick = () => {
    store.tips = !store.tips;
    hideTip();
    keep();
    drawTop();
  };
  $("close").onclick = () => $("scales").close();

  $("tonic").onchange = () => change({ ...song, tonic: Number($("tonic").value) });
  $("beats").onchange = () => setTime(Number($("beats").value), song.meter.unit);
  $("unit").onchange = () => setTime(song.meter.beats, Number($("unit").value));
  $("groups").onchange = () => setTime(song.meter.beats, song.meter.unit, $("groups").value.split("+").map(Number));
  slide($("speed"), (value) => {
    $("tempo").textContent = value;
    return { ...song, speed: value };
  });
  $("roll").onclick = () => rollSong(false);
  $("alien").onclick = () => rollSong(true);
  $("undo").onclick = undo;
  $("midi").onclick = () => download(new Blob([writeMidi(song)], { type: "audio/midi" }), `${nameOf(song)}.mid`);
  $("mp3").onclick = async () => {
    const button = $("mp3");
    const progress = (part) => button.style.setProperty("--done", `${Math.round(part * 100)}%`);
    const name = nameOf(song);
    button.disabled = true;
    notice = "";
    try {
      download(await writeMp3(player, progress), `${name}.mp3`);
    } catch {
      notice = "MP3 export failed.";
    }
    button.disabled = false;
    progress(0);
    draw();
  };
  $("save").onclick = () => {
    if (store.saves.length >= ROOM) return;
    store.count = (store.count ?? 0) + 1;
    store.saves.push({ id: store.count, face: newFace(store.saves), song });
    store.opened = store.count;
    keep();
    draw();
    $("saves").scrollLeft = $("saves").scrollWidth;
  };
  $("share").onclick = openShare;
  $("copy").onclick = copyLink;
  $("sharing").onclick = (event) => event.target === $("sharing") && $("sharing").close();
  const volume = $("volume").querySelector("input");
  volume.value = store.volume;
  const loudness = () => player.setVolume(small.matches && touch.matches ? 1 : store.volume);
  loudness();
  small.addEventListener("change", loudness);
  volume.oninput = () => {
    store.volume = Number(volume.value);
    player.setVolume(store.volume);
    keep();
  };
}

// ─── SHARING ───

const HOME = "https://www.torgomind.com/tools/luteboye/";
const nap = (ms) => new Promise((done) => setTimeout(done, ms));

function openShare() {
  notice = "";
  try {
    $("link").textContent = `${HOME}#${writeCode(song)}`;
  } catch {
    notice = "No link.";
    return draw();
  }
  $("copy").replaceChildren(picture("copy"));
  hideTip();
  $("sharing").showModal();
  $("link").scrollTop = 0;
}

async function copyLink() {
  getSelection().selectAllChildren($("link"));
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {}
  if (!copied) {
    try {
      await navigator.clipboard.writeText($("link").textContent);
    } catch {
      return;
    }
  }
  $("copy").replaceChildren(picture("copied"));
  await nap(700);
  $("sharing").close();
}

function openLink() {
  const code = location.hash.slice(1);
  if (!code) return;
  history.replaceState(null, "", location.pathname + location.search);
  try {
    const next = readCode(code);
    openSong(next);
  } catch {
    notice = "Invalid link.";
    draw();
  }
}

function rollSong(alien) {
  setEndless(false);
  newSong(alien);
}

function newSong(alien) {
  if (player.doing) player.stop();
  notice = "";
  remind();
  show(Song.rollAll(small.matches ? Song.freeUp(song) : song, pool, alien), 0);
  launch(0, false);
}

// ─── ENDLESS ───

const rollNext = () => newSong(Math.random() < 1 / 3);

function setEndless(on) {
  clearTimeout(breath);
  if (endless === on) return;
  endless = on;
  stayAwake();
}

async function stayAwake() {
  if (!endless) {
    awake?.release();
    awake = null;
    return;
  }
  if (!touch.matches || document.hidden || (awake && !awake.released)) return;
  const held = await navigator.wakeLock?.request("screen").catch(() => null);
  if (!held) return;
  if (!endless || (awake && !awake.released)) held.release();
  else awake = held;
}

player.ended = () => {
  clearTimeout(breath);
  if (endless) breath = setTimeout(rollNext, 2000);
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden || !endless) return;
  player.context?.resume();
  stayAwake();
});

// ─── SAVES ───

function openSong(next) {
  if (endless || player.doing) halt();
  notice = "";
  change(next, true, 0);
}

function openSave(saved) {
  store.opened = saved.id;
  openSong(saved.song);
  keep();
  start(0, false);
}

function currentSave() {
  const same = store.saves.filter((saved) => saved.song === song);
  return same.find((saved) => saved.id === store.opened) ?? same[0];
}

function download(file, name) {
  const link = make("a", { href: URL.createObjectURL(file), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function slide(input, next) {
  let before = null;
  input.addEventListener("input", () => {
    setEndless(false);
    before ??= song;
    song = next(Number(input.value));
    player.mix(song);
    keep();
  });
  input.addEventListener("change", () => {
    if (before) past.push(before);
    before = null;
    draw();
  });
}

function toggleNote(i) {
  if (i === 0) return;
  const notes = song.notes.includes(i) ? song.notes.filter((n) => n !== i) : [...song.notes, i].sort((a, b) => a - b);
  if (notes.length < 2) return;
  const known = SCALES.find((scale) => scale.notes.join() === notes.join());
  change(Song.setScale(song, known?.id ?? "custom", notes));
}

function undo() {
  if (!past.length) return;
  const replay = endless;
  if (replay) halt();
  show(past.pop(), replay ? 0 : place);
  if (replay) launch(0, false);
}

function start(from, looping, step) {
  setEndless(false);
  launch(from, looping, step);
}

function launch(from, looping, step) {
  player.play(from, looping, step).then(draw);
  draw();
}

function seek(event) {
  const box = $("track").getBoundingClientRect();
  const bars = song.form.flatMap((name, i) => Array.from({ length: Song.barsOf(song.parts[name]) }, (_, bar) => [i, bar]));
  const [from, bar] = bars[Math.max(0, Math.min(bars.length - 1, Math.floor(((event.clientX - box.left) / box.width) * bars.length)))];
  start(from, false, bar * barSteps(song.meter));
}

function loop(i) {
  if (player.doing === "loop" && place === i) return halt();
  aim(i);
  start(i, true);
}

function aim(next) {
  place = next;
  role = song.form[place];
  closeMenu();
  keep();
  draw();
}

function choose(next) {
  if (next === place) return;
  aim(next);
  if (player.doing === "loop") start(place, true);
}

// ─── INSTRUMENTS ───

function setSound(voice, sound) {
  notice = "";
  change(Song.setVoice(song, voice, { sound }));
  if (player.playing) return;
  const { tones } = Song.chordFor(song, 0);
  if (voice === "drums") return player.preview([36, 42, 38, 42], voice, 0.16);
  if (voice === "bass") return player.preview([36 + tones[0]], voice);
  player.preview(tones.slice(0, 3).map((pc) => (voice === "tune" ? 60 : 48) + pc + (pc < tones[0] ? 12 : 0)), voice);
}

async function switchBank(voice, name) {
  const { program = 6 } = Banks.readSound(song.band[voice].sound);
  const sounds = [...(await Banks.soundsIn(name, voice === "drums")).values()].flat().map(([id]) => id);
  const same = sounds.find((id) => Banks.readSound(id).program === program);
  if (sounds.length) setSound(voice, same ?? sounds[0]);
  else notice = "No drums in soundfont.";
  draw();
}

async function gather() {
  pool = await Banks.everySound();
}

async function importFonts(list) {
  for (const file of list) {
    notice = "Loading";
    draw();
    try {
      const { name, kept } = await Banks.addBank(file);
      for (const lane of Object.values(player.lanes)) if (lane.wanted?.startsWith(`sf2/${name}/`)) lane.wanted = null;
      await switchBank("tune", name);
      await gather();
      notice = kept ? "" : "Not saved, file too big.";
    } catch {
      notice = "SF2 files only.";
    }
    draw();
  }
}

function drawFonts() {
  const names = Banks.bankNames().slice(1);
  if ($("fonts").dataset.names === names.join("/")) return;
  $("fonts").dataset.names = names.join("/");
  $("fonts").replaceChildren(...names.map((name) => {
    const remove = hint(make("button", { onclick: async () => {
      await Banks.removeBank(name);
      gather();
      for (const lane of Object.values(player.lanes)) if (lane.wanted?.startsWith(`sf2/${name}/`)) lane.wanted = null;
      let next = song;
      for (const voice of Song.VOICES) {
        const { bank, program } = Banks.readSound(song.band[voice].sound);
        if (bank === name) next = Song.setVoice(next, voice, { sound: voice === "drums" ? "kit/0" : `gm/${program}` });
      }
      if (next === song) draw();
      else change(next);
    } }, icon("cross")), "unbank");
    remove.setAttribute("aria-label", `Remove ${name}`);
    return make("span", {}, make("i", { textContent: name }), remove);
  }));
}

async function drawSounds(voice) {
  const head = view.heads[voice];
  const lane = player.lanes[voice];
  const { sound } = song.band[voice];
  const { bank } = Banks.readSound(sound);
  const names = Banks.bankNames();
  if (!names.includes(bank)) names.push(bank);
  if (head.bank.dataset.names !== names.join("/")) {
    head.bank.dataset.names = names.join("/");
    head.bank.replaceChildren(...names.map((name) => new Option(name, name)));
  }
  head.bank.value = bank;
  head.bank.hidden = names.length < 2;
  head.state.textContent = lane.loading ? "Loading" : lane.missing ? "Missing" : "";
  const wanted = `${bank}|${names.length}|${lane.missing}`;
  if (head.listed !== wanted) {
    head.listed = wanted;
    const groups = await Banks.soundsIn(bank, voice === "drums");
    if (head.listed !== wanted) return;
    head.sound.replaceChildren(
      ...[...groups].map(([title, sounds]) => {
        const group = make("optgroup", { label: title });
        group.append(...sounds.map(([id, label]) => new Option(label, id)));
        return group;
      }),
    );
  }
  head.sound.value = song.band[voice].sound;
}

function drawHead(voice, part) {
  const head = view.heads[voice];
  drawSounds(voice);
  head.level.value = song.band[voice].level;
  const muted = Song.mutedIn(part, voice);
  const face = `icons/${PICTURES[muted ? "muted" : "heard"]}.gif`;
  if (head.mute.firstChild.getAttribute("src") !== face) head.mute.firstChild.src = face;
  head.mute.setAttribute("aria-pressed", muted);
  head.mute.closest(".lane").classList.toggle("muted", muted);
  if (head.style) head.style.value = part[voice];
  head.spread.disabled = Song.spread(song, role, voice) === song;
  if (head.wet) {
    head.wet.classList.toggle("on", song.band.drums.wet);
    head.wet.setAttribute("aria-pressed", song.band.drums.wet);
  }
  if (!head.shift) return;
  const shift = Song.shiftIn(part, voice);
  head.shift.count.textContent = shift > 0 ? `+${shift}` : shift;
  head.shift.down.disabled = shift <= -Song.FARTHEST;
  head.shift.up.disabled = shift >= Song.FARTHEST;
}

addEventListener("dragover", (event) => event.dataTransfer.types.includes("Files") && event.preventDefault());
addEventListener("drop", (event) => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  importFonts([...event.dataTransfer.files]);
});

// ─── EFFECTS ───

const pedals = {};

function buildEffects() {
  const rack = make("div", { className: "rack" });
  for (const [id, { name, knobs }] of Object.entries(EFFECTS)) {
    const power = hint(make("button", { className: "power", onclick: () => {
      change(Song.setEffect(song, id, { on: !song.fx[id].on }));
    } }), "power");
    power.setAttribute("aria-label", name);
    const title = hint(make("button", { className: "title", onclick: () => {
      store.pedals = store.pedals?.includes(id) ? store.pedals.filter((other) => other !== id) : [...(store.pedals ?? []), id];
      keep();
      draw();
    } }, image(PEDALS[id]), icon("fold")), `${id}.pedal`);
    title.setAttribute("aria-label", `${name} settings`);
    const rows = knobs.map(({ key, name: label, options, show }) => {
      const value = make("output");
      let input;
      if (options) {
        input = make("select", { onchange: () => change(Song.setEffect(song, id, { [key]: input.value })) }, ...options.map(([one, text]) => new Option(text, one)));
      } else {
        input = make("input", { type: "range", min: 0, max: 100, step: 1 });
        slide(input, (amount) => {
          value.textContent = show(amount);
          return Song.setEffect(song, id, { [key]: amount });
        });
      }
      return { key, input, value, show, row: hint(make("label", {}, make("span", { textContent: label }), input, ...(options ? [] : [value])), `${id}.${key}`) };
    });
    const body = make("div", { className: "knobs" }, ...rows.map(({ row }) => row));
    const box = make("div", { className: "pedal" }, make("div", {}, power, title), body);
    pedals[id] = { box, power, title, body, rows };
    drag(title, () => {
      let to = null;
      box.classList.add("held");
      return {
        move(x, y, right, down) {
          box.style.transform = `translate(${right}px, ${down}px)`;
          to = song.fx.order.findIndex((other) => {
            if (other === id) return false;
            const spot = pedals[other].box.getBoundingClientRect();
            return x >= spot.left && x <= spot.right && y >= spot.top && y <= spot.bottom;
          });
          song.fx.order.forEach((other, i) => pedals[other].box.classList.toggle("over", i === to));
        },
        end(done) {
          box.classList.remove("held");
          box.style.transform = "";
          for (const { box: other } of Object.values(pedals)) other.classList.remove("over");
          if (done && to !== null && to >= 0) change(Song.moveEffect(song, song.fx.order.indexOf(id), to));
        },
      };
    });
  }
  view.rack = rack;
  const title = hint(make("h3", {}, picture("effects"), "Effects"), "effects");
  return make("section", { className: "lane effects" }, make("div", { className: "side" }, make("div", { className: "row" }, title, lockButton("effects", "effects"))), rack);
}

function drawEffects() {
  if (view.rack.dataset.order !== song.fx.order.join()) {
    view.rack.dataset.order = song.fx.order.join();
    view.rack.replaceChildren(...song.fx.order.map((id) => pedals[id].box));
  }
  for (const [id, { box, power, title, body, rows }] of Object.entries(pedals)) {
    const own = song.fx[id];
    const open = Boolean(store.pedals?.includes(id));
    box.classList.toggle("lit", own.on);
    power.setAttribute("aria-pressed", own.on);
    title.setAttribute("aria-expanded", open);
    body.hidden = !open;
    box.classList.toggle("wide", open);
    for (const { key, input, value, show } of rows) {
      input.value = own[key];
      if (show) value.textContent = show(own[key]);
    }
  }
}

function halt() {
  setEndless(false);
  player.stop();
  draw();
}

// ─── SCALES ───

function listScales() {
  const want = $("search").value.trim().toLowerCase();
  const matching = SCALES.filter((scale) => scale.names.some((name) => name.toLowerCase().includes(want)));
  const groups = new Map();
  const starred = matching.filter((scale) => store.stars.includes(scale.id));
  if (starred.length) groups.set("Favourites", starred);
  for (const scale of matching) groups.set(scale.group, [...(groups.get(scale.group) ?? []), scale]);
  $("list").replaceChildren(
    ...[...groups].flatMap(([title, scales]) => [
      make("h3", { textContent: title }),
      ...scales.map((scale) => {
        const yes = store.stars.includes(scale.id);
        const star = make("button", { className: yes ? "star yes" : "star", onclick: () => {
          store.stars = yes ? store.stars.filter((id) => id !== scale.id) : [...store.stars, scale.id];
          keep();
          listScales();
        } }, icon("star"));
        star.setAttribute("aria-label", `Favourite ${scale.names[0]}`);
        const others = scale.names.slice(1).join(", ");
        return make("div", {}, star, make("button", { className: song.scale === scale.id ? "on" : "", onclick: () => {
          change(Song.setScale(song, scale.id));
          listScales();
        } }, scale.names[0], ...(others ? [" ", make("small", { textContent: others })] : [])));
      }),
    ]),
  );
}

$("scale").onclick = () => {
  $("search").value = "";
  listScales();
  $("scales").showModal();
};
$("search").oninput = listScales;
$("scales").onclick = (event) => {
  if (event.target === $("scales")) $("scales").close();
};

// ─── SECTIONS ───

function drag(node, begin) {
  node.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    const from = [event.clientX, event.clientY];
    let held = null;
    const move = (now) => {
      if (now.pointerId !== event.pointerId) return;
      if (!held) {
        if (Math.hypot(now.clientX - from[0], now.clientY - from[1]) < 6) return;
        hideTip();
        held = begin();
        document.body.classList.add("dragging");
      }
      held.move(now.clientX, now.clientY, now.clientX - from[0], now.clientY - from[1]);
    };
    const end = (now) => {
      if (now.pointerId !== event.pointerId) return;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      if (!held) return;
      document.body.classList.remove("dragging");
      const quiet = (click) => click.stopPropagation();
      addEventListener("click", quiet, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", quiet, { capture: true }));
      held.end(now.type === "pointerup");
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  });
}

const blocks = () => [...$("form").children];
const blockAt = (x, y) => blocks().findIndex((block) => {
  const box = block.getBoundingClientRect();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
});

function buildBlock(name, i) {
  const pick = hint(make("button", { className: "pick", onclick: () => choose(i) }, make("span", {}, image(SECTIONS[name]), TITLES[name]), make("canvas"), make("b")), "block");
  const play = hint(make("button", { className: "from", onclick: () => loop(i) }), "loop");
  const remove = hint(make("button", { className: "gone", onclick: () => drop(i) }, icon("cross")), "drop");
  remove.setAttribute("aria-label", `Remove ${TITLES[name]}`);
  const block = make("div", { className: `tint ${name}` }, pick, play, remove);
  drag(pick, () => {
    let gap = null;
    block.classList.add("held");
    return {
      move(x, y, right, down) {
        block.style.transform = `translate(${right}px, ${down}px)`;
        const others = blocks();
        const over = others.findIndex((other, n) => {
          if (n === i) return false;
          const box = other.getBoundingClientRect();
          return x >= box.left - 4 && x <= box.right + 4 && y >= box.top && y <= box.bottom;
        });
        const box = others[over]?.getBoundingClientRect();
        gap = box ? over + (x > box.left + box.width / 2 ? 1 : 0) : null;
        others.forEach((other, n) => {
          other.classList.toggle("ahead", n === over && gap === over);
          other.classList.toggle("behind", n === over && gap === over + 1);
        });
      },
      end(done) {
        block.classList.remove("held");
        block.style.transform = "";
        for (const other of blocks()) other.classList.remove("ahead", "behind");
        if (done && gap !== null) reorder(i, gap > i ? gap - 1 : gap);
      },
    };
  });
  return block;
}

function reorder(from, to) {
  if (from === to) return;
  if (!player.looping) player.place = Song.movedPlace(player.place, from, to);
  change(Song.moveSection(song, from, to), true, Song.movedPlace(place, from, to));
}

function drop(i) {
  if (song.form.length < 2) return;
  if (!player.looping && i < player.place) player.place--;
  change(Song.removeSection(song, i), true, i < place ? place - 1 : place);
}

function titleOf(piece) {
  const title = hint(make("h3", {}, picture(piece), PIECES[piece], icon("grip")), piece);
  drag(title, () => {
    const ghost = make("div", { className: `ghost tint ${role}` }, picture(piece), PIECES[piece]);
    document.body.append(ghost);
    let over = -1;
    return {
      move(x, y) {
        ghost.style.transform = `translate(${x + 10}px, ${y + 10}px)`;
        over = blockAt(x, y);
        if (song.form[over] === role) over = -1;
        blocks().forEach((block, n) => block.classList.toggle("over", n === over));
      },
      end(done) {
        ghost.remove();
        for (const block of blocks()) block.classList.remove("over");
        if (done && over >= 0) change(Song.copyPiece(song, role, song.form[over], piece));
      },
    };
  });
  return title;
}

function sideOf(piece, voice, ...extra) {
  const level = make("input", { type: "range", min: 0, max: 1.5, step: 0.01 });
  level.setAttribute("aria-label", `${PIECES[piece]} volume`);
  slide(level, (value) => Song.setVoice(song, voice, { level: value }));
  const head = { level: hint(level, "level"), state: make("output") };
  head.bank = hint(make("select", { onchange: () => switchBank(voice, head.bank.value) }), "bank");
  head.bank.setAttribute("aria-label", `${PIECES[piece]} soundfont`);
  head.sound = hint(make("select", { onchange: () => setSound(voice, head.sound.value) }), voice === "drums" ? "kit" : "sound");
  head.sound.setAttribute("aria-label", `${PIECES[piece]} instrument`);
  head.mute = hint(make("button", { className: "mute", onclick: () => change(Song.toggleMute(song, role, voice)) }, make("img", { alt: "" })), "mute");
  head.mute.setAttribute("aria-label", `Mute ${PIECES[piece]}`);
  const last = make("div", { className: "row" });
  if (STYLES[voice]) {
    head.style = hint(make("select", { onchange: () => change(Song.setStyle(song, role, voice, head.style.value)) }, ...STYLES[voice].map(([value, label]) => new Option(label, value))), voice);
    head.style.setAttribute("aria-label", `${PIECES[piece]} style`);
    last.append(head.style);
  }
  if (voice !== "drums") {
    head.shift = stepper("Octave", "shift", (move) => change(Song.setShift(song, role, Song.shiftIn(song.parts[role], voice) + move, voice)));
    last.append(head.shift.box);
  } else {
    head.wet = hint(make("button", { textContent: "Effects", onclick: () => change(Song.setVoice(song, "drums", { wet: !song.band.drums.wet })) }), "wet");
    last.append(head.wet);
  }
  if (piece === "bass") last.append(pieceLock(piece));
  if (piece === "drums") last.append(...rollAndLock(piece, Song.rollDrums));
  head.spread = hint(make("button", { className: "spread", onclick: () => change(Song.spread(song, role, voice)) }, picture("spread")), `spread.${voice}`);
  head.spread.setAttribute("aria-label", `Use these ${PIECES[piece]} settings in every section`);
  last.append(head.spread);
  view.heads[voice] = head;
  return make("div", { className: "side" }, make("div", { className: "row" }, titleOf(piece), head.mute, head.state, level), make("div", { className: "row" }, head.bank, head.sound, lockButton(`sound.${voice}`, `${PIECES[piece]} instrument`)), last, ...extra);
}

function pieceLock(piece) {
  const lock = lockButton(piece, piece);
  lock.dataset.piece = piece;
  return lock;
}

function rollAndLock(piece, roll) {
  const button = hint(make("button", { className: "die", onclick: () => change(roll(song, role)) }, picture("die")), `roll${piece}`);
  button.setAttribute("aria-label", `Roll ${PIECES[piece]}`);
  return [button, pieceLock(piece)];
}

const laneOf = (piece, side, ...inside) => make("section", { className: `lane ${piece}` }, side, make("div", { className: "field" }, ...inside));

function picker(sign, label, options, tip, pick) {
  const select = make("select", { onchange: () => pick(select.value) }, ...options.map(([value, title]) => new Option(title, value)));
  const box = hint(make("label", { className: "picker" }, picture(sign), select), tip);
  select.setAttribute("aria-label", label);
  return { box, select };
}

function stepper(label, tip, move) {
  const button = (text, by, name) => {
    const made = make("button", { textContent: text, onclick: () => move(by) });
    made.setAttribute("aria-label", `${label} ${name}`);
    return made;
  };
  const [down, up, count] = [button("-", -1, "down"), button("+", 1, "up"), make("output")];
  const box = hint(make("div", { className: "stepper" }, picture("octave"), down, count, up), tip);
  return { box, down, up, count };
}

function buildPart() {
  view.heads = {};
  view.title = make("h2");
  view.play = hint(make("button", { className: "play", onclick: () => loop(place) }), "play");
  const roll = hint(make("button", { className: "die", onclick: () => change(Song.rollPart(song, role)) }, picture("die")), "part");
  roll.setAttribute("aria-label", "Roll section");
  view.length = hint(make("select", { onchange: () => change(Song.setBars(song, role, Number(view.length.value))) }, ...Array.from({ length: Song.BARS }, (_, i) => new Option(i ? `${i + 1} bars` : "1 bar", i + 1))), "bars");
  view.length.setAttribute("aria-label", "Section length");
  view.spreadBars = hint(make("button", { className: "spread", onclick: () => change(Song.spreadBars(song, role)) }, picture("spread")), "spread.bars");
  view.spreadBars.setAttribute("aria-label", "Use this length in every section");

  view.preset = make("select", { onchange: () => {
    const preset = presetsFor(song.notes)[view.preset.value];
    if (preset) change(Song.setChords(song, role, preset.chords));
  } });
  view.preset.className = "preset";
  hint(view.preset, "presets").setAttribute("aria-label", "Chord presets");
  view.chords = make("div", { className: "chords" });
  view.edits = make("span", { className: "edits" });
  const chords = laneOf("chords", sideOf("chords", "chord"), make("div", { className: "bar" }, view.preset, ...rollAndLock("chords", Song.rollChords), view.edits), view.chords);

  view.mode = picker("type", "Type", [["tune", "Melody"], ["arp", "Arpeggio"]], "mode", (value) => change(Song.setMode(song, role, value)));
  view.shape = make("select", { onchange: () => {
    const shape = SHAPES[view.shape.value];
    if (shape) change(Song.setShape(song, role, shape));
  } }, new Option("Presets", ""), ...SHAPES.map((shape, i) => new Option(shape.name, i)));
  view.shape.className = "shape";
  hint(view.shape, "shapes").setAttribute("aria-label", "Melody presets");
  view.density = picker("density", "Notes", [["sparse", "Sparse"], ["medium", "Medium"], ["busy", "Busy"]], "density", (value) => change(Song.setDensity(song, role, value)));
  view.way = picker("way", "Direction", WAYS, "way", (way) => change(Song.setArp(song, role, { way })));
  view.pace = picker("pace", "Speed", PACES, "pace", (pace) => change(Song.setArp(song, role, { pace: Number(pace) })));
  view.octaves = picker("octave", "Octaves", OCTAVES, "octaves", (octaves) => change(Song.setArp(song, role, { octaves: Number(octaves) })));
  view.canvas = hint(make("canvas"), "canvas");
  const tune = laneOf("tune", sideOf("tune", "tune"), make("div", { className: "bar" }, view.mode.box, view.shape, ...["density", "way", "pace", "octaves"].map((key) => view[key].box), ...rollAndLock("tune", Song.rollTune)), view.canvas);
  view.roll = new Roll(view.canvas, {
    edit: (notes) => change(Song.setLine(song, role, notes)),
    hear: (step) => !player.playing && player.preview([Song.shifted(pitchOf(step, song.notes, baseOf(song)), Song.shiftIn(song.parts[role], "tune"))]),
  });

  const low = make("canvas");
  const beats = hint(make("canvas"), "hits");
  const bass = laneOf("bass", sideOf("bass", "bass"), low);
  const drums = laneOf("drums", sideOf("drums", "drums"), beats);
  view.bass = new Strip(low);
  view.drums = new Strip(beats, (at, line) => {
    change(Song.toggleHit(song, role, at, DRUMS[line].id));
  }, (line, spot) => {
    const tip = line < 0 ? "hits" : `hits.${DRUMS[line].id}`;
    if (beats.dataset.tip === tip) return;
    beats.dataset.tip = tip;
    tipSpot = spot;
    hideTip();
    aimTip(beats);
  });

  view.kit = DRUMS.map(({ id }) => make("img", { src: `icons/kit_${KIT[id]}.png` }));
  for (const sign of view.kit) sign.onload = () => view.drums.show(view.drums.view);

  view.notice = make("output", { id: "notice" });
  const fonts = make("span", { id: "fonts" });
  const load = hint(make("button", { onclick: () => $("file").click() }, picture("import"), "SF2"), "import");
  view.box = make("article", { className: "part" }, make("div", { className: "head" }, view.title, view.play, roll, make("i", { className: "split" }), view.length, view.spreadBars, make("span", { className: "fonts" }, view.notice, fonts, load)), chords, tune, bass, drums, buildEffects());
  $("part").append(view.box);
  drawEffects();
}

function openMenu(button, index) {
  const list = song.parts[role].chords;
  const before = list[(index - 1 + list.length) % list.length];
  const options = [0, 1, 2, 3, 4, 5, 6].map((degree) => ({ degree, odds: likelihood(before, degree, song.notes) })).sort((a, b) => b.odds - a.odds);
  const most = options[0].odds;
  $("menu").className = `tint ${role}`;
  hideTip();
  $("menu").replaceChildren(
    ...options.map(({ degree, odds }) => {
      const chord = Song.chordFor(song, degree);
      const pick = make("button", { onclick: () => {
        const next = list.slice();
        next[index] = degree;
        if (!player.playing) player.preview(chord.tones.map((pc, i) => 48 + pc + (i && pc < chord.tones[0] ? 12 : 0)), Song.mutedAll(song, "chord") ? "tune" : "chord");
        closeMenu();
        change(Song.setChords(song, role, next));
      } }, chord.numeral, make("small", { textContent: chord.name }));
      hint(pick, "choice");
      pick.style.opacity = 0.6 + 0.4 * (odds / most);
      if (degree === list[index]) pick.className = "on";
      return pick;
    }),
  );
  $("menu").hidden = false;
  const spot = button.getBoundingClientRect();
  const wide = $("menu").offsetWidth;
  $("menu").style.left = `${Math.max(8, Math.min(spot.left, document.documentElement.clientWidth - wide - 8)) + scrollX}px`;
  $("menu").style.top = `${spot.bottom + 4 + scrollY}px`;
}

const closeMenu = () => ($("menu").hidden = true);
addEventListener("pointerdown", (event) => {
  if (!event.target.closest("#menu")) closeMenu();
});

// ─── DRAWING ───

function drawTop() {
  const whole = endless || player.doing === "song";
  $("endless").classList.toggle("on", endless);
  $("endless").setAttribute("aria-pressed", endless);
  $("whole").replaceChildren(picture(whole ? "stop" : "play"));
  $("whole").setAttribute("aria-label", whole ? "Stop" : "Play song");
  $("whole").classList.toggle("on", whole);
  $("notice").textContent = notice;
  $("word").textContent = notice;
  document.body.classList.toggle("wild", Boolean(song.wild));
  document.body.style.setProperty("--sick", `${(song.wild ?? 0) * 137}deg`);
  band.infect(song.wild ?? 0);
  for (const button of document.querySelectorAll(".die")) {
    const face = song.wild ? "probe" : "die";
    if (button.dataset.face !== face) button.replaceChildren(picture(face));
    button.dataset.face = face;
  }
  $("save").disabled = store.saves.length >= ROOM;
  drawFonts();
  $("tips").classList.toggle("on", store.tips);
  $("tips").setAttribute("aria-pressed", store.tips);
  $("undo").disabled = !past.length;
  $("tonic").value = song.tonic;
  $("scale").textContent = Song.scaleName(song);
  $("beats").value = song.meter.beats;
  $("unit").value = song.meter.unit;
  $("groups").replaceChildren(...groupingsOf(song.meter.beats).map((list) => new Option(list.join("+"))));
  $("groups").value = song.meter.groups.join("+");
  $("groups").hidden = $("groups").options.length < 2;
  $("speed").value = song.speed;
  $("tempo").textContent = song.speed;
  [...$("notes").children].forEach((button, i) => {
    button.textContent = NOTE_NAMES[(song.tonic + i) % 12];
    button.classList.toggle("on", song.notes.includes(i));
  });
  for (const button of document.querySelectorAll(".lock")) {
    if (button.dataset.piece) button.dataset.key = `${role}.${button.dataset.piece}`;
    const shut = Boolean(song.locks[button.dataset.key]);
    if (button.dataset.shut !== String(shut)) button.replaceChildren(picture(shut ? "shut" : "open"));
    button.dataset.shut = shut;
    button.classList.toggle("on", shut);
    button.setAttribute("aria-pressed", shut);
  }
  for (const id of ["saved", "saves"]) $(id).hidden = !store.saves.length;
  const current = currentSave();
  $("saves").replaceChildren(
    ...store.saves.map((saved) => {
      const remove = make("button", { onclick: () => {
        store.saves = store.saves.filter((other) => other !== saved);
        keep();
        draw();
      } }, icon("cross"));
      hint(remove, "remove");
      remove.setAttribute("aria-label", `Delete ${saved.face}`);
      const open = make("button", { ariaLabel: `Play ${saved.face}`, className: saved === current ? "on" : "", onclick: () => openSave(saved) }, image(`faces/${saved.face}`));
      if (saved === current) open.setAttribute("aria-current", "true");
      return make("span", {}, hint(open, "saved"), remove);
    }),
  );
}

function drawPart() {
  const part = song.parts[role];
  const { chords } = part;
  view.box.className = `part tint ${role}`;
  if (view.title.dataset.role !== role) {
    view.title.dataset.role = role;
    view.title.replaceChildren(image(SECTIONS[role]), TITLES[role]);
  }
  view.length.value = Song.barsOf(part);
  view.spreadBars.disabled = Song.spreadBars(song, role) === song;
  const looping = player.doing === "loop";
  view.play.replaceChildren(picture(looping ? "stop" : "loop"));
  view.play.setAttribute("aria-label", looping ? "Stop" : "Loop section");
  view.play.classList.toggle("on", looping);
  for (const voice of Song.VOICES) drawHead(voice, part);
  const edit = (label, name, tip, usable, next) => {
    const button = make("button", { className: "edit", textContent: label, disabled: !usable, onclick: () => change(Song.setChords(song, role, next())) });
    button.setAttribute("aria-label", name);
    return hint(button, tip);
  };
  const slots = chordPerBar(chords.map((_, i) => i)).slice(0, Song.barsOf(part));
  view.chips = slots.map((slot, bar) => {
    const chord = Song.chordFor(song, chords[slot]);
    const again = slots.indexOf(slot) < bar;
    return hint(make("button", { className: again ? "again" : "", onclick: (event) => openMenu(event.currentTarget, slot) }, chord.numeral, make("small", { textContent: chord.name })), "chip");
  });
  view.chords.replaceChildren(...view.chips);
  view.edits.replaceChildren(edit("-", "Remove chord", "less", Song.shownChords(part) > 1, () => Song.lessChords(part)), edit("+", "Add chord", "more", Song.shownChords(part) < Song.barsOf(part), () => Song.moreChords(part)));
  const presets = presetsFor(song.notes);
  view.preset.replaceChildren(new Option("Presets", ""), ...presets.map((preset, i) => new Option(`${preset.chords.map((degree) => Song.chordFor(song, degree).numeral).join(" ")}   ${preset.moods.join(" ")}`, i)));
  const [preset, shape] = [presets.findIndex((one) => one.chords.join() === chords.join()), SHAPES.findIndex((one) => one.name === part.shape)];
  view.preset.value = preset < 0 ? "" : preset;
  view.shape.value = shape < 0 ? "" : shape;
  const arp = part.mode === "arp";
  for (const key of ["mode", "density", "way", "pace", "octaves"]) view[key].select.value = part[key];
  for (const box of [view.shape, view.density.box]) box.hidden = arp;
  for (const key of ["way", "pace", "octaves"]) view[key].box.hidden = !arp;
  const page = {
    notes: Song.shownLine(song, part),
    size: made[role].size,
    chords: made[role].chords,
    scale: song.notes,
    base: baseOf(song),
    tonic: song.tonic,
    beat: stepsPerBeat(song.meter),
    starts: groupStarts(song.meter),
    colour: COLOURS[role],
    room: roomForRoll,
  };
  view.roll.show(page);
  const { bars } = view.roll;
  view.chords.style.setProperty("--bars", bars);
  const { backing, size } = made[role];
  const common = { bars, count: Song.barsOf(part), size, beat: stepsPerBeat(song.meter), starts: groupStarts(song.meter), colour: COLOURS[role] };
  const low = backing.filter((note) => note.voice === "bass");
  const pitches = [...new Set(low.map((note) => note.pitch))].sort((a, b) => b - a);
  view.bass.show({ ...common, tall: 16, lines: pitches.map((pitch) => NOTE_NAMES[pitch % 12]), marks: low.map((note) => ({ ...note, line: pitches.indexOf(note.pitch) })) });
  const beats = backing.filter((note) => note.voice === "drums");
  view.drums.show({ ...common, tall: 20, lines: DRUMS.map(({ label }) => label), pictures: view.kit, marks: beats.map((note) => ({ ...note, line: DRUMS.findIndex(({ id }) => id === note.drum) })) });
  view.roll.show(page);
}

function roomForRoll() {
  if (innerHeight < 900 || innerWidth < 1100) return 0;
  const box = view.box.getBoundingClientRect();
  return innerHeight - 14 - (box.bottom + scrollY - view.canvas.clientHeight);
}

const COLOURS = Object.fromEntries(Song.ROLES.map((role) => [role, getComputedStyle(document.documentElement).getPropertyValue(`--${role}`).trim()]));

function sheet(canvas) {
  const ratio = devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width) return null;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const pen = canvas.getContext("2d");
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  return { pen, width, height };
}

function drawBlocks() {
  const order = song.form.join();
  if ($("form").dataset.order !== order) {
    $("form").dataset.order = order;
    $("form").replaceChildren(...song.form.map(buildBlock));
  }
  blocks().forEach((block, i) => {
    const name = song.form[i];
    block.classList.toggle("chosen", i === place);
    block.firstChild.setAttribute("aria-pressed", i === place);
    const looping = player.doing === "loop" && i === place;
    block.children[1].replaceChildren(picture(looping ? "stop" : "loop"));
    block.children[1].setAttribute("aria-label", looping ? "Stop" : `Loop ${TITLES[name]}`);
    block.children[2].hidden = song.form.length < 2;
    const page = sheet(block.querySelector("canvas"));
    const { melody, total } = made[name];
    if (!page || !melody.length) return;
    const pitches = melody.map((note) => note.pitch);
    const low = Math.min(...pitches);
    const range = Math.max(8, Math.max(...pitches) - low);
    page.pen.fillStyle = COLOURS[name];
    page.pen.globalAlpha = Song.mutedIn(song.parts[name], "tune") ? 0.3 : 1;
    for (const note of melody) {
      const y = page.height - 10 - ((note.pitch - low) / range) * (page.height - 20);
      page.pen.fillRect(6 + (note.at / total) * (page.width - 12), Math.round(y), Math.max(2, (note.length / total) * (page.width - 12) - 1), 4);
    }
  });
}

function draw() {
  for (const name of Song.rolesOf(song)) made[name] = Song.compilePart(song, name);
  drawTop();
  drawPart();
  drawEffects();
  drawBlocks();
}

const ENERGY = { intro: 0.5, verse: 0.8, prechorus: 1, chorus: 1.25, bridge: 0.55, final: 1.35, outro: 0.45 };
let shown = null;
let heard = null;

function dance(time, mark) {
  const on = mark?.role ?? role;
  const lit = Object.fromEntries(Song.VOICES.map((voice) => [voice, !Song.mutedIn(song.parts[on], voice)]));
  const colour = COLOURS[on];
  if (!mark) {
    heard = null;
    band.frame(time, { made: null, lit, colour });
    return;
  }
  if (heard && heard.place !== mark.place) band.spin();
  if (!heard || heard.place !== mark.place || heard.step !== mark.step) {
    if (groupStarts(song.meter).includes(mark.step % made[on].size)) band.turn();
    band.play(made[on], mark.step, lit, colour);
  }
  heard = mark;
  band.frame(time, { made: made[on], lit, colour, exact: mark.exact, beat: mark.exact / stepsPerBeat(song.meter), seconds: mark.seconds, energy: ENERGY[on] });
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function drawTrack(mark) {
  const stepsIn = (form) => form.reduce((sum, name) => sum + made[name].total, 0);
  const steps = stepsIn(song.form);
  const done = mark ? (stepsIn(song.form.slice(0, mark.place)) + Math.min(mark.exact, made[mark.role].total)) / steps : 0;
  const whole = steps * Song.stepSeconds(song);
  const text = `${clock(done * whole)} / ${clock(whole)}`;
  $("track").style.setProperty("--done", `${done * 100}%`);
  if ($("clock").textContent !== text) $("clock").textContent = text;
}

function follow(time) {
  requestAnimationFrame(follow);
  const heardNow = player.now();
  const mark = heardNow && song.parts[heardNow.role] ? heardNow : null;
  dance(time, mark);
  drawTrack(mark);
  if (!mark && !shown) return;
  if (shown?.chip) shown.chip.classList.remove("now");
  blocks().forEach((block, i) => {
    const here = Boolean(mark) && i === mark.place;
    block.classList.toggle("here", here);
    block.querySelector("b").style.transform = `scaleX(${here ? mark.exact / made[mark.role].total : 0})`;
  });
  const here = mark?.role === role;
  view.box.classList.toggle("here", here);
  if (here || shown) for (const page of [view.roll, view.bass, view.drums]) page.draw(here ? mark.exact : null);
  shown = mark ? {} : null;
  if (!here) return;
  shown.chip = view.chips[Math.floor(mark.step / made[role].size)];
  shown.chip?.classList.add("now");
}

// ─── TIPS ───

let tipTimer = 0;
let tipFor = null;
let tipSpot = null;

function hideTip() {
  clearTimeout(tipTimer);
  tipFor = null;
  $("tip").hidden = true;
}

function showTip(node) {
  if (!node.isConnected) return;
  const box = $("tip");
  const holder = $("scales").open ? $("scales") : document.body;
  if (box.parentNode !== holder) holder.append(box);
  box.textContent = TIPS[node.dataset.tip];
  box.className = `tint ${Song.ROLES.find((name) => node.closest(".tint")?.classList.contains(name)) ?? ""}`;
  box.hidden = false;
  const spot = (node.dataset.tip.startsWith("hits.") && tipSpot) || node.getBoundingClientRect();
  const x = Math.max(8, Math.min(spot.left, innerWidth - box.offsetWidth - 8));
  const below = spot.bottom + 8;
  const y = below + box.offsetHeight < innerHeight ? below : Math.max(8, spot.top - box.offsetHeight - 8);
  box.style.left = `${x}px`;
  box.style.top = `${y}px`;
}

function aimTip(target) {
  const node = target.closest?.("[data-tip]") ?? null;
  if (node === tipFor) return;
  hideTip();
  if (!node || !(store.tips || node === $("tips"))) return;
  tipFor = node;
  tipTimer = setTimeout(() => showTip(node), 350);
}

addEventListener("pointerover", (event) => event.pointerType !== "touch" && aimTip(event.target));
addEventListener("focusin", (event) => event.target.matches(":focus-visible") && aimTip(event.target));
addEventListener("focusout", hideTip);
addEventListener("pointerdown", hideTip);
addEventListener("scroll", hideTip, true);

// ─── KEYS ───

addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeMenu();
  if (event.target.matches("input[type=search]") || $("scales").open || $("sharing").open) return;
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) (endless || player.doing ? halt() : small.matches ? start(0, false) : loop(place));
  }
  if (event.key.toLowerCase() === "z" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    undo();
  }
});
addEventListener("resize", () => {
  draw();
});

buildTop();
buildPart();
player.changed = draw;
player.load(song, place);
openLink();
addEventListener("hashchange", openLink);
keep();
draw();
Banks.ready.then(() => {
  gather();
  draw();
});
document.fonts.ready.then(draw);
requestAnimationFrame(follow);
