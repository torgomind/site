// roll.js
import { NOTE_NAMES, pitchOf } from "./engine/theory.js";

export const GUTTER = 38;
const HEAD = 22;
const GAP = 12;
const LOWEST = 30;
const HIGHEST = 95;

const splits = (count) => (count > 1 ? [count, ...splits(Math.ceil(count / 2))] : [1]);
const hold = (value, low, high) => Math.max(low, Math.min(high, value));

export class Roll {
  constructor(canvas, { edit, hear }) {
    this.canvas = canvas;
    this.edit = edit;
    this.hear = hear;
    this.back = document.createElement("canvas");
    this.drag = null;
    canvas.addEventListener("pointerdown", (event) => this.press(event));
    canvas.addEventListener("pointermove", (event) => this.move(event));
    canvas.addEventListener("pointerup", () => this.release(true));
    canvas.addEventListener("pointercancel", () => this.release(false));
    canvas.addEventListener("dblclick", (event) => this.remove(event));
    canvas.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (event.pointerType !== "touch") this.remove(event);
    });
    canvas.addEventListener("click", (event) => this.tap(event));
    canvas.addEventListener("touchstart", (event) => {
      if (this.find(this.spot(event.touches[0]))) event.preventDefault();
    }, { passive: false });
  }

  show(view) {
    if (this.drag) this.drag = null;
    this.view = view;
    this.notes = view.notes;
    this.fit();
  }

  // ─── LAYOUT ───

  fit() {
    const { view, canvas } = this;
    if (!view) return;
    this.width = canvas.clientWidth;
    if (!this.width) return;
    const { size, scale, base } = view;
    this.count = view.chords.length;
    this.total = this.count * size;
    this.bars = splits(this.count).find((bars) => (this.width - GUTTER) / (bars * size) >= 9) ?? 1;
    this.rows = Math.ceil(this.count / this.bars);
    this.span = this.bars * size;
    this.cell = (this.width - GUTTER) / this.span;
    const steps = this.notes.map((note) => note.step);
    let low = steps.length ? Math.min(...steps) - 2 : 0;
    let high = steps.length ? Math.max(...steps) + 2 : scale.length;
    while (high - low < 11) high - low & 1 ? high++ : low--;
    while (pitchOf(low, scale, base) < LOWEST) low++;
    while (pitchOf(high, scale, base) > HIGHEST) high--;
    this.low = low;
    this.high = high;
    this.lines = high - low + 1;
    const roomy = this.rows === 1 ? 26 : this.rows === 2 ? 20 : 17;
    const room = Math.max(220, this.view.room?.() ?? 0);
    this.tall = this.rows === 1 ? Math.max(11, Math.min(40, Math.floor((room - HEAD) / this.lines))) : Math.max(10, Math.min(roomy, Math.floor(620 / (this.lines * this.rows))));
    this.deep = HEAD + this.lines * this.tall;
    this.height = this.rows * this.deep + (this.rows - 1) * GAP;
    canvas.style.height = `${this.height}px`;
    const ratio = devicePixelRatio || 1;
    for (const page of [canvas, this.back]) {
      page.width = Math.round(this.width * ratio);
      page.height = Math.round(this.height * ratio);
    }
    this.ratio = ratio;
    this.paint();
    this.draw(null);
  }

  // ─── DRAWING ───

  bricks(note) {
    const list = [];
    for (let at = note.at; at < note.at + note.length; ) {
      const row = Math.floor(at / this.span);
      const end = Math.min(note.at + note.length, (row + 1) * this.span);
      list.push([GUTTER + (at - row * this.span) * this.cell, row * (this.deep + GAP) + HEAD + (this.high - note.step) * this.tall, (end - at) * this.cell]);
      at = end;
    }
    return list;
  }

  brick(pen, note, colour) {
    for (const [x, y, wide] of this.bricks(note)) {
      pen.fillStyle = colour;
      pen.fillRect(x + 1, y + 1, Math.max(2, wide - 2), this.tall - 2);
      pen.fillStyle = "rgb(0 0 0 / 0.35)";
      if (wide > 14) pen.fillRect(x + wide - 5, y + 4, 2, this.tall - 8);
    }
  }

  paint() {
    const { view, cell, tall, span } = this;
    const pen = this.back.getContext("2d");
    pen.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    pen.clearRect(0, 0, this.width, this.height);
    pen.font = '16px "DosVga", monospace';
    pen.textBaseline = "middle";
    const pitches = Array.from({ length: this.lines }, (_, i) => pitchOf(this.high - i, view.scale, view.base));
    for (let row = 0; row < this.rows; row++) {
      const top = row * (this.deep + GAP);
      pen.textAlign = "left";
      pitches.forEach((pitch, i) => {
        const y = top + HEAD + i * tall;
        const home = pitch % 12 === view.tonic;
        pen.fillStyle = home ? "#f2c14e" : "#221d31";
        pen.fillRect(0, y, GUTTER - 3, tall - 1);
        pen.fillStyle = home ? "#0b0910" : "#a79fb3";
        if (home || tall > 11) pen.fillText(NOTE_NAMES[pitch % 12], 6, y + tall / 2);
      });
      for (let b = 0; b < this.bars; b++) {
        const bar = row * this.bars + b;
        if (bar >= this.count) break;
        const chord = view.chords[bar];
        const x = GUTTER + b * view.size * cell;
        const wide = view.size * cell;
        pen.fillStyle = view.colour;
        pen.globalAlpha = 0.3;
        pen.fillRect(x + 1, top, wide - 2, HEAD - 3);
        pen.globalAlpha = 1;
        pen.fillStyle = "#ece4d4";
        pen.textAlign = "left";
        pen.fillText(bar + 1, x + 6, top + HEAD / 2 - 1);
        pen.textAlign = "center";
        if (this.bars < 8) pen.fillText(`${chord.numeral} ${chord.name}`, x + wide / 2, top + HEAD / 2 - 1, wide - 40);
        pitches.forEach((pitch, i) => {
          const inside = chord.tones.includes(pitch % 12);
          pen.fillStyle = inside ? view.colour : "#1a1626";
          pen.globalAlpha = inside ? 0.17 : 1;
          pen.fillRect(x, top + HEAD + i * tall, wide, tall - 1);
        });
        pen.globalAlpha = 1;
        for (let step = 0; step < view.size; step++) {
          if (step % view.beat && cell < 14) continue;
          const strong = view.starts.includes(step);
          pen.fillStyle = step === 0 ? "#ece4d4" : strong ? "#7d748c" : step % view.beat === 0 ? "#3f3854" : "#262036";
          pen.fillRect(Math.round(x + step * cell), top + HEAD, step === 0 ? 2 : 1, this.lines * tall);
        }
      }
    }
    for (const note of this.notes) this.brick(pen, note, view.colour);
  }

  draw(at) {
    if (!this.view || !this.width) return;
    this.at = at;
    const pen = this.canvas.getContext("2d");
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, this.canvas.width, this.canvas.height);
    pen.drawImage(this.back, 0, 0);
    pen.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    if (this.drag) this.brick(pen, this.drag.note, "#ffffff");
    if (at === null) return;
    for (const note of this.notes) if (at >= note.at && at < note.at + note.length) this.brick(pen, note, "#ffffff");
    const row = Math.min(this.rows - 1, Math.floor(at / this.span));
    pen.fillStyle = "#f2c14e";
    pen.fillRect(GUTTER + (at - row * this.span) * this.cell - 1, row * (this.deep + GAP), 3, this.deep);
  }

  // ─── EDITING ───

  spot(event) {
    const box = this.canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const row = hold(Math.floor(y / (this.deep + GAP)), 0, this.rows - 1);
    const line = Math.floor((y - row * (this.deep + GAP) - HEAD) / this.tall);
    const time = row * this.span + hold((x - GUTTER) / this.cell, 0, this.span - 0.01);
    return {
      x,
      y,
      inside: x >= GUTTER && line >= 0 && line < this.lines && time < this.total,
      time,
      step: hold(this.high - line, this.low, this.high),
    };
  }

  find(spot) {
    if (!spot.inside) return null;
    return this.notes.findLast((note) => note.step === spot.step && spot.time >= note.at && spot.time < note.at + note.length) ?? null;
  }

  edge(note, spot) {
    return (note.at + note.length - spot.time) * this.cell < Math.min(9, (note.length * this.cell) / 3);
  }

  added(spot) {
    const at = Math.floor(spot.time / 2) * 2;
    const next = Math.min(this.total, ...this.notes.filter((note) => note.at > at).map((note) => note.at));
    return { at, length: Math.max(1, Math.min(this.view.beat, next - at)), step: spot.step, own: true };
  }

  press(event) {
    if (event.button || !this.view) return;
    const spot = this.spot(event);
    let from = this.find(spot);
    const fresh = !from;
    if (fresh) {
      if (!spot.inside || event.pointerType === "touch") return;
      from = this.added(spot);
    }
    this.notes = this.notes.filter((note) => note !== from);
    this.drag = { from, note: from, fresh, resize: !fresh && this.edge(from, spot), offset: spot.time - from.at };
    this.canvas.setPointerCapture(event.pointerId);
    this.hear(from.step);
    this.paint();
    this.draw(this.at);
  }

  move(event) {
    if (!this.view) return;
    const spot = this.spot(event);
    const { drag } = this;
    if (!drag) {
      const note = this.find(spot);
      this.canvas.style.cursor = !spot.inside ? "default" : !note ? "copy" : this.edge(note, spot) ? "ew-resize" : "grab";
      return;
    }
    const { total } = this;
    const { note } = drag;
    const next = drag.resize
      ? { ...note, length: hold(Math.round(spot.time - note.at), 1, total - note.at), own: true }
      : { ...note, at: hold(Math.round(spot.time - drag.offset), 0, total - note.length), step: spot.step, own: true };
    if (next.at === note.at && next.step === note.step && next.length === note.length) return;
    if (next.step !== note.step) this.hear(next.step);
    drag.note = next;
    this.draw(this.at);
  }

  release(done) {
    const { drag } = this;
    if (!drag) return;
    this.drag = null;
    if (done && (drag.fresh || drag.note !== drag.from)) {
      const { note } = drag;
      this.edit([...this.notes.filter((other) => other.at !== note.at || other.step !== note.step), note]);
      return;
    }
    this.notes = this.view.notes;
    this.paint();
    this.draw(this.at);
  }

  tap(event) {
    if (event.pointerType !== "touch" || !this.view) return;
    const spot = this.spot(event);
    if (!spot.inside || this.find(spot)) return;
    const note = this.added(spot);
    this.hear(note.step);
    this.edit([...this.notes, note]);
  }

  remove(event) {
    const note = this.view && this.find(this.spot(event));
    if (note) this.edit(this.notes.filter((other) => other !== note));
  }
}
