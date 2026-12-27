// face.js

// ─── EYES ───

const eyePictures = new Map();

function eyePicture(eye) {
  if (!eyePictures.has(eye)) {
    const made = smallPicture(`eyes/${eye}.jpg`, 96, false);
    made.colorSpace = THREE.SRGBColorSpace;
    eyePictures.set(eye, made);
  }
  return eyePictures.get(eye);
}

function eyeballShape(size) {
  const shape = new THREE.SphereGeometry(size, 16, 12);
  const spots = shape.attributes.position;
  for (let i = 0; i < spots.count; i++) {
    const x = spots.getX(i);
    const y = spots.getY(i);
    const around = Math.hypot(x, y) || 1;
    const out = Math.sin(Math.min(Math.PI / 2, Math.acos(hold(spots.getZ(i) / size, -1, 1)) * 0.93)) * 0.5;
    shape.attributes.uv.setXY(i, 0.5 + (x / around) * out, 0.5 + (y / around) * out);
  }
  return shape;
}

function makeEye(size, eye, traits, palette, shared) {
  const holder = new THREE.Group();
  const picture = eyePicture(eye);
  const bug = eye.startsWith("insect");
  const ball = new THREE.Mesh(eyeballShape(size), ghostable(new THREE.MeshPhysicalMaterial({ map: picture, emissive: "#ffffff", emissiveMap: picture, emissiveIntensity: 0.2, roughness: bug ? 0.32 : 0.1, clearcoat: bug ? 0.5 : 1, clearcoatRoughness: 0.04, envMapIntensity: 0.9 }), shared, 0.75));
  ball.castShadow = true;
  holder.add(ball);
  if (traits.mood === "sweet" && !bug) {
    const glint = new THREE.Mesh(new THREE.SphereGeometry(size * 0.12, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    glint.position.set(size * -0.32, size * 0.42, size * 0.84);
    glint.scale.z = 0.25;
    glint.lookAt(glint.position.clone().multiplyScalar(2));
    holder.add(glint);
  }
  if (bug) return { holder, ball, lids: [], size, bug };
  const lidTone = palette.skin.clone().offsetHSL(traits.hue, 0, -0.06);
  const lidSkin = ghostable(new THREE.MeshPhysicalMaterial({ color: lidTone, roughness: mixed(0.7, 0.35, traits.wet), side: THREE.DoubleSide, flatShading: true }), shared, 0.1);
  const lids = [1, -1].map((way) => {
    const lid = new THREE.Mesh(new THREE.SphereGeometry(size * 1.09, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), lidSkin);
    lid.scale.y = way;
    const hinge = new THREE.Group();
    hinge.add(lid);
    holder.add(hinge);
    return { hinge, way };
  });
  return { holder, ball, lids, size };
}

function placeEyes(creature) {
  const { plan, traits, palette, shared, dice } = creature;
  const { face, flesh, rig } = plan;
  const eyes = [];
  const nextEye = () => (traits.oddEyes && eyes.length ? dice.pick(EYES) : traits.eye);
  for (const stalk of rig.stalks) {
    const eye = makeEye(stalk.size, nextEye(), traits, palette, shared);
    creature.attach(eye.holder, stalk.joints.at(-1), stalk.tip.clone().add(v3(0, stalk.size * 0.45, stalk.size * 0.2)));
    eyes.push(eye);
  }
  const left = traits.eyes - rig.stalks.length;
  const mouthLow = traits.mouthStyle === "beak" ? 0.32 : 0.2;
  for (let i = 0; i < left; i++) {
    let yaw = 0;
    let pitch = mouthLow;
    let size = face.radius * 0.24 * traits.eyeSize;
    if (traits.mood === "sweet" || traits.eyes === 2) {
      yaw = (i % 2 ? 1 : -1) * mixed(0.42, 0.6, traits.mood === "sweet" ? 0.5 : dice.uniform());
      pitch += traits.lopsided * dice.bell() * 0.4;
      size *= 1 + traits.lopsided * dice.bell() * 0.8;
    } else if (traits.eyes === 1) size *= 1.7;
    else {
      yaw = dice.bell() * 1.35;
      pitch = 0.38 + dice.bell() * 0.65;
      size *= dice.between(0.45, 1.25);
    }
    const way = face.forward.clone().applyAxisAngle(v3(1, 0, 0), -pitch).applyAxisAngle(v3(0, 1, 0), yaw).normalize();
    const { spot, normal } = flesh.surface(face.centre, way);
    if (eyes.some((other) => other.at && other.at.distanceTo(spot) < (other.size + size) * 0.85)) continue;
    const eye = makeEye(size, nextEye(), traits, palette, shared);
    eye.at = spot;
    eye.holder.lookAt(normal.clone().lerp(face.forward, 0.45));
    if (traits.mood === "sweet") eye.holder.scale.set(1, 1.18, 0.62);
    creature.attach(eye.holder, face.joint, spot.clone().addScaledVector(normal, -size * (traits.mood === "sweet" ? 0.3 : 0.42)));
    eyes.push(eye);
  }
  return eyes;
}

// ─── DRAWN MOUTHS ───

class FaceMouth {
  constructor(creature) {
    const { plan, traits, palette, shared } = creature;
    this.creature = creature;
    this.style = traits.mouthStyle;
    this.size = traits.mouthSize * (this.style === "slit" || this.style === "maw" ? 1.35 : this.style === "cat" ? 0.72 : 1);
    this.tilt = this.style === "maw" ? Math.PI / 2 : traits.lopsided * creature.dice.bell() * 0.7;
    this.low = traits.eyes === 0 ? 0 : -0.24;
    const { face, flesh } = plan;
    this.grid = [];
    this.many = 25;
    const right = v3(0, 1, 0).cross(face.forward).normalize();
    const up = face.forward.clone().cross(right).normalize();
    for (let row = 0; row < this.many; row++) for (let col = 0; col < this.many; col++) {
      const u = (col / (this.many - 1)) * 2.2 - 1.1;
      const v = (row / (this.many - 1)) * 2.2 - 1.1;
      const way = face.forward.clone().addScaledVector(right, u).addScaledVector(up, v).normalize();
      const { spot, normal } = flesh.surface(face.centre, way);
      this.grid.push({ spot: spot.sub(creature.rig.joints[face.joint].rest), normal });
    }
    this.cols = 34;
    this.rows = 7;
    const cavity = new THREE.BufferGeometry();
    this.cavitySpots = new Float32Array((this.cols + 1) * (this.rows + 1) * 3);
    const tones = new Float32Array(this.cavitySpots.length);
    const faces = [];
    for (let r = 0; r <= this.rows; r++) for (let c = 0; c <= this.cols; c++) {
      const x = (c / this.cols) * 2 - 1;
      const t = r / this.rows;
      const deep = palette.inside.clone().multiplyScalar(0.35 + 0.75 * Math.abs(t - 0.5) * 2);
      const tongue = smoothBand(Math.hypot(x * 1.35, (t - 1.02) * 1.9), 0.95, 0.8);
      deep.lerp(palette.tongue, tongue);
      tones.set([deep.r, deep.g, deep.b], (r * (this.cols + 1) + c) * 3);
      if (r < this.rows && c < this.cols) { const a = r * (this.cols + 1) + c; faces.push(a, a + this.cols + 1, a + this.cols + 2, a, a + this.cols + 2, a + 1); }
    }
    cavity.setAttribute("position", new THREE.BufferAttribute(this.cavitySpots, 3));
    cavity.setAttribute("color", new THREE.BufferAttribute(tones, 3));
    cavity.setIndex(faces);
    this.cavity = new THREE.Mesh(cavity, ghostable(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), shared, 0.15));
    this.lipSides = 7;
    this.lipCount = this.cols * 2;
    const lip = new THREE.BufferGeometry();
    this.lipSpots = new Float32Array(this.lipCount * this.lipSides * 3);
    this.lipNormals = new Float32Array(this.lipSpots.length);
    const lipFaces = [];
    for (let i = 0; i < this.lipCount; i++) for (let s = 0; s < this.lipSides; s++) {
      const n = (i + 1) % this.lipCount;
      const q = (s + 1) % this.lipSides;
      lipFaces.push(i * this.lipSides + s, i * this.lipSides + q, n * this.lipSides + q, i * this.lipSides + s, n * this.lipSides + q, n * this.lipSides + s);
    }
    lip.setAttribute("position", new THREE.BufferAttribute(this.lipSpots, 3));
    lip.setAttribute("normal", new THREE.BufferAttribute(this.lipNormals, 3));
    lip.setIndex(lipFaces);
    const lipTone = this.style === "cat" ? new THREE.Color("#4a2030") : palette.lips;
    this.lip = new THREE.Mesh(lip, ghostable(new THREE.MeshPhysicalMaterial({ color: lipTone, roughness: 0.32, clearcoat: 0.8, side: THREE.DoubleSide }), shared, 0.35));
    this.fat = face.radius * ({ cat: 0.022, smile: 0.026, slit: 0.04, maw: 0.05, lips: 0.1 }[this.style] || 0.03);
    this.teeth = [];
    const many = Math.round(traits.teeth * (this.style === "maw" || this.style === "slit" ? 26 : 14));
    if (many) {
      const ivory = ghostable(new THREE.MeshPhysicalMaterial({ color: "#efe3c4", roughness: 0.3, clearcoat: 0.6 }), shared, 0.6);
      const flat = this.style === "lips" || (this.style === "smile" && traits.horror < 0.75);
      const shape = flat ? new THREE.CapsuleGeometry(0.36, 0.5, 3, 8).translate(0, 0.4, 0) : new THREE.ConeGeometry(0.33, 1.5, 7).translate(0, 0.62, 0);
      for (let i = 0; i < many; i++) {
        const tooth = new THREE.Mesh(shape, ivory);
        this.teeth.push({ tooth, x: ((i >> 1) + 0.5) / Math.ceil(many / 2) * 1.76 - 0.88, upper: i % 2 === 0, big: creature.dice.between(0.55, 1.15) * (flat ? 0.8 : 1) });
      }
    }
    this.group = new THREE.Group();
    this.group.add(this.cavity, this.lip, ...this.teeth.map(({ tooth }) => tooth));
    for (const mesh of [this.cavity, this.lip]) mesh.frustumCulled = false;
    creature.bones[face.joint].add(this.group);
  }

  on(u, v, lift) {
    const c = Math.cos(this.tilt);
    const s = Math.sin(this.tilt);
    const x = hold(((u * c - v * s) + 1.1) / 2.2, 0, 1) * (this.many - 1);
    const y = hold(((u * s + v * c + this.low) + 1.1) / 2.2, 0, 1) * (this.many - 1);
    const ix = Math.min(this.many - 2, Math.floor(x));
    const iy = Math.min(this.many - 2, Math.floor(y));
    const spot = v3(0, 0, 0);
    const normal = v3(0, 0, 0);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const w = (dx ? x - ix : 1 - x + ix) * (dy ? y - iy : 1 - y + iy);
      const one = this.grid[(iy + dy) * this.many + ix + dx];
      spot.addScaledVector(one.spot, w);
      normal.addScaledVector(one.normal, w);
    }
    normal.normalize();
    return { spot: spot.addScaledVector(normal, lift), normal };
  }

  edges(x, open, strain) {
    const round = Math.sqrt(Math.max(0, 1 - x * x));
    const happy = this.creature.mood;
    switch (this.style) {
      case "cat": {
        const wave = -0.13 * Math.abs(Math.sin(Math.PI * x)) + 0.03 * happy;
        return [wave, wave - open * 0.62 * round ** 0.7 * (Math.abs(x) < 0.72 ? Math.cos((x / 0.72) * (Math.PI / 2)) ** 0.6 : 0)];
      }
      case "slit": { const jag = 0.02 * Math.sin(x * 31); return [jag + open * 0.22 * round + 0.05 * x * x, jag - open * 0.4 * round + 0.05 * x * x]; }
      case "maw": return [open * 0.42 * round + 0.035 * round, -open * 0.42 * round - 0.035 * round];
      case "lips": return [open * 0.34 * round + 0.05 * round * (1 - 0.35 * Math.exp(-((x * 5) ** 2))), -open * 0.42 * round - 0.06 * round];
      default: { const curve = 0.2 * happy * (x * x - 0.35) - strain * 0.05; return [curve + open * 0.1 * round, curve - open * 0.52 * round]; }
    }
  }

  update(open, strain, squeal) {
    const face = this.creature.plan.face;
    const wide = 0.36 * this.size * (1 - squeal * 0.4);
    const gape = hold(open, 0, 1.4);
    const lift = this.creature.grid * 0.5;
    const ring = [];
    for (let c = 0; c <= this.cols; c++) {
      const x = (c / this.cols) * 2 - 1;
      const [top, bottom] = this.edges(x, gape, strain);
      for (let r = 0; r <= this.rows; r++) {
        const { spot } = this.on(x * wide, mixed(top, bottom, r / this.rows) * this.size, lift);
        this.cavitySpots.set([spot.x, spot.y, spot.z], (r * (this.cols + 1) + c) * 3);
      }
      if (c < this.cols) ring[c] = [x * wide, top * this.size];
      if (c > 0) ring[this.lipCount - c] = [x * wide, bottom * this.size];
    }
    const placed = ring.map(([u, v]) => this.on(u, v, lift));
    for (let i = 0; i < this.lipCount; i++) {
      const { spot, normal } = placed[i];
      const way = placed[(i + 1) % this.lipCount].spot.clone().sub(placed[(i + this.lipCount - 1) % this.lipCount].spot).normalize();
      const side = way.clone().cross(normal).normalize();
      const corner = Math.abs(ring[i][0]) / wide;
      const fat = this.fat * (this.style === "lips" ? 1.1 - corner * 0.75 : 1);
      for (let s = 0; s < this.lipSides; s++) {
        const a = (s / this.lipSides) * Math.PI * 2;
        const n = normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
        this.lipSpots.set([spot.x + n.x * fat, spot.y + n.y * fat, spot.z + n.z * fat], (i * this.lipSides + s) * 3);
        this.lipNormals.set([n.x, n.y, n.z], (i * this.lipSides + s) * 3);
      }
    }
    for (const { tooth, x, upper, big } of this.teeth) {
      const [top, bottom] = this.edges(x, gape, strain);
      const gap = (top - bottom) * this.size * face.radius;
      const { spot, normal } = this.on(x * wide, (upper ? top : bottom) * this.size, lift);
      const { spot: toward } = this.on(x * wide * 0.96, (upper ? top : bottom) * this.size + (upper ? -0.1 : 0.1), lift);
      const reach = Math.min(face.radius * 0.17 * big * this.size, gap * 0.62 + 0.004);
      tooth.position.copy(spot).addScaledVector(normal, this.fat * 0.3);
      tooth.quaternion.setFromUnitVectors(v3(0, 1, 0), toward.sub(spot).normalize());
      tooth.scale.set(reach * 0.62, reach, reach * 0.62);
    }
    this.cavity.geometry.attributes.position.needsUpdate = true;
    this.lip.geometry.attributes.position.needsUpdate = true;
    this.lip.geometry.attributes.normal.needsUpdate = true;
  }
}

