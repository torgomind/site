// sfx.js
import { hash } from "./rng.js";

const VOICES = { Insect: ["m_insect", "m_insects", "m_centi", "m_scorpion"], Animal: ["m_tiger1", "m_wolf", "m_rat", "m_monstera"], Elemental: ["m_sprite", "m_airmon", "m_earthmon", "m_windblow"], Chimeric: ["m_slime", "m_blob", "m_monsterb", "m_golem"], Mythical: ["m_harpy", "m_roc", "m_gargrwl", "m_tiger1"], Beast: ["m_orc", "m_ogre", "m_gremlin", "goblin", "orc"], Thief: ["m_thief", "m_huah", "m_yaa"], Mage: ["m_wizard", "laugh1", "m_laff3d2"], Monk: ["m_cleric", "m_unnh", "m_nyaahh"], Fighter: ["m_knight", "m_barbarch", "m_yaa"], Ghost: ["m_phantom", "wraith", "spectre", "spirit"], Undead: ["m_ghoul", "m_skeleton", "m_zombie", "m_lich", "m_mummy", "m_vamp", "ghoul"], Demon: ["m_gargrwl", "m_siktroll", "m_dragmum", "m_monsterb"], Dragon: ["m_dragon", "m_hydra", "m_dragmum"], Giant: ["m_giant", "m_ogre", "m_troll", "m_stonegol"], God: ["m_xeen", "m_monstera", "gong"], Robot: ["m_photon", "m_noise", "m_disint"] };
const ROOM = { castle: 0.45, cave: 0.6, mine: 0.4, house: 0.2, dungeon: 0.5, crypt: 0.6, ruins: 0.22, sewer: 0.6, ice: 0.55, pyramid: 0.55, flesh: 0.25, ship: 0.35, forest: 0.12, jungle: 0.12, alien: 0.3, volcano: 0.2, meadow: 0.1 };

