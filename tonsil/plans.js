// plans.js
class Rig {
  constructor() {
    this.joints = [];
    this.legs = [];
    this.arms = [];
    this.spine = [];
    this.ears = [];
    this.tail = [];
    this.stalks = [];
    this.spouts = [];
    this.path = [];
  }

  joint(label, parent, rest) {
    const local = parent < 0 ? rest.clone() : rest.clone().sub(this.joints[parent].rest);
    this.joints.push({ label, parent, rest: rest.clone(), local, turn: new THREE.Quaternion(), pos: rest.clone(), world: new THREE.Quaternion(), swell: v3(1, 1, 1) });
    return this.joints.length - 1;
  }
}

class Blueprint {
  constructor(traits, voice, seed) {
    this.t = traits;
    this.voice = voice;
    this.dice = seededDice(seed * 17 + 3);
    this.rig = new Rig();
    this.flesh = new Flesh(traits.mood === "sweet" ? 19 : 23);
    this.face = null;
    this.torso = [];
    this.hover = 0;
  }

  // ─── PARTS ───

  uneven(amount = 1) {
    return 1 + this.dice.bell() * this.t.lopsided * 0.75 * amount;
  }

  chain(points, radii, parent, tag, label, extra = {}) {
    const joints = [];
    points.forEach((point, i) => {
      const from = i ? joints[i - 1] : parent;
      joints.push(this.rig.joint(`${label}${i}`, from, point));
      if (i) this.flesh.limb(points[i - 1], point, radii[i - 1], radii[i], joints[i - 1], { tag, tip: i / points.length, ...extra });
    });
    return joints;
  }

  leg(parent, points, radii, options = {}) {
    const joints = this.chain(points, radii, parent, "leg", options.label || "leg");
    const end = points.at(-1);
    const fat = options.foot ?? radii.at(-1) * 1.35;
    const long = options.longFoot ?? 1.35;
    if (fat > 0) this.flesh.ball(end.clone().add(v3(0, fat * 0.45, fat * (long - 1) * 0.9)), [fat, fat * 0.72, fat * long], joints.at(-1), { tag: "foot", tip: 1 });
    this.rig.legs.push({ joints, points, home: end.clone(), group: options.group || 0, radius: radii[0], end: fat });
    return joints;
  }

  arm(parent, points, radii, side, fingers = 3) {
    const joints = this.chain(points, radii, parent, "arm", "arm");
    const end = points.at(-1);
    const way = end.clone().sub(points.at(-2)).normalize();
    const palm = radii.at(-1) * 1.4;
    this.flesh.ball(end, palm, joints.at(-1), { tag: "hand", tip: 1 });
    const across = way.clone().cross(v3(0, 0, 1)).normalize();
    for (let i = 0; i < fingers; i++) {
      const spread = fingers > 1 ? (i / (fingers - 1)) * 2 - 1 : 0;
      const tip = end.clone().addScaledVector(way, palm * 1.9).addScaledVector(v3(0, 0, 1), spread * palm * 1.4).addScaledVector(across, palm * 0.3);
      this.flesh.limb(end, tip, palm * 0.55, palm * 0.4, joints.at(-1), { tag: "hand", tip: 1 });
    }
    this.rig.arms.push({ joints, side, palm });
    return joints;
  }

  headAt(joint, centre, radius, forward = v3(0, 0, 1), shape = [1, 0.94, 0.94]) {
    const r = shape.map((s) => s * radius);
    this.flesh.ball(centre, r, joint, { tag: "head" });
    this.face = { joint, centre: centre.clone(), radius, forward: forward.clone().normalize() };
    this.rig.head = joint;
    if (this.t.mood !== "sweet" && this.t.lopsided > 0.2) {
      for (let i = this.dice.whole(1, 3); i > 0; i--) {
        const way = v3(this.dice.bell(), Math.abs(this.dice.bell()) * 0.8, -Math.abs(this.dice.bell())).normalize();
        this.flesh.ball(centre.clone().addScaledVector(way, radius * 0.7), radius * this.dice.between(0.3, 0.65), joint, { tag: "head" });
      }
    }
  }