const smoothBand = (v, from, to) => eased((v - from) / (to - from));

// ─── BUILT MOUTHS ───

class SuckerMouth {
  constructor(creature, joint, at, way, size) {
    const { palette, shared, traits, dice } = creature;
    this.group = new THREE.Group();
    this.size = size;
    const flesh = ghostable(new THREE.MeshPhysicalMaterial({ color: palette.lips.clone().offsetHSL(0, 0.05, 0.1), roughness: 0.3, clearcoat: 1, side: THREE.DoubleSide }), shared, 0.35);
    const dark = ghostable(new THREE.MeshBasicMaterial({ color: palette.inside, side: THREE.DoubleSide }), shared, 0.2);
    const rim = new THREE.TorusGeometry(1, 0.27, 10, 30);
    const spots = rim.attributes.position;
    for (let i = 0; i < spots.count; i++) { const a = Math.atan2(spots.getY(i), spots.getX(i)); const pucker = 1 + 0.07 * Math.sin(a * 13); spots.setXYZ(i, spots.getX(i) * pucker, spots.getY(i) * pucker, spots.getZ(i)); }
    rim.computeVertexNormals();
    this.rim = new THREE.Mesh(rim, flesh);
    this.rim.castShadow = true;
    this.hole = new THREE.Mesh(new THREE.CircleGeometry(1, 26).translate(0, 0, 0.02), dark);
    this.jaws = new THREE.Group();
    const rings = traits.teeth > 0.55 ? 2 : traits.teeth > 0.05 ? 1 : 0;
    const ivory = ghostable(new THREE.MeshPhysicalMaterial({ color: "#efe3c4", roughness: 0.3 }), shared, 0.6);
    for (let r = 0; r < rings; r++) {
      const many = 9 + r * 2 + dice.whole(0, 4);
      for (let i = 0; i < many; i++) {
        const a = (i / many) * Math.PI * 2 + r * 0.2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.42 - r * 0.1, 6).translate(0, 0.18, 0), ivory);
        tooth.position.set(Math.cos(a) * (0.9 - r * 0.24), Math.sin(a) * (0.9 - r * 0.24), 0.07 - r * 0.02);
        tooth.quaternion.setFromUnitVectors(v3(0, 1, 0), v3(-Math.cos(a), -Math.sin(a), 0.55).normalize());
        this.jaws.add(tooth);
      }
    }
    this.group.add(this.rim, this.hole, this.jaws);
    this.group.quaternion.setFromUnitVectors(v3(0, 0, 1), way.clone().normalize());
    creature.attach(this.group, joint, at);
  }

  update(open) {
    const gape = 0.42 + hold(open, 0, 1.3) * 0.62;
    this.group.scale.set(this.size * gape, this.size * gape, this.size * (1.15 - gape * 0.2));
  }
}

