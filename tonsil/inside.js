// inside.js
const FILL_TONES = { air: "#ffb14a", helium: "#a5f0ff", "heavy gas": "#a86be0", water: "#4aa6ff", honey: "#ffae2b", foam: "#f4fbff", slime: "#7ee05a" };
const REED_TONES = { cords: "#ff8f75", "wild cords": "#ff4b52", bird: "#ffd84a", whistle: "#8effc9", scraper: "#c9a26a", flap: "#ff7ec0" };

class SoftTube {
  constructor(points, sides, material) {
    this.points = points;
    this.sides = sides;
    this.spots = new Float32Array(points * sides * 3);
    this.normals = new Float32Array(points * sides * 3);
    this.tones = new Float32Array(points * sides * 3).fill(1);
    const faces = [];
    for (let i = 0; i < points - 1; i++) for (let s = 0; s < sides; s++) {
      const q = (s + 1) % sides;
      faces.push(i * sides + s, i * sides + q, (i + 1) * sides + q, i * sides + s, (i + 1) * sides + q, (i + 1) * sides + s);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.BufferAttribute(this.spots, 3));
    shape.setAttribute("normal", new THREE.BufferAttribute(this.normals, 3));
    shape.setAttribute("color", new THREE.BufferAttribute(this.tones, 3));
    shape.setIndex(faces);
    this.mesh = new THREE.Mesh(shape, material);
    this.mesh.frustumCulled = false;
  }

  update(line, radii, toneAt) {
    let across = v3(1, 0, 0);
    const way = v3(0, 0, 0);
    const over = v3(0, 0, 0);
    const tone = new THREE.Color();
    for (let i = 0; i < this.points; i++) {
      way.copy(line[Math.min(this.points - 1, i + 1)]).sub(line[Math.max(0, i - 1)]).normalize();
      across.addScaledVector(way, -across.dot(way));
      if (across.lengthSq() < 1e-4) across.set(way.z, 0, -way.x);
      if (across.lengthSq() < 1e-4) across.set(1, 0, 0);
      across.normalize();
      over.crossVectors(way, across);
      toneAt(i / (this.points - 1), tone);
      for (let s = 0; s < this.sides; s++) {
        const a = (s / this.sides) * Math.PI * 2;
        const c = Math.cos(a);
        const d = Math.sin(a);
        const k = (i * this.sides + s) * 3;
        const nx = across.x * c + over.x * d;
        const ny = across.y * c + over.y * d;
        const nz = across.z * c + over.z * d;
        this.normals[k] = nx; this.normals[k + 1] = ny; this.normals[k + 2] = nz;
        this.spots[k] = line[i].x + nx * radii[i]; this.spots[k + 1] = line[i].y + ny * radii[i]; this.spots[k + 2] = line[i].z + nz * radii[i];
        this.tones[k] = tone.r; this.tones[k + 1] = tone.g; this.tones[k + 2] = tone.b;
      }
    }
    for (const key of ["position", "normal", "color"]) this.mesh.geometry.attributes[key].needsUpdate = true;
  }
}

const AIRWAY_POINTS = 48;

