// app.js
import { PLACES, SOUNDS } from "./engine/catalogue.js";
import { COMMON, floorFiles, forget, ready, zoneFiles } from "./game/art.js";
import { HIGH, MENU, Screen, WIDE, cobble, scribe, well, wide } from "./game/screen.js";
import { Effects } from "./game/sfx.js";
import { Game } from "./game/sim.js";
import { ZONES } from "./game/zones.js";
import { PRESETS } from "./presets.js";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const hold = (v, a, b) => Math.min(b, Math.max(a, v));
const SPEEDS = { Slow: 0.65, Normal: 1, Fast: 2 }, KEY = "oay2";
const settings = { ambience: 0.7, effects: 0.45, brightness: 0.5, speed: "Normal", mix: "", quietAmbience: false, quietEffects: false, lowest: false, minutes: 0, menu: true, auto: true, hushed: "" };
const heard = { ambience: "quietAmbience", effects: "quietEffects", brightness: "lowest" };

let kept = {};
try { kept = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch {}
for (const [k, v] of Object.entries(kept.settings ?? {})) if (k in settings && typeof v === typeof settings[k]) settings[k] = v;
for (const k of settings.hushed.split(" ").filter(Boolean)) settings[k] = false;
settings.hushed = "";
if (!Object.hasOwn(SPEEDS, settings.speed)) settings.speed = "Normal";

let game;
try { game = new Game(kept.game?.version === 1 ? kept.game : null); } catch { game = new Game(null); }
game.auto = settings.auto;
const screen = new Screen($("screen"));
let waiting = true, audio = null, ends = 0, zone = "";

function save() { try { localStorage.setItem(KEY, JSON.stringify({ settings, game: game.saved ? JSON.parse(game.saved) : null })); } catch {} }
setInterval(save, 15000);
addEventListener("pagehide", save);

// ─── SOUND ───

function layersOf(from) {
  const place = Object.hasOwn(PLACES, from.place) ? from.place : "open";
  return { place, drift: from.drift ?? 0.25, warmth: from.warmth ?? 0, layers: (from.layers ?? []).filter((l) => Object.hasOwn(SOUNDS, l.id)).map((l) => ({ id: l.id, volume: hold(l.volume ?? 0.6, 0, 1), far: l.far ?? 0, muffled: Boolean(l.muffled ?? (place !== "open" && !l.inside)), muted: false, dials: Object.fromEntries(SOUNDS[l.id].dials.map((d) => [d.key, hold(Number(l.dials?.[d.key] ?? d.start) || 0, 0, 1)])) })) };
}
async function wake() {
  audio ??= (async () => {
    const context = new AudioContext({ latencyHint: "playback" });
    await context.audioWorklet.addModule("engine/worklet.js");
    const node = new AudioWorkletNode(context, "ambience", { numberOfInputs: 0, outputChannelCount: [2] });
    const level = new GainNode(context, { gain: 0 }), night = new GainNode(context), door = new GainNode(context, { gain: 0 });
    node.connect(level).connect(night).connect(door).connect(context.destination);
    node.onprocessorerror = () => notice("Sound failed");
    return { context, node, level, night, door, effects: new Effects(context, night) };
  })();
  return audio;
}
async function tune() {
  if (!audio) return;
  const { node, level, context, effects } = await audio, own = PRESETS.find((p) => p.label === settings.mix);
  const here = ZONES[game.floor.vault ? "vault" : game.floor.zone];
  node.port.postMessage(layersOf(own ?? here.mix));
  level.gain.setTargetAtTime((settings.quietAmbience ? 0 : settings.ambience ** 2) * 1.6 * (own ? 1 : here.trim), context.currentTime, 0.1);
  effects.volume(settings.quietEffects ? 0 : settings.effects); effects.zone(game.floor.zone);
}
async function begin() {
  if (!waiting) return;
  waiting = false; $("begin").remove(); last = performance.now(); paintPlay();
  try {
    const { context, door } = await wake();
    context.resume(); tune();
    door.gain.setTargetAtTime(1, context.currentTime, 0.4);
  } catch (error) { console.error(error); audio = null; notice("Sound failed"); }
}
function play(on) { settings.auto = game.auto = on; begin(); paintPlay(); save(); }
const start = async () => { if (!waiting && audio) { const { context } = await audio; if (context.state === "suspended") context.resume(); } };
addEventListener("pointerdown", start); addEventListener("keydown", start);

async function setTimer(secs) {
  const { context, night } = await wake(), now = context.currentTime, fade = Math.min(600, secs / 3);
  night.gain.cancelScheduledValues(now); night.gain.setValueAtTime(night.gain.value, now); night.gain.linearRampToValueAtTime(1, now + 1);
  ends = secs ? now + secs : 0;
  if (secs) { night.gain.setValueAtTime(1, ends - fade); night.gain.linearRampToValueAtTime(0, ends); begin(); }
  tick();
}
async function tick() {
  if (!ends) return;
  const { context, night } = await audio;
  if (!ends) return;
  left = Math.max(0, Math.ceil(ends - context.currentTime)); 
  if (left === 0) { ends = 0; left = settings.minutes * 60; hush(); }
  paintTimer();
}
function hush() {
  const loud = Object.values(heard).filter((k) => k !== "lowest" && !settings[k]);
  for (const k of loud) settings[k] = true;
  settings.hushed = loud.join(" "); redraws.forEach((show) => show()); tune(); save();
  setTimeout(() => { if (!ends) setTimer(0); }, 1500);
}
setInterval(tick, 500);

// ─── RUNNING ───

let last = performance.now(), begun = 0, shown = 0, shade = "";
function listen() { game.hear = (event) => { if (!audio || waiting || settings.effects === 0 || settings.quietEffects) return; const delay = Math.max(0, (game.next - begun) / SPEEDS[settings.speed]); audio.then(({ context, effects }) => { if (context.state === "running") effects.play(event, delay); }); }; }
function run(now) {
  const dt = Math.min(5, (now - last) / 1000);
  last = now;
  if (waiting) return;
  begun = game.clock;
  game.rate = SPEEDS[settings.speed];
  game.advance(dt * game.rate);
  arrive();
}
function arrive() {
  const next = `${game.S.dungeon}.${game.S.depth}`;
  if (next !== zone) {
    zone = next;
    const { zones, depth } = game.S, here = zones[depth - 1], after = zones[depth];
    forget([here, after, zones[0]]);
    for (const path of [...floorFiles(game.floor), ...(after ? zoneFiles(after) : [])]) ready(path);
    tune();
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  if (now - shown < 30) return;
  shown = now; run(now);
  screen.draw(game, now / 1000);
  const next = `brightness(${(0.55 + glow() * 0.9).toFixed(2)})`;
  if (next !== shade) { shade = next; $("screen").style.filter = next; $("panel").style.filter = next; }
}
setInterval(() => { if (document.hidden) run(performance.now()); }, 500);

const glow = () => (settings.lowest ? 0 : settings.brightness);
let wall = "";
const pick = (w, h, across) => { const exact = Math.min(w / across, h / HIGH), whole = Math.floor(exact); return Math.max(0.5, whole >= 2 && whole / exact > 0.8 ? whole : exact); };
function fit() {
  const dpr = devicePixelRatio || 1, full = innerWidth * dpr, h = innerHeight * dpr, narrow = innerWidth < 800, away = document.body.classList.contains("away"), menu = narrow ? Math.min((full * 0.9) / MENU, h / HIGH) : pick(full, h, WIDE + MENU), beside = !away && !narrow, side = beside ? Math.round(MENU * menu) : 0, w = full - side, scale = beside ? menu : pick(full, h, WIDE);
  const across = Math.ceil(w / scale - 0.01), high = Math.min(420, Math.ceil(h / scale - 0.01)), s = $("screen").style;
  screen.resize(across, high);
  $("stage").style.left = `${side / dpr}px`; document.documentElement.style.setProperty("--px", `${menu / dpr}px`); document.documentElement.style.setProperty("--fat", `${Math.max(1, Math.round(menu * 1.4)) / dpr}px`);
  s.width = `${(across * scale) / dpr}px`; s.height = `${(high * scale) / dpr}px`; s.left = "0px"; s.top = `${Math.max(0, Math.round((h - high * scale) / 2)) / dpr}px`;
  const tall = Math.ceil(h / menu), next = `${tall}`;
  if (next !== wall) { wall = next; const c = $("stones"); c.width = MENU; c.height = tall; cobble(c.getContext("2d"), MENU, tall); size(c); }
}
addEventListener("resize", fit);

// ─── PIECES ───

let hiding = 0;
function notice(text) { $("notice").textContent = text; $("notice").classList.add("on"); clearTimeout(hiding); hiding = setTimeout(() => $("notice").classList.remove("on"), 1600); }
const size = (c) => { c.style.width = `calc(var(--px) * ${c.width})`; c.style.height = `calc(var(--px) * ${c.height})`; return c; };
function text(label, tone = "", small = true) { const c = make("canvas", { width: wide(label, small), height: 8 }); scribe(c.getContext("2d"), label, 0, 0, tone, small); return size(c); }
function shape(w, h, draw) { const c = make("canvas", { width: w, height: h }); draw(c.getContext("2d")); return size(c); }
const pic = (path) => make("img", { className: "pic", src: `art/${path}.png`, alt: "", draggable: false });
function paintPlay() {
  const on = !waiting && game.auto;
  $("play").ariaLabel = $("play").title = on ? "Pause" : "Play";
  $("play").replaceChildren(shape(10, 12, (c) => { c.fillStyle = "#e6dfd0"; if (on) { c.fillRect(0, 0, 3, 12); c.fillRect(7, 0, 3, 12); } else for (let y = 0; y < 12; y++) c.fillRect(1, y, Math.round((6 - Math.abs(y - 5.5)) * 1.6), 1); }));
}

// ─── SLIDERS ───

const redraws = [];
const FACES = { ambience: ["menu/amb_on", "menu/amb_off"], effects: ["menu/sfx_on", "menu/sfx_off"], brightness: ["menu/brightness", "menu/light_off"] };
function slider(label, key, hint) {
  const input = make("input", { type: "range", min: 0, max: 100, ariaLabel: label }), quiet = heard[key], button = make("button", { ariaLabel: hint, title: label }, ...(FACES[key] ?? [`menu/${key}`]).map(pic)), lane = make("div", { className: "lane level" }, input);
  const show = () => { const at = settings[quiet] ? 0 : Math.round(settings[key] * 100); input.value = at; lane.style.setProperty("--at", at / 100); button.classList.toggle("on", settings[quiet]); button.setAttribute("aria-pressed", settings[quiet]); };
  const mine = () => { settings.hushed = settings.hushed.split(" ").filter((k) => k !== quiet).join(" "); };
  const changed = () => { show(); tune(); save(); };
  button.onclick = () => { settings[quiet] = !settings[quiet]; mine(); if (!settings[quiet] && settings[key] === 0) settings[key] = 0.5; changed(); };
  input.oninput = () => { settings[key] = input.value / 100; settings[quiet] = false; mine(); changed(); };
  redraws.push(show); button.classList.toggle("faces", key in FACES);
  show();
  return make("div", { className: "row" }, button, lane);
}
function pace() {
  const names = Object.keys(SPEEDS), input = make("input", { type: "range", min: 0, max: 2, step: 1, ariaLabel: "Speed" });
  const show = () => { input.value = names.indexOf(settings.speed); input.setAttribute("aria-valuetext", settings.speed); }, set = (v) => { settings.speed = v; show(); save(); };
  input.oninput = () => set(names[input.value]); show();
  const end = (name, value) => make("button", { ariaLabel: value, title: value, onclick: () => set(value) }, pic(`menu/${name}`));
  return make("div", { className: "row" }, end("slow", "Slow"), make("div", { className: "lane speed" }, input), end("fast", "Fast"));
}

// ─── TIMER ───

const SEGMENTS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"], DAY = 24 * 60;
let left = settings.minutes * 60;
function digit(c, x, y, w, h, t, value) {
  const half = (h - t) >> 1, bar = (at) => { for (let k = 0; k < t; k++) { const inset = 1 + Math.abs(k - ((t - 1) >> 1)); c.fillRect(x + inset, y + at + k, w - inset * 2, 1); } }, post = (sx, at) => { for (let k = 0; k < t; k++) { const inset = 1 + Math.abs(k - ((t - 1) >> 1)); c.fillRect(x + sx + k, y + at + inset, 1, half + t - inset * 2); } };
  const parts = { a: () => bar(0), g: () => bar(half), d: () => bar(half * 2), f: () => post(0, 0), b: () => post(w - t, 0), e: () => post(0, half), c: () => post(w - t, half) };
  for (const lit of [false, true]) for (const [key, draw] of Object.entries(parts)) if (SEGMENTS[value].includes(key) === lit) { c.fillStyle = lit ? "#e0b95c" : "#17141a"; draw(); }
}
function paintTimer() {
  const c = $("digits").getContext("2d"), hours = Math.floor(left / 3600), minutes = Math.floor(left / 60) % 60, secs = left % 60;
  c.clearRect(0, 0, 126, 38);
  [[Math.floor(hours / 10), 5], [hours % 10, 23], [Math.floor(minutes / 10), 48], [minutes % 10, 66]].forEach(([v, x]) => digit(c, x, 5, 16, 29, 3, v));
  c.fillStyle = ends && left % 2 ? "#4a3d22" : "#e0b95c"; c.fillRect(42, 13, 3, 3); c.fillRect(42, 23, 3, 3);
  digit(c, 91, 17, 11, 17, 2, Math.floor(secs / 10)); digit(c, 105, 17, 11, 17, 2, secs % 10);
  if (going !== Boolean(ends)) { going = Boolean(ends); $("go").replaceChildren(text(going ? "Stop" : "Start", going ? "red" : "green")); $("go").ariaLabel = going ? "Stop timer" : "Start timer"; }
}
let going = null;
function add(by) {
  const now = Math.floor(left / 60), hours = Math.floor(now / 60), next = by === 60 ? ((hours + 1) % 24) * 60 + (now % 60) : hours * 60 + ((now + 1) % 60);
  settings.minutes = next % DAY; left = settings.minutes * 60; save();
  if (ends) { ends = 0; setTimer(0); }
  paintTimer();
}
function key(label, name, act, repeat = false) {
  const button = make("button", { ariaLabel: name, title: name }, text(label, "bright"));
  if (!repeat) { button.onclick = act; return button; }
  let wait = 0, held = false;
  const stop = () => { clearTimeout(wait); wait = 0; }, again = () => { held = true; act(); wait = setTimeout(again, 90); };
  button.onpointerdown = (event) => { if (event.button) return; held = false; stop(); button.setPointerCapture(event.pointerId); wait = setTimeout(again, 450); };
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = stop;
  button.onclick = () => { if (!held) act(); held = false; };
  return button;
}
function go() { if (ends) { ends = 0; setTimer(0); paintTimer(); } else if (left) setTimer(left); }
function clear() { settings.minutes = 0; left = 0; save(); if (ends) { ends = 0; setTimer(0); } paintTimer(); }

// ─── AMBIENCE ───

function paint(hover = "") {
  const own = settings.mix !== "";
  $("auto").classList.toggle("on", !own); $("auto").setAttribute("aria-pressed", !own); $("auto").replaceChildren(text("AUTO", own ? "dim" : "gold", false)); $("ambience").classList.toggle("idle", !own);
  [...$("ambience").children].forEach((b, i) => { const on = PRESETS[i].label === settings.mix; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  const label = hover || settings.mix; $("heading").replaceChildren(text("Ambience", "bright"), ...(label ? [text(label, "gold")] : []));
}
function choose(mix) { settings.mix = mix; paint(); tune(); save(); }

// ─── MENU ───

let sure = 0, resting = 0, sliding = 0;
function skull() { clearTimeout(sure); sure = 0; $("fresh").replaceChildren(pic("menu/skull")); }
function reset() {
  if (!sure) { $("fresh").replaceChildren(text("Reset?", "red")); sure = setTimeout(skull, 2500); return; }
  skull(); const { wins } = game.S; game = new Game(null); game.S.wins = wins; game.auto = settings.auto; listen(); zone = ""; save(); if (waiting) arrive();
}
function pull() {
  const c = $("pull").getContext("2d"), away = document.body.classList.contains("away");
  cobble(c, 12, 64); well(c, 4, 16, 4, 32); c.fillStyle = "#e0b95c";
  for (let k = 0; k < 4; k++) c.fillRect(away ? 4 + k : 7 - k, 28 + k, 1, 8 - k * 2);
  size($("pull")); $("tab").ariaLabel = $("tab").title = away ? "Menu" : "Hide";
}
function hide(on) {
  document.body.classList.toggle("away", on); settings.menu = !on; save(); $("tab").blur(); pull(); clearTimeout(sliding); moved();
  if (on) fit(); else sliding = setTimeout(fit, 600);
}
const toggle = () => hide(!document.body.classList.contains("away"));
function moved() { document.body.classList.remove("still"); clearTimeout(resting); if (document.body.classList.contains("away")) resting = setTimeout(() => document.body.classList.add("still"), 3000); }

await Promise.all(COMMON.map(ready));
$("play").onclick = () => play(waiting || !game.auto); $("fresh").onclick = reset; $("tab").onclick = toggle; skull();
$("masters").append(slider("Ambience", "ambience", "Mute ambience"), slider("SFX", "effects", "Mute SFX"), slider("Brightness", "brightness", "Lowest brightness"), pace());
$("keys").append(key("H", "Hours", () => add(60), true), key("M", "Minutes", () => add(1), true), key("Clear", "Clear timer", clear), Object.assign(key("", "Start timer", go), { id: "go" }));
$("auto").onclick = () => choose("");
$("ambience").append(...PRESETS.map(({ label }) => { const b = make("button", { title: label, ariaLabel: label, onclick: () => choose(label) }, pic(`mixes/${label.toLowerCase().replaceAll(" ", "_")}`)); b.onpointerenter = () => paint(label); b.onpointerleave = () => paint(); return b; }));
$("debug").append(text("Debug", "dim")); $("debug").onclick = () => { $("tests").hidden = !$("tests").hidden; $("debug").setAttribute("aria-expanded", !$("tests").hidden); $("tests").scrollIntoView({ block: "nearest" }); };
$("tests").append(...["Next floor", "Final boss", "Win fight", "Kill party", "Treasure", "Credits", "Level up", "Rest"].map((kind) => make("button", { ariaLabel: kind, onclick: () => { begin(); game.test(kind); } }, text(kind))));
addEventListener("pointermove", moved); addEventListener("pointerdown", moved);
addEventListener("keydown", (event) => { if (event.key === "Escape") toggle(); if (event.code === "Space" && !event.repeat && !event.target.closest("button, input")) { event.preventDefault(); play(waiting || !game.auto); } });

// ─── KEYS ───

const WAYS = { KeyW: "forward", ArrowUp: "forward", Numpad8: "forward", KeyS: "back", ArrowDown: "back", Numpad2: "back", KeyA: "left", Numpad4: "left", KeyD: "right", Numpad6: "right", KeyQ: "turnLeft", ArrowLeft: "turnLeft", Numpad7: "turnLeft", KeyE: "turnRight", ArrowRight: "turnRight", Numpad9: "turnRight" };
let down = [];
addEventListener("keydown", (event) => {
  const way = WAYS[event.code];
  if (!way || event.ctrlKey || event.altKey || event.metaKey || (event.target.closest("input") && event.code.startsWith("Arrow"))) return;
  event.preventDefault();
  if (event.repeat || waiting) return;
  down = [...down.filter((c) => c !== event.code), event.code]; game.press(way);
});
addEventListener("keyup", (event) => { down = down.filter((c) => c !== event.code); game.held = down.map((c) => WAYS[c]).findLast((way) => !way.startsWith("turn")) ?? null; });
addEventListener("blur", () => { down = []; game.held = null; });
addEventListener("pointerup", () => setTimeout(() => { if (document.activeElement?.closest("button, input")) document.activeElement.blur(); }));


$("begin").append(text("Click to start", "gold", false)); $("stage").onclick = begin;
document.body.classList.toggle("away", !settings.menu);
paint(); paintTimer(); paintPlay(); pull(); listen(); fit(); moved(); arrive();
requestAnimationFrame(frame);
