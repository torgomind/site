// quick.js
Flesh.away = (prim, x, y, z) => {
  const { a } = prim;
  if (prim.round) {
    const r = prim.round;
    const rx = r[0], ry = r[1], rz = r[2];
    const px = (x - a.x) / rx, py = (y - a.y) / ry, pz = (z - a.z) / rz;
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    if (k0 < 1e-5) return -Math.min(rx, ry, rz);
    const qx = px / rx, qy = py / ry, qz = pz / rz;
    return (k0 * (k0 - 1)) / Math.sqrt(qx * qx + qy * qy + qz * qz);
  }
  const { b } = prim;
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
  const wx = x - a.x, wy = y - a.y, wz = z - a.z;
  let t = (wx * bx + wy * by + wz * bz) / (bx * bx + by * by + bz * bz + 1e-9);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = wx - bx * t, dy = wy - by * t, dz = wz - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (prim.ra + (prim.rb - prim.ra) * t);
};

Flesh.prototype.fill = function fill(cell, grow = 0, sculpt = null) {
  let lowX = 1e9, lowY = 1e9, lowZ = 1e9, highX = -1e9, highY = -1e9, highZ = -1e9;
  for (const p of this.prims) {
    const r = Math.max(p.ra, p.rb) + grow + cell * 4;
    for (const end of [p.a, p.b]) {
      lowX = Math.min(lowX, end.x - r); lowY = Math.min(lowY, end.y - r); lowZ = Math.min(lowZ, end.z - r);
      highX = Math.max(highX, end.x + r); highY = Math.max(highY, end.y + r); highZ = Math.max(highZ, end.z + r);
    }
  }
  const spanX = Math.ceil((highX - lowX) / cell) + 1;
  const spanY = Math.ceil((highY - lowY) / cell) + 1;
  const spanZ = Math.ceil((highZ - lowZ) / cell) + 1;
  const total = new Float32Array(spanX * spanY * spanZ);
  const pull = new Float32Array(total.length);
  for (const p of this.prims) {
    const { a, b, ra, rb, round } = p;
    const k = Math.max(this.blend, 1.7 / Math.max(0.012, Math.max(ra, rb)));
    const reach = Math.max(ra, rb) + 5.5 / k + Math.max(0, grow);
    const first = (from, to, low) => Math.max(0, Math.floor((Math.min(from, to) - reach - low) / cell));
    const last = (from, to, low, span) => Math.min(span - 1, Math.ceil((Math.max(from, to) + reach - low) / cell));
    const x0 = first(a.x, b.x, lowX), x1 = last(a.x, b.x, lowX, spanX);
    const y0 = first(a.y, b.y, lowY), y1 = last(a.y, b.y, lowY, spanY);
    const z0 = first(a.z, b.z, lowZ), z1 = last(a.z, b.z, lowZ, spanZ);
    const ax = a.x, ay = a.y, az = a.z;
    const bx = b.x - ax, by = b.y - ay, bz = b.z - az;
    const long = bx * bx + by * by + bz * bz + 1e-9;
    const thin = rb - ra;
    const steep = cell * (1 + Math.abs(thin) / Math.sqrt(long));
    const rx = round ? round[0] : 1, ry = round ? round[1] : 1, rz = round ? round[2] : 1;
    const least = Math.min(rx, ry, rz);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
      const row = spanX * (y + spanY * z);
      const wy = lowY + y * cell - ay, wz = lowZ + z * cell - az;
      const py = wy / ry, pz = wz / rz;
      const flat = py * py + pz * pz, flatter = (py / ry) ** 2 + (pz / rz) ** 2;
      const lean = wy * by + wz * bz;
      for (let x = x0; x <= x1; x++) {
        const wx = lowX + x * cell - ax;
        let d = 0;
        if (round) {
          const px = wx / rx;
          const k0 = Math.sqrt(px * px + flat);
          d = k0 < 1e-5 ? -least : (k0 * (k0 - 1)) / Math.sqrt((px / rx) ** 2 + flatter);
          if (d > reach) continue;
        } else {
          let t = (wx * bx + lean) / long;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = wx - bx * t, dy = wy - by * t, dz = wz - bz * t;
          d = Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + thin * t);
          if (d > reach) { x += Math.max(0, Math.floor((d - reach) / steep) - 1); continue; }
        }
        const w = Math.exp(-k * (d - grow));
        total[x + row] += w;
        pull[x + row] += w * k;
      }
    }
  }
  for (let i = 0; i < total.length; i++) total[i] = total[i] > 1e-6 ? (-Math.log(total[i]) * total[i]) / pull[i] : 0.6;
  if (sculpt) for (let z = 0, i = 0; z < spanZ; z++) for (let y = 0; y < spanY; y++) for (let x = 0; x < spanX; x++, i++) total[i] = sculpt(total[i], lowX + x * cell, lowY + y * cell, lowZ + z * cell);
  this.grid = { low: v3(lowX, lowY, lowZ), cell, spanX, spanY, spanZ, total };
  return this;
};

