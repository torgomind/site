// app.js
const $ = (id) => document.getElementById(id);
const KINDS = {
  any: { label: "New creature", from: 0, to: 1, civil: 0.25 },
  cute: { label: "Cute", from: 0, to: 0.16, mood: "sweet" },
  strange: { label: "Strange", from: 0.36, to: 0.56, mood: "odd" },
  horrid: { label: "Horrid", from: 0.72, to: 1, mood: "horrid" },
  cultured: { label: "Cultured", from: 0.05, to: 0.75, civil: 1 },
};
const VOLUME = 0.64;
let world = null;
let larynx = null;
let ambience = null;
let genome = null;
let creature = null;
let sound = null;
let code = "";
let see = false;
let turn = 0;
let lastKind = "any";
let heard = false;
let busy = false;
const past = [];

function notice(text, bad = false) {
  $("notice").textContent = text;
  $("notice").className = bad ? "on bad" : "on";
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => { $("notice").className = ""; }, bad ? 5000 : 2600);
}

async function guarded(action) {
  try { return await action(); } catch (problem) { console.warn(problem); notice(problem.message, true); return null; }
}

function plainButton(text, action) {
  return Object.assign(document.createElement("button"), { type: "button", textContent: text, onclick: () => guarded(action) });
}

function wear(button, icon, label) {
  button.replaceChildren(Object.assign(document.createElement("img"), { src: `icons/${icon}.png`, alt: "" }));
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
}

const iconButton = (icon, label, action) => wear(plainButton("", action), icon, label);

const nap = (ms) => new Promise((done) => setTimeout(done, ms));
const painted = () => Promise.race([new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))), nap(250)]);

// ─── CREATURES ───

function wakeEyes(traits, seed) {
  const dice = seededDice(seed + 11);
  if (!EYES.includes(traits.eye)) traits.eye = chooseEye(dice, traits.mood, traits.plan);
  traits.eyeOpen ??= Number(dice.between(0.75, 1.2).toFixed(2));
  traits.oddEyes ??= 0;
}

function embody(sameWorld) {
  const fresh = new Creature(genome, world.ether);
  if (creature) {
    fresh.group.rotation.y = creature.group.rotation.y;
    creature.dispose();
  }
  creature = fresh;
  world.scene.add(creature.group);
  if (!sameWorld) world.dressPlanet(genome.traits, genome.seed);
  world.frame(creature);
}

function caption() {
  const name = nameSpecies(genome.seed, genome.traits.mood);
  $("script").textContent = $("plain").textContent = name.alien;
  $("alien").style.setProperty("--letters", name.alien.length);
  $("english").textContent = name.english;
  genome.title = name.alien;
}

async function sing(voice = genome.voice, keep = true) {
  const mine = ++turn;
  const made = keep && sound ? sound : await larynx.render(voice);
  if (mine !== turn) return;
  if (keep) sound = made;
  await playAloud(made);
}

function playAloud(made) {
  heard = true;
  $("hint").hidden = true;
  return larynx.play(made);
}

function become(next, { listen = true, store = true, sameWorld = false } = {}) {
  if (store && genome) { past.push(structuredClone(genome)); if (past.length > 60) past.shift(); }
  genome = structuredClone(next);
  wakeEyes(genome.traits, genome.seed);
  larynx.stop();
  sound = null;
  const mine = ++turn;
  const coming = larynx.render(genome.voice);
  coming.catch(() => {});
  embody(sameWorld);
  caption();
  $("say").value = genome.voice.say || introduce(genome);
  document.querySelector('[data-act="undo"]').disabled = !past.length;
  if (!$("story").hidden) guarded(showStory);
  if (!sameWorld) ambience.settle(genome.traits.mood, genome.seed).catch(() => {});
  guarded(showSeed);
  guarded(async () => {
    const made = await coming;
    if (mine !== turn) return;
    sound = made;
    if (listen) await playAloud(made);
  });
}

const dressing = () => [...loadedSkins.values(), ...eyePictures.values()].some((one) => !one.image);

async function hatch(make, options) {
  if (busy) return;
  busy = true;
  document.body.classList.add("hatching");
  try {
    await nap(90);
    await painted();
    become(await make(), options);
    for (let i = 0; i < 30 && dressing(); i++) await nap(40);
    drawBook();
    await painted();
  } finally {
    document.body.classList.remove("hatching");
    busy = false;
  }
}

