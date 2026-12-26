// world.js
const SKIES = {
  sweet: [["#ff7f7a", "#ffc98a", "#3fb8b8"], ["#7c5cf0", "#ff9cc4", "#ffd879"], ["#25b3a4", "#ffd98a", "#ff6f91"], ["#3a8fe0", "#ffc2a8", "#f0568c"]],
  odd: [["#0f3f55", "#e89a5b", "#5b2a6e"], ["#2b1c5a", "#4fc7a8", "#d95c8a"], ["#123c3a", "#c9d066", "#7a3b86"]],
  horrid: [["#12060f", "#7a2430", "#2b3a1c"], ["#070d14", "#4f5a22", "#5a1430"], ["#160a08", "#a04a1c", "#231038"]],
};

class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog("#000000", 4, 12);
    this.lines = 270;
    this.buildScreen();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.02, 200);
    this.ether = { ghost: { value: 0 }, time: { value: 0 }, sing: { value: 0 }, breeze: { value: v3(0, 0, 0) } };
    this.creatureAt = { value: v3(0, PLANET, 0) };
    this.eyeAt = { value: v3(0, PLANET, 4) };
    this.orbit = { yaw: 0.45, pitch: 0.13, far: 4, wantYaw: 0.45, wantPitch: 0.13, zoom: 1, at: v3(0, 0.5, 0), wantAt: v3(0, 0.5, 0), wantFar: 4 };
    this.buildSky();
    this.buildLights();
    this.planet = new THREE.Group();
    this.planet.position.y = -PLANET;
    this.scene.add(this.planet);
    this.buildVoice();
    this.listen();
  }

  // ─── OLD TELEVISION ───

  buildScreen() {
    this.film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.screen = new THREE.Scene();
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.tube = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { film: { value: this.film.texture }, exposure: { value: 1.15 } },
      vertexShader: "varying vec2 spot; void main() { spot = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `uniform sampler2D film; uniform float exposure; varying vec2 spot;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a); }
void main() { vec3 c = max(texture2D(film, spot).rgb, 0.0) * exposure; vec2 away = spot - 0.5; c *= 1.0 - dot(away, away) * 0.95;
c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); c = pow(c, vec3(1.0 / 2.2));
float levels = 23.0; gl_FragColor = vec4(floor(c * levels + bayer4(gl_FragCoord.xy) * 0.94 + 0.03) / levels, 1.0); }`,
    });
    this.screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.tube));
  }

  // ─── SKY AND LIGHT ───

  buildSky() {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(90, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { ghost: this.ether.ghost, high: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, stars: { value: 0 }, dusk: { value: 0.3 }, haze: { value: this.scene.fog.color }, time: this.ether.time },
      vertexShader: "varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 high, mid, low; uniform float stars, time, ghost, dusk; uniform vec3 haze; varying vec3 way; ${NOISE_GLSL}
void main() { vec3 w = normalize(way); float swirl = yCloud(w * 2.2 + vec3(yCloud(w * 1.4 + time * 0.006) * 2.4)); float h = w.y + (swirl - 0.5) * 0.7;
vec3 c = mix(mid, high, smoothstep(0.0, 0.75, h)); c = mix(c, low, smoothstep(0.08, -0.5, h)); c = mix(c, mix(high, low, swirl), smoothstep(0.5, 0.72, swirl) * 0.45);
vec2 s = yCell(w * 34.0); c += vec3(1.0, 0.95, 0.85) * smoothstep(0.09, 0.0, s.x) * step(0.72, s.y) * stars * 2.0; c = mix(c * dusk * 0.6, haze * 1.5, pow(smoothstep(0.42, -0.08, w.y), 1.5)); gl_FragColor = vec4(c * (1.0 - ghost * 0.7), 1.0); 
#include <colorspace_fragment>
}`,
    }));
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight("#ffffff", "#806070", 0.3);
    this.moon = new THREE.DirectionalLight("#ffffff", 0.5);
    this.moon.position.set(-3, 3.2, -3.4);
    this.lamp = new THREE.PointLight("#ffb060", 8, 11, 1.7);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(512, 512);
    this.lamp.shadow.camera.near = 0.06;
    this.lamp.shadow.camera.far = 11;
    this.lamp.shadow.bias = -0.004;
    this.lamp.shadow.normalBias = 0.03;
    this.glow = new THREE.PointLight("#fff3a0", 0, 4);
    this.scene.add(this.hemi, this.moon, this.lamp, this.glow);
  }

  driftLamp(dt, creature) {
    const time = this.ether.time.value;
    const { tall, wide } = this.shape;
    const height = 0.24 + 1.22 * (0.5 + 0.5 * Math.sin(time * 0.13 + this.lampPhase));
    const around = creature.group.rotation.y + 0.8 + Math.sin(time * 0.081 + this.lampPhase * 2) * 0.65;
    const out = Math.max(wide * 0.5 + 0.5, tall * 0.7) * Math.cos(height);
    const up = (tall * 0.5 + 0.65) * Math.sin(height);
    const want = v3(Math.sin(around) * out, tall * 0.5 + up, Math.cos(around) * out);
    if (this.lampFresh) { this.lamp.position.copy(want); this.lampFresh = false; } else this.lamp.position.lerp(want, 1 - Math.exp(-dt * 2.4));
    this.lamp.intensity = this.lampPower * Math.hypot(out, up) ** 1.7 * (1 - this.ether.ghost.value * 0.8);
  }

  dressPlanet(traits, seed) {
    const dice = seededDice(seed * 7 + 1);
    const { mood } = traits;
    const [high, mid, low] = dice.pick(SKIES[mood]).map((c) => new THREE.Color(c));
    const sky = this.sky.material.uniforms;
    sky.high.value.copy(high);
    sky.mid.value.copy(mid);
    sky.low.value.copy(low);
    sky.stars.value = 1;
    sky.dusk.value = { sweet: 0.3, odd: 0.26, horrid: 0.3 }[mood];
    const dusk = low.clone().lerp(high, 0.6).multiplyScalar({ sweet: 0.2, odd: 0.2, horrid: 0.24 }[mood]);
    dusk.offsetHSL(0, mood === "sweet" ? 0.22 : 0.08, 0);
    const glow = dusk.r * 0.3 + dusk.g * 0.55 + dusk.b * 0.15;
    const wanted = { sweet: 0.06, odd: 0.045, horrid: 0.04 }[mood];
    dusk.multiplyScalar(Math.min(6, wanted / Math.max(0.004, glow)));
    this.scene.fog.color.copy(dusk);
    this.hemi.color.copy(high).lerp(new THREE.Color("#8090ff"), 0.35);
    this.hemi.groundColor.copy(low).multiplyScalar(0.5);
    this.daylight = { hemi: { sweet: 0.34, odd: 0.26, horrid: 0.24 }[mood], moon: { sweet: 0.9, odd: 0.9, horrid: 1.1 }[mood] };
    this.moon.color.copy(high).lerp(new THREE.Color("#7fa0ff"), 0.4).offsetHSL(0, 0.15, 0.08);
    const flame = dice.pick({ sweet: ["#ffb45c", "#ff9a7a", "#ffd27a", "#8fe8ff"], odd: ["#b6ff5a", "#5affc8", "#ffb03a", "#c78bff"], horrid: ["#ff7a2e", "#d8ff3a", "#ff4a3a", "#ffc04a"] }[mood]);
    this.lamp.color.set(flame).lerp(new THREE.Color("#ffffff"), 0.22);
    this.lampPower = { sweet: 3.9, odd: 5, horrid: 5.8 }[mood];
    this.lampFresh = true;
    this.lampPhase = seededDice(seed * 5 + 17).between(0, 6.28);
    this.makeReflections(high, mid, low);
    for (const child of [...this.planet.children]) { this.planet.remove(child); child.geometry.dispose(); child.material.dispose(); }
    if (this.moons) { this.scene.remove(this.moons); this.moons.traverse((one) => { if (one.geometry) { one.geometry.dispose(); one.material.dispose(); } }); }
    const cream = mood === "horrid" ? low.clone().lerp(new THREE.Color("#6b4a3c"), 0.5) : mid.clone().lerp(new THREE.Color("#fff3e6"), mood === "sweet" ? 0.4 : 0.3);
    this.buildGround(dice, mood, cream, high, low);
    this.buildFlora(dice, mood, high, mid, low);
    this.buildMoons(dice, mood, cream);
  }

  makeReflections(high, mid, low) {
    this.baker ||= new THREE.PMREMGenerator(this.renderer);
    const room = new THREE.Scene();
    const glowing = (tone, power, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: tone.clone().multiplyScalar(power), side });
    room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 20, 12), glowing(mid.clone().lerp(low, 0.35), 0.55, THREE.BackSide)));
    for (const [x, y, z, w, h, tone, power] of [[6, 9, 6, 6, 5, new THREE.Color("#fff6e6"), 9], [-9, 4, -5, 3, 8, high, 5], [2, -8, 4, 12, 8, low, 1.4], [-7, 6, 7, 2, 4, new THREE.Color("#ffffff"), 5]]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowing(tone, power, THREE.DoubleSide));
      pane.position.set(x, y, z);
      pane.lookAt(0, 0, 0);
      room.add(pane);
    }
    const old = this.reflections;
    this.reflections = this.baker.fromScene(room, 0.03);
    this.scene.environment = this.reflections.texture;
    this.scene.environmentIntensity = 0.14;
    if (old) old.dispose();
    room.traverse((one) => { if (one.geometry) { one.geometry.dispose(); one.material.dispose(); } });
  }

  // ─── PLANETOID ───

  buildGround(dice, mood, cream, high, low) {
    const file = chooseSkin(dice, mood === "sweet" ? "sweet" : "odd");
    const made = new THREE.MeshPhysicalMaterial({ roughness: 0.7, clearcoat: mood === "sweet" ? 0.2 : 0.5, clearcoatRoughness: 0.4, flatShading: true });
    made.onBeforeCompile = (shader) => {
      wobble(shader);
      Object.assign(shader.uniforms, { cream: { value: cream }, swirlA: { value: high }, swirlB: { value: low }, crust: { value: skinTexture(file) }, crustBump: { value: skinTexture(file, true) }, shift: { value: dice.between(0, 50) }, crustMix: { value: mood === "sweet" ? 0.22 : 0.5 } });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot; varying vec3 vAxisX, vAxisY, vAxisZ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position; vAxisX = normalMatrix * vec3(1.0, 0.0, 0.0); vAxisY = normalMatrix * vec3(0.0, 1.0, 0.0); vAxisZ = normalMatrix * vec3(0.0, 0.0, 1.0);");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vSpot, vAxisX, vAxisY, vAxisZ; uniform vec3 cream, swirlA, swirlB; uniform sampler2D crust, crustBump; uniform float shift, crustMix; ${NOISE_GLSL}
float fold(vec3 p) { return yCloud(p * 0.9 + shift + vec3(yCloud(p * 0.7 + shift), yCloud(p * 0.7 + shift + 9.0), 0.0) * 3.2); }`)
        .replace("#include <color_fragment>", `vec3 gw = pow(abs(normalize(vSpot)), vec3(4.0)); gw /= gw.x + gw.y + gw.z; float swirl = fold(vSpot);
vec3 rough = texture2D(crust, vSpot.zy * 0.7).rgb * gw.x + texture2D(crust, vSpot.xz * 0.7).rgb * gw.y + texture2D(crust, vSpot.xy * 0.7).rgb * gw.z;
vec3 earth = mix(cream, swirlA, smoothstep(0.52, 0.56, swirl) * 0.65); earth = mix(earth, swirlB, smoothstep(0.42, 0.38, swirl) * 0.5);
earth = mix(earth, rough * (0.6 + earth), crustMix * smoothstep(0.35, 0.65, yCloud(vSpot * 0.8 + shift + 20.0)));
diffuseColor.rgb = earth * 0.78;`)
        .replace("#include <normal_fragment_maps>", `vec3 bx = texture2D(crustBump, vSpot.xz * 0.7).xyz * 2.0 - 1.0; vec3 soft = vec3(fold(vSpot + vec3(0.03, 0.0, 0.0)) - swirl, fold(vSpot + vec3(0.0, 0.03, 0.0)) - swirl, fold(vSpot + vec3(0.0, 0.0, 0.03)) - swirl) * 7.0;
normal = normalize(normal - (vAxisX * soft.x + vAxisY * soft.y + vAxisZ * soft.z) + (vAxisX * bx.x + vAxisZ * bx.y) * crustMix * 0.5 * gw.y);`);
    };
    const ground = new THREE.Mesh(new THREE.SphereGeometry(PLANET, 72, 44), made);
    ground.receiveShadow = true;
    this.planet.add(ground);
  }

  buildFlora(dice, mood, high, mid, low) {
    const grown = new Growths();
    const root = rootedTo(0);
    const kinds = ["fern", "lure", "ring", "mop", "cap", "reed", "spiral", "mouthful"];
    const chosen = [dice.pick(kinds), dice.pick(kinds), dice.pick(kinds)];
    const tones = [high, mid, low].map((c) => c.clone().offsetHSL(dice.bell() * 0.08, 0.12, mood === "horrid" ? 0.05 : -0.08));
    for (let n = 0; n < 520; n++) {
      const up = v3(dice.bell(), dice.bell(), dice.bell()).normalize();
      if (up.lengthSq() < 0.5) continue;
      const kind = dice.odds(0.62) ? chosen[n % 2] : chosen[2];
      const small = dice.odds(0.8) ? dice.between(0.05, 0.17) : dice.between(0.2, 0.42);
      const side = v3(dice.bell(), dice.bell(), dice.bell() + 0.01).cross(up).normalize();
      const at = up.clone().multiplyScalar(PLANET - 0.01);
      const [a, b] = [dice.pick(tones), dice.pick(tones).clone().offsetHSL(0.05, 0.1, 0.14)];
      const stalk = (reach, bend, steps = 6, from = at, start = up) => { const points = [from.clone()]; const d = start.clone(); for (let k = 0; k < steps; k++) { points.push(points.at(-1).clone().addScaledVector(d, reach / steps)); d.addScaledVector(bend, 1 / steps).normalize(); } return points; };
      const fat = small * 0.045 + 0.003;
      if (kind === "fern") for (let f = 0; f < 5; f++) { const out = side.clone().applyAxisAngle(up, f * 1.26); grown.leaf(at, up.clone().addScaledVector(out, 0.45).normalize(), out.clone().cross(up).normalize(), small * 1.3, small * 0.13, -1.1, [a, b], root); }
      else if (kind === "lure") { const points = stalk(small * 1.6, side.clone().multiplyScalar(1.4).addScaledVector(up, -0.7), 8); grown.tube(points, points.map((_, k) => fat * (1 - k * 0.09)), [a, b], root, 6); grown.blob(points.at(-1), up, [small * 0.13, small * 0.16], b.clone().offsetHSL(0.1, 0.3, 0.12), root, 1); }
      else if (kind === "ring") { const centre = at.clone().addScaledVector(up, small * 0.8); grown.tube(stalk(small * 0.42, side.clone().multiplyScalar(0.05), 3), [fat * 1.4, fat, fat, fat], [a, b], root, 6, 0.3); const ring = Array.from({ length: 19 }, (_, k) => centre.clone().addScaledVector(up, Math.sin(k / 18 * 6.283) * small * 0.4).addScaledVector(side, Math.cos(k / 18 * 6.283) * small * 0.4)); grown.tube(ring, ring.map(() => fat), [b, b], root, 6, 0.6); for (let k = 0; k < 18; k += 2) { const drop = ring[k].clone().addScaledVector(up, -small * 0.13); grown.tube([ring[k], drop], [fat * 0.4, fat * 0.9], [b, a], root, 4, 0.8); } }
      else if (kind === "mop") { const points = stalk(small, side.clone().multiplyScalar(0.3), 5); grown.tube(points, points.map(() => fat), [a, a], root, 6, 0.5); for (let k = 0; k < 9; k++) { const out = side.clone().applyAxisAngle(up, k * 0.7); const hair = stalk(small * 0.7, up.clone().multiplyScalar(-2.4), 5, points.at(-1), out.clone().addScaledVector(up, 0.9).normalize()); grown.tube(hair, hair.map((_, q) => fat * 0.45 * (1 - q * 0.1)), [b, a], root, 4, 1); } }
      else if (kind === "cap") { const points = stalk(small * 0.7, side.clone().multiplyScalar(0.25), 4); grown.tube(points, points.map((_, k) => fat * (2 - k * 0.25)), [b, a], root, 7, 0.3); const top = points.at(-1); grown.tube([-0.05, 0.06, 0.16, 0.24, 0.27].map((h) => top.clone().addScaledVector(up, h * small)), [0.42, 0.4, 0.3, 0.14, 0.01].map((w) => w * small), [a, b], root, 14, 0.4); }
      else if (kind === "reed") for (let f = 0; f < 6; f++) { const from = at.clone().addScaledVector(side.clone().applyAxisAngle(up, f * 1.05), small * 0.12 * (f % 3)); const points = stalk(small * (0.7 + (f % 3) * 0.3), side.clone().applyAxisAngle(up, f * 1.7).multiplyScalar(0.35), 5, from); grown.tube(points, points.map((_, k) => fat * (0.8 - k * 0.12)), [a, b], root, 5); }
      else if (kind === "spiral") { const points = Array.from({ length: 26 }, (_, k) => at.clone().addScaledVector(up, (k / 25) * small * 1.3).addScaledVector(side.clone().applyAxisAngle(up, k * 0.62), small * 0.2 * (1 - k / 30))); grown.tube(points, points.map((_, k) => fat * (1.1 - k * 0.035)), [a, b], root, 6, 0.9); }
      else { const points = stalk(small * 0.8, side.clone().multiplyScalar(0.5), 5); grown.tube(points, [1.6, 1.1, 1, 1.2, 2.4, 4].map((k) => k * fat), [a, b], root, 9, 0.8); const way = points[5].clone().sub(points[4]).normalize(); for (let k = 0; k < 7; k++) { const out = side.clone().applyAxisAngle(way, k * 0.9); const from = points[5].clone().addScaledVector(out, fat * 3.8); grown.tube([from, from.clone().addScaledVector(way, fat * 3.4).addScaledVector(out, -fat * 1.2)], [fat * 0.7, 0.001], [mid, mid], root, 4, 0.85); } }
    }
    const made = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, clearcoat: mood === "sweet" ? 0.1 : 0.4, flatShading: true, side: THREE.DoubleSide });
    const shape = grown.mesh();
    const depth = new THREE.MeshDistanceMaterial();
    for (const material of [made, depth]) material.onBeforeCompile = (shader) => {
      if (material === made) wobble(shader);
      Object.assign(shader.uniforms, { time: this.ether.time, creatureAt: this.creatureAt, eyeAt: this.eyeAt });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 trait; uniform float time; uniform vec3 creatureAt, eyeAt;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
vec3 upward = normalize(position); vec3 apart = position - creatureAt; apart -= upward * dot(apart, upward); float near = length(apart);
float lift = length(position) - ${PLANET.toFixed(1)}; float seen = distance(position, eyeAt) / max(0.4, distance(creatureAt, eyeAt));
transformed -= upward * lift * 0.9 * smoothstep(0.85, 0.6, seen);
transformed += apart / max(near, 0.05) * smoothstep(0.95, 0.15, near) * lift * 1.1 - upward * smoothstep(0.85, 0.2, near) * lift * 0.75;
transformed += (vec3(sin(time * 1.3 + position.x * 5.0), sin(time * 1.1 + position.y * 5.0), cos(time * 1.5 + position.z * 5.0))) * trait.y * lift * 0.09;`);
    };
    const flora = new THREE.Mesh(shape, made);
    flora.customDistanceMaterial = depth;
    flora.castShadow = flora.receiveShadow = true;
    flora.frustumCulled = false;
    this.planet.add(flora);
  }

  buildMoons(dice, mood, cream) {
    this.moons = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const file = chooseSkin(dice, mood);
      const size = dice.between(0.35, 1.7);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 9), new THREE.MeshPhysicalMaterial({ flatShading: true, fog: false, emissive: cream, emissiveIntensity: 0.05, map: skinTexture(file), normalMap: skinTexture(file, true), roughness: 0.4, clearcoat: 1, color: cream.clone().lerp(new THREE.Color("#ffffff"), 0.5) }));
      const a = dice.between(0, 6.28);
      const far = dice.between(14, 26);
      moon.position.set(Math.cos(a) * far, dice.between(1.5, 9), Math.sin(a) * far);
      moon.userData.spin = dice.between(-0.2, 0.2);
      if (dice.odds(0.45)) { const ring = new THREE.Mesh(new THREE.TorusGeometry(size * 1.7, size * 0.09, 8, 70).scale(1, 1, 0.2), new THREE.MeshStandardMaterial({ color: cream, roughness: 0.6 })); ring.rotation.set(dice.between(1, 2), dice.bell(), 0); moon.add(ring); }
      this.moons.add(moon);
    }
    const many = 260;
    const spots = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) spots.set([dice.bell() * 7, dice.between(-0.2, 4), dice.bell() * 7], i * 3);
    const cloud = new THREE.BufferGeometry();
    cloud.setAttribute("position", new THREE.BufferAttribute(spots, 3));
    this.spores = new THREE.Points(cloud, new THREE.PointsMaterial({ color: cream, size: 0.028, transparent: true, opacity: 0.75, depthWrite: false }));
    this.moons.add(this.spores);
    this.scene.add(this.moons);
  }

  // ─── SOUND YOU CAN SEE ───

  buildVoice() {
    this.rings = [];
    this.ringPool = Array.from({ length: 70 }, () => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 44), new THREE.MeshBasicMaterial({ color: "#fff3a0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.visible = false;
      ring.renderOrder = 8;
      this.scene.add(ring);
      return ring;
    });
    this.sinceRing = 0;
    this.ribbonPoints = 160;
    const shape = new THREE.BufferGeometry();
    this.ribbonSpots = new Float32Array(this.ribbonPoints * 6);
    const tones = new Float32Array(this.ribbonPoints * 6);
    const faces = [];
    for (let i = 0; i < this.ribbonPoints; i++) {
      const fade = Math.sin(Math.PI * Math.min(1, (i / this.ribbonPoints) * 1.02)) ** 0.7;
      tones.set([fade, fade * 0.86, fade * 0.5, fade, fade * 0.86, fade * 0.5], i * 6);
      if (i) faces.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    shape.setAttribute("position", new THREE.BufferAttribute(this.ribbonSpots, 3));
    shape.setAttribute("color", new THREE.BufferAttribute(tones, 3));
    shape.setIndex(faces);
    this.ribbon = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.ribbon.frustumCulled = false;
    this.ribbon.renderOrder = 9;
    this.scene.add(this.ribbon);
  }

  showVoice(dt, creature, wave) {
    const { level, f0 } = creature.sung;
    const ghost = this.ether.ghost.value;
    const loudness = mixed(0.3, 1, ghost);
    const mouths = level > 0.03 || ghost > 0.02 ? creature.mouthSpots() : null;
    this.sinceRing += dt * (3 + hold(Math.log2(f0 / 60) * 2.6, 0, 13));
    if (mouths && level > 0.06 && this.sinceRing > 1) {
      this.sinceRing = 0;
      for (const { at, way, size } of mouths) {
        const ring = this.ringPool.find((one) => !one.visible);
        if (!ring) break;
        ring.visible = true;
        ring.position.copy(at).addScaledVector(way, size * mixed(0.6, 0.15, ghost));
        ring.quaternion.setFromUnitVectors(v3(0, 0, 1), way);
        ring.material.color.setHSL(hold(0.02 + Math.log2(f0 / 40) * 0.1, 0, 0.85), 0.9, 0.62);
        ring.userData = { way, age: 0, size, level };
      }
    }
    for (const ring of this.ringPool) {
      if (!ring.visible) continue;
      const one = ring.userData;
      one.age += dt / 1.15;
      if (one.age >= 1) { ring.visible = false; continue; }
      ring.position.addScaledVector(one.way, dt * 1.35);
      ring.scale.setScalar(one.size * (0.22 + one.age * 1.7));
      ring.material.opacity = (1 - one.age) ** 1.6 * one.level * loudness * 0.85;
    }
    this.ribbon.visible = Boolean(mouths && wave && level > 0.02);
    if (this.ribbon.visible) {
      const { at, way } = mouths[0];
      const side = way.clone().cross(AXIS_Y).normalize();
      const up = side.clone().cross(way).normalize();
      const swell = v3(0, 0, 0);
      let peak = 0.02;
      for (let i = 0; i < wave.length; i++) peak = Math.max(peak, Math.abs(wave[i]));
      for (let i = 0; i < this.ribbonPoints; i++) {
        const t = i / (this.ribbonPoints - 1);
        const y = (wave[Math.floor(t * 700)] / peak) * level;
        swell.copy(at).addScaledVector(way, t * 1.7).addScaledVector(up, y * (0.05 + t * 0.32) + t * t * 0.35).addScaledVector(side, Math.sin(t * 5 - this.ether.time.value * 2) * t * 0.14);
        const wide = 0.007 + 0.006 * level;
        this.ribbonSpots.set([swell.x + up.x * wide, swell.y + up.y * wide, swell.z + up.z * wide, swell.x - up.x * wide, swell.y - up.y * wide, swell.z - up.z * wide], i * 6);
      }
      this.ribbon.geometry.attributes.position.needsUpdate = true;
      this.ribbon.material.opacity = loudness * hold(level * 2, 0, 1);
    }
    this.glow.intensity = level * (0.05 + ghost * 0.8);
    const dim = 1 - ghost * 0.6;
    this.hemi.intensity = this.daylight.hemi * dim;
    this.moon.intensity = this.daylight.moon * dim;
    if (mouths) this.glow.position.copy(mouths[0].at).addScaledVector(mouths[0].way, 0.12);
  }

  // ─── CAMERA ───

  frame(creature) {
    const { low, high } = creature.plan.bounds;
    const s = creature.traits.size;
    const hat = creature.hat ? creature.plan.face.radius * 1.5 : 0;
    const tall = (high.y - Math.min(0, low.y) + hat) * s;
    const wide = Math.max(high.x - low.x, (high.z - low.z) * 0.8) * s;
    this.shape = { tall, wide };
    this.orbit.wantAt.set(0, tall * 0.47, 0);
    this.orbit.wantFar = Math.max(1.5, Math.max(tall * 1.6, wide * 1.4) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
  }

  listen() {
    const { canvas, orbit } = this;
    this.pointer = { x: 0, y: 0, seen: false };
    let from = null;
    canvas.addEventListener("pointerdown", (e) => { from = { x: e.clientX, y: e.clientY, yaw: orbit.wantYaw, pitch: orbit.wantPitch, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => {
      const box = canvas.getBoundingClientRect();
      this.pointer = { x: ((e.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((e.clientY - box.top) / box.height) * 2, seen: true };
      if (!from) return;
      from.moved = Math.max(from.moved, Math.hypot(e.clientX - from.x, e.clientY - from.y));
      orbit.wantYaw = from.yaw - (e.clientX - from.x) * 0.0075;
      orbit.wantPitch = hold(from.pitch + (e.clientY - from.y) * 0.005, -0.12, 1.3);
    });
    canvas.addEventListener("pointerup", (e) => { if (from && from.moved < 5 && this.onPoke) this.onPoke(e); from = null; });
    canvas.addEventListener("pointercancel", () => { from = null; });
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); orbit.zoom = hold(orbit.zoom * Math.exp(e.deltaY * 0.001), 0.3, 2.6); }, { passive: false });
  }

  hits(creature) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(this.pointer.x, this.pointer.y), this.camera);
    const { low, high } = creature.plan.bounds;
    const room = new THREE.Box3(low.clone(), high.clone()).applyMatrix4(creature.group.matrixWorld);
    return ray.ray.intersectsBox(room);
  }

  targetFor(creature) {
    const spot = this.pointer.seen ? v3(this.pointer.x, this.pointer.y, 0.88).unproject(this.camera).sub(this.camera.position).setLength(this.orbit.far * 0.55).add(this.camera.position) : this.camera.position.clone();
    return creature.group.worldToLocal(spot);
  }

  resize() {
    const ratio = devicePixelRatio;
    const box = this.canvas.parentElement;
    const dot = Math.max(1, Math.round((box.clientHeight * ratio) / this.lines));
    const w = this.forced ? this.forced.width : Math.max(8, Math.ceil((box.clientWidth * ratio) / dot));
    const h = this.forced ? this.forced.height : Math.max(8, Math.ceil((box.clientHeight * ratio) / dot));
    if (!this.forced) { this.canvas.style.width = `${(w * dot) / ratio}px`; this.canvas.style.height = `${(h * dot) / ratio}px`; }
    if (this.film.width === w && this.film.height === h) return;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.film.setSize(w, h);
    this.camera.aspect = w / h;
  }

  render(dt, creature, wave) {
    this.resize();
    const { orbit, camera } = this;
    const ease = 1 - Math.exp(-dt * 7);
    orbit.yaw += (orbit.wantYaw - orbit.yaw) * ease;
    orbit.pitch += (orbit.wantPitch - orbit.pitch) * ease;
    orbit.far += (orbit.wantFar * orbit.zoom * Math.max(1, 1.15 / camera.aspect) - orbit.far) * ease;
    orbit.at.lerp(orbit.wantAt, ease);
    camera.position.set(Math.sin(orbit.yaw) * Math.cos(orbit.pitch), Math.sin(orbit.pitch), Math.cos(orbit.yaw) * Math.cos(orbit.pitch)).multiplyScalar(orbit.far).add(orbit.at);
    camera.position.y = Math.max(camera.position.y, Math.sqrt(Math.max(0, PLANET ** 2 - camera.position.x ** 2 - camera.position.z ** 2)) - PLANET + 0.09);
    camera.lookAt(orbit.at);
    const { width: w, height: h } = this.film;
    camera.setViewOffset(w, h, 0, -h * 0.055, w, h);
    camera.updateProjectionMatrix();
    const time = this.ether.time.value;
    this.ether.breeze.value.set(Math.sin(time * 0.7) * 0.012, 0, Math.cos(time * 0.5) * 0.008 - creature.speed * 0.09);
    this.planet.rotateOnWorldAxis(v3(Math.cos(creature.group.rotation.y), 0, -Math.sin(creature.group.rotation.y)), (-creature.speed * dt) / PLANET);
    creature.group.rotation.y += creature.turning * dt;
    this.creatureAt.value.set(0, PLANET, 0).applyQuaternion(this.planet.quaternion.clone().invert());
    this.eyeAt.value.copy(camera.position).setY(camera.position.y + PLANET).applyQuaternion(this.planet.quaternion.clone().invert());
    if (this.moons) { this.moons.rotation.y += dt * 0.006; for (const moon of this.moons.children) if (moon.userData.spin) moon.rotation.y += dt * moon.userData.spin; this.spores.position.y = Math.sin(time * 0.3) * 0.25; }
    this.showVoice(dt, creature, wave);
    this.driftLamp(dt, creature);
    this.renderer.setRenderTarget(this.film);
    this.renderer.render(this.scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.screen, this.flat);
    for (const program of this.renderer.info.programs) if (!program.treasured) { program.treasured = true; program.usedTimes++; }
  }
}
