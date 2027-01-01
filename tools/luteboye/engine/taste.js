// taste.js
const span = (text) => text.split(" ").flatMap((piece) => {
  const [from, to = from] = piece.split("-").map(Number);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
});

// ─── OUTLAWED INSTRUMENTS ───

const NOWHERE = span("55 86 96 101-103 112-113 115-127");
export const OUTLAWS = {
  tune: new Set([...NOWHERE, ...span("32-39 43 47 49 58 89 91-95 97")]),
  chord: new Set([...NOWHERE, ...span("13 29-30 32-39 43 47 56 58-59 72 76-78 80 84 87 109 111")]),
  bass: new Set([...NOWHERE, ...span("8-11 13-15 22 31 40-41 44 49 52-54 56 59 64-65 68-69 71-79 82-83 85 88 91-100 105-106 108-111 114")]),
};
const OWN = { harpsichord: 6, guitar: 24, musicbox: 10 };

export function suits(sound, voice) {
  if (voice === "drums") return true;
  return !OUTLAWS[voice].has(OWN[sound] ?? Number(sound.split("/").at(-1)));
}

// ─── SONG CHOICES ───

export const SCALE_ODDS = [["major", 6], ["natural-minor", 6], ["dorian", 5], ["mixolydian", 4], ["lydian", 3], ["harmonic-minor", 3], ["minor-pentatonic", 3], ["major-pentatonic", 3], ["melodic-minor", 1], ["phrygian", 1], ["hirajoshi", 1], ["hex-aeolian", 1], ["hex-dorian", 1], ["blues", 1]];
export const BAR_ODDS = [[8, 45], [4, 30], [6, 10], [3, 10], [2, 5]];
export const SAME_BARS = 0.75;
export const ALIEN_BAR_ODDS = [[1, 1], [2, 2], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4]];
export const ALIEN_SAME_BARS = 0.3;
export const METER_ODDS = [[[4, 4], 9], [[3, 4], 4], [[6, 8], 4], [[5, 4], 1], [[7, 8], 1], [[6, 4], 1]];

const NAMES = { I: "intro", V: "verse", P: "prechorus", C: "chorus", B: "bridge", F: "final", O: "outro" };
export const FORMS = [["VCVCBC", 4], ["IVCVCBCO", 5], ["IVPCVPCBFO", 4], ["VPCVPCBF", 3], ["IVCVCO", 3], ["IVCVCBFO", 3], ["IVVCVCBCO", 2], ["ICVCVCO", 2], ["VPCVPCO", 2], ["IVPCVPCO", 2], ["VVCVCBCC", 1], ["IVVBVO", 1]].map(([form, odds]) => [[...form].map((letter) => NAMES[letter]), odds]);

// ─── WHO PLAYS ───

const ALL = ["tune", "chord", "bass", "drums"];
const without = (...out) => ALL.filter((voice) => !out.includes(voice));
export const PLAYERS = {
  intro: [[["chord"], 3], [["tune"], 2], [["chord", "bass"], 4], [["tune", "chord"], 3], [["bass", "drums"], 1], [["tune", "bass"], 1]],
  verse: [[ALL, 6], [without("drums"), 3], [without("bass"), 2], [without("chord"), 1]],
  prechorus: [[ALL, 5], [without("drums"), 3], [without("bass"), 2]],
  chorus: [[ALL, 1]],
  bridge: [[ALL, 3], [without("drums"), 4], [["tune", "chord"], 2], [["tune", "bass"], 1], [["chord", "bass"], 1]],
  final: [[ALL, 1]],
  outro: [[["tune", "chord"], 4], [["chord"], 2], [["tune"], 2], [["chord", "bass"], 2], [["tune", "bass"], 1]],
};

// ─── BEATS ───

const FEELS = [
  { slow: 50, fast: 110, main: "Ballad", big: "Pop", soft: "Heartbeat" },
  { slow: 90, fast: 200, main: "Rock", big: "Rock", soft: "Half time" },
  { slow: 90, fast: 200, main: "Half time", big: "Rock", soft: "Toms" },
  { slow: 90, fast: 160, main: "Pop", big: "Rock", soft: "Folk" },
  { slow: 50, fast: 110, main: "Hip hop", big: "Boom bap", soft: "Shaker" },
  { slow: 50, fast: 105, main: "Trip hop", big: "Boom bap", soft: "Heartbeat" },
  { slow: 100, fast: 200, main: "Break", big: "Jungle", soft: "Half time" },
  { slow: 70, fast: 140, main: "Folk", big: "Pop", soft: "Shaker" },
  { slow: 60, fast: 120, main: "Reggae", big: "Reggae", soft: "Shaker" },
  { slow: 80, fast: 160, main: "Bossa", big: "Bossa", soft: "Shaker" },
  { slow: 80, fast: 200, main: "Jazz", big: "Jazz", soft: "Shaker" },
  { slow: 80, fast: 150, main: "March", big: "March", soft: "Toms" },
  { slow: 60, fast: 140, main: "Toms", big: "March", soft: "Heartbeat" },
  { slow: 120, fast: 200, main: "Rock", big: "Punk", soft: "Half time" },
];
const TURNING = [
  { main: "Waltz", big: "Waltz", soft: "Folk" },
  { main: "Folk", big: "Waltz", soft: "Shaker" },
];
const SIZES = { verse: "main", prechorus: "main", chorus: "big", final: "big" };

export function rollFeel(rand, { speed, meter }, wild = false) {
  if (wild) return rand.pick([...FEELS, ...TURNING]);
  if (meter.groups.every((size) => size === 3) && rand.chance(0.6)) return rand.pick(TURNING);
  return rand.pick(FEELS.filter(({ slow, fast }) => speed >= slow && speed <= fast));
}

export const beatFor = (feel, role) => feel[SIZES[role] ?? "soft"];
export const sizeFor = (role) => (role === "prechorus" ? "near" : (SIZES[role] ?? "soft"));
