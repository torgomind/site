// band.js
import { makeRandom } from "./engine/random.js";

const CELL = 96;
const TALL = 128;
const LEFT = 4;
const HIP = 62;
const FOOT = 114;
const NECK = 25;
const SHOULDER = 33;
const MIDDLE = 61;
const GLYPHS = [
  ["..##", "..#.", "..#.", "###.", "###."],
  ["..###", "..#.#", "..#..", "###..", "###.."],
  ["..######", "..#....#", "..#....#", "###..###", "###..###"],
];
const SPARKS = [["#.#", ".#.", "#.#"]];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const PLAYERS = {
  chord: { art: "harp", x: 46, y: 13, lean: -1, sway: 2.6, dip: 2.4, phase: 0.5, glyphs: GLYPHS, light: 58, shade: "#130e20" },
  drums: { art: "bongos", x: 109, y: 19, lean: 1, sway: 3, dip: 3, phase: 0.5, glyphs: SPARKS, light: 62, shade: "#100c1b" },
  bass: { art: "keyboard", x: 12, y: 37, lean: -1, sway: 3, dip: 2.6, phase: 0, glyphs: GLYPHS, light: 61, shade: "#0b0813" },
  tune: { art: "lute", x: 64, y: 54, lean: 1, sway: 4, dip: 4, phase: 0, glyphs: GLYPHS, light: 61, shade: "#07050b" },
};
const FLOOR = 122;
const WIDEST = 240;
const CLOSEST = 184;
const ASIDE = 3;
const TALLEST = 186;
const WALLS = ["#1f1932", "#2c2136", "#1a1322"];
const LEFT_DRUMS = "kl";
const STRONG = "kslr";

// ─── SCORES ───

const scores = new WeakMap();

function scoreOf(made) {
  if (scores.has(made)) return scores.get(made);
  const own = { chord: [], tune: [], bass: [], drums: [] };
  for (const note of [...made.melody, ...made.backing]) own[note.voice].push(note);
  const rank = (list) => {
    const pitches = list.map(({ pitch }) => pitch);
    const low = Math.min(...pitches);
    const range = Math.max(1, Math.max(...pitches) - low);
    return list.map((note) => ({ ...note, height: (note.pitch - low) / range })).sort((a, b) => a.at - b.at);
  };
  const singles = (list) => rank(list).filter((note, i, all) => !i || all[i - 1].at !== note.at);
  const taps = (list) => singles(list.map((note) => ({ ...note, strong: STRONG.includes(note.drum) })).sort((a, b) => b.strong - a.strong));
  const score = {
    total: made.total,
    chord: singles(own.chord),
    tune: singles(own.tune),
    bass: singles(own.bass),
    left: taps(own.drums.filter(({ drum }) => LEFT_DRUMS.includes(drum))),
    right: taps(own.drums.filter(({ drum }) => !LEFT_DRUMS.includes(drum))),
    drums: singles(own.drums.filter(({ drum }) => STRONG.includes(drum))),
  };
  scores.set(made, score);
  return score;
}

function around(list, exact, total, seconds) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i >= 0 && list[i].at > exact) i--;
  const last = list[i < 0 ? list.length - 1 : i];
  const next = list[(i + 1) % list.length];
  return {
    turn: i < 0 ? list.length - 1 : i,
    last,
    next,
    since: (i < 0 ? exact + total - last.at : exact - last.at) * seconds,
    until: (i + 1 < list.length ? next.at - exact : next.at + total - exact) * seconds,
  };
}

// ─── POSES ───

const third = (height) => Math.min(2, Math.floor(height * 3));

function lutePose(now) {
  if (!now) return 6;
  const along = Math.min(3, Math.floor(now.since / 0.035));
  return third(now.last.height) * 4 + (now.turn % 2 ? 3 - along : along);
}

function harpHand(since, until) {
  if (until < 0.1) return 0;
  if (until < 0.2) return 1;
  if (since < 0.05) return 0;
  if (since < 0.1) return 1;
  if (since < 0.15) return 2;
  return since < 0.5 ? 3 : 2;
}

function harpPose(now) {
  if (!now) return { left: 2, right: 2, glow: 0 };
  const both = now.since + now.until > 0.9;
  const first = now.turn % 2 === 0;
  const played = harpHand(now.since, 9);
  const coming = harpHand(9, now.until);
  return {
    left: both ? harpHand(Math.max(0, now.since - 0.12), now.until) : first ? played : coming,
    right: both ? harpHand(now.since, now.until) : first ? coming : played,
    glow: Math.max(0, 1 - now.since / 0.7),
  };
}