Growths.prototype.tube = function tube(points, radii, tones, root, wantedSides = 5, swayTo = 1) {
  const sides = Math.min(5, wantedSides);
  const many = Array.isArray(root);
  const last = points.length - 1;
  const [first, second] = tones;
  const n = { x: 0, y: 0, z: 0 };
  const spot = { x: 0, y: 0, z: 0 };
  const tone = { r: 0, g: 0, b: 0 };
  let ax = 0, ay = 0, az = 0;
  let before = -1;
  for (let i = 0; i <= last; i++) {
    const p = points[i], on = points[Math.min(last, i + 1)], back = points[Math.max(0, i - 1)];
    let wx = on.x - back.x, wy = on.y - back.y, wz = on.z - back.z;
    const l = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
    wx /= l; wy /= l; wz /= l;
    if (!i) { if (Math.abs(wy) < 0.9) { ax = wz; ay = 0; az = -wx; } else { ax = 0; ay = -wz; az = wy; } const m = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= m; ay /= m; az /= m; }
    const lean = ax * wx + ay * wy + az * wz;
    ax -= wx * lean; ay -= wy * lean; az -= wz * lean;
    const m = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    ax /= m; ay /= m; az /= m;
    const ox = wy * az - wz * ay, oy = wz * ax - wx * az, oz = wx * ay - wy * ax;
    const t = i / last;
    tone.r = first.r + (second.r - first.r) * t; tone.g = first.g + (second.g - first.g) * t; tone.b = first.b + (second.b - first.b) * t;
    const start = this.spots.length / 3;
    const r = radii[i];
    for (let s = 0; s < sides; s++) {
      const turn = (s / sides) * Math.PI * 2;
      const c = Math.cos(turn), d = Math.sin(turn);
      n.x = ax * c + ox * d; n.y = ay * c + oy * d; n.z = az * c + oz * d;
      spot.x = p.x + n.x * r; spot.y = p.y + n.y * r; spot.z = p.z + n.z * r;
      this.vertex(spot, n, tone, t * t * swayTo, many ? root[i] : root);
    }
    if (before >= 0) for (let s = 0; s < sides; s++) {
      const q = (s + 1) % sides;
      this.faces.push(before + s, before + q, start + q, before + s, start + q, start + s);
    }
    before = start;
  }
};

Growths.prototype.vertex = function vertex(p, n, tone, sway, { joints, weights }) {
  this.spots.push(p.x, p.y, p.z);
  this.normals.push(n.x, n.y, n.z);
  this.tones.push(tone.r, tone.g, tone.b);
  this.traits.push(0, sway, 0);
  this.joints.push(joints[0], joints[1], joints[2], joints[3]);
  this.weights.push(weights[0], weights[1], weights[2], weights[3]);
  return this.spots.length / 3 - 1;
};

