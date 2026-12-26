// creature.js
const AXIS_X = v3(1, 0, 0);
const AXIS_Y = v3(0, 1, 0);
const PLANET = 9;

class Creature {
  constructor({ traits, voice, seed }, ether) {
    this.traits = traits;
    this.voice = voice;
    this.dice = seededDice(seed * 13 + 5);
    this.palette = paletteFor(traits);
    this.plan = new Blueprint(traits, voice, seed).build();
    this.rig = this.plan.rig;
    this.grid = this.plan.cell;
    this.mood = { sweet: 0.95, odd: 0.15, horrid: -0.55 }[traits.mood];
    const { face, flesh } = this.plan;
    const cheek = (side) => flesh.surface(face.centre, face.forward.clone().add(v3(side * 0.95, -0.2, 0)).normalize()).spot;
    this.shared = { ...ether, fading: [], faceAt: { value: flesh.surface(face.centre, face.forward).spot }, faceSize: { value: face.radius }, cheekA: { value: cheek(-1) }, cheekB: { value: cheek(1) } };
    this.group = new THREE.Group();
    this.group.scale.setScalar(traits.size);
    this.bones = this.rig.joints.map(() => new THREE.Bone());
    this.group.add(...this.bones);
    this.skeleton = new THREE.Skeleton(this.bones, this.rig.joints.map(({ rest }) => new THREE.Matrix4().makeTranslation(-rest.x, -rest.y, -rest.z)));
    this.upright = [];
    this.coats = [];
    const mouthAt = this.shared.faceAt.value;
    const skin = flesh.mesh(BODY_POLYGONS, (x, y, z) => (Math.hypot(x - mouthAt.x, y - mouthAt.y, z - mouthAt.z) < face.radius * 1.1 ? 9 : 1));
    this.body = this.dressed(skin, skinMaterial(traits, this.palette, this.shared));
    if (traits.fur > 0.03) {
      const layers = 5;
      for (let i = 1; i <= layers; i++) {
        const coat = this.dressed(skin, skinMaterial(traits, this.palette, this.shared, { reach: 0.018 + traits.fur * 0.075, height: i / layers, density: mixed(46, 30, traits.fur) }));
        coat.castShadow = false;
        coat.renderOrder = 2;
        this.coats.push(coat);
      }
    }
    sprout(this, skin);
    this.eyes = placeEyes(this);
    this.mouths = [];
    if (traits.mouthStyle === "beak") this.mouth = new Beak(this);
    else if (traits.mouthStyle === "lamprey") { const { spot, normal } = flesh.surface(face.centre, face.forward); this.mouth = new SuckerMouth(this, face.joint, spot, normal, face.radius * 0.5 * traits.mouthSize); }
    else this.mouth = new FaceMouth(this);
    for (const spout of this.rig.spouts) this.mouths.push({ spout, mouth: new SuckerMouth(this, spout.joints.at(-1), spout.points.at(-1).clone().addScaledVector(spout.way, spout.fat * 0.6), spout.way, spout.fat * 1.1) });
    if (traits.mouthStyle === "cat") this.addNose();
    wearClothes(this);
    this.insides = new Insides(this);
    this.settle();
  }

  attach(thing, joint, at) {
    thing.position.copy(at).sub(this.rig.joints[joint].rest);
    this.bones[joint].add(thing);
  }

  dressed(shape, material) {
    const mesh = new THREE.SkinnedMesh(shape, material);
    mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.skins = [...(this.skins || []), mesh];
    return mesh;
  }

  addNose() {
    const { face, flesh } = this.plan;
    const { spot, normal } = flesh.surface(face.centre, face.forward.clone().add(v3(0, -0.09, 0)).normalize());
    const nose = new THREE.Mesh(new THREE.SphereGeometry(face.radius * 0.075, 16, 12).scale(1.35, 0.85, 0.7), ghostable(new THREE.MeshPhysicalMaterial({ color: this.palette.accent.clone().lerp(new THREE.Color("#5a2036"), 0.6), roughness: 0.2, clearcoat: 1 }), this.shared, 0.4));
    nose.lookAt(normal);
    this.attach(nose, face.joint, spot);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((one) => {
      if (one.geometry) one.geometry.dispose();
      if (one.material) { if (one.material.map && one.material.map.isCanvasTexture) one.material.map.dispose(); one.material.dispose(); }
    });
    this.skeleton.dispose();
  }

  // ─── STATE OF MIND ───

