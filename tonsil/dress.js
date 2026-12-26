// dress.js

// ─── CLOTH ───

function garment(creature, prims, { grow, cut, hem, reach, stripes = 0, hollow = true }) {
  if (!prims.length) return null;
  const { plan, shared, dice, cloth } = creature;
  const cell = Math.max(0.016, plan.cell * 1.25);
  const thick = cell * 2.2;
  const flesh = new Flesh(26);
  flesh.prims = prims;
  flesh.fill(cell, grow, (d, x, y, z) => Math.max(hollow ? Math.max(d, -(d + thick)) : d, cut(x, y, z)));
  const shape = flesh.mesh(CLOTH_POLYGONS);
  if (!shape.index || !shape.index.count) return null;
  const mesh = creature.dressed(shape, clothMaterial(cloth.file, cloth.tone, cloth.trim, shared, stripes || (dice.odds(0.35) ? 1 : 0), { hem, reach }));
  mesh.renderOrder = 4;
  return mesh;
}

const tagged = (plan, ...tags) => plan.flesh.prims.filter((p) => tags.includes(p.tag));

function wearClothes(creature) {
  const { plan, traits, palette, dice } = creature;
  const { rig, face } = plan;
  creature.cloth = { file: dice.pick(SKINS.hand.odd)[0], tone: new THREE.Color().setHSL(dice.uniform(), 0.55, 0.42), trim: new THREE.Color().setHSL(dice.uniform(), 0.7, 0.66) };
  const arms = tagged(plan, "arm", "hand", "spout");
  const clearOf = (x, y, z) => {
    let nearest = 9;
    for (const p of arms) nearest = Math.min(nearest, Flesh.away(p, x, y, z));
    return Math.max(0.022 - nearest, face.radius * 0.98 - Math.hypot(x - face.centre.x, y - face.centre.y, z - face.centre.z));
  };
  const hips = rig.legs.length ? rig.legs.reduce((sum, leg) => sum + leg.points[0].y, 0) / rig.legs.length : 0.6;
  if (traits.trousers && rig.legs.length) {
    const waist = hips + 0.05;
    garment(creature, tagged(plan, "leg", "torso"), { grow: 0.02, hem: 0.08, reach: waist, cut: (x, y) => Math.max(y - waist, 0.085 - y) });
  }
  if (traits.boots && rig.legs.length) garment(creature, tagged(plan, "leg", "foot"), { grow: 0.017, hem: 0, reach: 0.13, stripes: -1, cut: (x, y) => y - 0.125 });
  if (traits.gloves) {
    const hands = tagged(plan, "hand");
    const tips = hands.length ? hands : plan.flesh.prims.filter((p) => p.tag === "leg" && p.tip >= 0.6);
    garment(creature, tips, { grow: 0.013, hem: -9, reach: -8, stripes: -1, hollow: false, cut: () => -1 });
  }
  const spine = rig.path.filter(([joint]) => joint !== rig.head);
  const [neckJoint, neckReal] = spine.at(-1);
  const chin = face.centre.y - face.radius * (["blob", "floater", "tentacles"].includes(traits.plan) ? 0.75 : 0.3);
  const neckAt = neckReal.clone().setY(Math.min(neckReal.y, chin));
  const neckWay = face.centre.clone().sub(neckReal).normalize();
  if (traits.robe !== "none") {
    const upright = ["biped", "flower", "blob", "tentacles", "floater"].includes(traits.plan);
    const body = tagged(plan, "torso", "neck").filter((p) => p.joint !== rig.head);
    const top = plan.flesh.surface(neckAt, v3(0, 0, -1)).far;
    const low = plan.bounds.low.y;
    const hem = traits.robe === "robe" ? 0.05 : traits.robe === "poncho" ? mixed(neckAt.y, low, 0.5) : mixed(neckAt.y, low, upright ? 0.86 : 0.55);
    const prims = body.map((p) => ({ ...p }));
    if (upright) {
      let wide = 0.1;
      for (const p of body) wide = Math.max(wide, Math.hypot(p.a.x, p.a.z) + (p.round ? Math.max(p.round[0], p.round[2]) : p.ra));
      const flare = traits.robe === "cloak" ? 1.35 : 1.18;
      prims.push({ a: neckAt.clone().add(v3(0, -0.03, 0)), b: v3(0, hem, traits.robe === "cloak" ? -0.05 : 0), ra: Math.max(0.05, top), rb: wide * flare, joint: 0 });
    }
    const open = traits.robe === "cloak";
    garment(creature, prims, { grow: 0.026, hem, reach: neckAt.y + 0.04, cut: (x, y, z) => Math.max(hem - y, y - neckAt.y - 0.07, clearOf(x, y, z), open && upright ? 0.09 + Math.max(0, neckAt.y - y) * 0.42 - Math.abs(x) - (z < neckAt.z ? 9 : 0) : open ? z - neckAt.z + 0.03 : -1) });
  }
  if (traits.scarf) {
    const prims = [];
    const loops = 14;
    const at = (i, lift) => {
      const a = (i / loops) * Math.PI * 2;
      const way = v3(Math.sin(a), 0, Math.cos(a)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(AXIS_Y, neckWay));
      const { far } = plan.flesh.surface(neckAt, way, 0.4);
      return neckAt.clone().addScaledVector(way, Math.min(far, face.radius * 1.1) + 0.012).add(v3(0, lift, 0));
    };
    for (let i = 0; i < loops; i++) prims.push({ a: at(i, 0), b: at(i + 1, 0.008), ra: 0.032, rb: 0.032, joint: neckJoint });
    const end = at(1, -0.01);
    prims.push({ a: end, b: end.clone().add(v3(0.03, -0.2, 0.05)), ra: 0.024, rb: 0.04, joint: neckJoint });
    garment(creature, prims, { grow: 0.004, hem: neckAt.y - 0.22, reach: neckAt.y - 0.02, stripes: -1, hollow: false, cut: () => -1 });
  }
  if (traits.hat !== "none") wearHat(creature, palette);
  if (traits.staff) holdStaff(creature);
}

