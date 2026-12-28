// drums.js
import { barSteps, stepsPerBeat } from "./rhythm.js";

export const PIECES = [
  { id: "b", label: "Tamb", key: 54 },
  { id: "c", label: "Ride", key: 51 },
  { id: "o", label: "Open", key: 46 },
  { id: "h", label: "Hat", key: 42 },
  { id: "t", label: "High", key: 48 },
  { id: "l", label: "Low", key: 41 },
  { id: "r", label: "Rim", key: 37 },
  { id: "s", label: "Snr", key: 38 },
  { id: "k", label: "Kick", key: 36 },
];
const FORCE = { X: 0.95, x: 0.72, o: 0.38 };

// ─── BEATS ───

export const BEATS = {
  Rock: {
    fill: true,
    8: ["k:X....... s:....X... h:x.x.x.x.", "k:x.x..... s:....X... h:x.x.x.x."],
    12: ["k:X........... s:....X...x... h:x.x.x.x.x.x.", "k:X.....x..... s:........X... h:x.x.x.x.x.x."],
    4: ["k:X... h:x.x.", "s:X... h:x.x."],
    6: ["k:X..... h:x.x.x.", "s:X..... h:x.x.x."],
  },
  Pop: {
    fill: true,
    8: ["k:X..x.... s:....X... h:xoxoxoxo", "k:..x...x. s:....X... h:xoxoxoxo"],
    12: ["k:X........... s:....X...X... h:xoxoxoxoxoxo", "k:X..x........ s:........X... h:xoxoxoxoxoxo"],
    4: ["k:X..x h:xoxo", "k:..x. s:X... h:xoxo"],
    6: ["k:X...x. h:xoxoxo", "k:....x. s:X..... h:xoxoxo"],
  },
  Ballad: {
    fill: true,
    8: ["k:X....... r:....x... h:x...x...", "k:x.....o. r:....x... h:x...x..."],
    12: ["k:X........... r:....x...x... h:x...x...x...", "k:x........... r:........x... h:x...x...x..."],
    4: ["k:X... h:x.o.", "r:x... h:x.o."],
    6: ["k:X..... h:x.o.o.", "r:x..... h:x.o.o."],
  },
  "Half time": {
    fill: true,
    8: ["k:X......x h:x.x.x.x.", "k:..x..... s:X....... h:x.x.x.x."],
    12: ["k:X.....x..... s:........X... h:x.x.x.x.x.x.", "k:......x..... s:X........... h:x.x.x.x.x.x."],
    4: ["k:X..x h:x.x.", "s:X... h:x.x."],
    6: ["k:X....x h:x.x.x.", "s:X..... h:x.x.x."],
  },
  Punk: {
    fill: true,
    8: ["k:X...x... s:..X...X. h:x.x.x.x.", "k:X..xx... s:..X...X. h:x.x.x.x."],
    12: ["k:X...x...x... s:..X...X...X. h:x.x.x.x.x.x."],
    4: ["k:X... s:..X. h:x.x."],
    6: ["k:X..x.. s:..X..X h:x.x.x."],
  },
  "Hip hop": {
    8: ["k:X......x s:....X... h:x.x.x.xo", "k:..x..x.. s:....X..o h:x.x.x.x."],
    12: ["k:X.....x..... s:....X...X... h:x.x.x.xox.x.", "k:X......x.... s:........X..o h:x.x.x.x.x.xo"],
    4: ["k:X..x h:x.xo", "k:..x. s:X... h:x.x."],
    6: ["k:X..x.. h:x.x.xo", "k:...x.. s:X....o h:x.x.x."],
  },
  "Boom bap": {
    8: ["k:X.x..... s:....X..o h:x.x.x.x.", "k:.o.x.... s:....X... h:x.x.x... o:......x."],
    12: ["k:X.x......... s:....X...X..o h:x.x.x.x.x.x.", "k:X..x..x..... s:........X... h:x.x.x.x.x... o:..........x."],
    4: ["k:X.x. h:x.x.", "s:X..o h:x.x."],
    6: ["k:X.x... h:x.x.x.", "s:X....o h:x.x... o:....x."],
  },
  "Trip hop": {
    8: ["k:X..o.... s:....X... h:x.o.x.oo", "k:.x..x... s:....X..o h:x.o.x.o."],
    12: ["k:X..o........ s:....X....... h:x.o.x.oox.o.", "k:X.....x..... s:........X..o h:x.o.x.o.x.oo"],
    4: ["k:X..o h:x.oo", "k:.x.. s:X... h:x.o."],
    6: ["k:X..o.. h:x.o.oo", "k:.x.... s:X....o h:x.o.o."],
  },
  Break: {
    fill: true,
    8: ["k:X.x..... s:....X..o c:x.x.x.x.", "k:.o.xx... s:.o....X. c:x.x.x.x."],
    12: ["k:X.x....x.... s:....X..o..X. c:x.x.x.x.x.x.", "k:..x...x..... s:.o..X..o..X. c:x.x.x.x.x.x."],
    4: ["k:X.x. c:x.x.", "s:X..o c:x.x."],
    6: ["k:X.x... s:...o.. c:x.x.x.", "k:...x.. s:X....o c:x.x.x."],
  },
  Jungle: {
    fill: true,
    8: ["k:X.x..... s:....X..x h:xoxoxoxo", "k:..x..... s:.x..X.oo h:xoxoxoxo"],
    12: ["k:X.x...x..... s:....X..x..X. h:xoxoxoxoxoxo", "k:..x..x...... s:.x..X.oo..X. h:xoxoxoxoxoxo"],
    4: ["k:X.x. s:...o h:xoxo", "s:X.ox h:xoxo"],
    6: ["k:X.x... s:...x.o h:xoxoxo", "k:...x.. s:X.oo.x h:xoxoxo"],
  },
  Reggae: {
    8: ["h:x.X.x.X.", "k:X....... r:X....... h:x.X.x.X."],
    12: ["k:....X....... r:....X....... h:x.X.x.X.x.X."],
    4: ["h:x.X.", "k:X... r:X... h:x.X."],
    6: ["h:x.X.X.", "k:X..... r:X..... h:x.X.X."],
  },
  Bossa: {
    8: ["k:X..xx..x r:x..x..x. h:xoxoxoxo", "k:x..xx..x r:..x..x.. h:xoxoxoxo"],
    12: ["k:X..xx..xx..x r:x..x..x...x. h:xoxoxoxoxoxo"],
    4: ["k:X..x r:x..x h:xoxo", "k:x..x r:..x. h:xoxo"],
    6: ["k:X..x.. r:x..x.. h:xoxoxo", "k:x..x.. r:..x..x h:xoxoxo"],
  },
  Jazz: {
    8: ["k:o....... c:x...x..o h:....x...", "k:o....... c:x...x..o h:....x... s:.......o"],
    12: ["k:o........... c:x...x..ox... h:....x...x..."],
    4: ["c:x..o k:o...", "c:x... h:x..."],
    6: ["c:x..o.o k:o.....", "c:x..o.. h:x....."],
  },
  Waltz: {
    8: ["k:X....... s:....o... h:....x...", "k:x....... s:....o... h:....x..."],
    12: ["k:X........... s:....o...o... h:....x...x..."],
    4: ["k:X... h:x...", "s:o... h:x..."],
    6: ["k:X..... h:..x.x.", "s:o..... h:..x.x."],
  },
  March: {
    8: ["k:X...x... s:x.ooX.oo", "k:X...x... s:x.ooXoxo"],
    12: ["k:X...x...x... s:x.ooX.ooX.oo"],
    4: ["k:X... s:x.oo", "k:x... s:X.oo"],
    6: ["k:X..... s:x.oox.", "k:x..... s:X.ooxo"],
  },
  Toms: {
    8: ["k:X....... l:X..x..x. t:....x...", "l:x..x.... t:....x.x."],
    12: ["k:X........... l:X..x..x..... t:........x.x."],
    4: ["k:X... l:X..x", "l:x... t:..x."],
    6: ["k:X..... l:X..x..", "l:x..... t:...x.x"],
  },
  Folk: {
    8: ["k:X....... b:....X.x.", "k:x..x.... b:....X.x."],
    12: ["k:X........... b:....X...X.x."],
    4: ["k:X... b:..x.", "k:o... b:X.x."],
    6: ["k:X..... b:..x.x.", "k:o..... b:X.x.x."],
  },
  Shaker: {
    8: ["b:XoxoXoxo"],
    12: ["b:XoxoXoxoXoxo"],
    4: ["b:Xoxo"],
    6: ["b:Xoxoxo"],
  },
  Heartbeat: {
    8: ["k:X..x....", "k:........"],
    12: ["k:X..x........"],
    4: ["k:Xx..", "k:...."],
    6: ["k:X.x...", "k:......"],
  },
};