function keysPose(now, length) {
  if (!now) return { left: 2, right: 2, key: null };
  const down = now.since < length * 0.8;
  const left = now.turn % 2 === 0;
  const press = third(now.last.height) * 2;
  const reach = third(now.next.height) * 2 + 1;
  const [spots, middle] = left ? [[-6, 0, 5], 50] : [[-5, 0, 4], 71];
  return { left: left ? (down ? press : press + 1) : reach, right: left ? reach : down ? press : press + 1, key: down ? middle + spots[press / 2] : null };
}

function bongoHand(now) {
  if (!now) return 3;
  const reach = Math.min(now.since + now.until, 0.55);
  if (now.until > reach) return 3;
  const along = 1 - now.until / reach;
  const height = Math.sin(Math.PI * along ** 1.5) * (now.next.strong ? 1 : 0.4) * Math.min(1, reach / 0.3);
  return Math.round((1 - height) * 3);
}

// ─── SICKNESS ───

function tinted(picture, turn) {
  const page = document.createElement("canvas");
  page.width = picture.naturalWidth;
  page.height = picture.naturalHeight;
  const pen = page.getContext("2d");
  pen.drawImage(picture, 0, 0);
  const image = pen.getImageData(0, 0, page.width, page.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const top = Math.max(r, g, b);
    const range = top - Math.min(r, g, b);
    const light = top - range / 2;
    const own = !range ? 0 : top === r ? ((g - b) / range + 6) % 6 : top === g ? (b - r) / range + 2 : (r - g) / range + 4;
    const rich = Math.min(1, 0.45 + (range ? range / (1 - Math.abs(2 * light - 1)) : 0));
    const reach = rich * Math.min(light, 1 - light);
    [0, 8, 4].forEach((from, n) => {
      const k = (from + own * 2 + turn / 30) % 12;
      data[i + n] = Math.round(255 * (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    });
  }
  pen.putImageData(image, 0, 0);
  return page;
}

// ─── STAGE ───

export class Band {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext("2d");
    this.last = 0;
    this.notes = [];
    this.lean = 1;
    this.hop = 0;
    this.flip = false;
    this.colour = "#f2c14e";
    this.seed = 0;
    this.left = 0;
    this.rise = 0;
    this.walls = WALLS;
    this.players = Object.entries(PLAYERS).map(([voice, set]) => {
      const picture = new Image();
      const player = { voice, ...set, plain: picture, picture, glow: null, shift: 0, bright: 0, page: this.sheet(), dark: null };
      picture.onload = () => {
        player.dark = this.silhouette(player);
        this.paint();
      };
      picture.src = `art/band_${set.art}.png`;
      return player;
    });
  }

  sheet(width = CELL + 16, height = TALL + 16) {
    const page = document.createElement("canvas");
    page.width = width;
    page.height = height;
    return page;
  }

  silhouette(player) {
    this.dress(player, null, null);
    const dark = this.sheet();
    const pen = dark.getContext("2d");
    pen.drawImage(player.page, 0, 0);
    pen.globalCompositeOperation = "source-atop";
    pen.fillStyle = player.shade;
    pen.fillRect(0, 0, dark.width, dark.height);
    return dark;
  }

  infect(seed) {
    if (seed === this.seed) return;
    this.seed = seed;
    this.paint();
  }

  paint() {
    const rand = makeRandom(this.seed * 7919);
    const hue = () => Math.floor(rand.next() * 360);
    const back = hue();
    this.walls = this.seed ? [`hsl(${back} 60% 17%)`, `hsl(${(back + 60 + hue() / 2) % 360} 50% 21%)`, `hsl(${back} 60% 10%)`] : WALLS;
    for (const player of this.players ?? []) {
      const [turn, glow] = [hue(), hue()];
      player.glow = this.seed ? `hsl(${glow} 90% 55%)` : null;
      if (player.dark) player.picture = this.seed ? tinted(player.plain, turn) : player.plain;
    }
  }

  turn() {
    this.lean = -this.lean;
  }

  spin() {
    this.flip = !this.flip;
    this.hop = 1;
  }

  sing(voice, colour, height) {
    if (calm.matches || this.notes.length > 60) return;
    const set = PLAYERS[voice];
    const side = Math.random() < 0.5 ? -1 : 1;
    this.notes.push({ x: set.x + set.light + side * (4 + Math.random() * 8), y: set.y + 48 - height * 26, side, age: 0, colour, glyph: set.glyphs[Math.floor(Math.random() * set.glyphs.length)], drift: Math.random() * 6 });
  }

  // ─── DRAWING ───

  rows(pen, picture, cell, place, from = 0, wide = CELL) {
    let start = null;
    const flush = (end) => start && pen.drawImage(picture, cell * CELL + from, start.src, wide, end - start.row, start.x + from, start.y, wide, end - start.row);
    for (let row = 0; row <= TALL; row++) {
      const spot = row < TALL ? place(row) : null;
      if (start && spot && spot.x === start.x && spot.src - start.src === row - start.row && spot.y - start.y === row - start.row) continue;
      flush(row);
      start = spot && { ...spot, row };
    }
  }

  body(pen, picture, cell, { sway, nod, drop, tap }) {
    const place = (lift) => (row) => {
      if (row < drop) return null;
      if (row >= FOOT) return { src: row, x: 8, y: 12 + row - lift };
      if (row < HIP + drop) return { src: row - drop, x: 8 + Math.round(sway + (row - drop < NECK ? nod : 0)), y: 12 + row };
      const along = (row - HIP - drop) / (FOOT - HIP - drop);
      return { src: Math.floor(HIP + along * (FOOT - HIP)), x: 8 + Math.round(sway * (1 - along)), y: 12 + row };
    };
    const legs = (lift) => (row) => (row < FOOT ? null : place(lift)(row));
    this.rows(pen, picture, cell, (row) => (row < FOOT ? place(0)(row) : null));
    this.rows(pen, picture, cell, legs(tap), 0, MIDDLE);
    this.rows(pen, picture, cell, legs(0), MIDDLE, CELL - MIDDLE);
  }

  arm(pen, picture, cell, { sway, drop }, hand, pinned) {
    this.rows(pen, picture, cell, (row) => {
      const free = 1 - pinned * Math.max(0, Math.min(1, (row - SHOULDER) / (hand - SHOULDER)));
      return { src: row, x: 8 + Math.round(sway * free), y: 12 + row + Math.round(drop * free) };
    });
  }

  dress(player, now, move) {
    const pen = player.page.getContext("2d");
    const { picture } = player;
    const still = { sway: 0, nod: 0, drop: 0, tap: 0 };
    const held = move ?? still;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, player.page.width, player.page.height);
    const whole = (cell) => pen.drawImage(picture, cell * CELL, 0, CELL, TALL, 8, 12, CELL, TALL);
    if (player.art === "lute") {
      this.body(pen, picture, lutePose(now?.tune), held);
      return;
    }
    this.body(pen, picture, 0, held);
    if (player.art === "harp") {
      const pose = harpPose(now?.chord);
      this.arm(pen, picture, 4 + pose.left, held, 56, 1);
      whole(2);
      pen.globalAlpha = pose.glow;
      pen.globalCompositeOperation = "lighter";
      whole(3);
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = "source-over";
      this.arm(pen, picture, 8 + pose.right, held, 49, 1);
    }
    if (player.art === "keyboard") {
      const pose = keysPose(now?.bass, now?.bass ? now.bass.last.length * now.seconds : 0);
      whole(2);
      if (pose.key !== null) {
        pen.fillStyle = player.glow ?? this.colour;
        pen.fillRect(8 + Math.round(pose.key) - LEFT - 1, 12 + 63, 3, 5);
      }
      this.arm(pen, picture, 3 + pose.left, held, 56, 1);
      this.arm(pen, picture, 9 + pose.right, held, 56, 1);
    }
    if (player.art === "bongos") {
      const [left, right] = now ? [bongoHand(now.left), bongoHand(now.right)] : [0, 3];
      whole(2);
      this.arm(pen, picture, 3 + left, held, 57, left / 3);
      this.arm(pen, picture, 7 + right, held, 57, right / 3);
    }
    this.arm(pen, picture, 1, held, 60, 0);
  }

  frame(time, show) {
    const gap = Math.min(0.05, (time - this.last) / 1000);
    this.last = time;
    this.colour = show.colour;
    const moving = show.made !== null && !calm.matches;
    this.hop = Math.max(0, this.hop - gap * 3.5);
    for (const note of this.notes) note.age += gap / 1.9;
    this.notes = this.notes.filter((note) => note.age < 1);
    let now = null;
    if (moving) {
      const score = scoreOf(show.made);
      now = { seconds: show.seconds };
      for (const key of ["chord", "tune", "bass", "left", "right"]) now[key] = around(score[key], show.exact, score.total, show.seconds);
    }
    const { pen, canvas } = this;
    this.fit(canvas);
    pen.setTransform(1, 0, 0, 1, this.left, this.rise);
    pen.imageSmoothingEnabled = false;
    this.floor(pen, canvas);
    for (const player of this.players) {
      const want = show.lit[player.voice] ? 1 : 0;
      player.bright += Math.sign(want - player.bright) * Math.min(Math.abs(want - player.bright), gap * 6);
      if (player.bright > 0) this.beam(pen, player);
    }
    for (const player of this.players) {
      if (!player.dark) continue;
      const lit = show.lit[player.voice];
      const active = moving && lit;
      const target = active ? this.lean * player.lean * show.energy * player.sway : 0;
      player.shift += (target - player.shift) * Math.min(1, gap * 9);
      const x = player.x - 8;
      const jump = player.voice === "tune" && active ? Math.round(Math.sin(this.hop * Math.PI) * 9) : 0;
      if (player.bright < 1) pen.drawImage(player.dark, x, player.y - 12);
      if (player.bright === 0) continue;
      let move = null;
      if (active) {
        const beat = show.beat;
        const part = beat - Math.floor(beat);
        const turned = player.voice === "tune" && this.flip;
        move = {
          sway: turned ? -player.shift : player.shift,
          nod: Math.sin((beat + player.phase) * Math.PI) * show.energy * 1.5,
          drop: Math.round((0.5 + 0.5 * Math.cos(part * Math.PI * 2)) * show.energy * player.dip),
          tap: Math.round(Math.max(0, Math.sin(part * Math.PI * 2)) * 3),
        };
      }
      this.dress(player, active ? now : null, move);
      pen.save();
      pen.globalAlpha = player.bright;
      if (player.voice === "tune" && this.flip) {
        pen.translate(2 * (player.x + player.light), 0);
        pen.scale(-1, 1);
      }
      pen.drawImage(player.page, x, player.y - 12 - jump);
      pen.restore();
    }
    this.drawNotes(pen);
  }

  fit(canvas) {
    const shape = canvas.clientHeight / canvas.clientWidth || TALLEST / WIDEST;
    const width = Math.max(CLOSEST, Math.round(TALLEST / shape));
    const height = Math.max(TALLEST, Math.round(width * shape));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    this.left = Math.floor((width - WIDEST) / 2) - (width < WIDEST ? Math.round(((WIDEST - width) / (WIDEST - CLOSEST)) * ASIDE) : 0);
    this.rise = Math.round((height - TALLEST) * 0.7);
  }

  floor(pen, canvas) {
    const end = canvas.height - this.rise;
    pen.fillStyle = this.walls[0];
    pen.fillRect(-this.left, -this.rise, canvas.width, FLOOR + this.rise);
    pen.fillStyle = this.walls[1];
    pen.fillRect(-this.left, FLOOR, canvas.width, end - FLOOR);
    pen.fillStyle = this.walls[2];
    for (let y = FLOOR, gap = 4; y < end; y += gap, gap += 2) pen.fillRect(-this.left, y, canvas.width, 1);
  }

  beam(pen, player) {
    const middle = player.x + player.light;
    const edge = player.y + TALL - 8;
    pen.fillStyle = player.glow ?? this.colour;
    pen.globalAlpha = 0.09 * player.bright;
    for (let y = -this.rise; y < edge; y += 2) {
      const half = Math.round(9 + ((y + this.rise) / (edge + this.rise)) * 25);
      pen.fillRect(middle - half, y, half * 2, 2);
    }
    pen.globalAlpha = 0.24 * player.bright;
    for (let y = -7; y <= 7; y++) {
      const half = Math.round(34 * Math.sqrt(1 - (y / 8) ** 2));
      pen.fillRect(middle - half, edge + y, half * 2, 1);
    }
    pen.globalAlpha = 1;
  }

  drawNotes(pen) {
    for (const note of this.notes) {
      const x = Math.round(note.x + note.side * note.age * 26 + Math.sin(note.age * 9 + note.drift) * 3);
      const y = Math.round(note.y - note.age * 58);
      pen.globalAlpha = Math.min(1, (1 - note.age) * 2.5);
      for (const [colour, off] of [["#0b0910", 1], [note.colour, 0]]) {
        pen.fillStyle = colour;
        note.glyph.forEach((line, r) => [...line].forEach((dot, c) => dot === "#" && pen.fillRect(x + c + off, y + r + off, 1, 1)));
      }
    }
    pen.globalAlpha = 1;
  }

  play(made, step, lit, colour) {
    const score = scoreOf(made);
    for (const voice of ["chord", "tune", "bass", "drums"]) {
      if (!lit[voice]) continue;
      for (const note of score[voice]) if (note.at === step) this.sing(voice, this.players.find((player) => player.voice === voice).glow ?? colour, note.height);
    }
  }
}
