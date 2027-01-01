// strip.js
import { GUTTER } from "./roll.js";

const GAP = 6;

export class Strip {
  constructor(canvas, tap, over) {
    this.canvas = canvas;
    this.back = document.createElement("canvas");
    if (!tap) return;
    canvas.style.cursor = "pointer";
    canvas.addEventListener("click", (event) => {
      const { x, row, line } = this.spot(event);
      const at = row * this.span + Math.min(this.span - 1, Math.floor(x / this.cell));
      if (x >= 0 && line >= 0 && at < this.total) tap(at, line);
    });
    canvas.addEventListener("pointermove", (event) => {
      const { x, line } = this.spot(event);
      const top = event.clientY - ((event.clientY - canvas.getBoundingClientRect().top) % (this.deep + GAP)) + line * this.view.tall;
      over(x < 0 ? line : -1, { left: event.clientX - x, top, bottom: top + this.view.tall });
    });
  }

  spot(event) {
    if (!this.width) return { x: -1, row: 0, line: -1 };
    const box = this.canvas.getBoundingClientRect();
    const y = event.clientY - box.top;
    const row = Math.min(this.rows - 1, Math.floor(y / (this.deep + GAP)));
    const line = Math.floor((y - row * (this.deep + GAP)) / this.view.tall);
    return { x: event.clientX - box.left - GUTTER, row, line: line < this.view.lines.length ? line : -1 };
  }

  show(view) {
    if (!view) return;
    this.view = view;
    this.width = this.canvas.clientWidth;
    if (!this.width) return;
    this.rows = Math.ceil(view.count / view.bars);
    this.total = view.count * view.size;
    this.span = view.bars * view.size;
    this.cell = (this.width - GUTTER) / this.span;
    this.deep = Math.max(1, view.lines.length) * view.tall;
    const height = this.rows * this.deep + (this.rows - 1) * GAP;
    this.canvas.style.height = `${height}px`;
    this.ratio = devicePixelRatio || 1;
    for (const page of [this.canvas, this.back]) {
      page.width = Math.round(this.width * this.ratio);
      page.height = Math.round(height * this.ratio);
    }
    this.paint();
    this.draw(null);
  }

  brick(pen, { at, length, line, loud }, colour) {
    const row = Math.floor(at / this.span);
    pen.globalAlpha = 0.35 + 0.65 * Math.min(1, loud);
    pen.fillStyle = colour;
    pen.fillRect(GUTTER + (at - row * this.span) * this.cell + 1, row * (this.deep + GAP) + line * this.view.tall + 1, Math.max(2, length * this.cell - 2), this.view.tall - 3);
    pen.globalAlpha = 1;
  }

  paint() {
    const { view, cell } = this;
    const pen = this.back.getContext("2d");
    pen.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    pen.font = '16px "DosVga", monospace';
    pen.textBaseline = "middle";
    for (let row = 0; row < this.rows; row++) {
      const top = row * (this.deep + GAP);
      const steps = Math.min(this.span, this.total - row * this.span);
      view.lines.forEach((label, i) => {
        pen.fillStyle = "#1a1626";
        pen.fillRect(GUTTER, top + i * view.tall, steps * cell, view.tall - 1);
        pen.fillStyle = "#a79fb3";
        const sign = view.pictures?.[i];
        if (sign?.naturalWidth) pen.drawImage(sign, 9, top + i * view.tall, 19, 19);
        else pen.fillText(label, 2, top + (i + 0.5) * view.tall);
      });
      for (let step = 0; step < steps; step++) {
        const inside = step % view.size;
        if (inside % view.beat && cell < 9) continue;
        pen.fillStyle = inside === 0 ? "#ece4d4" : view.starts.includes(inside) ? "#7d748c" : inside % view.beat === 0 ? "#3f3854" : "#262036";
        pen.fillRect(Math.round(GUTTER + step * cell), top, inside === 0 ? 2 : 1, this.deep);
      }
    }
    for (const mark of view.marks) this.brick(pen, mark, view.colour);
  }

  draw(at) {
    if (!this.view || !this.width) return;
    const pen = this.canvas.getContext("2d");
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, this.canvas.width, this.canvas.height);
    pen.drawImage(this.back, 0, 0);
    if (at === null) return;
    pen.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    for (const mark of this.view.marks) if (at >= mark.at && at < mark.at + mark.length) this.brick(pen, { ...mark, loud: 1 }, "#ffffff");
    const row = Math.min(this.rows - 1, Math.floor(at / this.span));
    pen.fillStyle = "#f2c14e";
    pen.fillRect(GUTTER + (at - row * this.span) * this.cell - 1, row * (this.deep + GAP), 3, this.deep);
  }
}
