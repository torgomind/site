// flesh.js
const V3 = THREE.Vector3;
const v3 = (x, y, z) => new V3(x, y, z);
const hold = (v, low, high) => Math.min(high, Math.max(low, v));
const mixed = (a, b, t) => a + (b - a) * t;
const eased = (t) => { const x = hold(t, 0, 1); return x * x * (3 - 2 * x); };

function seededDice(seed) {
  let state = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (low, high) => low + (high - low) * uniform();
  return {
    uniform, between,
    whole: (low, high) => Math.floor(between(low, high + 1)),
    odds: (chance) => uniform() < chance,
    pick: (list) => list[Math.floor(uniform() * list.length)],
    bell: () => (uniform() + uniform() + uniform() - 1.5) / 1.5,
  };
}

// ─── FIELD ───

class Flesh {
  constructor(blend = 20) {
    this.blend = blend;
    this.prims = [];
  }

  limb(a, b, ra, rb, joint, extra = {}) {
    this.prims.push({ a: a.clone(), b: b.clone(), ra, rb, joint, ...extra });
    return this;
  }

  ball(at, radii, joint, extra = {}) {
    const r = Array.isArray(radii) ? radii : [radii, radii, radii];
    this.prims.push({ a: at.clone(), b: at.clone(), ra: Math.max(...r), rb: Math.max(...r), round: r, joint, ...extra });
    return this;
  }

