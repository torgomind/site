// sf2.js
const RANGES = { keys: 43, vels: 44 };
const ADDED = [0, 1, 2, 3, 4, 8, 9, 11, 12, 17, 25, 26, 27, 28, 29, 33, 34, 35, 36, 37, 38, 39, 40, 45, 48, 50, 51, 52, 56];
const SIGNED = (value) => (value > 32767 ? value - 65536 : value);
const DEFAULTS = { 8: 13500, 25: -12000, 26: -12000, 27: -12000, 28: -12000, 33: -12000, 34: -12000, 35: -12000, 36: -12000, 38: -12000, 56: 100 };
const EVERY = Array.from({ length: 81 }, (_, i) => 28 + i);

const seconds = (cents) => 2 ** (cents / 1200);

// ─── FILE ───

async function chunks(blob, from, to) {
  const found = [];
  while (from + 8 <= to) {
    const head = new DataView(await blob.slice(from, from + 12).arrayBuffer());
    const word = (at) => String.fromCharCode(...[0, 1, 2, 3].map((i) => (at + i < head.byteLength ? head.getUint8(at + i) : 0)));
    const size = head.getUint32(4, true);
    found.push({ id: word(0), kind: word(8), from: from + 8, size });
    from += 8 + size + (size & 1);
  }
  return found;
}

function text(view, at, length) {
  let made = "";
  for (let i = 0; i < length; i++) {
    const code = view.getUint8(at + i);
    if (!code) break;
    made += String.fromCharCode(code);
  }
  return made.trim();
}

export async function openFont(blob) {
  const [riff] = await chunks(blob, 0, Math.min(blob.size, 12));
  if (riff?.id !== "RIFF" || riff.kind !== "sfbk") throw new Error("SF2 files only");
  const lists = await chunks(blob, 12, blob.size);
  const inside = async (kind) => {
    const list = lists.find((chunk) => chunk.kind === kind);
    if (!list) throw new Error("SF2 files only");
    return Object.fromEntries((await chunks(blob, list.from + 4, list.from + list.size)).map((chunk) => [chunk.id, chunk]));
  };
  const info = await inside("INFO");
  const version = info.ifil ? new DataView(await blob.slice(info.ifil.from, info.ifil.from + 4).arrayBuffer()).getUint16(0, true) : 2;
  if (version !== 2) throw new Error("SF2 files only");
  const waves = (await inside("sdta")).smpl;
  const tables = await inside("pdta");
  const view = async (id) => new DataView(await blob.slice(tables[id].from, tables[id].from + tables[id].size).arrayBuffer());
  const [phdr, pbag, pgen, inst, ibag, igen, shdr] = await Promise.all(["phdr", "pbag", "pgen", "inst", "ibag", "igen", "shdr"].map(view));

  const presets = [];
  for (let i = 0; i + 1 < phdr.byteLength / 38; i++) {
    presets.push({ name: text(phdr, i * 38, 20), program: phdr.getUint16(i * 38 + 20, true), bank: phdr.getUint16(i * 38 + 22, true), bags: [phdr.getUint16(i * 38 + 24, true), phdr.getUint16((i + 1) * 38 + 24, true)] });
  }
  presets.sort((a, b) => a.bank - b.bank || a.program - b.program);

  const read = async (from, count) => new Int16Array(await blob.slice(waves.from + from * 2, waves.from + (from + count) * 2).arrayBuffer());
  return { presets, read, zones: (preset, wanted = EVERY) => zonesOf(preset, wanted, { pbag, pgen, inst, ibag, igen, shdr }) };
}

// ─── ZONES ───

function bagsOf([first, last], bag, gen, target) {
  const list = [];
  let shared = {};
  for (let i = first; i < last; i++) {
    const own = {};
    for (let g = bag.getUint16(i * 4, true); g < bag.getUint16(i * 4 + 4, true); g++) own[gen.getUint16(g * 4, true)] = gen.getUint16(g * 4 + 2, true);
    if (target in own) list.push({ ...shared, ...own });
    else if (i === first) shared = own;
  }
  return list;
}

const rangeOf = (bag, id) => (id in bag ? [bag[id] & 255, bag[id] >> 8] : [0, 127]);

function zonesOf(preset, wanted, { pbag, pgen, inst, ibag, igen, shdr }) {
  const zones = [];
  for (const outer of bagsOf(preset.bags, pbag, pgen, 41)) {
    const at = outer[41] * 22;
    for (const inner of bagsOf([inst.getUint16(at + 20, true), inst.getUint16(at + 42, true)], ibag, igen, 53)) {
      const meet = (id) => {
        const [a, b] = [rangeOf(outer, id), rangeOf(inner, id)];
        return [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
      };
      const keys = meet(RANGES.keys);
      const vels = meet(RANGES.vels);
      if (keys[0] > keys[1] || vels[0] > vels[1] || !wanted.some((key) => key >= keys[0] && key <= keys[1])) continue;
      const gen = {};
      for (const id of ADDED) {
        const own = id in inner ? SIGNED(inner[id]) : (DEFAULTS[id] ?? 0);
        gen[id] = own + (id in outer && ![0, 1, 2, 3, 4, 12, 45, 50].includes(id) ? SIGNED(outer[id]) : 0);
      }
      const row = inner[53] * 46;
      if (row + 46 > shdr.byteLength || shdr.getUint16(row + 44, true) & 0x8000) continue;
      const start = shdr.getUint32(row + 20, true) + gen[0] + gen[4] * 32768;
      const end = shdr.getUint32(row + 24, true) + gen[1] + gen[12] * 32768;
      const loopFrom = shdr.getUint32(row + 28, true) + gen[2] + gen[45] * 32768 - start;
      const loopTo = shdr.getUint32(row + 32, true) + gen[3] + gen[50] * 32768 - start;
      const loop = Boolean((inner[54] ?? 0) & 1) && loopFrom >= 0 && loopTo > loopFrom + 1 && loopTo <= end - start;
      const count = loop ? Math.min(end - start, loopTo + 8) : end - start;
      if (count < 8) continue;
      const own = inner[58] ?? 65535;
      const printed = shdr.getUint8(row + 40);
      zones.push({
        keys,
        vels,
        from: start,
        count,
        rate: shdr.getUint32(row + 36, true),
        loop: loop ? [loopFrom, loopTo] : null,
        root: own < 128 ? own : printed < 128 ? printed : 60,
        cents: gen[51] * 100 + gen[52] + shdr.getInt8(row + 41),
        choke: inner[57] ?? 0,
        track: gen[56],
        pan: Math.max(-1, Math.min(1, gen[17] / 500)),
        cut: Math.max(0, gen[48]) * 0.04,
        tone: gen[8],
        peak: Math.max(0, gen[9] / 10),
        sweep: gen[11],
        bend: [seconds(gen[25]) + seconds(gen[26]), seconds(gen[27]), seconds(gen[28]), Math.max(0, Math.min(1, 1 - gen[29] / 1000))],
        shape: [seconds(gen[33]), seconds(gen[34]), seconds(gen[35]), seconds(gen[36]), Math.max(0, Math.min(100, gen[37] / 10)), seconds(gen[38])],
        lean: [gen[39], gen[40]],
      });
    }
  }
  return zones;
}
