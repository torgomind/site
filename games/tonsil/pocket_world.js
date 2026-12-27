// pocket_world.js
const PATCH_GRID = 6;
const PATCH_WAYS = Array.from({ length: 6 * PATCH_GRID ** 2 }, (_, i) => {
  const side = Math.floor(i / PATCH_GRID ** 2);
  const a = (((i % PATCH_GRID) + 0.5) / PATCH_GRID) * 2 - 1;
  const b = ((Math.floor(i / PATCH_GRID) % PATCH_GRID + 0.5) / PATCH_GRID) * 2 - 1;
  const top = side % 2 ? -1 : 1;
  return [v3(top, a, b), v3(a, top, b), v3(a, b, top)][side >> 1].normalize();
});

function patchAt(x, y, z) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  const axis = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
  const most = [ax, ay, az][axis];
  const cell = (v) => Math.min(PATCH_GRID - 1, Math.floor(((v / most + 1) / 2) * PATCH_GRID));
  const a = cell(axis === 0 ? y : x), b = cell(axis === 2 ? y : z);
  return (axis * 2 + ([x, y, z][axis] < 0 ? 1 : 0)) * PATCH_GRID ** 2 + b * PATCH_GRID + a;
}

const SHADOW_REACH = 0.34;

class PocketWorld extends World {
  constructor(canvas) {
    super(canvas);
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.debug.checkShaderErrors = false;
    this.effort = 0;
    this.drawn = 0;
    this.slow = 0;
    this.watched = 0;
  }

  // ─── PLANTS OVER THE HORIZON ───

  buildFlora(...recipe) {
    super.buildFlora(...recipe);
    const whole = this.planet.children.at(-1);
    this.planet.remove(whole);
    const { attributes, index } = whole.geometry;
    const spots = attributes.position.array;
    const faces = index.array;
    const patches = PATCH_WAYS.map((way) => ({ way, faces: [], wide: 1, tall: PLANET }));
    for (let i = 0; i < faces.length; i += 3) {
      const v = faces[i] * 3;
      const x = spots[v], y = spots[v + 1], z = spots[v + 2];
      const patch = patches[patchAt(x, y, z)];
      const far = Math.sqrt(x * x + y * y + z * z);
      patch.faces.push(faces[i], faces[i + 1], faces[i + 2]);
      patch.wide = Math.min(patch.wide, (patch.way.x * x + patch.way.y * y + patch.way.z * z) / far);
      patch.tall = Math.max(patch.tall, far);
    }
    this.patches = patches.filter((patch) => patch.faces.length).map(({ way, faces: own, wide, tall }) => ({ way, faces: index.array.constructor.from(own), reach: Math.acos(Math.min(1, wide)) + Math.acos(PLANET / tall) + 0.08 }));
    const shape = new THREE.BufferGeometry();
    for (const [key, attribute] of Object.entries(attributes)) shape.setAttribute(key, attribute);
    shape.setIndex(new THREE.BufferAttribute(new index.array.constructor(faces.length), 1).setUsage(THREE.DynamicDrawUsage));
    this.flora = new THREE.Mesh(shape, whole.material);
    this.flora.customDistanceMaterial = whole.customDistanceMaterial;
    this.flora.castShadow = this.flora.receiveShadow = true;
    this.flora.frustumCulled = false;
    this.flora.onBeforeShadow = () => shape.setDrawRange(0, this.shadowed);
    this.flora.onAfterShadow = () => shape.setDrawRange(0, this.shown);
    this.shadowed = this.shown = 0;
    this.sortedFrom = null;
    this.planet.add(this.flora);
  }

  hideFarPlants() {
    const turn = this.planet.quaternion.clone().invert();
    const eye = this.camera.position.clone();
    eye.y += PLANET;
    const far = eye.length() || 1;
    eye.divideScalar(far).applyQuaternion(turn);
    const edge = Math.acos(Math.min(1, PLANET / far));
    const home = v3(0, 1, 0).applyQuaternion(turn);
    const old = this.sortedFrom;
    if (old && old.eye.angleTo(eye) < 0.03 && old.home.angleTo(home) < 0.03 && Math.abs(old.edge - edge) < 0.03) return;
    this.sortedFrom = { eye, home, edge };
    const { geometry } = this.flora;
    const near = [];
    const further = [];
    for (const patch of this.patches) {
      if (eye.angleTo(patch.way) > edge + patch.reach) continue;
      (home.angleTo(patch.way) < SHADOW_REACH ? near : further).push(patch);
    }
    let at = 0;
    for (const { faces } of near) { geometry.index.array.set(faces, at); at += faces.length; }
    this.shadowed = at;
    for (const { faces } of further) { geometry.index.array.set(faces, at); at += faces.length; }
    this.shown = at;
    geometry.setDrawRange(0, at);
    geometry.index.clearUpdateRanges();
    geometry.index.addUpdateRange(0, at);
    geometry.index.needsUpdate = true;
  }