  ears(radius = this.face.radius) {
    if (this.t.mood === "horrid" || this.t.mouthStyle === "beak") return;
    const { centre, joint } = this.face;
    const kind = this.dice.pick(["round", "long", "pointed", "floppy", "antler", "nub"]);
    for (const side of [-1, 1]) {
      const root = centre.clone().add(v3(side * radius * 0.6, radius * 0.66, -radius * 0.05));
      const reach = radius * { round: 0.45, long: 1.35, pointed: 0.85, floppy: 1.1, antler: 0.95, nub: 0.3 }[kind] * this.uneven();
      const way = { round: v3(side * 0.7, 0.8, 0), long: v3(side * 0.22, 1, -0.12), pointed: v3(side * 0.5, 1, 0), floppy: v3(side * 1, 0.05, 0), antler: v3(side * 0.6, 1, -0.2), nub: v3(side * 0.6, 1, 0.1) }[kind].normalize();
      const middle = root.clone().addScaledVector(way, reach * 0.55);
      const tip = kind === "floppy" ? middle.clone().add(v3(side * radius * 0.2, -reach * 0.75, 0)) : root.clone().addScaledVector(way, reach);
      const fat = radius * { round: 0.3, long: 0.17, pointed: 0.24, floppy: 0.18, antler: 0.09, nub: 0.17 }[kind];
      const joints = this.chain([root, middle, tip], [fat * 0.85, fat, fat * { round: 1, long: 0.8, pointed: 0.25, floppy: 1.25, antler: 1.7, nub: 0.9 }[kind]], joint, "ear", "ear");
      this.rig.ears.push({ joints, side });
    }
  }

  tailFrom(parent, root, way, reach, fat) {
    const kind = this.dice.pick(["thin", "puff", "curl", "fat"]);
    const points = [root];
    const d = way.clone().normalize();
    const many = 5;
    for (let i = 1; i < many; i++) {
      points.push(points.at(-1).clone().addScaledVector(d, reach / (many - 1)));
      d.applyAxisAngle(v3(1, 0, 0), kind === "curl" ? 0.75 : 0.22);
    }
    const radii = points.map((_, i) => Math.max(0.018, fat * (kind === "fat" ? 1 - i * 0.19 : 0.5 - i * 0.07)));
    const joints = this.chain(points, radii, parent, "tail", "tail");
    if (kind === "puff") this.flesh.ball(points.at(-1), fat * 1.1, joints.at(-1), { tag: "tail", tip: 1 });
    this.rig.tail = joints;
  }

  lumps(joint, centre, radius) {
    for (let i = Math.round(this.t.lopsided * 5); i > 0; i--) {
      const way = v3(this.dice.bell() * 1.4, this.dice.bell(), this.dice.bell() - 0.2).normalize();
      this.flesh.ball(centre.clone().addScaledVector(way, radius * 0.85), radius * this.dice.between(0.22, 0.55), joint, { tag: "torso" });
    }
  }

  torsoBall(at, radii, joint) {
    this.flesh.ball(at, radii, joint, { tag: "torso" });
  }

  // ─── BUILDS ───