function thinOut(spots, faces, target, careful = null) {
  const count = spots.length / 3;
  const at = Float64Array.from(spots);
  const tri = Int32Array.from(faces);
  const total = tri.length / 3;
  const gone = new Uint8Array(total);
  const dirty = new Uint8Array(total);
  const faceWay = new Float64Array(total * 3);
  const cost = new Float64Array(total * 4);
  const quadric = new Float64Array(count * 10);
  const care = new Float64Array(count).fill(1);
  if (careful) for (let v = 0; v < count; v++) care[v] = careful(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]);

  // ─── ERROR ───

  const aim = (t) => {
    const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
    const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2];
    const vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    faceWay[t * 3] = x / l;
    faceWay[t * 3 + 1] = y / l;
    faceWay[t * 3 + 2] = z / l;
  };
  for (let t = 0; t < total; t++) {
    aim(t);
    const x = faceWay[t * 3], y = faceWay[t * 3 + 1], z = faceWay[t * 3 + 2];
    const a = tri[t * 3] * 3;
    const d = -(x * at[a] + y * at[a + 1] + z * at[a + 2]);
    for (let k = 0; k < 3; k++) {
      const q = tri[t * 3 + k] * 10;
      quadric[q] += x * x; quadric[q + 1] += x * y; quadric[q + 2] += x * z; quadric[q + 3] += x * d; quadric[q + 4] += y * y;
      quadric[q + 5] += y * z; quadric[q + 6] += y * d; quadric[q + 7] += z * z; quadric[q + 8] += z * d; quadric[q + 9] += d * d;
    }
  }
  let bestX = 0, bestY = 0, bestZ = 0;
  const edgeCost = (a, b) => {
    const i = a * 10, j = b * 10;
    const m = quadric[i] + quadric[j], n = quadric[i + 1] + quadric[j + 1], o = quadric[i + 2] + quadric[j + 2], p = quadric[i + 3] + quadric[j + 3], q = quadric[i + 4] + quadric[j + 4];
    const r = quadric[i + 5] + quadric[j + 5], s = quadric[i + 6] + quadric[j + 6], t = quadric[i + 7] + quadric[j + 7], u = quadric[i + 8] + quadric[j + 8], w = quadric[i + 9] + quadric[j + 9];
    const ax = at[a * 3], ay = at[a * 3 + 1], az = at[a * 3 + 2], bx = at[b * 3], by = at[b * 3 + 1], bz = at[b * 3 + 2];
    const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
    const long = Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2);
    const errorAt = (x, y, z) => m * x * x + 2 * n * x * y + 2 * o * x * z + 2 * p * x + q * y * y + 2 * r * y * z + 2 * s * y + t * z * z + 2 * u * z + w;
    const det = m * (q * t - r * r) - n * (n * t - r * o) + o * (n * r - q * o);
    let error = 1e9;
    if (Math.abs(det) > 1e-7) {
      const x = (-p * (q * t - r * r) + n * (s * t - r * u) - o * (s * r - q * u)) / det;
      const y = (-m * (s * t - r * u) + p * (n * t - r * o) - o * (n * u - s * o)) / det;
      const z = (-m * (q * u - s * r) + n * (n * u - s * o) - p * (n * r - q * o)) / det;
      if (Math.sqrt((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2) < long * 1.2) { bestX = x; bestY = y; bestZ = z; error = errorAt(x, y, z); }
    }
    if (error === 1e9) {
      const middle = errorAt(mx, my, mz), start = errorAt(ax, ay, az), end = errorAt(bx, by, bz);
      if (middle < error) { error = middle; bestX = mx; bestY = my; bestZ = mz; }
      if (start < error) { error = start; bestX = ax; bestY = ay; bestZ = az; }
      if (end < error) { error = end; bestX = bx; bestY = by; bestZ = bz; }
    }
    return (Math.abs(error) + long * long * 1e-5) * Math.max(care[a], care[b]);
  };
  const price = (t) => {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    const one = edgeCost(a, b), two = edgeCost(b, c), three = edgeCost(c, a);
    cost[t * 4] = one;
    cost[t * 4 + 1] = two;
    cost[t * 4 + 2] = three;
    cost[t * 4 + 3] = Math.min(one, two, three);
  };
  for (let t = 0; t < total; t++) price(t);

  // ─── COLLAPSING ───

  let left = total;
  const flips = (around, keep, drop, x, y, z) => {
    for (const t of around) {
      if (gone[t]) continue;
      const one = tri[t * 3], two = tri[t * 3 + 1], three = tri[t * 3 + 2];
      const k = one === drop || one === keep ? 0 : two === drop || two === keep ? 1 : 2;
      const b = k === 0 ? two : k === 1 ? three : one, c = k === 0 ? three : k === 1 ? one : two;
      if (b === keep || b === drop || c === keep || c === drop) continue;
      let ux = at[b * 3] - x, uy = at[b * 3 + 1] - y, uz = at[b * 3 + 2] - z, vx = at[c * 3] - x, vy = at[c * 3 + 1] - y, vz = at[c * 3 + 2] - z;
      const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, lv = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
      ux /= lu; uy /= lu; uz /= lu; vx /= lv; vy /= lv; vz /= lv;
      if (Math.abs(ux * vx + uy * vy + uz * vz) > 0.997) return true;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      if ((nx * faceWay[t * 3] + ny * faceWay[t * 3 + 1] + nz * faceWay[t * 3 + 2]) / l < 0.2) return true;
    }
    return false;
  };
  const soiled = (around) => { for (const one of around) if (dirty[one]) return true; return false; };
  for (let pass = 0; pass < 90 && left > target; pass++) {
    const near = new Array(count).fill(null);
    for (let t = 0; t < total; t++) if (!gone[t]) { dirty[t] = 0; for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; if (near[v]) near[v].push(t); else near[v] = [t]; } }
    const limit = 1e-9 * (pass + 3) ** 5;
    for (let t = 0; t < total && left > target; t++) {
      if (gone[t] || dirty[t] || cost[t * 4 + 3] > limit) continue;
      for (let k = 0; k < 3; k++) {
        if (cost[t * 4 + k] > limit) continue;
        const a = tri[t * 3 + k], b = tri[t * 3 + ((k + 1) % 3)];
        if (soiled(near[a]) || soiled(near[b])) continue;
        edgeCost(a, b);
        const x = bestX, y = bestY, z = bestZ;
        if (flips(near[a], a, b, x, y, z) || flips(near[b], b, a, x, y, z)) continue;
        at[a * 3] = x; at[a * 3 + 1] = y; at[a * 3 + 2] = z;
        care[a] = Math.max(care[a], care[b]);
        for (let i = 0; i < 10; i++) quadric[a * 10 + i] += quadric[b * 10 + i];
        for (const around of [near[a], near[b]]) for (const one of around) {
          if (gone[one]) continue;
          for (let i = 0; i < 3; i++) if (tri[one * 3 + i] === b) tri[one * 3 + i] = a;
          dirty[one] = 1;
          if (tri[one * 3] === tri[one * 3 + 1] || tri[one * 3 + 1] === tri[one * 3 + 2] || tri[one * 3] === tri[one * 3 + 2]) { gone[one] = 1; left--; continue; }
          aim(one);
          price(one);
        }
        break;
      }
    }
  }
  const renamed = new Int32Array(count).fill(-1);
  const outSpots = [];
  const outFaces = [];
  for (let t = 0; t < total; t++) if (!gone[t]) for (let k = 0; k < 3; k++) {
    const v = tri[t * 3 + k];
    if (renamed[v] < 0) { renamed[v] = outSpots.length / 3; outSpots.push(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]); }
    outFaces.push(renamed[v]);
  }
  return { spots: outSpots, faces: outFaces };
}