class Beak {
  constructor(creature) {
    const { plan, palette, shared, traits, dice } = creature;
    const { face, flesh } = plan;
    const { spot } = flesh.surface(face.centre, face.forward.clone().add(v3(0, -0.12, 0)).normalize());
    const long = face.radius * mixed(0.6, 1.7, traits.mood === "sweet" ? 0.1 : dice.uniform()) * traits.mouthSize;
    const tone = ghostable(new THREE.MeshPhysicalMaterial({ color: palette.accent.clone().offsetHSL(traits.hue, 0.1, 0.05), roughness: 0.35, clearcoat: 0.7, side: THREE.DoubleSide }), shared, 0.25);
    const bill = (way) => {
      const shape = new THREE.ConeGeometry(face.radius * 0.36, long, 18, 8, true).rotateX(Math.PI / 2).translate(0, 0, long * 0.42);
      const spots = shape.attributes.position;
      const hook = traits.mood === "sweet" ? 0.12 : dice.between(-0.2, 0.55);
      for (let i = 0; i < spots.count; i++) {
        const z = spots.getZ(i);
        const y = spots.getY(i);
        const s = z / long;
        spots.setY(i, (y * way > 0 ? y : y * 0.1) * 0.75 - hook * s * s * long * (way > 0 ? 1 : 0.8));
      }
      shape.computeVertexNormals();
      const mesh = new THREE.Mesh(shape, tone);
      mesh.castShadow = true;
      return mesh;
    };
    this.top = bill(1);
    this.bottom = bill(-1);
    this.throat = new THREE.Mesh(new THREE.SphereGeometry(face.radius * 0.24, 14, 10), ghostable(new THREE.MeshBasicMaterial({ color: palette.inside }), shared, 0.2));
    this.throat.scale.z = 0.5;
    this.group = new THREE.Group();
    this.group.add(this.top, this.bottom, this.throat);
    creature.attach(this.group, face.joint, spot.clone().addScaledVector(face.forward, -face.radius * 0.14));
    this.tip = long;
  }

  update(open) {
    this.top.rotation.x = -hold(open, 0, 1.3) * 0.3;
    this.bottom.rotation.x = hold(open, 0, 1.3) * 0.55;
  }
}