// ─── HATS AND STAFF ───

function wearHat(creature) {
  const { plan, traits, dice, shared, cloth } = creature;
  const { face, flesh } = plan;
  const { spot } = flesh.surface(face.centre, v3(0, 1, -0.12).normalize());
  const r = face.radius * 0.74;
  const paint = (tone, picture = true) => ghostable(new THREE.MeshPhysicalMaterial({ color: tone, map: picture ? skinTexture(cloth.file) : null, flatShading: true, roughness: 0.75, sheen: 0.6, sheenColor: cloth.trim, side: THREE.DoubleSide }), shared, 0.16);
  const main = paint(cloth.tone.clone().lerp(new THREE.Color("#ffffff"), 0.6));
  const trim = paint(cloth.trim, false);
  const hat = new THREE.Group();
  const lathe = (points, material) => {
    const made = new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x * r, y * r)), 10), material);
    made.castShadow = true;
    hat.add(made);
    return made;
  };
  const band = (at, wide, fat = 0.08) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(wide * r, fat * r, 10, 36), trim); ring.rotation.x = Math.PI / 2; ring.position.y = at * r; hat.add(ring); };
  const bobble = (x, y, z, size) => { const ball = new THREE.Mesh(new THREE.SphereGeometry(size * r, 16, 12), trim); ball.position.set(x * r, y * r, z * r); ball.castShadow = true; hat.add(ball); };
  const bend = (mesh, amount) => {
    const spots = mesh.geometry.attributes.position;
    for (let i = 0; i < spots.count; i++) { const y = Math.max(0, spots.getY(i) / r); spots.setX(i, spots.getX(i) + amount * y * y * r * 0.16); spots.setZ(i, spots.getZ(i) - Math.abs(amount) * y * y * r * 0.1); }
    mesh.geometry.computeVertexNormals();
  };
  const droop = dice.between(-1, 1);
  switch (traits.hat) {
    case "pointed": bend(lathe([[1.02, -0.3], [0.98, 0], [0.72, 0.7], [0.42, 1.5], [0.16, 2.2], [0.02, 2.6]], main), droop); band(-0.26, 1.02, 0.12); bobble(droop * 1.1, 2.6, -Math.abs(droop) * 0.68, 0.2); break;
    case "brimmed": lathe([[1.75, -0.22], [1.9, -0.12], [1.3, -0.06], [0.92, 0], [0.86, 0.7], [0.66, 0.98], [0.3, 0.9], [0, 0.86]], main); band(0.1, 0.92, 0.07); break;
    case "pot": lathe([[0.86, -0.25], [0.86, 1], [0.98, 1.05], [0.98, 1.16], [0.8, 1.14], [0.78, 0.2], [0, 0.2]], main); band(0.95, 0.9, 0.06); for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.TorusGeometry(r * 0.22, r * 0.055, 8, 18), trim); ear.position.set(s * r * 0.98, r * 0.6, 0); hat.add(ear); } break;
    case "bonnet": lathe([[1.35, -0.55], [1.22, -0.1], [1.12, 0.35], [0.8, 0.8], [0.35, 1.02], [0, 1.06]], main).rotation.x = -0.32; band(-0.42, 1.32, 0.13); break;
    case "mitre": { const tall = lathe([[0.9, -0.25], [0.96, 0.4], [0.9, 1.1], [0.55, 1.8], [0.05, 2.3]], main); tall.scale.z = 0.62; band(-0.2, 0.92, 0.08); const bar = new THREE.Mesh(new THREE.BoxGeometry(r * 0.13, r * 1.5, r * 0.06), trim); bar.position.set(0, r * 0.75, r * 0.6); hat.add(bar); break; }
    case "stack": for (let i = 0; i < 4; i++) { const wide = 1 - i * 0.2; lathe([[0, i * 0.42 - 0.2], [wide, i * 0.42 - 0.2], [wide * 1.05, i * 0.42], [wide * 0.92, i * 0.42 + 0.2], [0, i * 0.42 + 0.22]], i % 2 ? trim : main); } bobble(0, 1.65, 0, 0.2); break;
    default: lathe([[0.42, -0.3], [0.36, 0.35], [0.4, 0.5]], trim); lathe([[0.3, 0.45], [1.5, 0.35], [1.62, 0.5], [1.35, 0.95], [0.8, 1.3], [0, 1.42]], main); for (let i = 0; i < 9; i++) { const a = i * 2.4; const w = 0.35 + (i % 3) * 0.38; bobble(Math.cos(a) * w, 1.36 - w * w * 0.38, Math.sin(a) * w, 0.13); }
  }
  hat.rotation.set(dice.between(-0.12, 0.05), 0, dice.bell() * 0.22);
  creature.attach(hat, face.joint, spot.clone().add(v3(0, -r * 0.1, 0)));
  creature.hat = hat;
}

