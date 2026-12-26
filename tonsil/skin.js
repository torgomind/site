// skin.js
const NOISE_GLSL = `
float yHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float yNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(yHash(i), yHash(i + vec3(1,0,0)), f.x), mix(yHash(i + vec3(0,1,0)), yHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(yHash(i + vec3(0,0,1)), yHash(i + vec3(1,0,1)), f.x), mix(yHash(i + vec3(0,1,1)), yHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float yCloud(vec3 p) { return yNoise(p) * 0.55 + yNoise(p * 2.1 + 5.0) * 0.28 + yNoise(p * 4.3 + 9.0) * 0.17; }
vec2 yCell(vec3 p) { vec3 i = floor(p), f = fract(p); float near = 9.0; float who = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(x, y, z); vec3 h = vec3(yHash(i + g), yHash(i + g + 31.0), yHash(i + g + 57.0)); vec3 d = g + h - f; float l = dot(d, d); if (l < near) { near = l; who = h.x; } }
  return vec2(sqrt(near), who); }
vec3 yTurn(vec3 c, float a) { const vec3 k = vec3(0.57735); float s = sin(a), o = cos(a); return clamp(c * o + cross(k, c) * s + k * dot(k, c) * (1.0 - o), 0.0, 1.0); }
`;

// ─── OLD CONSOLE TRICKS ───

const PROJECT = "#include <project_vertex>";
const WOBBLED = `${PROJECT}
if (gl_Position.w > 0.0) { vec2 grid = vec2(240.0, 135.0); gl_Position.xy = floor(gl_Position.xy / gl_Position.w * grid + 0.5) / grid * gl_Position.w; }`;
const wobble = (shader) => { shader.vertexShader = shader.vertexShader.replace(PROJECT, WOBBLED); };

function smallPicture(url, size, repeat = true) {
  const made = new THREE.Texture();
  const picture = new Image();
  picture.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const pen = canvas.getContext("2d");
    pen.imageSmoothingQuality = "high";
    pen.drawImage(picture, 0, 0, size, size);
    made.image = canvas;
    made.needsUpdate = true;
  };
  picture.src = url;
  if (repeat) made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.NearestFilter;
  made.minFilter = THREE.NearestMipmapLinearFilter;
  return made;
}

// ─── TEXTURES ───

const loadedSkins = new Map();

function skinTexture(file, bump = false) {
  const key = file + (bump ? "_n" : "");
  if (loadedSkins.has(key)) return loadedSkins.get(key);
  const made = smallPicture(`skins/${key}.jpg`, 64);
  if (!bump) made.colorSpace = THREE.SRGBColorSpace;
  loadedSkins.set(key, made);
  if (loadedSkins.size > 60) {
    const [oldest, texture] = loadedSkins.entries().next().value;
    loadedSkins.delete(oldest);
    texture.dispose();
  }
  return made;
}

// ─── COLOURS ───

function paletteFor(traits) {
  const base = traits.colour;
  const tone = (h, s, l) => new THREE.Color().setHSL((h % 1 + 1) % 1, s, l);
  if (traits.mood === "sweet") return { skin: tone(base, 0.78, 0.58), belly: tone(base + 0.1, 0.85, 0.82), accent: tone(base + 0.42, 0.85, 0.52), lips: tone(0.97, 0.55, 0.42), inside: new THREE.Color("#7a2338"), tongue: new THREE.Color("#f28aa0") };
  if (traits.mood === "odd") return { skin: tone(base, 0.55, 0.52), belly: tone(base + 0.18, 0.6, 0.74), accent: tone(base + 0.52, 0.8, 0.55), lips: tone(base + 0.5, 0.5, 0.35), inside: new THREE.Color("#3a1030"), tongue: tone(base + 0.6, 0.6, 0.6) };
  const raw = 0.97 + base * 0.16;
  return { skin: tone(raw, 0.3, 0.42), belly: tone(raw + 0.05, 0.35, 0.68), accent: tone(base + 0.3, 0.45, 0.4), lips: tone(0.98, 0.5, 0.3), inside: new THREE.Color("#1c0408"), tongue: new THREE.Color("#a3405a") };
}

