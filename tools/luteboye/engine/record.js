// record.js
import { Player } from "./player.js";
import { compilePart, rolesOf, stepSeconds } from "./song.js";

const RATE = 44100;
const LEAD = 0.03;
const TAIL = 9;
const SLICE = 2;
const PEAK = 0.89;
const QUIET = 0.0006;

// ─── SOUND ───

async function render(player, progress) {
  await player.ready;
  const { song } = player;
  const parts = Object.fromEntries(rolesOf(song).map((role) => [role, compilePart(song, role)]));
  const seconds = stepSeconds(song);
  const notes = [];
  let from = LEAD;
  for (const role of song.form) {
    for (const note of parts[role].heard) notes.push({ note, when: from + note.at * seconds });
    from += parts[role].total * seconds;
  }
  notes.sort((a, b) => a.when - b.when);

  const length = Math.ceil((from + TAIL) * RATE);
  const context = new OfflineAudioContext(2, length, RATE);
  const tape = new Player();
  tape.song = song;
  tape.volume = 1;
  for (const [name, { voice, sampler }] of Object.entries(player.lanes)) Object.assign(tape.lanes[name], { voice, sampler });
  tape.wire(context);

  let next = 0;
  const pour = (until) => {
    tape.sweep();
    for (; next < notes.length && notes[next].when < until; next++) {
      tape.when = notes[next].when;
      tape.strike(notes[next].note, seconds, notes[next].note.voice === "tune" ? 0.006 : 0.004);
    }
  };
  if (context.suspend) {
    pour(SLICE * 2);
    for (let at = SLICE; at < from + TAIL; at += SLICE) {
      context.suspend(at).then(() => {
        pour(at + SLICE * 2);
        progress(at / (from + TAIL));
        context.resume();
      });
    }
  } else pour(Infinity);
  const sound = await context.startRendering();
  return trim(sound.getChannelData(0), sound.getChannelData(1), Math.ceil(from * RATE));
}

function trim(left, right, least) {
  let top = 0;
  for (let i = 0; i < left.length; i++) top = Math.max(top, Math.abs(left[i]), Math.abs(right[i]));
  const gain = top ? PEAK / top : 1;
  let end = left.length;
  while (end > least && Math.abs(left[end - 1]) * gain < QUIET && Math.abs(right[end - 1]) * gain < QUIET) end--;
  const fade = Math.min(end, Math.round(RATE * 0.25));
  const shape = (side) => {
    const cut = side.slice(0, end);
    for (let i = 0; i < end; i++) cut[i] *= gain * Math.min(1, (end - i) / fade);
    return cut;
  };
  return { left: shape(left), right: shape(right) };
}

// ─── FILE ───

function encode({ left, right }, progress) {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL("./encode.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data.done !== undefined) return progress(data.done);
      worker.terminate();
      if (data.file) done(data.file);
      else fail(new Error(data.error));
    };
    worker.onerror = (event) => {
      worker.terminate();
      fail(new Error(event.message));
    };
    worker.postMessage({ left, right, rate: RATE }, [left.buffer, right.buffer]);
  });
}

export async function writeMp3(player, progress) {
  const sound = await render(player, (part) => progress(part * 0.5));
  return encode(sound, (part) => progress(0.5 + part * 0.5));
}