function grow(kind, seed) {
  const { from, to, civil = 0 } = KINDS[kind];
  const dice = seededDice(seed * 17 + 3);
  const voice = hatchVoice(dice.between(from, to), dice.odds(civil), seed);
  const traits = growTraits(voice, seed);
  wakeEyes(traits, seed);
  if (voice.say) voice.say = introduce({ voice, traits, seed }) || voice.say;
  return { voice, traits, seed, code: shortSeed(kind, seed) };
}

function randomGenome(kind) {
  const { mood } = KINDS[kind];
  let made = null;
  for (let tries = 0; tries < 12; tries++) {
    made = grow(kind, anySeed());
    if (!mood || made.traits.mood === mood) break;
  }
  return made;
}

function newCreature(kind = lastKind) {
  lastKind = kind;
  return hatch(() => randomGenome(kind));
}

function mutate() {
  const seed = changeSeed();
  return hatch(() => after(genome, mutated(genome, seed), toLetters(seed, 4)));
}

function speak(text) {
  const next = told(genome, text);
  become(after(genome, next, next.voice.say && next.voice.say === introduce(genome) ? "a" : `a${packText(next.voice.say)}`, /-a[^-]*$/), { sameWorld: true });
}

// ─── THE BOOK ───

const cover = Object.assign(new Image(), { src: "icons/book.png" });

function drawBook() {
  const pen = $("cover").getContext("2d");
  pen.imageSmoothingEnabled = false;
  pen.clearRect(0, 0, 80, 54);
  if (cover.complete) pen.drawImage(cover, 0, 0, 80, 54); else cover.onload = drawBook;
  world.portrait(creature, pen, 5, 6, 30, 38);
  if ($("book").classList.contains("read")) return;
  $("book").classList.remove("hop");
  $("book").getBoundingClientRect();
  $("book").classList.add("hop");
}

// ─── STORIES ───

let introductions = null;
let poet = null;

async function fetched(name, how) {
  const file = await fetch(`lore/${name}`);
  if (!file.ok) throw new Error("The library did not load. Check your internet and try again.");
  return file[how]();
}

const openLibrary = async () => { introductions ||= readLore(...await Promise.all([fetched("words.txt", "text"), fetched("templates.txt", "text")])); };
const wakePoet = async () => { poet ||= new Poet(await fetched("poem_chain.json", "json")); };
const isCultured = ({ traits }) => CULTURE_DIALS.some((dial) => traits[dial.key] && traits[dial.key] !== "none");

function storyteller({ voice, traits, seed }, lore, speaking = false) {
  const name = nameSpecies(seed, traits.mood);
  const dice = seededDice(seed * 23 + 41);
  const newName = (key) => { const word = translate(`place${key}`, seed % 40, traits.mood); return word[0].toUpperCase() + word.slice(1); };
  const tags = new Set([traits.wet > 0.6 ? "wet" : traits.fur > 0.4 ? "furry" : "dry", traits.eyes < 1 ? "eyeless" : traits.eyes === 1 ? "oneeye" : traits.oddEyes && traits.eyes === 3 ? "odd" : "eyes", voice.throat > 24 ? "deep" : voice.pitch > 500 ? "high" : "middle"]);
  if (traits.teeth > 0.6) tags.add("toothy");
  if (traits.teeth < 0.12) tags.add("toothless");
  const pronoun = choosePronoun(dice, seed);
  const fixed = { PLANET: newName(seed), NAME: name.alien, HEIGHT: (1.25 * traits.size ** 1.6).toFixed(1), AGE: String(dice.whole(3, 400)), EYECOUNT: ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][traits.eyes] };
  return { name, pronoun, teller: new Storyteller(lore, dice, { tags, pronoun: speaking ? "he" : pronoun, newName, fixed }) };
}

function introduce(one) {
  if (!introductions) return "";
  const { name, pronoun, teller } = storyteller(one, introductions, true);
  const [me, myself] = pronoun === "we" ? ["We are", "we"] : pronoun === "one" ? ["One is", "one"] : ["I am", "I"];
  const origin = teller.some("intro origin", 1);
  if (!origin.startsWith(`${name.alien} `)) return `${me} ${name.alien}. ${origin}`;
  const rest = origin.slice(name.alien.length + 1);
  if (/^comes from /.test(rest)) return `${me} ${name.alien}, ${rest.slice(6)}`;
  if (/^(is|was) /.test(rest)) return `${me} ${name.alien}, ${rest.replace(/^(is|was) /, "")}`;
  return `${me} ${name.alien}, and ${myself} ${pronoun === "one" ? rest : rest.replace(/^\w+/, manyVerb)}`;
}