// ─── SKIN MATERIAL ───

const PATTERN_NUMBER = { plain: 0, belly: 1, spots: 2, stripes: 3, marble: 4, patches: 5 };

function skinMaterial(traits, palette, shared, fuzz = null) {
  const sweet = traits.mood === "sweet";
  const made = new THREE.MeshPhysicalMaterial({
    roughness: mixed(0.82, 0.3, traits.wet), metalness: 0, clearcoat: fuzz ? 0 : traits.wet ** 0.7, clearcoatRoughness: 0.12,
    flatShading: !fuzz, sheen: fuzz ? 0.05 : 0.1, sheenRoughness: 0.5, sheenColor: palette.belly, transparent: true, envMapIntensity: mixed(0.4, 1.6, traits.wet),
  });
  const own = {
    skinA: { value: skinTexture(traits.skinOne) }, bumpA: { value: skinTexture(traits.skinOne, true) },
    skinB: { value: skinTexture(traits.skinTwo) }, bumpB: { value: skinTexture(traits.skinTwo, true) },
    baseTone: { value: palette.skin }, bellyTone: { value: palette.belly }, accentTone: { value: palette.accent },
    skinMix: { value: traits.skinMix }, skinScale: { value: traits.skinScale }, bumpy: { value: traits.bumpy * (sweet ? 0.7 : 1.5) }, hueTurn: { value: traits.hue * Math.PI * 2 },
    pattern: { value: PATTERN_NUMBER[traits.pattern] }, seedShift: { value: traits.colour * 40 }, sweetness: { value: sweet ? 1 : 0 }, wetness: { value: traits.wet },
    shell: { value: fuzz ? fuzz.reach * fuzz.height : 0 }, shellHeight: { value: fuzz ? fuzz.height : 0 }, faceAt: shared.faceAt, faceSize: shared.faceSize, cheekA: shared.cheekA, cheekB: shared.cheekB,
    ghost: shared.ghost, time: shared.time, sing: shared.sing, plush: { value: fuzz ? fuzz.density : 0 },
  };
  made.onBeforeCompile = (shader) => {
    wobble(shader);
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec3 rest, restNormal, trait; uniform float shell, time, sing; uniform vec3 faceAt; uniform float faceSize;
varying vec3 vRest, vRestN, vTrait, vAxisX, vAxisY, vAxisZ;`)
      .replace("#include <skinnormal_vertex>", `#include <skinnormal_vertex>
vRest = rest; vRestN = restNormal; vTrait = trait;
vAxisX = normalMatrix * mat3(skinMatrix) * vec3(1.0, 0.0, 0.0); vAxisY = normalMatrix * mat3(skinMatrix) * vec3(0.0, 1.0, 0.0); vAxisZ = normalMatrix * mat3(skinMatrix) * vec3(0.0, 0.0, 1.0);`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
float bare = smoothstep(faceSize * 0.55, faceSize * 1.15, distance(rest, faceAt));
transformed += normal * shell * mix(0.12, 1.0, bare) + vec3(0.0, -0.35, 0.0) * shell * shell * 6.0;
transformed += normal * sin(rest.y * 26.0 - time * 30.0) * sing * 0.0035;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
uniform sampler2D skinA, skinB, bumpA, bumpB; uniform vec3 baseTone, bellyTone, accentTone, cheekA, cheekB, faceAt;
uniform float skinMix, skinScale, bumpy, hueTurn, seedShift, sweetness, wetness, ghost, shellHeight, time, sing, faceSize, plush; uniform int pattern;
varying vec3 vRest, vRestN, vTrait, vAxisX, vAxisY, vAxisZ;
float patternMask;
${NOISE_GLSL}
vec3 yTri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z; }
vec3 yTriBump(sampler2D t, vec3 p, vec3 w) { vec3 a = texture2D(t, p.zy).xyz * 2.0 - 1.0, b = texture2D(t, p.xz).xyz * 2.0 - 1.0, c = texture2D(t, p.xy).xyz * 2.0 - 1.0;
  return vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z; }`)
      .replace("#include <color_fragment>", `
vec3 yp = vRest * skinScale; vec3 yw = pow(abs(normalize(vRestN)), vec3(4.0)); yw /= yw.x + yw.y + yw.z;
float ragged = yCloud(vRest * 5.0 + seedShift);
float under = smoothstep(0.1, -0.55, normalize(vRestN).y + (ragged - 0.5) * 0.7);
float mark = 0.0;
if (pattern == 1) mark = under;
if (pattern == 2) { vec2 c = yCell(vRest * 9.0 + seedShift); mark = smoothstep(0.42, 0.34, c.x + (c.y - 0.5) * 0.25); }
if (pattern == 3) mark = smoothstep(-0.12, 0.12, sin(vRest.z * 26.0 + vRest.y * 9.0 + (ragged - 0.5) * 9.0));
if (pattern == 4) mark = smoothstep(0.075, 0.02, abs(yCloud(vRest * 4.0 + seedShift) - 0.5));
if (pattern == 5) mark = smoothstep(0.47, 0.53, yCloud(vRest * 3.0 + seedShift));
patternMask = mark;
vec3 plainTone = mix(baseTone, bellyTone, max(under * 0.85, pattern == 2 || pattern == 5 ? mark * 0.8 : 0.0));
plainTone = mix(plainTone, accentTone, clamp(vTrait.x * vTrait.x * 0.75 + (pattern == 3 || pattern == 4 ? mark * 0.7 : 0.0), 0.0, 1.0));
vec3 one = yTri(skinA, yp, yw), two = yTri(skinB, yp * 1.4 + 0.37, yw);
vec3 weird = mix(one, two, mark * 0.9);
float weirdLight = dot(weird, vec3(0.33));
vec3 dyed = plainTone * (0.45 + weirdLight * 1.25);
vec3 yskin = mix(plainTone, mix(dyed, weird, mix(0.85, 0.5, sweetness)), skinMix);
yskin = yTurn(yskin, hueTurn);
float cheek = max(smoothstep(1.0, 0.1, distance(vRest, cheekA) / (faceSize * 0.36)), smoothstep(1.0, 0.1, distance(vRest, cheekB) / (faceSize * 0.36)));
yskin = mix(yskin, vec3(1.0, 0.33, 0.38), cheek * 0.6 * sweetness);
if (shellHeight > 0.0) {
  vec2 strand = yCell(vRest * plush);
  float bare = smoothstep(faceSize * 0.6, faceSize * 1.1, distance(vRest, faceAt));
  if (strand.x > 0.62 * (1.0 - shellHeight * 0.85) || strand.y < shellHeight * 0.5 || bare < shellHeight) discard;
  yskin *= 0.42 + shellHeight * 0.72;
}
diffuseColor.rgb *= yskin;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = roughness * mix(1.0, 0.55 + weirdLight * 0.8, wetness);`)
      .replace("#include <normal_fragment_maps>", `
vec3 push = mix(yTriBump(bumpA, yp, yw), yTriBump(bumpB, yp * 1.4 + 0.37, yw), patternMask * 0.9) * bumpy;
push += (vec3(yNoise(vRest * 70.0), yNoise(vRest * 70.0 + 20.0), yNoise(vRest * 70.0 + 40.0)) - 0.5) * 0.14 * bumpy;
normal = normalize(normal + (vAxisX * push.x + vAxisY * push.y + vAxisZ * push.z) * faceDirection);`)
      .replace("#include <emissivemap_fragment>", `
float rimLight = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.9, 0.34, 0.26), vec3(1.0, 0.72, 0.66), sweetness) * rimLight * 0.07 + diffuseColor.rgb * sing * 0.04;
if (ghost > 0.001) {
  float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 1.7);
  diffuseColor.a = mix(1.0, 0.05 + edge * 0.7, ghost);
  totalEmissiveRadiance += diffuseColor.rgb * edge * ghost * 1.5 + mix(baseTone, accentTone, edge) * edge * ghost * 0.35;
}`);
  };
  made.customProgramCacheKey = () => "yoghurt-skin";
  return made;
}

