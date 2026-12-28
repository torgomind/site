// midi.js
import { SOUNDS } from "./pluck.js";
import { compilePart, rolesOf, TITLES } from "./song.js";

const TICKS = 120;
const TRACKS = [["Melody", "tune", 0], ["Chords", "chord", 1], ["Bass", "bass", 2], ["Drums", "drums", 9]];
const PROGRAMS = { harpsichord: 6, guitar: 24, musicbox: 10 };

function count(value) {
  const bytes = [value & 127];
  while ((value >>= 7)) bytes.unshift((value & 127) | 128);
  return bytes;
}

const letters = (text) => [...text].map((letter) => letter.charCodeAt(0));
const long = (value) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const meta = (kind, bytes) => [255, kind, ...count(bytes.length), ...bytes];

function track(events, end) {
  const bytes = [];
  let last = 0;
  events.sort((a, b) => a.at - b.at || a.rank - b.rank);
  for (const event of [...events, { at: end, data: meta(47, []) }]) {
    for (const byte of [...count(event.at - last), ...event.data]) bytes.push(byte);
    last = event.at;
  }
  return [...letters("MTrk"), ...long(bytes.length), ...bytes];
}

export function writeMidi(song) {
  const parts = Object.fromEntries(rolesOf(song).map((role) => [role, compilePart(song, role)]));
  const upOf = (voice) => SOUNDS[song.band[voice].sound]?.up ?? 0;
  const programOf = (voice) => PROGRAMS[song.band[voice].sound] ?? (Number(song.band[voice].sound.split("/").at(-1)) || 0);
  const { beats, unit } = song.meter;
  const tempo = Math.round(60000000 / song.speed);
  const lead = [
    { at: 0, rank: 0, data: meta(81, long(tempo).slice(1)) },
    { at: 0, rank: 0, data: meta(88, [beats, Math.log2(unit), 24, 8]) },
  ];
  const lines = { tune: [], chord: [], bass: [], drums: [] };
  const channels = Object.fromEntries(TRACKS.map(([, voice, channel]) => [voice, channel]));
  let from = 0;
  for (const role of song.form) {
    const part = parts[role];
    lead.push({ at: from, rank: 1, data: meta(6, letters(TITLES[role])) });
    const ends = new Map();
    for (const note of part.heard.slice().sort((a, b) => b.at - a.at)) {
      const pitch = note.pitch + upOf(note.voice);
      const key = `${note.voice}:${pitch}`;
      const stop = Math.min(note.at + note.length, part.total, ends.get(key) ?? Infinity);
      ends.set(key, note.at);
      if (stop <= note.at) continue;
      const channel = channels[note.voice];
      lines[note.voice].push({ at: from + note.at * TICKS, rank: 1, data: [144 | channel, pitch, Math.max(1, Math.min(127, Math.round(note.loud * 115 * song.band[note.voice].level)))] });
      lines[note.voice].push({ at: from + stop * TICKS, rank: 0, data: [128 | channel, pitch, 0] });
    }
    from += part.total * TICKS;
  }
  const tracks = [track(lead, from)];
  for (const [title, voice, channel] of TRACKS) {
    if (!lines[voice].length) continue;
    tracks.push(track([{ at: 0, rank: -2, data: meta(3, letters(title)) }, { at: 0, rank: -1, data: [192 | channel, programOf(voice)] }, ...lines[voice]], from));
  }
  return new Uint8Array([...letters("MThd"), ...long(6), 0, 1, 0, tracks.length, (TICKS * 4) >> 8, (TICKS * 4) & 255, ...tracks.flat()]);
}