export class Effects {
  constructor(context, out) {
    this.context = context; this.clips = new Map(); this.live = 0;
    this.level = new GainNode(context, { gain: 0 });
    const tame = new BiquadFilterNode(context, { type: "highshelf", frequency: 4200, gain: -9 }), limit = new DynamicsCompressorNode(context, { threshold: -16, ratio: 6, attack: 0.002, release: 0.2 });
    const length = Math.floor(context.sampleRate * 2.4), tail = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: context.sampleRate });
    for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let low = 0; for (let i = 0; i < length; i++) { const t = i / length; low += (Math.random() * 2 - 1 - low) * (0.42 - 0.34 * t); d[i] = low * (1 - t) ** 3.2; } }
    this.room = new GainNode(context, { gain: 0.4 });
    this.level.connect(tame).connect(limit).connect(out);
    this.level.connect(this.room).connect(new ConvolverNode(context, { buffer: tail })).connect(tame);
  }
  zone(id) { this.room.gain.setTargetAtTime(ROOM[id] ?? 0.3, this.context.currentTime, 0.5); }
  volume(v) { this.level.gain.setTargetAtTime(v ** 2 * 1.5, this.context.currentTime, 0.05); }
  clip(id) {
    if (!this.clips.has(id)) this.clips.set(id, (async () => {
      const raw = await fetch(`sfx/${id}.mp3`);
      if (!raw.ok) throw new Error(id);
      const buffer = await this.context.decodeAudioData(await raw.arrayBuffer()), d = buffer.getChannelData(0), size = Math.floor(buffer.sampleRate * 0.05);
      let loud = 0;
      for (let i = 0; i + size <= d.length; i += size) { let sum = 0; for (let k = i; k < i + size; k++) sum += d[k] * d[k]; loud = Math.max(loud, sum / size); }
      return { buffer, gain: Math.min(4, 0.2 / Math.max(0.01, Math.sqrt(loud))) };
    })().catch(() => { this.clips.delete(id); return null; }));
    return this.clips.get(id);
  }
  async play({ id, level = 1, rate = 1, kind, foe }, delay = 0) {
    if (id === "fanfare") { this.fanfare(this.context.currentTime + delay, level); return; }
    if (id === "voice") { const list = VOICES[kind] ?? VOICES.Beast; id = list[Math.floor(hash(parseInt(foe, 36), 3) * list.length)]; rate = 0.86 + hash(parseInt(foe, 36), 8) * 0.24; }
    const at = this.context.currentTime + delay, clip = await this.clip(id);
    if (!clip || this.live > 14 || this.context.currentTime > at + 1.5) return;
    const node = new AudioBufferSourceNode(this.context, { buffer: clip.buffer, playbackRate: rate }), gain = new GainNode(this.context, { gain: clip.gain * level });
    node.connect(gain).connect(this.level); this.live++;
    node.onended = () => { this.live--; gain.disconnect(); };
    node.start(Math.max(this.context.currentTime, at)); node.stop(Math.max(this.context.currentTime, at) + 6);
  }

  // ─── FANFARE ───
  horn(note, at, long, level) {
    const c = this.context, hz = 440 * 2 ** ((note - 69) / 12), out = new GainNode(c, { gain: 0 }), tone = new BiquadFilterNode(c, { type: "lowpass", frequency: 400, Q: 0.8 }), end = at + long;
    tone.frequency.setValueAtTime(420, at); tone.frequency.linearRampToValueAtTime(Math.min(3200, 900 + hz * 3), at + 0.07); tone.frequency.setTargetAtTime(700 + hz * 1.4, at + 0.1, 0.25);
    out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(level, at + 0.035); out.gain.setTargetAtTime(level * 0.72, at + 0.05, 0.12); out.gain.setTargetAtTime(0, end, 0.09);
    for (const off of [-4, 5]) { const o = new OscillatorNode(c, { type: "sawtooth", frequency: hz, detune: off }); const wob = new OscillatorNode(c, { frequency: 5.2 }), deep = new GainNode(c, { gain: 0 }); deep.gain.setValueAtTime(0, at); deep.gain.linearRampToValueAtTime(long > 0.6 ? 7 : 0, at + 0.7); wob.connect(deep).connect(o.detune); o.connect(tone); for (const n of [o, wob]) { n.start(at); n.stop(end + 0.7); } }
    tone.connect(out).connect(this.level);
    setTimeout(() => out.disconnect(), (end - c.currentTime + 1.2) * 1000);
  }
  drum(at, level) {
    const c = this.context, o = new OscillatorNode(c, { frequency: 105 }), g = new GainNode(c, { gain: 0 });
    o.frequency.setValueAtTime(112, at); o.frequency.exponentialRampToValueAtTime(68, at + 0.18); g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
    o.connect(g).connect(this.level); o.start(at); o.stop(at + 1);
  }
  fanfare(from, level) {
    const beat = 0.5, loud = level * 0.1;
    const lead = [[0, 62, 0.75], [0.75, 62, 0.25], [1, 69, 1], [2, 67, 0.5], [2.5, 66, 0.5], [3, 71, 1.5], [4.5, 69, 0.5], [5, 66, 1], [6, 64, 0.75], [6.75, 64, 0.25], [7, 71, 1], [8, 69, 0.5], [8.5, 67, 0.5], [9, 73, 1.5], [10.5, 74, 0.5], [11, 76, 1], [12, 78, 4]];
    const under = [[0, 57, 0.75], [0.75, 57, 0.25], [1, 66, 1], [2, 62, 1], [3, 67, 1.5], [4.5, 66, 0.5], [5, 62, 1], [6, 59, 0.75], [6.75, 59, 0.25], [7, 67, 1], [8, 64, 1], [9, 69, 1.5], [10.5, 69, 0.5], [11, 73, 1], [12, 74, 4], [12, 69, 4]];
    const bass = [[0, 38, 3], [3, 43, 3], [6, 40, 3], [9, 45, 3], [12, 38, 4], [12, 50, 4]];
    for (const [list, part] of [[lead, 1], [under, 0.62], [bass, 0.8]]) for (const [at, note, long] of list) this.horn(note, from + at * beat, long * beat * 0.92, loud * part);
    for (const at of [0, 1, 3, 4.5, 6, 7, 9, 10.5, 11, 11.25, 11.5, 11.75, 12]) this.drum(from + at * beat, level * (at === 12 ? 0.5 : 0.28));
  }
}