  static away(prim, x, y, z) {
    if (prim.round) {
      const [rx, ry, rz] = prim.round;
      const px = (x - prim.a.x) / rx;
      const py = (y - prim.a.y) / ry;
      const pz = (z - prim.a.z) / rz;
      const k0 = Math.sqrt(px * px + py * py + pz * pz);
      if (k0 < 1e-5) return -Math.min(rx, ry, rz);
      const k1 = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2);
      return (k0 * (k0 - 1)) / k1;
    }
    const { a, b } = prim;
    const bx = b.x - a.x;
    const by = b.y - a.y;
    const bz = b.z - a.z;
    const t = hold(((x - a.x) * bx + (y - a.y) * by + (z - a.z) * bz) / (bx * bx + by * by + bz * bz + 1e-9), 0, 1);
    return Math.hypot(x - a.x - bx * t, y - a.y - by * t, z - a.z - bz * t) - (prim.ra + (prim.rb - prim.ra) * t);
  }

  fill(cell, grow = 0, sculpt = null) {
    const low = v3(1e9, 1e9, 1e9);
    const high = v3(-1e9, -1e9, -1e9);
    for (const p of this.prims) {
      const r = Math.max(p.ra, p.rb) + grow + cell * 4;
      for (const end of [p.a, p.b]) { low.min(v3(end.x - r, end.y - r, end.z - r)); high.max(v3(end.x + r, end.y + r, end.z + r)); }
    }
    const spanX = Math.ceil((high.x - low.x) / cell) + 1;
    const spanY = Math.ceil((high.y - low.y) / cell) + 1;
    const spanZ = Math.ceil((high.z - low.z) / cell) + 1;
    const total = new Float32Array(spanX * spanY * spanZ);
    const pull = new Float32Array(total.length);
    for (const p of this.prims) {
      const k = Math.max(this.blend, 1.7 / Math.max(0.012, Math.max(p.ra, p.rb)));
      const reach = Math.max(p.ra, p.rb) + 5.5 / k + Math.max(0, grow);
      const from = [Math.min(p.a.x, p.b.x), Math.min(p.a.y, p.b.y), Math.min(p.a.z, p.b.z)];
      const to = [Math.max(p.a.x, p.b.x), Math.max(p.a.y, p.b.y), Math.max(p.a.z, p.b.z)];
      const lows = [low.x, low.y, low.z].map((v, i) => Math.max(0, Math.floor((from[i] - reach - v) / cell)));
      const highs = [[low.x, spanX], [low.y, spanY], [low.z, spanZ]].map(([v, n], i) => Math.min(n - 1, Math.ceil((to[i] + reach - v) / cell)));
      for (let z = lows[2]; z <= highs[2]; z++) for (let y = lows[1]; y <= highs[1]; y++) for (let x = lows[0]; x <= highs[0]; x++) {
        const d = Flesh.away(p, low.x + x * cell, low.y + y * cell, low.z + z * cell);
        if (d > reach) continue;
        const i = x + spanX * (y + spanY * z);
        const w = Math.exp(-k * (d - grow));
        total[i] += w;
        pull[i] += w * k;
      }
    }
    for (let i = 0; i < total.length; i++) total[i] = total[i] > 1e-6 ? (-Math.log(total[i]) * total[i]) / pull[i] : 0.6;
    if (sculpt) for (let z = 0, i = 0; z < spanZ; z++) for (let y = 0; y < spanY; y++) for (let x = 0; x < spanX; x++, i++) {
      total[i] = sculpt(total[i], low.x + x * cell, low.y + y * cell, low.z + z * cell);
    }
    this.grid = { low, cell, spanX, spanY, spanZ, total };
    return this;
  }

  sample(x, y, z) {
    const { low, cell, spanX, spanY, spanZ, total } = this.grid;
    const gx = hold((x - low.x) / cell, 0, spanX - 1.001);
    const gy = hold((y - low.y) / cell, 0, spanY - 1.001);
    const gz = hold((z - low.z) / cell, 0, spanZ - 1.001);
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const iz = Math.floor(gz);
    const tx = gx - ix;
    const ty = gy - iy;
    const tz = gz - iz;
    const i = ix + spanX * (iy + spanY * iz);
    const up = spanX;
    const on = spanX * spanY;
    const row = (at) => total[at] + (total[at + 1] - total[at]) * tx;
    const near = row(i) + (row(i + up) - row(i)) * ty;
    const far = row(i + on) + (row(i + on + up) - row(i + on)) * ty;
    return near + (far - near) * tz;
  }

  slope(x, y, z) {
    const e = this.grid.cell * 0.9;
    return v3(
      this.sample(x + e, y, z) - this.sample(x - e, y, z),
      this.sample(x, y + e, z) - this.sample(x, y - e, z),
      this.sample(x, y, z + e) - this.sample(x, y, z - e),
    ).normalize();
  }

  surface(from, way, furthest = 2) {
    const step = this.grid.cell * 0.7;
    let last = 0;
    for (let d = 0; d < furthest; d += step) {
      if (this.sample(from.x + way.x * d, from.y + way.y * d, from.z + way.z * d) > 0) {
        let a = last;
        let b = d;
        for (let i = 0; i < 9; i++) {
          const m = (a + b) / 2;
          if (this.sample(from.x + way.x * m, from.y + way.y * m, from.z + way.z * m) > 0) b = m; else a = m;
        }
        const spot = from.clone().addScaledVector(way, b);
        return { spot, normal: this.slope(spot.x, spot.y, spot.z), far: b };
      }
      last = d;
    }
    return { spot: from.clone().addScaledVector(way, furthest), normal: way.clone(), far: furthest };
  }

  // ─── SKIN ───

  mesh(target = 0, careful = null) {
    const { low, cell, spanX, spanY, spanZ, total } = this.grid;
    let spots = [];
    let faces = [];
    const where = new Int32Array(total.length).fill(-1);
    const jumpY = spanX;
    const jumpZ = spanX * spanY;
    const corners = [0, 1, jumpY, jumpY + 1, jumpZ, jumpZ + 1, jumpZ + jumpY, jumpZ + jumpY + 1];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let z = 0; z < spanZ - 1; z++) for (let y = 0; y < spanY - 1; y++) for (let x = 0; x < spanX - 1; x++) {
      const i = x + spanX * (y + spanY * z);
      let inside = 0;
      for (let c = 0; c < 8; c++) if (total[i + corners[c]] < 0) inside++;
      if (inside === 0 || inside === 8) continue;
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let many = 0;
      for (const [a, b] of edges) {
        const va = total[i + corners[a]];
        const vb = total[i + corners[b]];
        if (va < 0 === vb < 0) continue;
        const t = va / (va - vb);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
        many++;
      }
      where[i] = spots.length / 3;
      spots.push(low.x + (x + sx / many) * cell, low.y + (y + sy / many) * cell, low.z + (z + sz / many) * cell);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) faces.push(a, c, b, a, d, c); else faces.push(a, b, c, a, c, d); };
    for (let z = 1; z < spanZ - 1; z++) for (let y = 1; y < spanY - 1; y++) for (let x = 1; x < spanX - 1; x++) {
      const i = x + spanX * (y + spanY * z);
      const here = total[i] < 0;
      if (here !== total[i + 1] < 0) quad(where[i - jumpY - jumpZ], where[i - jumpZ], where[i], where[i - jumpY], !here);
      if (here !== total[i + jumpY] < 0) quad(where[i - 1 - jumpZ], where[i - 1], where[i], where[i - jumpZ], !here);
      if (here !== total[i + jumpZ] < 0) quad(where[i - 1 - jumpY], where[i - jumpY], where[i], where[i - 1], !here);
    }
    if (target) ({ spots, faces } = thinOut(spots, faces, target, careful));
    const count = spots.length / 3;
    const normals = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) {
      const n = this.slope(spots[v * 3], spots[v * 3 + 1], spots[v * 3 + 2]);
      normals.set([n.x, n.y, n.z], v * 3);
    }
    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    const trait = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) {
      const { joints, weights, tip, sway } = this.weigh(spots[v * 3], spots[v * 3 + 1], spots[v * 3 + 2]);
      skinIndex.set(joints, v * 4);
      skinWeight.set(weights, v * 4);
      trait.set([tip, sway, 0], v * 3);
    }
    const made = new THREE.BufferGeometry();
    made.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
    made.setAttribute("rest", new THREE.Float32BufferAttribute(spots, 3));
    made.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    made.setAttribute("restNormal", new THREE.BufferAttribute(normals, 3));
    made.setAttribute("trait", new THREE.BufferAttribute(trait, 3));
    made.setAttribute("skinIndex", new THREE.BufferAttribute(skinIndex, 4));
    made.setAttribute("skinWeight", new THREE.BufferAttribute(skinWeight, 4));
    made.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(faces, 1) : new THREE.Uint16BufferAttribute(faces, 1));
    return made;
  }

  weigh(x, y, z) {
    const pull = new Map();
    let tip = 0;
    let sway = 0;
    let sum = 0;
    let nearest = 1e9;
    for (const p of this.prims) nearest = Math.min(nearest, (p.near = Flesh.away(p, x, y, z)));
    for (const p of this.prims) {
      const w = Math.exp(-(p.near - nearest) * 34);
      if (w < 0.004) continue;
      pull.set(p.joint, (pull.get(p.joint) || 0) + w);
      tip += w * (p.tip || 0);
      sway += w * (p.sway || 0);
      sum += w;
    }
    const best = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const whole = best.reduce((s, [, w]) => s + w, 0) || 1;
    const joints = [0, 0, 0, 0];
    const weights = [0, 0, 0, 0];
    best.forEach(([joint, w], i) => { joints[i] = joint; weights[i] = w / whole; });
    return { joints, weights, tip: tip / (sum || 1), sway: sway / (sum || 1) };
  }
}