  pet() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const tall = 0.24 * t.reach;
    const y = tall + 0.2 * p;
    const body = rig.joint("body", -1, v3(0, y, 0));
    const chest = rig.joint("chest", body, v3(0, y + 0.03, 0.16));
    this.torsoBall(v3(0, y, -0.1), [0.25 * p, 0.23 * p, 0.3], body);
    this.torsoBall(v3(0, y + 0.03, 0.17), [0.22 * p, 0.21 * p, 0.2], chest);
    const r = 0.25 * t.head;
    const neck = rig.joint("neck", chest, v3(0, y + 0.1, 0.24));
    const at = v3(t.lopsided * 0.08 * dice.bell(), y + 0.17 + r * 0.75, 0.3 + r * 0.45);
    const head = rig.joint("head", neck, at);
    this.flesh.limb(v3(0, y + 0.05, 0.18), at, 0.15 * p, r * 0.55, neck, { tag: "torso" });
    this.headAt(head, at, r);
    const pairs = Math.max(2, Math.round(t.limbs));
    for (let i = 0; i < pairs; i++) for (const side of [-1, 1]) {
      const z = mixed(0.22, -0.28, i / (pairs - 1));
      const wide = 0.17 * p;
      const fat = 0.075 * Math.sqrt(p) * this.uneven(0.6);
      this.leg(i ? body : chest, [v3(side * wide * 0.8, y - 0.04, z), v3(side * (wide + 0.03), tall * 0.6 + 0.03, z + 0.03), v3(side * (wide + 0.02) * this.uneven(0.3), 0, z)], [fat * 1.25, fat, fat * 0.92], { group: (i + (side > 0 ? 1 : 0)) % 2, foot: fat * 1.2 });
    }
    this.ears(r);
    this.tailFrom(body, v3(0, y + 0.06, -0.36), v3(0, 0.6, -1), 0.4 * t.reach + 0.12, 0.13 * p);
    this.lumps(body, v3(0, y, -0.1), 0.25 * p);
    rig.spine = [body, chest, neck];
    rig.path = [[body, v3(0, y - 0.03, -0.18), 0.15 * p], [chest, v3(0, y + 0.02, 0.1), 0.13 * p], [neck, v3(0, y + 0.1, 0.24), 0.11], [head, at.clone(), r * 0.5]];
  }

  biped() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const legs = 0.36 * t.reach;
    const hip = legs + 0.1;
    const body = rig.joint("hips", -1, v3(0, hip, 0));
    const chest = rig.joint("chest", body, v3(0, hip + 0.27, 0));
    this.torsoBall(v3(0, hip + 0.06, 0), [0.19 * p, 0.2, 0.17 * p], body);
    this.torsoBall(v3(0, hip + 0.29, -0.01), [0.155 * p, 0.17, 0.13 * p], chest);
    const r = 0.215 * t.head;
    const long = t.mood === "sweet" ? 0.02 : dice.between(0.02, 0.2);
    const neck = rig.joint("neck", chest, v3(0, hip + 0.41, 0.01));
    const at = v3(t.lopsided * 0.09 * dice.bell(), hip + 0.45 + long + r * 0.8, 0.04 + long * 0.3);
    const head = rig.joint("head", neck, at);
    this.flesh.limb(v3(0, hip + 0.36, 0), at, 0.075 * p, 0.07, neck, { tag: "neck" });
    this.headAt(head, at, r);
    for (const side of [-1, 1]) {
      const fat = 0.068 * Math.sqrt(p) * this.uneven(0.5);
      this.leg(body, [v3(side * 0.1 * p, hip - 0.02, 0), v3(side * 0.12 * p, legs * 0.52, 0.045), v3(side * 0.12 * p, 0, 0)], [fat * 1.3, fat, fat * 0.8], { group: side > 0 ? 1 : 0, foot: fat * 1.3, longFoot: 1.6 });
    }
    const armPairs = t.mood === "sweet" ? 1 : hold(Math.round(t.limbs / 2), 1, 3);
    const long2 = 0.38 * Math.min(1.35, t.reach);
    for (let i = 0; i < armPairs; i++) for (const side of [-1, 1]) {
      const y = hip + 0.36 - i * 0.11;
      const reach = long2 * this.uneven(0.6);
      const fat = 0.045 * Math.sqrt(p);
      const many = t.mood === "sweet" ? 3 : 4;
      const points = Array.from({ length: many + 1 }, (_, k) => v3(side * (0.13 * p + reach * 0.62 * Math.sin((k / many) * 1.5)), y - reach * (k / many) ** 1.25 * 0.9, 0.02 + 0.09 * Math.sin((k / many) * 2.4)));
      this.arm(chest, points, points.map((_, k) => fat * (1.15 - (k / many) * 0.4)), side, dice.whole(2, 4));
    }
    this.ears(r);
    if (dice.odds(0.5)) this.tailFrom(body, v3(0, hip, -0.14 * p), v3(0, 0.1, -1), 0.4, 0.09 * p);
    this.lumps(chest, v3(0, hip + 0.2, 0), 0.17 * p);
    rig.spine = [body, chest, neck];
    rig.path = [[body, v3(0, hip + 0.1, 0), 0.11 * p], [chest, v3(0, hip + 0.3, 0), 0.09 * p], [neck, v3(0, hip + 0.42, 0.01), 0.055], [head, at.clone(), r * 0.5]];
  }

  bird() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const legs = 0.34 * t.reach;
    const y = legs + 0.17 * p;
    const body = rig.joint("body", -1, v3(0, y, 0));
    const chest = rig.joint("chest", body, v3(0, y + 0.08, 0.1));
    this.torsoBall(v3(0, y, -0.03), [0.2 * p, 0.2 * p, 0.27], body);
    this.torsoBall(v3(0, y + 0.07, 0.11), [0.16 * p, 0.17 * p, 0.15], chest);
    const r = 0.17 * t.head;
    const long = t.mood === "sweet" ? 0.08 : dice.between(0.15, 0.5);
    const low = v3(0, y + 0.18, 0.16);
    const mid = v3(0, y + 0.2 + long * 0.5, 0.15 + long * 0.12);
    const at = v3(0, y + 0.24 + long + r * 0.4, 0.22);
    const neckA = rig.joint("neck", chest, low);
    const neckB = rig.joint("neck", neckA, mid);
    const head = rig.joint("head", neckB, at);
    this.flesh.limb(low, mid, 0.1 * p, 0.062, neckA, { tag: "neck" }).limb(mid, at, 0.062, 0.07, neckB, { tag: "neck" });
    this.headAt(head, at, r);
    for (const side of [-1, 1]) {
      this.leg(body, [v3(side * 0.1 * p, y - 0.08, 0), v3(side * 0.12 * p, legs * 0.62, 0.07), v3(side * 0.12 * p, legs * 0.3, -0.06), v3(side * 0.12 * p, 0, 0.02)], [0.075, 0.036, 0.026, 0.026], { group: side > 0 ? 1 : 0, foot: 0.05, longFoot: 1.9 });
      const wing = [v3(side * 0.17 * p, y + 0.12, 0.06), v3(side * (0.21 * p + 0.03), y + 0.04, -0.08), v3(side * (0.2 * p + 0.02), y - 0.05, -0.26)];
      const joints = this.chain(wing, [0.06, 0.075, 0.03], chest, "wing", "wing");
      rig.arms.push({ joints, side, palm: 0.03, wing: true });
    }
    this.tailFrom(body, v3(0, y + 0.05, -0.24), v3(0, 0.45, -1), 0.24, 0.12);
    this.lumps(body, v3(0, y, 0), 0.2 * p);
    rig.spine = [body, chest, neckA, neckB];
    rig.path = [[body, v3(0, y, -0.06), 0.12 * p], [chest, v3(0, y + 0.08, 0.1), 0.1 * p], [neckA, low, 0.055], [neckB, mid, 0.045], [head, at.clone(), r * 0.45]];
  }

  blob() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const y = 0.3 * p + 0.06 * t.reach;
    const body = rig.joint("body", -1, v3(0, y, 0));
    const top = rig.joint("top", body, v3(0, y + 0.16, 0));
    this.torsoBall(v3(0, y, 0), [0.33 * p, 0.29 * p, 0.31 * p], body);
    this.headAt(top, v3(0, y + 0.19 * p, 0.02), 0.27 * (0.6 + 0.4 * t.head));
    this.face.radius = 0.28 * p;
    this.face.centre.set(0, y + 0.12 * p, 0);
    const feet = Math.max(2, Math.round(t.limbs) * 2 - (t.lopsided > 0.45 ? 1 : 0));
    for (let i = 0; i < feet; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / feet) * Math.PI * 2;
      const wide = 0.2 * p;
      const at = v3(Math.cos(a) * wide, 0, Math.sin(a) * wide * 0.85);
      const fat = 0.062 * this.uneven();
      this.leg(body, [v3(at.x * 0.8, y - 0.17 * p, at.z * 0.8), v3(at.x * 1.02, y * 0.32, at.z * 1.02), at], [fat * 1.2, fat, fat], { group: i % 2, foot: fat * 1.35 });
    }
    if (dice.odds(0.75)) for (const side of [-1, 1]) this.arm(body, [v3(side * 0.27 * p, y + 0.03, 0.06), v3(side * (0.36 * p), y - 0.02, 0.1), v3(side * (0.4 * p + 0.04 * t.reach), y - 0.1, 0.15)], [0.05, 0.045, 0.036], side, dice.whole(0, 3));
    this.ears(0.25 * p);
    this.lumps(body, v3(0, y, -0.03), 0.3 * p);
    rig.spine = [body, top];
    rig.path = [[body, v3(0, y - 0.1 * p, -0.1), 0.16 * p], [body, v3(0, y + 0.02, -0.08), 0.14 * p], [top, v3(0, y + 0.13 * p, 0), 0.12 * p]];
  }

  slug() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const many = 6;
    const joints = [];
    for (let i = 0; i < many; i++) {
      const s = i / (many - 1);
      const at = v3(0, 0.1 * p, mixed(-0.52, 0.34, s));
      joints.push(rig.joint("spine", i ? joints[i - 1] : -1, at));
      const wide = (0.09 + 0.15 * Math.sin(Math.PI * (0.12 + s * 0.78))) * p;
      this.torsoBall(at.clone().add(v3(0, wide * 0.2, 0)), [wide * 1.1, wide * 0.95, 0.17], joints[i]);
      this.flesh.ball(v3(0, 0.03, at.z), [wide * 1.4, 0.045, 0.15], joints[i], { tag: "torso", tip: 0.8 });
    }
    const r = 0.18 * t.head;
    const low = v3(0, 0.2 * p, 0.38);
    const at = v3(0, 0.3 * p + 0.18 * t.reach, 0.5);
    const neck = rig.joint("neck", joints.at(-1), low);
    const head = rig.joint("head", neck, at);
    this.flesh.limb(low, at, 0.14 * p, r * 0.8, neck, { tag: "neck" });
    this.headAt(head, at, r);
    if (dice.odds(0.7)) this.torsoBall(v3(0, 0.33 * p, -0.12), [0.18 * p, 0.2 * p, 0.23], joints[2]);
    this.lumps(joints[2], v3(0, 0.2 * p, -0.1), 0.22 * p);
    rig.spine = [...joints, neck];
    rig.crawl = "ripple";
    rig.path = [[joints[1], v3(0, 0.13 * p, -0.32), 0.1 * p], [joints[3], v3(0, 0.15 * p, 0), 0.11 * p], [neck, low.clone(), 0.1 * p], [head, at.clone(), r * 0.5]];
  }

  worm() {
    const { t, rig } = this;
    const p = t.plump;
    const many = 10;
    const joints = [];
    const points = [];
    for (let i = 0; i < many; i++) {
      const s = i / (many - 1);
      const lift = Math.max(0, (s - 0.62) / 0.38);
      points.push(v3(0.12 * Math.sin(s * 7), 0.11 * p + lift ** 1.6 * 0.5 * t.reach, mixed(-0.85, 0.5, s) - lift * 0.12));
    }
    points.forEach((at, i) => {
      const s = i / (many - 1);
      joints.push(rig.joint("spine", i ? joints[i - 1] : -1, at));
      const fat = 0.115 * p * (0.45 + 0.6 * Math.sin(Math.PI * Math.min(1, 0.14 + s * 0.72))) * this.uneven(0.5);
      this.torsoBall(at, [fat * 1.12, fat, fat * 0.95], joints[i]);
      if (i) this.flesh.limb(points[i - 1], at, fat * 0.72, fat * 0.78, joints[i - 1], { tag: "torso" });
    });
    const end = points.at(-1);
    const r = 0.155 * t.head;
    const at = end.clone().add(v3(0, 0.05, 0.12));
    const head = rig.joint("head", joints.at(-1), at);
    this.headAt(head, at, r, v3(0, 0.1, 1));
    const pairs = Math.round(t.limbs);
    for (let i = 0; i < pairs; i++) for (const side of [-1, 1]) {
      const k = 1 + Math.round((i / Math.max(1, pairs - 1)) * 5);
      const from = points[k];
      this.leg(joints[k], [from.clone().add(v3(side * 0.07 * p, -0.02, 0)), v3(from.x + side * (0.13 * p + 0.03), 0.07, from.z), v3(from.x + side * (0.15 * p + 0.03), 0, from.z)], [0.034, 0.026, 0.022], { group: (i + (side > 0 ? 1 : 0)) % 2, foot: 0.03 });
    }
    this.lumps(joints[4], points[4], 0.14 * p);
    rig.spine = joints;
    rig.crawl = "wriggle";
    rig.path = [2, 4, 6, 8].map((k) => [joints[k], points[k].clone(), 0.06 * p]).concat([[head, at.clone(), r * 0.5]]);
  }

  stalker() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const y = 0.75 * t.reach + 0.22;
    const body = rig.joint("body", -1, v3(0, y, 0));
    this.torsoBall(v3(0, y, 0), [0.17 * p, 0.14 * p, 0.24 * p], body);
    this.torsoBall(v3(0, y + 0.07, -0.16), [0.12 * p, 0.15 * p, 0.13 * p], body);
    const drop = dice.pick([-0.32, -0.12, 0.16, 0.34]);
    const low = v3(0, y - 0.02, 0.2);
    const mid = v3(0, y + drop * 0.35 + 0.08, 0.36);
    const at = v3(0.05 * t.lopsided, y + drop, 0.45);
    const neckA = rig.joint("neck", body, low);
    const neckB = rig.joint("neck", neckA, mid);
    const head = rig.joint("head", neckB, at);
    this.flesh.limb(low, mid, 0.075, 0.05, neckA, { tag: "neck" }).limb(mid, at, 0.05, 0.06, neckB, { tag: "neck" });
    const r = 0.155 * t.head;
    this.headAt(head, at, r, v3(0, drop < 0 ? -0.25 : 0.05, 1), [0.9, 0.85, 1.2]);
    const count = Math.max(3, Math.round(t.limbs) * 2 - (t.lopsided > 0.35 ? 1 : 0));
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count) * Math.PI * 2 + 0.2;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const wide = (0.36 + 0.16 * t.reach) * this.uneven(0.4);
      const fat = 0.036 * this.uneven();
      const knee = y * dice.between(1.0, 1.25);
      this.leg(body, [out.clone().multiplyScalar(0.12 * p).setY(y), out.clone().multiplyScalar(wide * 0.6).setY(knee), out.clone().multiplyScalar(wide * 0.92).setY(y * 0.42), out.clone().multiplyScalar(wide)], [fat * 1.5, fat, fat * 0.72, fat * 0.55], { group: i % 2, foot: fat * dice.between(0.7, 1.5) });
    }
    this.lumps(body, v3(0, y, -0.05), 0.18 * p);
    rig.spine = [body, neckA, neckB];
    rig.path = [[body, v3(0, y, -0.1), 0.1 * p], [body, v3(0, y, 0.08), 0.09 * p], [neckA, low, 0.05], [neckB, mid, 0.04], [head, at.clone(), r * 0.45]];
  }

  tentacles() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const y = 0.32 + 0.12 * t.reach;
    const body = rig.joint("body", -1, v3(0, y, 0));
    const top = rig.joint("head", body, v3(0, y + 0.24, -0.02));
    this.torsoBall(v3(0, y, 0), [0.16 * p, 0.13, 0.16 * p], body);
    const r = 0.27 * (0.55 + 0.45 * t.head);
    this.headAt(top, v3(t.lopsided * 0.08, y + 0.3, -0.03), r, v3(0, -0.12, 1), [0.95 * Math.sqrt(p), 1.15, 1]);
    this.face.centre.y -= 0.1;
    const count = Math.max(4, Math.round(t.limbs) * 2 - (t.lopsided > 0.5 ? 1 : 0));
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count) * Math.PI * 2;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const wide = (0.42 + 0.16 * t.reach) * this.uneven(0.6);
      const fat = 0.062 * this.uneven(0.7);
      const heights = [y - 0.02, y * 0.62, y * 0.2, 0.035, 0];
      const outs = [0.1 * p, wide * 0.42, wide * 0.7, wide * 0.92, wide * 1.12];
      this.leg(body, heights.map((h, k) => out.clone().multiplyScalar(outs[k]).setY(h)), [fat * 1.25, fat, fat * 0.78, fat * 0.55, fat * 0.36], { group: i % 2, foot: 0 });
    }
    if (dice.odds(0.6)) for (const side of [-1, 1]) this.arm(body, [v3(side * 0.13 * p, y + 0.02, 0.09), v3(side * 0.28, y - 0.04, 0.2), v3(side * 0.33, y + 0.05, 0.32), v3(side * 0.26, y + 0.14, 0.38)], [0.05, 0.036, 0.028, 0.022], side, 2);
    this.lumps(top, v3(0, y + 0.3, -0.05), 0.24);
    rig.spine = [body, top];
    rig.path = [[body, v3(0, y - 0.03, -0.02), 0.1 * p], [body, v3(0, y + 0.08, -0.03), 0.1 * p], [top, v3(0, y + 0.18, -0.02), 0.12]];
  }

  flower() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const tall = 0.75 * t.reach + 0.25;
    const base = 0.2;
    const body = rig.joint("body", -1, v3(0, base, 0));
    this.torsoBall(v3(0, base + 0.03, 0), [0.17 * p, 0.16 * p, 0.17 * p], body);
    const joints = [];
    const points = [];
    const bow = dice.between(0.06, 0.28);
    for (let i = 0; i < 5; i++) {
      const s = i / 4;
      points.push(v3(Math.sin(s * 3) * 0.05 * (1 + t.lopsided * 3), base + 0.12 + s * tall * 0.8, Math.sin(s * 2.4) * bow));
      joints.push(rig.joint("stalk", i ? joints[i - 1] : body, points[i]));
      if (i) this.flesh.limb(points[i - 1], points[i], 0.085 * p * (1.1 - s * 0.4), 0.085 * p * (1.05 - s * 0.45), joints[i - 1], { tag: "neck" });
    }
    const r = 0.17 * t.head;
    const at = points.at(-1).clone().add(v3(0, r * 0.5, r * 0.55));
    const head = rig.joint("head", joints.at(-1), at);
    this.headAt(head, at, r, v3(0, 0.12, 1));
    this.petals = true;
    const roots = Math.max(3, Math.round(t.limbs) * 2);
    for (let i = 0; i < roots; i++) {
      const a = ((i + 0.5) / roots) * Math.PI * 2;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const wide = 0.34 * this.uneven(0.6);
      this.leg(body, [out.clone().multiplyScalar(0.09).setY(base - 0.03), out.clone().multiplyScalar(wide * 0.6).setY(base * 0.62), out.clone().multiplyScalar(wide * 0.9).setY(0.03), out.clone().multiplyScalar(wide * 1.1)], [0.055, 0.04, 0.028, 0.02], { group: i % 2, foot: 0 });
    }
    this.lumps(body, v3(0, base + 0.05, 0), 0.17 * p);
    rig.spine = [body, ...joints];
    rig.path = [[body, v3(0, base + 0.02, 0), 0.11 * p], ...[0, 1, 2, 3, 4].map((k) => [joints[k], points[k].clone(), 0.052 * p]), [head, at.clone(), r * 0.45]];
  }

  floater() {
    const { t, rig } = this;
    const p = t.plump;
    const y = 0.95;
    this.hover = 0.1;
    const body = rig.joint("body", -1, v3(0, y, 0));
    const top = rig.joint("head", body, v3(0, y + 0.08, 0));
    this.torsoBall(v3(0, y + 0.14, -0.02), [0.32 * p, 0.27 * p, 0.32 * p], body);
    this.headAt(top, v3(0, y - 0.02, 0.05), 0.2 * t.head);
    this.face.centre.set(0, y + 0.05, 0);
    this.face.radius = 0.26 * p;
    const count = Math.max(4, Math.round(t.limbs) * 2);
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count) * Math.PI * 2;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const reach = (0.42 + 0.22 * t.reach) * this.uneven(1.2);
      const points = [0, 0.33, 0.66, 1].map((s) => out.clone().multiplyScalar(0.13 * p + 0.06 * Math.sin(s * 3)).setY(y - 0.12 * p - s * reach));
      const joints = this.chain(points, [0.045, 0.036, 0.028, 0.03], body, "leg", "dangle");
      rig.arms.push({ joints, side: i % 2 ? 1 : -1, palm: 0.03, dangle: true, phase: i * 1.3 });
    }
    this.lumps(body, v3(0, y + 0.12, 0), 0.28 * p);
    rig.spine = [body, top];
    rig.path = [[body, v3(0, y + 0.2, -0.1), 0.14 * p], [body, v3(0, y + 0.1, -0.06), 0.13 * p], [top, v3(0, y + 0.04, 0), 0.12 * p]];
  }

  insect() {
    const { t, rig, dice } = this;
    const p = t.plump;
    const y = 0.2 + 0.12 * t.reach;
    const body = rig.joint("body", -1, v3(0, y, 0));
    const rear = rig.joint("rear", body, v3(0, y + 0.03, -0.14));
    this.torsoBall(v3(0, y, 0), [0.14 * p, 0.12 * p, 0.15], body);
    this.torsoBall(v3(0, y + 0.05, -0.33), [0.19 * p, 0.17 * p, 0.27], rear);
    for (let i = 0; i < 4; i++) this.torsoBall(v3(0, y + 0.06, -0.18 - i * 0.1), [0.2 * p * (1 - i * 0.12), 0.185 * p * (1 - i * 0.12), 0.026], rear);
    const r = 0.155 * t.head;
    const at = v3(0, y + 0.06, 0.2 + r * 0.6);
    const neck = rig.joint("neck", body, v3(0, y + 0.02, 0.13));
    const head = rig.joint("head", neck, at);
    this.flesh.limb(v3(0, y, 0.08), at, 0.07, 0.07, neck, { tag: "neck" });
    this.headAt(head, at, r);
    const pairs = Math.max(3, Math.round(t.limbs));
    for (let i = 0; i < pairs; i++) for (const side of [-1, 1]) {
      const z = mixed(0.1, -0.2, i / (pairs - 1));
      const wide = (0.36 + 0.12 * t.reach) * this.uneven(0.3);
      const fan = mixed(0.2, -0.28, i / (pairs - 1));
      this.leg(body, [v3(side * 0.1 * p, y - 0.02, z), v3(side * wide * 0.55, y + 0.2 * t.reach, z + fan * 0.5), v3(side * wide * 0.92, y * 0.45, z + fan * 0.9), v3(side * wide * 1.08, 0, z + fan)], [0.04, 0.03, 0.022, 0.018], { group: (i + (side > 0 ? 1 : 0)) % 2, foot: 0.024 });
    }
    for (const side of [-1, 1]) {
      const root = at.clone().add(v3(side * r * 0.4, r * 0.8, r * 0.3));
      rig.ears.push({ joints: this.chain([root, root.clone().add(v3(side * 0.07, 0.16, 0.1)), root.clone().add(v3(side * 0.16, 0.22, 0.26))], [0.022, 0.018, 0.028], head, "ear", "feeler"), side });
    }
    if (dice.odds(0.6)) this.wings = true;
    this.wingRoot = { joint: body, at: v3(0, y + 0.1 * p, -0.06) };
    rig.spine = [body, neck];
    rig.path = [[rear, v3(0, y + 0.04, -0.32), 0.1 * p], [body, v3(0, y, -0.02), 0.075 * p], [neck, v3(0, y + 0.02, 0.13), 0.05], [head, at.clone(), r * 0.45]];
  }

  // ─── ORGANS ON SHOW ───

  spots(at) {
    const { path } = this.rig;
    const place = hold(at, 0, 1) * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(place));
    const pos = path[i][1].clone().lerp(path[i + 1][1], place - i);
    return { joint: path[Math.round(place)][0], pos, room: mixed(path[i][2], path[i + 1][2], place - i) };
  }

  growSpouts() {
    const { dice, rig } = this;
    const ways = [v3(-0.75, 0.8, -0.35), v3(0.85, 0.65, -0.2), v3(0.1, 1, -0.75), v3(-0.95, 0.25, 0.3), v3(0.9, 0.2, 0.45)];
    this.voice.organs.forEach((organ, index) => {
      if (organ.type !== "mouth" || organ.neck < 0.34 || rig.spouts.length >= 5) return;
      const { joint, pos, room } = this.spots(organ.at * 0.82);
      const way = ways[rig.spouts.length].clone().add(v3(dice.bell() * 0.3, dice.bell() * 0.2, dice.bell() * 0.3)).normalize();
      const reach = 0.14 + Math.min(0.4, organ.size * 0.018);
      const fat = hold(0.032 + organ.neck * 0.022, 0.035, 0.085);
      const points = [pos.clone().addScaledVector(way, room * 0.6)];
      const d = way.clone();
      const bend = v3(dice.bell(), 0.2, dice.bell() + 0.35).normalize();
      for (let i = 0; i < 3; i++) { points.push(points.at(-1).clone().addScaledVector(d, (reach + room * 0.7) / 3)); d.addScaledVector(bend, 0.35).normalize(); }
      const joints = this.chain(points, [fat * 1.3, fat, fat * 0.92, fat * 1.35], joint, "spout", "spout");
      rig.spouts.push({ joints, points, way: d.clone(), fat: fat * 1.35, index, from: organ.at * 0.82 });
    });
  }

  growStalks() {
    const { t, rig, face, dice } = this;
    if (t.stalks < 0.05 || t.eyes < 1) return;
    const many = Math.min(4, Math.round(t.eyes));
    const size = face.radius * 0.27 * Math.sqrt(t.eyeSize);
    for (let i = 0; i < many; i++) {
      const s = many > 1 ? (i / (many - 1)) * 2 - 1 : 0;
      const root = face.centre.clone().add(v3(s * face.radius * 0.55, face.radius * 0.75, face.radius * 0.25));
      const reach = (0.1 + 0.26 * t.stalks) * this.uneven(1.3);
      const middle = root.clone().add(v3(s * reach * 0.3, reach * 0.55, 0.02));
      const tip = middle.clone().add(v3(s * reach * 0.35, reach * 0.5, 0.05 + dice.between(0, 0.05)));
      const joints = this.chain([root, middle, tip], [0.034, 0.024, 0.026], face.joint, "stalk", "eyestalk");
      rig.stalks.push({ joints, tip, size });
    }
  }

  build() {
    this[this.t.plan]();
    this.growSpouts();
    this.growStalks();
    let low = v3(9, 9, 9);
    const high = v3(-9, -9, -9);
    for (const p of this.flesh.prims) for (const end of [p.a, p.b]) { low = low.min(end.clone().subScalar(p.ra)); high.max(end.clone().addScalar(p.ra)); }
    const span = high.clone().sub(low).addScalar(0.1);
    this.cell = hold(Math.cbrt((span.x * span.y * span.z) / 130000), 0.0155, 0.036);
    this.bounds = { low, high, span };
    this.flesh.fill(this.cell);
    const mouthWay = this.face.forward;
    const lip = this.flesh.surface(this.face.centre, mouthWay);
    this.rig.path.push([this.face.joint, lip.spot.clone(), this.face.radius * 0.35]);
    return this;
  }
}