  settle() {
    this.scaledPlanet = PLANET / this.traits.size;
    this.act = { kind: "stand", left: 1.5 };
    this.speed = 0;
    this.turning = 0;
    this.walked = 0;
    this.blink = 2;
    this.look = v3(0, 0.6, 3);
    this.gaze = { yaw: 0, pitch: 0, roll: 0 };
    this.sung = { level: 0, open: 0, f0: 200, inflate: 0.8, strain: 0 };
    this.startle = 0;
    this.sit = 0;
    this.sniff = 0;
    this.swing = 0;
    this.phase = this.dice.between(0, 9);
    this.reach = Math.max(0.12, ...this.rig.legs.map((leg) => leg.points[0].distanceTo(leg.home)));
    for (const leg of this.rig.legs) {
      leg.foot = leg.home.clone();
      leg.step = 1;
      leg.lengths = leg.points.slice(1).map((p, i) => p.distanceTo(leg.points[i]));
    }
  }

  decide(dt, busy) {
    this.act.left -= dt;
    if (this.act.left > 0) return;
    const slow = this.traits.mood === "horrid" ? 1.3 : 1;
    const kind = busy ? "stand" : pickWeighted({ stand: 1.6, wander: 3.2, sniff: 1.6, sit: 0.8, shake: 0.35, stare: 1.2 });
    this.act = { kind, left: { stand: 1.6, wander: 4, sniff: 2.6, sit: 3.6, shake: 0.7, stare: 2.6 }[kind] * (0.7 + Math.random() * 0.8) * slow, turn: (Math.random() * 2 - 1) * 0.65, pace: 0.6 + Math.random() * 0.7 };
  }

  poke() {
    this.startle = 1;
    this.act = { kind: "stand", left: 1.2 };
  }

  // ─── MOVING ───