// ─── MERGED GROWTHS ───

class Growths {
  constructor() {
    this.spots = [];
    this.normals = [];
    this.tones = [];
    this.traits = [];
    this.joints = [];
    this.weights = [];
    this.faces = [];
  }

  vertex(p, n, tone, sway, root) {
    this.spots.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.tones.push(tone.r, tone.g, tone.b);
    this.traits.push(0, sway, 0);
    this.joints.push(...root.joints);
    this.weights.push(...root.weights);
    return this.spots.length / 3 - 1;
  }

  tube(points, radii, tones, root, wantedSides = 5, swayTo = 1) {
    const sides = Math.min(5, wantedSides);
    let across = null;
    let before = -1;
    points.forEach((p, i) => {
      const way = points[Math.min(points.length - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize();
      if (!across) across = (Math.abs(way.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)).cross(way).normalize();
      across.addScaledVector(way, -across.dot(way)).normalize();
      const over = way.clone().cross(across);
      const t = i / (points.length - 1);
      const tone = tones[0].clone().lerp(tones[1], t);
      const start = this.spots.length / 3;
      const where = Array.isArray(root) ? root[i] : root;
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const n = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
        this.vertex(p.clone().addScaledVector(n, radii[i]), n, tone, t * t * swayTo, where);
      }
      if (before >= 0) for (let s = 0; s < sides; s++) {
        const q = (s + 1) % sides;
        this.faces.push(before + s, before + q, start + q, before + s, start + q, start + s);
      }
      before = start;
    });
  }

  blob(at, way, radii, tone, root, sway = 1, rings = 3, sides = 6) {
    const across = (Math.abs(way.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)).cross(way).normalize();
    const over = way.clone().cross(across);
    const start = this.spots.length / 3;
    for (let r = 0; r <= rings; r++) for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const b = (r / rings) * Math.PI;
      const flat = Math.sin(b);
      const n = across.clone().multiplyScalar(Math.cos(a) * flat).addScaledVector(over, Math.sin(a) * flat).addScaledVector(way, Math.cos(b));
      const p = at.clone().addScaledVector(across, Math.cos(a) * flat * radii[0]).addScaledVector(over, Math.sin(a) * flat * radii[0]).addScaledVector(way, Math.cos(b) * radii[1]);
      this.vertex(p, n, tone, sway, root);
    }
    for (let r = 0; r < rings; r++) for (let s = 0; s < sides; s++) {
      const q = (s + 1) % sides;
      const a = start + r * sides;
      this.faces.push(a + s, a + sides + s, a + sides + q, a + s, a + sides + q, a + q);
    }
  }

  leaf(at, way, side, long, wide, curl, tones, root) {
    const steps = 4;
    const over = way.clone().cross(side).normalize();
    let p = at.clone();
    const d = way.clone();
    let before = -1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const half = wide * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.8;
      const tone = tones[0].clone().lerp(tones[1], t);
      const start = this.spots.length / 3;
      for (const k of [-1, 0, 1]) this.vertex(p.clone().addScaledVector(side, half * k).addScaledVector(over, k ? half * 0.25 : 0), over, tone, t, root);
      if (before >= 0) for (const k of [0, 1]) this.faces.push(before + k, before + k + 1, start + k + 1, before + k, start + k + 1, start + k);
      before = start;
      d.applyAxisAngle(side, curl / steps);
      p = p.clone().addScaledVector(d, long / steps);
    }
  }

  mesh() {
    const made = new THREE.BufferGeometry();
    made.setAttribute("position", new THREE.Float32BufferAttribute(this.spots, 3));
    made.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    made.setAttribute("color", new THREE.Float32BufferAttribute(this.tones, 3));
    made.setAttribute("trait", new THREE.Float32BufferAttribute(this.traits, 3));
    made.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.joints, 4));
    made.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.weights, 4));
    made.setIndex(this.faces);
    return made;
  }
}

const rootedTo = (joint) => ({ joints: [joint, 0, 0, 0], weights: [1, 0, 0, 0] });