function poemOf({ traits, seed }, name, pronoun) {
  const muse = seededDice(seed * 41 + 13);
  return { lead: `${{ we: `We, ${name.alien}, have`, one: "One has" }[pronoun] || `${name.alien} has`} written this poem as an expression of ${PRONOUNS[pronoun].his} culture and traditions.`, verses: poet.write(muse, `o ${manyOf(muse.pick(introductions.bank.OBJECT))}, o ${muse.pick(introductions.bank.FOOD)}`) };
}

function poemSheet(author, verses) {
  const dice = seededDice(genome.seed * 7 + 5);
  const tear = () => `${dice.between(0, 9).toFixed(1)}px`;
  const along = Array.from({ length: 41 }, (_, i) => `${i * 2.5}%`);
  const edge = [...along.map((x) => `${x} ${tear()}`), ...along.map((y) => `calc(100% - ${tear()}) ${y}`), ...along.toReversed().map((x) => `${x} calc(100% - ${tear()})`), ...along.toReversed().map((y) => `${tear()} ${y}`)];
  const page = Object.assign(document.createElement("div"), { className: "page" });
  page.style.clipPath = `polygon(${edge.join(",")})`;
  page.append(...verses, Object.assign(document.createElement("p"), { className: "signature", textContent: author }));
  const sheet = Object.assign(document.createElement("div"), { className: "sheet" });
  sheet.append(page);
  const button = iconButton("say", "Perform the poem", () => (button.classList.contains("active") ? hush() : perform(button, page)));
  button.classList.add("perform");
  const recital = Object.assign(document.createElement("div"), { className: "recital" });
  recital.append(button, sheet);
  return recital;
}

function hush() {
  turn++;
  larynx.stop();
}

async function perform(button, page) {
  larynx.stop();
  wake();
  const mine = ++turn;
  const going = () => mine === turn && page.isConnected;
  const lines = [...page.querySelectorAll(".verse p")];
  const voice = { ...structuredClone(genome.voice), reads: "English", mouth: Math.max(0.5, genome.voice.mouth) };
  const prepare = (line) => { const made = line ? larynx.render({ ...voice, say: line.textContent }) : null; made?.catch(() => {}); return made; };
  wear(button, "stop", "Stop the poem");
  button.classList.add("active");
  try {
    let next = prepare(lines[0]);
    for (const [i, line] of lines.entries()) {
      const made = await next;
      if (!going()) break;
      next = prepare(lines[i + 1]);
      line.classList.add("spoken");
      line.scrollIntoView({ block: "nearest", behavior: "smooth" });
      await playAloud(made);
      line.classList.remove("spoken");
      if (!going()) break;
      await nap(line === line.parentNode.lastChild ? 650 : 220);
      if (!going()) break;
    }
  } finally {
    if (mine === turn && !page.isConnected) larynx.stop();
    page.querySelector(".spoken")?.classList.remove("spoken");
    wear(button, "say", "Perform the poem");
    button.classList.remove("active");
  }
}

async function showStory() {
  const one = genome;
  await openLibrary();
  const { name, pronoun, teller } = storyteller(one, introductions);
  const { intro, parts } = teller.tell();
  const piece = (tag, textContent, className = "") => Object.assign(document.createElement(tag), { textContent, className });
  const shut = iconButton("close", "Close", () => closeStory());
  shut.id = "shut";
  $("story").replaceChildren(shut, piece("h2", name.alien), piece("p", name.english, "species"), piece("p", intro), ...parts.flatMap(({ topic, text }) => [piece("h3", topic), piece("p", text)]));
  if (showStory.last !== one.seed) $("story").scrollTop = 0;
  showStory.last = one.seed;
  if (!isCultured(one)) return;
  const waiting = piece("p", "...");
  $("story").append(piece("h3", "poem"), waiting);
  try { await wakePoet(); } catch (problem) { waiting.textContent = problem.message; return; }
  if (!waiting.isConnected) return;
  const poem = poemOf(one, name, pronoun);
  waiting.replaceWith(piece("p", poem.lead), poemSheet(name.alien, poem.verses.map((lines) => { const verse = piece("div", "", "verse"); verse.append(...lines.map((line) => piece("p", line, line.startsWith("o ") && line.includes(", o ") ? "refrain" : ""))); return verse; })));
}

function openStory() {
  if (!$("story").hidden) return closeStory();
  $("story").hidden = false;
  $("book").classList.add("read");
  document.body.classList.add("reading");
  history.pushState({ story: true }, "");
  return showStory();
}

function closeStory(gone = false) {
  if ($("story").hidden) return;
  if (document.querySelector(".perform.active")) hush();
  $("story").hidden = true;
  document.body.classList.remove("reading");
  if (!gone && history.state?.story) history.back();
}