function holdStaff(creature) {
  const { plan, shared, cloth } = creature;
  const arm = plan.rig.arms.find((one) => one.side > 0 && !one.dangle && !one.wing);
  const wood = ghostable(new THREE.MeshPhysicalMaterial({ color: "#6d4a2c", roughness: 0.8 }), shared, 0.2);
  const staff = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([v3(0, -0.4, 0), v3(0.015, 0, 0), v3(-0.012, 0.35, 0), v3(0.02, 0.56, 0), v3(0.1, 0.62, 0.02), v3(0.14, 0.54, 0.02)]);
  const pole = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.013, 8), wood);
  pole.castShadow = true;
  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.052, 1), new THREE.MeshStandardMaterial({ color: "#ffe9b0", emissive: cloth.trim, emissiveIntensity: 2.2 }));
  lamp.position.set(0.14, 0.46, 0.02);
  staff.add(pole, lamp);
  if (arm) { creature.attach(staff, arm.joints.at(-1), plan.rig.joints[arm.joints.at(-1)].rest.clone()); creature.upright.push(staff); }
  else { const at = v3(plan.bounds.high.x + 0.12, 0.42, 0.1); creature.group.add(staff); staff.position.copy(at); }
}

// ─── THINGS THAT SPROUT ───

function sprout(creature, geometry) {
  const { plan, traits, palette, dice } = creature;
  const grown = new Growths();
  const spots = geometry.attributes.position;
  const faces = geometry.index;
  const areas = [];
  let area = 0;
  const corner = (i) => v3(spots.getX(i), spots.getY(i), spots.getZ(i));
  for (let f = 0; f < faces.count; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => corner(faces.getX(f + k)));
    area += b.sub(a).cross(c.sub(a)).length();
    areas.push(area);
  }
  const anywhere = () => {
    const want = dice.uniform() * area;
    let low = 0;
    let high = areas.length - 1;
    while (low < high) { const middle = (low + high) >> 1; if (areas[middle] < want) low = middle + 1; else high = middle; }
    const [a, b, c] = [0, 1, 2].map((k) => corner(faces.getX(low * 3 + k)));
    const u = Math.sqrt(dice.uniform());
    const v = dice.uniform();
    return a.multiplyScalar(1 - u).addScaledVector(b, u * (1 - v)).addScaledVector(c, u * v);
  };
  const turned = (tone) => tone.clone().offsetHSL(traits.hue, 0, 0);
  const [skin, pale, loud] = [turned(palette.skin), turned(palette.belly), turned(palette.accent)];
  const long = traits.growthSize;
  const front = plan.face.centre.clone().addScaledVector(plan.face.forward, plan.face.radius * 0.8);
  const many = Math.round({ none: 0, hair: 330, quill: 110, polyp: 60, leaf: 80, frond: 30, barnacle: 80, bud: 60, sucker: 150 }[traits.growth] * traits.growthAmount);
  const taken = [];
  for (let n = 0, tries = 0; n < many && tries < many * 8; tries++) {
    const at = anywhere();
    const normal = plan.flesh.slope(at.x, at.y, at.z);
    if (at.distanceTo(front) < plan.face.radius * 1.12) continue;
    if (traits.growth === "sucker" ? normal.y > 0.1 : normal.y < -0.35 || at.y < 0.08) continue;
    const apart = { polyp: 0.045, leaf: 0.035, frond: 0.06, barnacle: 0.05, bud: 0.05, quill: 0.02 }[traits.growth];
    if (apart && taken.some((one) => one.distanceToSquared(at) < apart * apart)) continue;
    taken.push(at);
    n++;
    const root = plan.flesh.weigh(at.x, at.y, at.z);
    const way = normal.clone().add(v3(dice.bell() * 0.4, 0.15, -0.35 + dice.bell() * 0.3)).normalize();
    const side = way.clone().cross(v3(dice.bell(), dice.bell(), dice.bell() + 0.01)).normalize();
    const curved = (reach, bend, steps = 4) => { const points = [at.clone().addScaledVector(normal, -0.006)]; const d = way.clone(); for (let k = 0; k < steps; k++) { points.push(points.at(-1).clone().addScaledVector(d, reach / steps)); d.addScaledVector(bend, 1 / steps).normalize(); } return points; };
    const size = dice.between(0.6, 1.3);
    switch (traits.growth) {
      case "hair": grown.tube(curved(0.13 * long * size, v3(dice.bell() * 0.7, -0.9, -0.5)), [0.0075, 0.0065, 0.0055, 0.004, 0.0015], [skin.clone().multiplyScalar(0.45), loud], root, 3, 0.8); break;
      case "quill": grown.tube(curved(0.17 * long * size, v3(0, 0.1, -0.4), 3), [0.015, 0.012, 0.008, 0.001], [pale, skin.clone().multiplyScalar(0.3)], root, 6, 0.12); break;
      case "polyp": { const points = curved(0.1 * long * size, v3(dice.bell(), 0.5, dice.bell())); grown.tube(points, [0.012, 0.009, 0.0075, 0.007, 0.006], [skin, pale], root, 7, 0.9); const tip = points.at(-1); const up = tip.clone().sub(points.at(-2)).normalize(); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; const out = side.clone().applyAxisAngle(up, a); grown.tube([tip, tip.clone().addScaledVector(out, 0.02).addScaledVector(up, 0.016), tip.clone().addScaledVector(out, 0.034).addScaledVector(up, 0.034)], [0.005, 0.004, 0.002], [pale, loud], root, 4, 1); } break; }
      case "leaf": grown.leaf(at, way, side, 0.13 * long * size, 0.032 * size, -1.3, [skin.clone().multiplyScalar(0.6), loud], root); break;
      case "frond": { const points = curved(0.24 * long * size, v3(dice.bell(), -0.5, dice.bell() - 0.3), 6); grown.tube(points, points.map((_, k) => 0.007 * (1 - k * 0.12)), [skin, loud], root, 5, 1); for (let k = 1; k < 6; k++) for (const s of [-1, 1]) { const out = side.clone().multiplyScalar(s).addScaledVector(way, 0.5).normalize(); grown.leaf(points[k], out, way, 0.05 * long * (1.1 - k * 0.12), 0.009, 0.5, [skin, loud], root); } break; }
      case "barnacle": { const h = 0.036 * long * size; const w = 0.024 * size; grown.tube([0, 0.5, 1, 0.92, 0.35].map((t) => at.clone().addScaledVector(normal, h * t)), [w * 1.35, w, w * 0.62, w * 0.42, w * 0.2], [pale, palette.inside], root, 9, 0); break; }
      case "bud": { const points = curved(0.07 * long * size, v3(0, 0.8, 0), 3); grown.tube(points, [0.006, 0.005, 0.005, 0.005], [skin, pale], root, 5, 0.8); grown.blob(points.at(-1), way, [0.017 * size, 0.021 * size], loud, root, 0.8); break; }
      default: { const w = 0.013 * size; grown.tube([-0.2, 0.5, 0.7, 0.45, 0.1].map((t) => at.clone().addScaledVector(normal, w * t)), [w, w, w * 0.75, w * 0.5, w * 0.15], [pale, palette.inside], root, 9, 0); }
    }
  }
  if (plan.petals) {
    const { face } = plan;
    const root = rootedTo(face.joint);
    for (const [count, reach, wide, back] of [[11, 2.1, 0.42, -0.25], [9, 1.45, 0.34, 0.1]]) for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + reach;
      const out = v3(Math.cos(a), Math.sin(a), back).normalize();
      const across = v3(-Math.sin(a), Math.cos(a), 0);
      grown.leaf(face.centre.clone().addScaledVector(out, face.radius * 0.75), out, across, face.radius * reach * plan.uneven(0.6), face.radius * wide, 0.55, reach > 2 ? [loud, pale] : [pale, loud], root);
    }
  }
  if (plan.wings) for (const side of [-1, 1]) for (const [reach, sweep] of [[0.62, -0.35], [0.44, -0.95]]) {
    const way = v3(side, 0.5, sweep).normalize();
    grown.leaf(plan.wingRoot.at, way, way.clone().cross(v3(side * 0.7, 0.2, 1)).normalize(), reach, 0.12, side * 0.2, [pale, loud], rootedTo(plan.wingRoot.joint));
  }
  if (!grown.faces.length) return;
  const mesh = creature.dressed(grown.mesh(), growthMaterial(traits, creature.shared));
  mesh.renderOrder = 3;
}
