// polygons.js
const BODY_POLYGONS = 1500;
const CLOTH_POLYGONS = 520;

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

  const wayOf = (a, b, c) => {
    const ux = at[b * 3] - at[a * 3], uy = at[b * 3 + 1] - at[a * 3 + 1], uz = at[b * 3 + 2] - at[a * 3 + 2];
    const vx = at[c * 3] - at[a * 3], vy = at[c * 3 + 1] - at[a * 3 + 1], vz = at[c * 3 + 2] - at[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  for (let t = 0; t < total; t++) {
    const [x, y, z] = wayOf(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
    const a = tri[t * 3] * 3;
    const d = -(x * at[a] + y * at[a + 1] + z * at[a + 2]);
    faceWay.set([x, y, z], t * 3);
    const plane = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (let k = 0; k < 3; k++) { const q = tri[t * 3 + k] * 10; for (let i = 0; i < 10; i++) quadric[q + i] += plane[i]; }
  }
  const best = [0, 0, 0];
  const sum = new Float64Array(10);
  const errorAt = (x, y, z) => sum[0] * x * x + 2 * sum[1] * x * y + 2 * sum[2] * x * z + 2 * sum[3] * x + sum[4] * y * y + 2 * sum[5] * y * z + 2 * sum[6] * y + sum[7] * z * z + 2 * sum[8] * z + sum[9];
  const edgeCost = (a, b) => {
    for (let i = 0; i < 10; i++) sum[i] = quadric[a * 10 + i] + quadric[b * 10 + i];
    const [m, n, o, p, q, r, s, t, u] = sum;
    const det = m * (q * t - r * r) - n * (n * t - r * o) + o * (n * r - q * o);
    let error = 1e9;
    const mx = (at[a * 3] + at[b * 3]) / 2, my = (at[a * 3 + 1] + at[b * 3 + 1]) / 2, mz = (at[a * 3 + 2] + at[b * 3 + 2]) / 2;
    const long = Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2]);
    if (Math.abs(det) > 1e-7) {
      const x = (-p * (q * t - r * r) + n * (s * t - r * u) - o * (s * r - q * u)) / det;
      const y = (-m * (s * t - r * u) + p * (n * t - r * o) - o * (n * u - s * o)) / det;
      const z = (-m * (q * u - s * r) + n * (n * u - s * o) - p * (n * r - q * o)) / det;
      if (Math.hypot(x - mx, y - my, z - mz) < long * 1.2) { best[0] = x; best[1] = y; best[2] = z; error = errorAt(x, y, z); }
    }
    if (error === 1e9) for (const [x, y, z] of [[mx, my, mz], [at[a * 3], at[a * 3 + 1], at[a * 3 + 2]], [at[b * 3], at[b * 3 + 1], at[b * 3 + 2]]]) {
      const e = errorAt(x, y, z);
      if (e < error) { error = e; best[0] = x; best[1] = y; best[2] = z; }
    }
    return (Math.abs(error) + long * long * 1e-5) * Math.max(care[a], care[b]);
  };
  const price = (t) => {
    const [a, b, c] = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]];
    cost[t * 4] = edgeCost(a, b);
    cost[t * 4 + 1] = edgeCost(b, c);
    cost[t * 4 + 2] = edgeCost(c, a);
    cost[t * 4 + 3] = Math.min(cost[t * 4], cost[t * 4 + 1], cost[t * 4 + 2]);
  };
  for (let t = 0; t < total; t++) price(t);

  // ─── COLLAPSING ───

  let left = total;
  const flips = (around, keep, drop, x, y, z) => {
    for (const t of around) {
      if (gone[t]) continue;
      const k = tri[t * 3] === drop || tri[t * 3] === keep ? 0 : tri[t * 3 + 1] === drop || tri[t * 3 + 1] === keep ? 1 : 2;
      const b = tri[t * 3 + ((k + 1) % 3)], c = tri[t * 3 + ((k + 2) % 3)];
      if (b === keep || b === drop || c === keep || c === drop) continue;
      let ux = at[b * 3] - x, uy = at[b * 3 + 1] - y, uz = at[b * 3 + 2] - z, vx = at[c * 3] - x, vy = at[c * 3 + 1] - y, vz = at[c * 3 + 2] - z;
      const lu = Math.hypot(ux, uy, uz) || 1, lv = Math.hypot(vx, vy, vz) || 1;
      ux /= lu; uy /= lu; uz /= lu; vx /= lv; vy /= lv; vz /= lv;
      if (Math.abs(ux * vx + uy * vy + uz * vz) > 0.997) return true;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      if ((nx * faceWay[t * 3] + ny * faceWay[t * 3 + 1] + nz * faceWay[t * 3 + 2]) / l < 0.2) return true;
    }
    return false;
  };
  for (let pass = 0; pass < 90 && left > target; pass++) {
    const near = Array.from({ length: count }, () => null);
    for (let t = 0; t < total; t++) if (!gone[t]) { dirty[t] = 0; for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; (near[v] ||= []).push(t); } }
    const limit = 1e-9 * (pass + 3) ** 5;
    for (let t = 0; t < total && left > target; t++) {
      if (gone[t] || dirty[t] || cost[t * 4 + 3] > limit) continue;
      for (let k = 0; k < 3; k++) {
        if (cost[t * 4 + k] > limit) continue;
        const a = tri[t * 3 + k], b = tri[t * 3 + ((k + 1) % 3)];
        if (near[a].some((one) => dirty[one]) || near[b].some((one) => dirty[one])) continue;
        edgeCost(a, b);
        const [x, y, z] = best;
        if (flips(near[a], a, b, x, y, z) || flips(near[b], b, a, x, y, z)) continue;
        at[a * 3] = x; at[a * 3 + 1] = y; at[a * 3 + 2] = z;
        care[a] = Math.max(care[a], care[b]);
        for (let i = 0; i < 10; i++) quadric[a * 10 + i] += quadric[b * 10 + i];
        for (const one of [...near[a], ...near[b]]) {
          if (gone[one]) continue;
          for (let i = 0; i < 3; i++) if (tri[one * 3 + i] === b) tri[one * 3 + i] = a;
          dirty[one] = 1;
          if (tri[one * 3] === tri[one * 3 + 1] || tri[one * 3 + 1] === tri[one * 3 + 2] || tri[one * 3] === tri[one * 3 + 2]) { gone[one] = 1; left--; continue; }
          faceWay.set(wayOf(tri[one * 3], tri[one * 3 + 1], tri[one * 3 + 2]), one * 3);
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