  update(dt, time, frame, target, still) {
    const { rig, traits, sung, act } = this;
    const { joints } = rig;
    const power = frame ? hold(frame[0] * 3.4, 0, 1) : 0;
    const quick = 1 - Math.exp(-dt * 26);
    sung.level += (power - sung.level) * quick;
    sung.open += ((frame ? frame[1] * (0.25 + 0.75 * Math.sqrt(power)) : 0) - sung.open) * (1 - Math.exp(-dt * 38));
    sung.inflate += ((frame ? frame[2] : 0.7) - sung.inflate) * (1 - Math.exp(-dt * 12));
    if (frame && frame[5] > 0) sung.f0 = frame[5];
    sung.strain += ((frame ? frame[4] : 0) - sung.strain) * quick;
    this.shared.sing.value = sung.level;
    this.decide(dt, frame || still);
    const gait = act.kind === "wander" && !still ? act.pace : 0;
    const swift = { slug: 0.18, worm: 0.32, flower: 0.12, stalker: 0.42, floater: 0.35, tentacles: 0.3 }[traits.plan] || 0.45;
    this.speed += (gait * swift - this.speed) * (1 - Math.exp(-dt * 3));
    this.turning += ((gait ? act.turn : 0) - this.turning) * (1 - Math.exp(-dt * 2));
    this.startle = Math.max(0, this.startle - dt * 1.6);
    this.sit += ((act.kind === "sit" ? 1 : 0) - this.sit) * (1 - Math.exp(-dt * 3));
    this.sniff += ((act.kind === "sniff" ? 1 : 0) - this.sniff) * (1 - Math.exp(-dt * 4));
    this.walked += this.speed * dt;
    const t = time + this.phase;
    const pace = this.speed / swift;
    const shake = act.kind === "shake" ? Math.sin(time * 46) * 0.12 : 0;
    const jump = this.startle > 0 ? Math.sin(Math.min(1, (1 - this.startle) * 2) * Math.PI) * 0.14 : 0;
    for (const joint of joints) { joint.turn.identity(); joint.swell.set(1, 1, 1); }

    // ─── SPINE ───

    const root = joints[0];
    const bounce = Math.abs(Math.sin(this.walked * 9)) * 0.022 * pace;
    const drop = this.sit * Math.min(0.5, this.reach * 0.42);
    root.offset = v3(Math.sin(t * 0.7) * 0.008, Math.sin(t * 1.7) * 0.007 + bounce + jump - drop + sung.level * 0.014 * Math.sin(time * 21), 0);
    if (this.plan.hover) root.offset.y += Math.sin(t * 1.1) * 0.07;
    root.turn.setFromEuler(new THREE.Euler(-this.sit * 0.22 + sung.level * -0.05 + this.sniff * 0.08, 0, shake + Math.sin(this.walked * 9) * 0.05 * pace + traits.lopsided * 0.06));
    rig.spine.forEach((index, i) => {
      if (!i) return;
      const s = i / rig.spine.length;
      const bend = rig.crawl === "wriggle" ? 0.24 : rig.crawl === "ripple" ? 0.07 : 0.03;
      const swim = rig.crawl ? this.walked * 14 + t * 0.8 : t * 1.2;
      joints[index].turn.setFromEuler(new THREE.Euler(rig.crawl === "ripple" ? Math.sin(swim - i * 1.1) * 0.05 * (0.3 + pace) : Math.sin(t * 1.3 + i) * 0.02, Math.sin(swim - i * 0.95) * bend * (rig.crawl ? 0.35 + pace * 0.75 : 1) * s * 1.6 + shake * 0.4, 0));
    });
    const breath = 1 + 0.022 * Math.sin(t * 1.9);
    for (const index of rig.spine) joints[index].swell.set(breath, breath, 1);
    const throat = joints[rig.spine.at(-1)];
    const puffed = 1 + hold(sung.inflate - 0.7, 0, 1.3) * 0.16 * (this.voice.organs.some((organ) => organ.type === "sac") ? 1 : 0.3) * sung.level;
    throat.swell.set(breath * puffed, breath * puffed, puffed);

    // ─── HEAD ───

    const head = joints[rig.head];
    const aim = this.sniff > 0.3 ? v3(Math.sin(t * 2.2) * 0.4, -0.2, 0.9) : act.kind === "wander" ? v3(this.turning * 1.6, 0.4, 2.6) : target;
    this.look.lerp(aim, 1 - Math.exp(-dt * 4.5));
    const way = this.look.clone().sub(head.pos);
    const wantYaw = hold(Math.atan2(way.x, way.z), -1, 1);
    const wantPitch = hold(-Math.atan2(way.y, Math.hypot(way.x, way.z)), -0.55, 0.75);
    this.gaze.yaw += (wantYaw - this.gaze.yaw) * (1 - Math.exp(-dt * 6));
    this.gaze.pitch += (wantPitch - this.gaze.pitch) * (1 - Math.exp(-dt * 6));
    this.gaze.roll += ((act.kind === "stare" ? 0.26 * Math.sign(act.turn || 1) : 0) - this.gaze.roll) * (1 - Math.exp(-dt * 5));
    const nod = Math.sin(time * 13) * 0.03 * sung.level - sung.level * 0.12 * (1 - this.sniff);
    const share = ["blob", "floater", "tentacles"].includes(traits.plan) ? 0.4 : 0.62;
    head.turn.setFromEuler(new THREE.Euler(this.gaze.pitch * share + nod + this.sniff * 0.05 * Math.sin(time * 19), this.gaze.yaw * share + shake * 2, this.gaze.roll + shake * 1.4, "YXZ"));
    const neck = joints[rig.spine.at(-1)];
    if (rig.spine.length > 1 && rig.spine.at(-1) !== rig.head) neck.turn.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.gaze.pitch * 0.3 + this.sniff * 0.35, this.gaze.yaw * 0.3, 0, "YXZ")));

    // ─── DANGLING PARTS ───

    rig.ears.forEach(({ joints: chain, side }, k) => {
      const flick = Math.max(0, Math.sin(t * 0.9 + k * 2.1) - 0.93) * 6 * Math.sin(time * 38);
      chain.forEach((index, i) => joints[index].turn.setFromEuler(new THREE.Euler(-bounce * 6 - this.startle * 0.25 + Math.sin(t * 1.4 + i) * 0.03, 0, side * (-0.1 * sung.level + flick * 0.25 + 0.05 * Math.sin(t * 1.8 + i)))));
    });
    rig.tail.forEach((index, i) => joints[index].turn.setFromEuler(new THREE.Euler(Math.sin(t * 1.5 + i * 0.6) * 0.07, Math.sin(t * (traits.mood === "sweet" ? 6.5 : 1.8) - i * 0.8) * (traits.mood === "sweet" ? 0.22 : 0.15), 0)));
    rig.stalks.forEach(({ joints: chain }, k) => chain.forEach((index, i) => joints[index].turn.setFromEuler(new THREE.Euler(Math.sin(t * 1.3 + k * 1.7 + i) * 0.13, 0, Math.sin(t * 1.1 + k * 2.3 + i) * 0.16))));
    rig.spouts.forEach(({ joints: chain }, k) => chain.forEach((index, i) => {
      joints[index].turn.setFromEuler(new THREE.Euler(Math.sin(t * 1.2 + k * 2 + i * 0.8) * 0.12, 0, Math.cos(t * 1.4 + k + i * 0.7) * 0.12));
      const gulp = 1 + sung.level * 0.24 * Math.max(0, Math.sin(time * 17 - i * 1.4 + k));
      joints[index].swell.set(gulp, gulp, gulp);
    }));
    const talking = this.voice.say ? sung.level : sung.level * 0.4;
    this.swing += dt * (2 + talking * 5);
    rig.arms.forEach(({ joints: chain, side, dangle, wing, phase = 0 }, k) => chain.forEach((index, i) => {
      if (dangle) joints[index].turn.setFromEuler(new THREE.Euler(Math.sin(t * 1.6 + phase - i * 0.9) * 0.17 - this.speed * 0.5, 0, Math.cos(t * 1.3 + phase - i * 0.9) * 0.17));
      else if (wing) joints[index].turn.setFromEuler(new THREE.Euler(0, 0, i ? 0 : side * (this.startle * 0.9 + sung.level * 0.25) * (0.6 + 0.4 * Math.sin(time * 26))));
      else {
        const walk = Math.sin(this.walked * 9 + (side > 0 ? 0 : Math.PI) + k) * 0.4 * pace;
        const gesture = talking * (0.4 + 0.5 * Math.sin(this.swing + k * 2.4));
        joints[index].turn.setFromEuler(new THREE.Euler(i ? -0.12 * gesture + Math.sin(t * 1.3 + i + k) * 0.04 : walk - gesture * 0.75, 0, i ? 0 : side * (gesture * 0.35 + this.startle * 0.9 + 0.03 * Math.sin(t * 1.7))));
      }
    }));

    this.solve();
    this.walk(dt);
    joints.forEach((joint, i) => {
      this.bones[i].position.copy(joint.pos);
      this.bones[i].quaternion.copy(joint.world);
      this.bones[i].scale.copy(joint.swell);
    });
    for (const thing of this.upright) thing.quaternion.copy(thing.parent.quaternion).invert();
    this.animateFace(dt, time, t);
    this.insides.update(frame, sung, time);
    this.fade();
  }

  solve() {
    for (const joint of this.rig.joints) {
      if (joint.parent < 0) { joint.pos.copy(joint.rest).add(joint.offset); joint.world.copy(joint.turn); continue; }
      const parent = this.rig.joints[joint.parent];
      joint.pos.copy(joint.local).applyQuaternion(parent.world).add(parent.pos);
      joint.world.copy(parent.world).multiply(joint.turn);
    }
  }

  ground(x, z) {
    return Math.sqrt(Math.max(0, this.scaledPlanet ** 2 - x * x - z * z)) - this.scaledPlanet;
  }

  walk(dt) {
    const { joints, legs } = this.rig;
    const roll = new THREE.Quaternion().setFromAxisAngle(AXIS_X, (-this.speed * dt) / PLANET);
    const twist = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, -this.turning * dt);
    const lively = this.speed > 0.03 || Math.abs(this.turning) > 0.05;
    const stride = this.reach * 0.3;
    const busy = [0, 1].map((group) => legs.some((leg) => leg.group === group && leg.step < 1));
    for (const leg of legs) {
      const hip = joints[leg.joints[0]];
      const goal = leg.home.clone();
      goal.z += (this.speed / this.traits.size) * 0.16 + (lively ? stride * 0.4 : 0);
      goal.applyAxisAngle(AXIS_Y, this.turning * 0.16);
      goal.y = this.ground(goal.x, goal.z);
      if (leg.step >= 1) {
        leg.foot.applyQuaternion(twist);
        leg.foot.y += this.scaledPlanet;
        leg.foot.applyQuaternion(roll);
        leg.foot.y -= this.scaledPlanet;
        const off = Math.hypot(leg.foot.x - goal.x, leg.foot.z - goal.z);
        if (off > (lively ? stride * 0.8 : 0.025) && (!busy[1 - leg.group] || off > stride * 2.4)) { leg.step = 0; leg.from = leg.foot.clone(); busy[leg.group] = true; }
      } else {
        leg.step = Math.min(1, leg.step + dt / (lively ? 0.2 : 0.3));
        const s = eased(leg.step);
        leg.foot.lerpVectors(leg.from, goal, s);
        leg.foot.y += Math.sin(s * Math.PI) * Math.min(0.13, this.reach * 0.22);
      }
      const jumpy = joints[0].offset.y > 0.05 ? joints[0].offset.y * 0.8 : 0;
      this.bendLeg(leg, hip, leg.foot.clone().setY(leg.foot.y + jumpy));
    }
  }

  bendLeg(leg, hip, foot) {
    const { joints } = this.rig;
    const parentTurn = joints[hip.parent].world;
    const line = leg.points.map((p) => p.clone().sub(leg.points[0]).applyQuaternion(parentTurn).add(hip.pos));
    const last = line.length - 1;
    for (let pass = 0; pass < 7; pass++) {
      line[last].copy(foot);
      for (let i = last - 1; i >= 0; i--) line[i].sub(line[i + 1]).setLength(leg.lengths[i]).add(line[i + 1]);
      line[0].copy(hip.pos);
      for (let i = 1; i <= last; i++) line[i].sub(line[i - 1]).setLength(leg.lengths[i - 1]).add(line[i - 1]);
    }
    leg.joints.forEach((index, i) => {
      const joint = joints[index];
      joint.pos.copy(line[i]);
      if (i === last) { joint.world.setFromAxisAngle(AXIS_X, Math.sin(Math.min(1, leg.step) * Math.PI) * 0.4); return; }
      const rest = leg.points[i + 1].clone().sub(leg.points[i]).normalize().applyQuaternion(parentTurn);
      joint.world.setFromUnitVectors(rest, line[i + 1].clone().sub(line[i]).normalize()).multiply(parentTurn);
    });
  }

  animateFace(dt, time, t) {
    const { sung, traits } = this;
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.4 + Math.random() * 4.5;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;
    const wide = hold(traits.eyeOpen + this.startle * 0.4 - this.sit * 0.4 - sung.level * (traits.mood === "sweet" ? 0.35 : -0.15), 0.12, 1.3);
    this.eyes.forEach((eye, i) => {
      const late = traits.mood === "horrid" ? hold(Math.sin(t * 0.8 + i * 2.7) * 6 - 5, 0, 1) : 0;
      const open = wide * (1 - Math.max(shut, late));
      for (const { hinge, way } of eye.lids) hinge.rotation.x = -way * (open * (way > 0 ? 1.05 : 1.2));
      const stray = traits.mood === "sweet" ? 0.03 : 0.2 + traits.lopsided * 0.25;
      if (!eye.bug) eye.ball.rotation.set(hold(this.gaze.pitch * 0.35, -0.3, 0.3) + Math.sin(Math.floor(t * 1.3 + i) * 7.7) * stray, hold(this.gaze.yaw * 0.4, -0.35, 0.35) + Math.sin(Math.floor(t * 1.1 + i * 0.6) * 5.1) * stray, 0);
    });
    const pant = 0.035 * (1 + Math.sin(t * 2.3)) * (traits.mood === "sweet" ? 0.5 : 1);
    const squeal = hold(Math.log2(sung.f0 / 400) * 0.3, 0, 0.7) * sung.level;
    this.mouth.update(sung.open + pant + this.startle * 0.5, sung.strain, squeal);
    this.mouths.forEach(({ mouth }, i) => mouth.update(sung.level * (0.7 + 0.45 * Math.sin(time * (9 + i * 2.3) + i)) + 0.06 + 0.06 * Math.sin(t * 1.6 + i)));
  }

  fade() {
    const g = this.shared.ghost.value;
    if (g === this.faded) return;
    this.faded = g;
    for (const { material, least, full } of this.shared.fading) { material.opacity = mixed(full, least, g); material.depthWrite = g < 0.4; }
    for (const mesh of this.skins) mesh.material.depthWrite = g < 0.4;
    for (const coat of this.coats) coat.visible = g < 0.5;
  }

  mouthSpots() {
    this.group.updateMatrixWorld();
    const { face } = this.plan;
    const spot = this.shared.faceAt.value;
    const joint = this.bones[face.joint];
    const out = [{ at: spot.clone().sub(this.rig.joints[face.joint].rest).applyMatrix4(joint.matrixWorld), way: face.forward.clone().transformDirection(joint.matrixWorld), size: face.radius * this.traits.size }];
    for (const { mouth, spout } of this.mouths) out.push({ at: mouth.group.getWorldPosition(v3(0, 0, 0)), way: v3(0, 0, 1).transformDirection(mouth.group.matrixWorld), size: spout.fat * 2 * this.traits.size });
    return out;
  }
}

function pickWeighted(weights) {
  let left = Math.random() * Object.values(weights).reduce((a, b) => a + b);
  return Object.keys(weights).find((key) => (left -= weights[key]) <= 0);
}