  // ─── KEEPING UP ───

  pace(dt) {
    this.watched++;
    this.slow += dt;
    if (this.watched < 50) return;
    const usual = this.slow / this.watched;
    this.watched = this.slow = 0;
    if (usual > 0.029 && this.effort < 3) this.effort++;
  }

  resize() {
    const box = this.canvas.parentElement;
    const most = this.effort > 1 ? 170 : 270;
    this.lines = hold(Math.round(box.clientHeight / (this.effort > 1 ? 2.6 : 2)), 90, most);
    super.resize();
  }

  simplify(creature) {
    const solid = this.ether.ghost.value < 0.02;
    if (this.simple?.creature === creature && this.simple.solid === solid) return;
    this.simple = { creature, solid };
    creature.group.traverse(({ material }) => { if (material && material.side === THREE.DoubleSide) material.forceSinglePass = solid; });
  }

  render(dt, creature, wave) {
    this.simplify(creature);
    this.hideFarPlants();
    creature.coats.forEach((coat, i) => { coat.visible = this.effort < 3 || i % 2 === 0; });
    this.renderer.shadowMap.needsUpdate = this.drawn++ % [2, 2, 3, 4][this.effort] === 0;
    const { group } = creature.insides;
    group.matrixWorldAutoUpdate = group.visible;
    const back = Math.max(1, 1.15 / this.camera.aspect);
    this.scene.fog.near = 4 * back;
    this.scene.fog.far = 12 * back;
    super.render(dt, creature, wave);
  }

  // ─── PORTRAIT ───

  portrait(creature, pen, left, top, wide, tall) {
    const { face, rig } = creature.plan;
    const head = creature.bones[face.joint];
    creature.group.updateMatrixWorld(true);
    const at = face.centre.clone().sub(rig.joints[face.joint].rest).applyMatrix4(head.matrixWorld);
    const way = face.forward.clone().transformDirection(head.matrixWorld);
    const lens = this.lens ||= new THREE.PerspectiveCamera(34, 1, 0.02, 200);
    lens.aspect = this.camera.aspect;
    lens.updateProjectionMatrix();
    const span = face.radius * creature.traits.size * (creature.hat ? 2.1 : 1.55);
    lens.position.copy(at).addScaledVector(way, span / Math.tan((lens.fov * Math.PI) / 360));
    lens.position.y += span * 0.2;
    if (creature.hat) at.y += span * 0.3;
    lens.lookAt(at);
    this.renderer.setRenderTarget(this.film);
    this.renderer.render(this.scene, lens);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.screen, this.flat);
    const { width, height } = this.canvas;
    const cut = Math.min(width, (height * wide) / tall);
    pen.drawImage(this.canvas, (width - cut) / 2, 0, cut, (cut * tall) / wide, left, top, wide, tall);
    this.render(0, creature, null);
  }

  // ─── FINGERS ───

  listen() {
    const { canvas, orbit } = this;
    this.pointer = { x: 0, y: 0, seen: false };
    const fingers = new Map();
    let from = null;
    let pinch = null;
    let bored = 0;
    const aim = (e) => {
      const box = canvas.getBoundingClientRect();
      this.pointer = { x: ((e.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((e.clientY - box.top) / box.height) * 2, seen: true };
      clearTimeout(bored);
    };
    const gap = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
    canvas.addEventListener("pointerdown", (e) => {
      aim(e);
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      from = fingers.size === 1 ? { x: e.clientX, y: e.clientY, yaw: orbit.wantYaw, pitch: orbit.wantPitch, moved: 0 } : null;
      pinch = fingers.size === 2 ? { gap: gap(), zoom: orbit.zoom } : null;
    });
    canvas.addEventListener("pointermove", (e) => {
      aim(e);
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch) orbit.zoom = hold((pinch.zoom * pinch.gap) / gap(), 0.3, 2.6);
      if (!from) return;
      from.moved = Math.max(from.moved, Math.hypot(e.clientX - from.x, e.clientY - from.y));
      orbit.wantYaw = from.yaw - (e.clientX - from.x) * 0.0085;
      orbit.wantPitch = hold(from.pitch + (e.clientY - from.y) * 0.005, -0.12, 1.3);
    });
    const lift = (e) => {
      if (e.type === "pointerup" && from && from.moved < 10 && this.onPoke) this.onPoke();
      fingers.delete(e.pointerId);
      from = pinch = null;
      if (e.pointerType !== "mouse") bored = setTimeout(() => { this.pointer.seen = false; }, 1400);
    };
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); orbit.zoom = hold(orbit.zoom * Math.exp(e.deltaY * 0.001), 0.3, 2.6); }, { passive: false });
  }
}