const FILLS = {
  8: "s:X.x.x... t:.....x.. l:......xX",
  12: "s:X...x.x.x... t:.........x.. l:..........xX",
  4: "s:Xx.. t:..x. l:...X",
  6: "s:X.x... t:...x.. l:....xX",
};

const lanes = (text) => text.split(" ").map((lane) => lane.split(":"));

export function beatHits(name, meter) {
  const beat = BEATS[name];
  if (!beat) return [];
  const hits = [];
  const size = barSteps(meter);
  for (let bar = 0; bar < 8; bar++) {
    let from = bar * size;
    meter.groups.forEach((group, i) => {
      const long = group * stepsPerBeat(meter);
      const last = i === meter.groups.length - 1;
      const cells = beat[long] ?? beat[8];
      const cell = beat.fill && bar === 7 && last ? FILLS[long] : cells[(meter.groups.length === 1 ? bar : i) % cells.length];
      for (const [drum, text] of lanes(cell)) {
        for (let step = 0; step < long; step++) if (FORCE[text[step]]) hits.push({ at: from + step, drum, loud: FORCE[text[step]] });
      }
      from += long;
    });
  }
  return hits;
}

export const KEYS = PIECES.map(({ key }) => key);
export const keyOf = Object.fromEntries(PIECES.map(({ id, key }) => [id, key]));