// ─── LINKS ───

const linkFor = (seed) => `${location.origin}${location.pathname}#${encodeURIComponent(seed).replace(/[!'()*.~]/g, (letter) => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`)}`;

function writeLink() {
  if (code) history.replaceState(history.state, "", linkFor(code));
}

async function showSeed() {
  const mine = genome;
  const text = await seedFor(mine);
  if (mine !== genome) return;
  code = text;
  writeLink();
}

function linkedSeeds() {
  const raw = location.hash.slice(1);
  if (!raw || raw.length > 6000) return [];
  let plain = raw;
  try { plain = decodeURIComponent(raw); } catch { plain = raw; }
  return [...new Set([plain, raw])];
}

async function readSeeds(texts) {
  let trouble = null;
  for (const text of texts) try { return await readSeed(text); } catch (problem) { trouble = problem; }
  throw trouble;
}

function seedsIn(text) {
  const plain = text.trim();
  const at = plain.indexOf("#");
  if (at < 0) return [plain];
  const tail = plain.slice(at + 1);
  try { return [decodeURIComponent(tail), tail]; } catch { return [tail]; }
}

async function openShare() {
  await showSeed();
  $("shareName").textContent = genome.title;
  $("shareName").style.setProperty("--letters", genome.title.length);
  $("seed").textContent = code;
  $("seed").classList.toggle("long", code.length > 18);
  $("send").hidden = !navigator.share;
  $("friend").value = $("wilted").textContent = "";
  $("sharing").showModal();
  $("seed").scrollTop = 0;
}

async function copyLink() {
  const link = linkFor(code);
  try { await navigator.clipboard.writeText(link); } catch {
    const holder = Object.assign(document.createElement("textarea"), { value: link, readOnly: true });
    $("sharing").append(holder);
    holder.select();
    const copied = document.execCommand("copy");
    holder.remove();
    if (!copied) throw new Error("This browser would not copy the link. Copy it from the address bar.");
  }
  $("copied").src = "icons/done.png";
  setTimeout(() => { $("copied").src = "icons/copy.png"; }, 1600);
}

async function sendLink() {
  try { await navigator.share({ title: genome.title, text: `This is ${genome.title}.`, url: linkFor(code) }); } catch (problem) { if (problem.name !== "AbortError") throw problem; return; }
  $("sharing").close();
}

// ─── SOUND ───

let muted = localStorage.getItem("muted") === "yes";

function setSound() {
  larynx.volume.gain.value = muted ? 0 : VOLUME;
  ambience.loudness(muted ? 0 : VOLUME);
  document.querySelector("#mute img").src = `icons/sound_${muted ? "off" : "on"}.png`;
  $("mute").setAttribute("aria-label", muted ? "Turn sound on" : "Turn sound off");
}

async function wake() {
  if (document.hidden) return;
  if (larynx.audio.state !== "running") await larynx.audio.resume();
  if (!ambience.now) ambience.settle(genome.traits.mood, genome.seed).catch(() => {});
}

// ─── BUTTONS ───

const actions = {
  hear: () => sing(),
  tweak: mutate,
  inside: () => { see = !see; document.querySelector('[data-act="inside"]').classList.toggle("active", see); },
  undo: () => { const old = past.at(-1); return old && hatch(() => past.pop(), { store: false }); },
  story: openStory,
  share: openShare,
  send: sendLink,
  copyLink,
  closeShare: () => $("sharing").close(),
  mute: () => { muted = !muted; localStorage.setItem("muted", muted ? "yes" : "no"); setSound(); },
};

function poked() {
  if (!world.hits(creature)) return;
  creature.poke();
  if (heard) guarded(() => sing(actOut(genome.voice, MOODS[pickWeighted({ hurt: 2, alert: 2, idle: 1 })]), false));
  else guarded(() => sing());
}

function wireUp() {
  const four = Object.assign(document.createElement("div"), { className: "four" });
  for (const [kind, { label }] of Object.entries(KINDS)) {
    const button = iconButton(kind, label, () => newCreature(kind));
    button.className = kind === "any" ? "big" : `kind ${kind}`;
    if (kind === "any") button.append(...["dice", "dice_two"].map((name) => Object.assign(document.createElement("img"), { src: `icons/${name}.png`, alt: "", className: name })));
    (kind === "any" ? $("make") : four).append(button);
  }
  $("make").append(four);
  for (const button of document.querySelectorAll("[data-act]")) button.onclick = () => guarded(() => actions[button.dataset.act]());
  world.onPoke = poked;
  $("alien").onclick = () => $("alien").classList.toggle("english");
  $("talk").onsubmit = (e) => { e.preventDefault(); $("say").blur(); guarded(() => speak($("say").value.replace(/\s+/g, " ").trim())); };
  $("panel").onmousedown = (e) => { if (e.target.closest("button")) e.preventDefault(); };
  $("panel").addEventListener("click", (e) => { if (e.target.closest("button")) $("say").blur(); });
  $("say").onkeydown = (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    $("talk").requestSubmit();
  };
  $("sayIt").onpointerdown = (e) => e.preventDefault();
  $("say").onfocus = () => { document.body.classList.add("typing"); $("say").select(); };
  $("say").onblur = () => setTimeout(() => document.body.classList.remove("typing"), 60);
  $("planting").onsubmit = (e) => {
    e.preventDefault();
    guarded(async () => {
      let next = null;
      try { next = await readSeeds(seedsIn($("friend").value)); } catch (problem) { $("wilted").textContent = problem.message; return; }
      $("friend").blur();
      $("sharing").close();
      await hatch(() => next);
    });
  };
  $("sharing").onclick = (e) => { if (e.target === $("sharing")) $("sharing").close(); };
  for (const kind of ["pointerup", "touchend", "click", "keydown"]) addEventListener(kind, () => { wake(); }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) larynx.audio.suspend(); else if (heard) larynx.audio.resume(); });
  addEventListener("popstate", () => { if (history.state?.story) return; closeStory(true); });
  addEventListener("hashchange", () => {
    const seeds = linkedSeeds();
    if (!seeds.length || seeds.includes(code)) return;
    guarded(async () => { try { const next = await readSeeds(seeds); closeStory(true); await hatch(() => next); } finally { writeLink(); } });
  });
  addEventListener("keydown", (e) => {
    if (e.target.matches("input") || $("sharing").open || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    const act = { " ": () => newCreature(), Enter: actions.hear, x: actions.inside, t: actions.tweak, z: actions.undo, l: openStory }[e.key.length > 1 ? e.key : e.key.toLowerCase()];
    if (!act || (e.target.matches("button") && (e.key === " " || e.key === "Enter"))) return;
    e.preventDefault();
    guarded(act);
  });
  const fit = () => {
    const view = visualViewport;
    if (!view || view.scale > 1.01) return;
    document.documentElement.style.setProperty("--tall", `${view.height}px`);
    scrollTo(0, 0);
  };
  visualViewport?.addEventListener("resize", fit);
  visualViewport?.addEventListener("scroll", fit);
  fit();
}

// ─── EACH FRAME ───

let before = performance.now();

function tick(now) {
  requestAnimationFrame(tick);
  const gone = (now - before) / 1000;
  if (gone < 0.01) return;
  before = now;
  const dt = Math.min(0.05, gone);
  world.ether.time.value += dt;
  const { ghost } = world.ether;
  const aim = see ? 1 : 0;
  ghost.value += (aim - ghost.value) * (1 - Math.exp(-dt * 7));
  if (Math.abs(ghost.value - aim) < 0.004) ghost.value = aim;
  creature.update(dt, world.ether.time.value, larynx.frame(), world.targetFor(creature), false);
  world.render(dt, creature, larynx.wave());
  if (!busy && gone < 0.4) world.pace(gone);
}

async function wakeUp() {
  if ($("loading").classList.contains("cut")) return;
  if (navigator.audioSession) navigator.audioSession.type = "playback";
  world = new PocketWorld($("world"));
  larynx = new Larynx();
  ambience = new Ambience(larynx.audio);
  setSound();
  wireUp();
  const lore = openLibrary().catch((problem) => console.warn(problem));
  await lore;
  let first = null;
  const linked = linkedSeeds();
  if (linked.length) try { first = await readSeeds(linked); } catch { setTimeout(() => notice("That link's seed is broken, so here is someone else.", true), 900); }
  become(first || randomGenome("cute"), { store: false, listen: false });
  $("hint").hidden = false;
  requestAnimationFrame(tick);
  for (let i = 0; i < 60 && dressing(); i++) await nap(50);
  drawBook();
  await painted();
  $("loading").classList.add("gone");
  document.body.classList.remove("loading");
  setTimeout(() => $("loading").remove(), 500);
}

wakeUp().catch((problem) => {
  console.error(problem);
  if ($("loading").classList.contains("cut")) return;
  $("loading").classList.add("stuck");
  $("loadingText").textContent = "This browser could not grow a creature. Try updating it, or open the page in Chrome or Safari.";
});