function growthMaterial(traits, shared) {
  const made = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: mixed(0.7, 0.28, traits.wet), clearcoat: traits.wet * 0.8, side: THREE.DoubleSide, transparent: true, flatShading: true });
  made.onBeforeCompile = (shader) => {
    wobble(shader);
    Object.assign(shader.uniforms, { ghost: shared.ghost, time: shared.time, sing: shared.sing, breeze: shared.breeze });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 trait; uniform float time, sing; uniform vec3 breeze;")
      .replace("#include <skinning_vertex>", `#include <skinning_vertex>
transformed += (vec3(sin(time * 1.9 + position.x * 9.0 + position.z * 6.0), 0.35 * sin(time * 2.3 + position.z * 8.0), cos(time * 1.6 + position.y * 9.0)) * (0.012 + sing * 0.03) + breeze) * trait.y;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float ghost;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * 0.02;\ndiffuseColor.a = mix(1.0, 0.2, ghost);");
  };
  made.customProgramCacheKey = () => "yoghurt-growth";
  return made;
}

function clothMaterial(file, tone, trim, shared, stripes, sway) {
  const made = new THREE.MeshPhysicalMaterial({ roughness: 0.88, flatShading: true, sheen: 0.15, sheenColor: trim, sheenRoughness: 0.4, side: THREE.DoubleSide, transparent: true });
  made.onBeforeCompile = (shader) => {
    wobble(shader);
    Object.assign(shader.uniforms, { ghost: shared.ghost, time: shared.time, breeze: shared.breeze, weave: { value: skinTexture(file) }, tone: { value: tone }, trim: { value: trim }, stripes: { value: stripes }, hemAt: { value: sway.hem }, hemReach: { value: sway.reach } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 rest, restNormal; uniform float time, hemAt, hemReach; uniform vec3 breeze; varying vec3 vRest, vRestN; varying float vHem;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = rest; vRestN = restNormal; vHem = clamp((hemReach - rest.y) / max(0.001, hemReach - hemAt), 0.0, 1.0);")
      .replace("#include <skinning_vertex>", `#include <skinning_vertex>
float loose = vHem * vHem;
transformed += (breeze * 1.6 + vec3(sin(time * 2.1 + rest.x * 14.0), 0.0, sin(time * 1.7 + rest.z * 12.0 + rest.x * 6.0)) * 0.014 + normal * sin(atan(rest.x, rest.z) * 11.0) * 0.014) * loose;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
uniform sampler2D weave; uniform vec3 tone, trim; uniform float ghost, stripes; varying vec3 vRest, vRestN; varying float vHem;
${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `vec3 cw = pow(abs(normalize(vRestN)), vec3(4.0)); cw /= cw.x + cw.y + cw.z; vec3 cp = vRest * 2.6;
vec3 cloth = texture2D(weave, cp.zy).rgb * cw.x + texture2D(weave, cp.xz).rgb * cw.y + texture2D(weave, cp.xy).rgb * cw.z;
cloth = mix(tone, cloth, 0.55) * (0.9 + 0.1 * sin(vRest.x * 900.0) * sin(vRest.y * 900.0));
float around = atan(vRest.x, vRest.z);
if (stripes > 0.5) cloth = mix(cloth, trim, 0.75 * smoothstep(0.1, 0.2, sin(around * 14.0)));
float band = smoothstep(0.9, 0.915, vHem) + smoothstep(0.02, 0.0, abs(vHem - 0.8));
cloth = mix(cloth, trim * (0.7 + 0.5 * step(0.0, sin(around * 40.0))), clamp(band, 0.0, 1.0));
diffuseColor.rgb *= cloth;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * 0.01;\ndiffuseColor.a = mix(1.0, 0.1, ghost);");
  };
  made.customProgramCacheKey = () => "yoghurt-cloth";
  return made;
}

function ghostable(material, shared, least = 0.12) {
  material.transparent = true;
  material.onBeforeCompile = wobble;
  shared.fading.push({ material, least, full: material.opacity });
  return material;
}