class Insides {
  constructor(creature) {
    this.creature = creature;
    const { plan, voice, dice } = creature;
    this.group = new THREE.Group();
    this.group.visible = false;
    creature.group.add(this.group);
    this.path = plan.rig.path.map(([joint, spot, room]) => ({ joint, from: spot.clone().sub(plan.rig.joints[joint].rest), room, now: v3(0, 0, 0) }));
    this.curve = new THREE.CatmullRomCurve3(this.path.map((one) => one.now));
    const wet = (tone, alpha = 1, glow = 0.25) => new THREE.MeshPhysicalMaterial({ color: tone, roughness: 0.25, clearcoat: 1, transparent: alpha < 1, opacity: alpha, depthWrite: alpha > 0.9, emissive: tone, emissiveIntensity: glow * 1.7 });
    this.airway = new SoftTube(AIRWAY_POINTS, 16, new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false, roughness: 0.25, clearcoat: 0.6, side: THREE.DoubleSide }));
    this.airway.mesh.renderOrder = 1;
    this.group.add(this.airway.mesh);
    this.line = Array.from({ length: AIRWAY_POINTS }, () => v3(0, 0, 0));
    this.fill = new THREE.Color(voice.living === "air" ? "#ff7a55" : FILL_TONES[voice.living]);
    this.widest = Math.max(...voice.radii, 1);

    // ─── ORGANS ───

    this.organs = voice.organs.map((organ, index) => {
      const holder = new THREE.Group();
      this.group.add(holder);
      const parts = [];
      const add = (shape, tone, alpha, glow) => { const mesh = new THREE.Mesh(shape, wet(tone, alpha, glow)); mesh.renderOrder = alpha < 1 ? 2 : 0; holder.add(mesh); parts.push(mesh); return mesh; };
      if (organ.type === "box") {
        const tone = REED_TONES[organ.reed];
        if (organ.reed === "scraper") for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.9, 0.12, 0.1), tone).position.z = (i - 3) * 0.24;
        else if (organ.reed === "bird" || organ.reed === "whistle") for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.3, 12, 9), tone).position.set(Math.cos(i * 1.047) * 0.62, Math.sin(i * 1.047) * 0.62, 0);
        else if (organ.reed === "flap") add(new THREE.SphereGeometry(0.85, 18, 12).scale(1, 0.18, 1.2), tone);
        else for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.6, 18, 12).scale(0.62, 1.25, 0.55), tone).position.x = s * 0.4;
      } else if (organ.type === "sac") {
        add(new THREE.SphereGeometry(1, 28, 20), FILL_TONES[organ.fill], 0.42, 0.2);
        for (let i = 0; i < 5; i++) { const vein = new THREE.Mesh(new THREE.TorusGeometry(1.005, 0.018, 5, 40, 4), wet("#c43a50")); vein.rotation.set(dice.between(0, 3), dice.between(0, 3), 0); holder.add(vein); }
      } else if (organ.type === "tongue") add(new THREE.SphereGeometry(1, 20, 14).scale(0.75, 0.5, 1.5), "#ff7f9f");
      else if (organ.type === "liquid") { add(new THREE.SphereGeometry(1, 20, 14).scale(1, 0.62, 1.25), FILL_TONES[organ.liquid], 0.7); for (let i = 0; i < 7; i++) add(new THREE.SphereGeometry(dice.between(0.08, 0.2), 9, 7), "#ffffff", 0.7); }
      const spout = plan.rig.spouts.find((one) => one.index === index);
      let branch = null;
      if (spout) { branch = new SoftTube(5, 10, this.airway.mesh.material); this.group.add(branch.mesh); }
      return { organ, holder, parts, index, spout, branch };
    });

    // ─── VISCERA ───

    this.lungs = [-1, 1].map((side) => { const lung = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14).scale(0.5, 0.95, 0.7), wet("#e8808e", 0.75)); this.group.add(lung); return { lung, side }; });
    this.heart = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14).scale(0.8, 1, 0.75), wet("#e0263f", 1, 0.6));
    this.belly = new SoftTube(40, 9, wet("#e79a7a", 1, 0.12));
    this.belly.mesh.material.vertexColors = true;
    this.group.add(this.heart, this.belly.mesh);
    const bone = new THREE.MeshPhysicalMaterial({ color: "#f6ecd2", roughness: 0.6, emissive: "#8fa6b8", emissiveIntensity: 0.12, transparent: true, opacity: 0.5 });
    this.bones = [];
    const { joints } = plan.rig;
    joints.forEach((joint, i) => {
      if (joint.parent < 0) return;
      const long = joint.rest.distanceTo(joints[joint.parent].rest);
      if (long < 0.035) return;
      const fat = hold(long * 0.045, 0.004, 0.0095);
      const shaft = new THREE.Mesh(new THREE.CapsuleGeometry(fat, Math.max(0.01, long - fat * 3), 4, 8), bone);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(fat * 1.8, 10, 8), bone);
      this.group.add(shaft, knob);
      this.bones.push({ shaft, knob, from: joint.parent, to: i });
    });
  }

  place(at) {
    const t = hold(at, 0, 1);
    return { spot: this.curve.getPoint(t), way: this.curve.getTangent(t), room: this.path[Math.round(t * (this.path.length - 1))].room };
  }

  update(frame, sung, time) {
    const { creature } = this;
    this.group.visible = creature.shared.ghost.value > 0.02;
    if (!this.group.visible) return;
    const { joints } = creature.rig;
    for (const one of this.path) one.now.copy(one.from).applyQuaternion(joints[one.joint].world).add(joints[one.joint].pos);
    const radii = new Float32Array(AIRWAY_POINTS);
    for (let i = 0; i < AIRWAY_POINTS; i++) {
      const t = i / (AIRWAY_POINTS - 1);
      this.curve.getPoint(t, this.line[i]);
      const f = t * 23;
      const k = Math.min(22, Math.floor(f));
      const cm = frame ? mixed(frame[8 + k], frame[9 + k], f - k) : mixed(creature.voice.radii[Math.floor(t * 7)], creature.voice.radii[Math.min(7, Math.floor(t * 7) + 1)], (t * 7) % 1);
      const p = Math.min(this.path.length - 2, Math.floor(t * (this.path.length - 1)));
      const room = mixed(this.path[p].room, this.path[p + 1].room, t * (this.path.length - 1) - p);
      radii[i] = Math.max(0.006, room * 0.78 * Math.min(1.25, cm / this.widest) * (1 + sung.level * 0.1 * Math.sin(t * 34 - time * 34)));
    }
    const hot = new THREE.Color("#fff3a0");
    this.airway.update(this.line, radii, (t, tone) => tone.copy(this.fill).lerp(hot, sung.level * hold(0.5 + 0.7 * Math.sin(t * 34 - time * 34), 0, 1)).multiplyScalar(0.9 + sung.level * 1.6 * hold(Math.sin(t * 34 - time * 34), 0, 1)));
    for (const { organ, holder, parts, index, spout, branch } of this.organs) {
      const { spot, way, room } = this.place(organ.at * 0.86 + 0.04);
      const glow = frame ? hold(frame[32 + index] * 1.6, 0, 1.4) : 0;
      holder.position.copy(spot);
      holder.quaternion.setFromUnitVectors(v3(0, 0, 1), way);
      if (organ.type === "box") {
        holder.scale.setScalar(room * 0.62);
        const flutter = Math.sin(time * hold(sung.f0 * 0.6, 14, 70)) * glow;
        parts.forEach((part, i) => {
          part.material.emissiveIntensity = 0.25 + glow * 1.6;
          if (parts.length === 2) part.position.x = (i ? 1 : -1) * (0.4 + 0.16 * glow + 0.14 * flutter);
          else if (parts.length === 1) part.rotation.x = flutter * 0.7;
          else part.position.y = organ.reed === "scraper" ? 0.22 * Math.sin(time * 40 + i) * glow : part.position.y;
        });
      } else if (organ.type === "sac") {
        const size = hold(0.028 + organ.size * 0.0125, 0.03, 0.2) * (0.72 + 0.32 * (frame ? frame[2] : 0.8 + 0.1 * Math.sin(time * 1.6)));
        const side = v3(way.y, -way.x, 0).lengthSq() > 0.05 ? v3(way.y, -way.x, 0).normalize() : v3(1, 0, 0);
        holder.position.addScaledVector(side, organ.side * (size * 0.8 + room * 0.3));
        holder.scale.setScalar(size);
        parts[0].material.emissiveIntensity = 0.2 + glow;
      } else if (organ.type === "tongue") {
        holder.scale.setScalar(room * (0.3 + organ.height * 0.45));
        holder.position.y -= room * 0.25;
        holder.rotateX(Math.sin(time * organ.flapSpeed * 2) * organ.flap * 0.5 * sung.level);
      } else if (organ.type === "liquid") {
        holder.scale.setScalar(room * (0.3 + organ.size * 0.5));
        parts.forEach((part, i) => { if (!i) return; const s = (time * (0.5 + sung.level * 2.4) + i * 0.37) % 1; part.position.set(Math.sin(i * 5) * 0.6, s * 1.3 - 0.4, Math.cos(i * 7) * 0.7); });
      }
      if (branch) {
        const joinTo = spout.joints.map((joint) => joints[joint].pos);
        branch.update([spot, ...joinTo], [0.4, 0.62, 0.6, 0.6, 0.85].map((s) => spout.fat * s * 0.8), (t, tone) => tone.copy(this.fill).multiplyScalar(0.5).lerp(hot, sung.level * hold(0.5 + 0.7 * Math.sin(t * 14 - time * 34), 0, 1)));
      }
    }
    const chest = this.place(0.06);
    const air = 1 + 0.12 * Math.sin(time * 1.7) - sung.level * 0.22;
    for (const { lung, side } of this.lungs) { lung.position.copy(chest.spot).add(v3(side * chest.room * 0.72, 0, 0)); lung.scale.setScalar(chest.room * 0.6 * air); }
    const beat = Math.max(0, Math.sin(time * (6 + sung.level * 6))) ** 6 + 0.6 * Math.max(0, Math.sin(time * (6 + sung.level * 6) - 0.8)) ** 6;
    this.heart.position.copy(chest.spot).add(v3(chest.room * 0.15, chest.room * 0.05, chest.room * 0.72));
    this.heart.scale.setScalar(chest.room * 0.27 * (1 + beat * 0.25));
    const coil = [];
    for (let i = 0; i < 40; i++) { const s = i / 39; coil.push(this.path[0].now.clone().add(v3(Math.sin(s * 26) * 0.62, -0.5 + s * 0.35 + Math.sin(s * 41 + time * 0.8) * 0.05, Math.cos(s * 17) * 0.6 - 0.1).multiplyScalar(this.path[0].room))); }
    this.belly.update(coil, coil.map((_, i) => this.path[0].room * (0.12 + 0.022 * Math.sin(i * 1.3 - time * 3))), (t, tone) => tone.setRGB(1, 0.75 + t * 0.2, 0.7));
    for (const { shaft, knob, from, to } of this.bones) {
      const a = joints[from].pos;
      const b = joints[to].pos;
      shaft.position.copy(a).add(b).multiplyScalar(0.5);
      shaft.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
      knob.position.copy(b);
    }
  }
}
