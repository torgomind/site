// art.js
import { DATA } from "./data.js";
import { ZONES } from "./zones.js";

const cache = new Map();
async function load(path) {
  const image = new Image();
  image.src = `art/${path}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { w: canvas.width, h: canvas.height, px: new Uint32Array(data.buffer), canvas };
}
export function picture(path) {
  let entry = cache.get(path);
  if (!entry && path.startsWith("zones/") && !path.endsWith("/meadow.png") && !zoneFiles(path.split("/")[1]).includes(path)) return null;
  if (!entry) { entry = { image: null, wait: null }; entry.wait = load(path).then((image) => (entry.image = image), () => { setTimeout(() => { if (cache.get(path) === entry) cache.delete(path); }, 1500); return null; }); cache.set(path, entry); }
  return entry.image;
}
export const ready = (path) => { picture(path); return cache.get(path)?.wait; };
export function forget(keep) { for (const path of cache.keys()) if (path.startsWith("zones/") ? !keep.some((z) => path.startsWith(`zones/${z}/`)) : path.startsWith("monsters/") && cache.size > 260) cache.delete(path); }

export function zoneFiles(zone) {
  const z = ZONES[zone], count = (name, n) => Array.from({ length: n }, (_, i) => `${name}${i + 1}`);
  return (z.trees ? [...count("tree", z.trees), "floor", "sky"] : [...count("wall", z.walls), ...count("extra", z.extra), ...count("lit", 5), "door", "door_open", "up", "down", "floor", z.open ? "sky" : "ceiling"]).map((n) => `zones/${zone}/${n}.png`);
}
export function floorFiles(floor) {
  const things = new Set(["chest", "chest_open", "bones", "cookpot", "hole", "arch", ...floor.things.flatMap((t) => [t.kind, ...(THINGS[t.kind].also ?? [])])]);
  return [...zoneFiles(floor.zone), ...(floor.vault ? ["zones/castle/meadow.png"] : []), ...[...things].map((k) => `things/${k}.png`), ...floor.packs.flatMap((p) => [`monsters/${p.foes[0].id}.png`])];
}
export const COMMON = [...Array.from({ length: 13 }, (_, i) => `effects/spell${i}.png`), ...Array.from({ length: 7 }, (_, i) => `effects/hit${i}.png`), "ui/back.png", "ui/gargoyle.png", "ui/stone.png", "ui/font.png", "faces/skull.png"];
export const THINGS = DATA.things;
