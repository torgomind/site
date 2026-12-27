// catalogue.js
export const GROUPS = {
  Noise: {
    white: ["White", { tone: ["Tone", 0.8], waves: ["Waves", 0], width: ["Width", 0.8] }],
    pink: ["Pink", { tone: ["Tone", 0.8], waves: ["Waves", 0], width: ["Width", 0.8] }],
    brown: ["Brown", { tone: ["Tone", 0.7], waves: ["Waves", 0], width: ["Width", 0.8] }],
    green: ["Green", { tone: ["Tone", 0.5], waves: ["Waves", 0.1], width: ["Width", 0.8] }],
    grey: ["Grey", { tone: ["Tone", 0.7], waves: ["Waves", 0], width: ["Width", 0.8] }],
    deep: ["Deep", { tone: ["Tone", 0.5], waves: ["Waves", 0.1], width: ["Width", 0.6] }],
  },
  Rain: {
    rain: ["Rain", { heavy: ["Heaviness", 0.5], drops: ["Drops", 0.4], gusts: ["Gusts", 0.2] }],
    leaves_rain: ["Leaf rain", { heavy: ["Heaviness", 0.45], drops: ["Drops", 0.6], gusts: ["Gusts", 0.3] }],
    window_rain: ["Window rain", { heavy: ["Heaviness", 0.45], drops: ["Drops", 0.5], gusts: ["Gusts", 0.35] }],
    tin_rain: ["Tin roof rain", { heavy: ["Heaviness", 0.5], drops: ["Drops", 0.5], gusts: ["Gusts", 0.2] }],
    tent_rain: ["Tent rain", { heavy: ["Heaviness", 0.45], drops: ["Drops", 0.6], gusts: ["Gusts", 0.2] }],
    car_rain: ["Car roof rain", { heavy: ["Heaviness", 0.5], drops: ["Drops", 0.6], gusts: ["Gusts", 0.2] }],
    umbrella_rain: ["Umbrella rain", { heavy: ["Heaviness", 0.4], drops: ["Drops", 0.6], gusts: ["Gusts", 0.2] }],
    puddle_rain: ["Puddle rain", { heavy: ["Heaviness", 0.4], drops: ["Drops", 0.6], gusts: ["Gusts", 0.2] }],
    thunder: ["Thunder", { often: ["How often", 0.4], close: ["Closeness", 0.3], long: ["Length", 0.6] }],
  },
  Water: {
    ocean: ["Ocean", { size: ["Size", 0.5], pace: ["Pace", 0.4], foam: ["Foam", 0.4] }],
    lake: ["Lake shore", { size: ["Size", 0.4], pace: ["Pace", 0.4], depth: ["Depth", 0.5] }],
    stream: ["Stream", { flow: ["Flow", 0.4], depth: ["Depth", 0.4], splash: ["Splash", 0.4] }],
    river: ["River", { flow: ["Flow", 0.7], depth: ["Depth", 0.7], splash: ["Splash", 0.3] }],
    waterfall: ["Waterfall", { size: ["Size", 0.5], spray: ["Spray", 0.4], churn: ["Churn", 0.4] }],
    fountain: ["Fountain", { flow: ["Flow", 0.5], depth: ["Depth", 0.2], splash: ["Splash", 0.6] }],
    shower: ["Shower", { heavy: ["Pressure", 0.6], drops: ["Drops", 0.5], gusts: ["Movement", 0.3] }],
    drips: ["Cave drips", { often: ["How often", 0.4], pitch: ["Pitch", 0.5], echo: ["Echo", 0.6] }],
    underwater: ["Underwater", { depth: ["Depth", 0.5], bubbles: ["Bubbles", 0.4], current: ["Current", 0.5] }],
  },
  Wind: {
    breeze: ["Breeze", { strength: ["Strength", 0.4], gusts: ["Gusts", 0.5], whistle: ["Whistle", 0] }],
    wind: ["Wind", { strength: ["Strength", 0.5], gusts: ["Gusts", 0.6], whistle: ["Whistle", 0.2] }],
    howl: ["Howling", { strength: ["Strength", 0.6], gusts: ["Gusts", 0.8], whistle: ["Whistle", 0.7] }],
    blizzard: ["Blizzard", { strength: ["Strength", 0.7], gusts: ["Gusts", 0.6], whistle: ["Whistle", 0.35] }],
    trees: ["Trees", { strength: ["Strength", 0.5], gusts: ["Gusts", 0.7], whistle: ["Whistle", 0] }],
    grass: ["Long grass", { strength: ["Strength", 0.4], gusts: ["Gusts", 0.7], whistle: ["Whistle", 0] }],
    planet: ["Alien planet", { strength: ["Strength", 0.5], gusts: ["Gusts", 0.7], whistle: ["Whistle", 0.6], pitch: ["Pitch", 0.4] }],
  },
  Fire: {
    fireplace: ["Fireplace", { crackle: ["Crackle", 0.45], roar: ["Roar", 0.5], snaps: ["Snaps", 0.35] }],
    campfire: ["Campfire", { crackle: ["Crackle", 0.65], roar: ["Roar", 0.4], snaps: ["Snaps", 0.55] }],
    stove: ["Wood stove", { crackle: ["Crackle", 0.4], roar: ["Roar", 0.7], snaps: ["Snaps", 0.3] }],
    embers: ["Embers", { crackle: ["Crackle", 0.3], roar: ["Roar", 0.15], snaps: ["Snaps", 0.15] }],
  },
  Travel: {
    car: ["Car", { speed: ["Speed", 0.5], engine: ["Engine", 0.4], bumps: ["Bumps", 0.3] }],
    traffic: ["Traffic", { busy: ["Busyness", 0.45], wet: ["Wet road", 0.2], trucks: ["Trucks", 0.3] }],
    highway: ["Highway", { busy: ["Busyness", 0.8], wet: ["Wet road", 0.1], trucks: ["Trucks", 0.5] }],
    train: ["Train", { speed: ["Speed", 0.45], clack: ["Clack", 0.5], sway: ["Rumble", 0.5] }],
    plane: ["Plane cabin", { speed: ["Engine", 0.5], hum: ["Hum", 0.35], air: ["Air vents", 0.4] }],
    ship: ["Ship cabin", { speed: ["Engine", 0.4], hum: ["Hum", 0.5], creak: ["Creaks", 0.4], water: ["Water", 0.5] }],
    sailboat: ["Sailboat", { speed: ["Wind", 0.4], creak: ["Creaks", 0.5], water: ["Water", 0.6] }],
    submarine: ["Submarine", { speed: ["Engine", 0.35], hum: ["Hum", 0.5], creak: ["Creaks", 0.3], ping: ["Sonar", 0.3] }],
  },
  Space: {
    starship: ["Starship hum", { speed: ["Pitch", 0.4], hum: ["Hum", 0.6], air: ["Air vents", 0.4] }],
    engine_room: ["Engine room", { speed: ["Pitch", 0.4], hum: ["Hum", 0.6], throb: ["Throb", 0.6] }],
    warp: ["Warp core", { speed: ["Pulse", 0.4], hum: ["Hum", 0.5], air: ["Air vents", 0.3] }],
    life_support: ["Life support", { speed: ["Breathing", 0.3], hum: ["Hum", 0.3], bleeps: ["Bleeps", 0.2] }],
    station: ["Old station", { speed: ["Pitch", 0.3], hum: ["Hum", 0.4], creak: ["Groans", 0.5], air: ["Air vents", 0.4] }],
    void: ["Deep space", { speed: ["Pitch", 0.4], hum: ["Hum", 0.5], air: ["Solar wind", 0.4] }],
  },
  Home: {
    fan: ["Fan", { speed: ["Speed", 0.5], hum: ["Hum", 0.4], wobble: ["Wobble", 0.3] }],
    aircon: ["Air con", { speed: ["Speed", 0.4], hum: ["Hum", 0.5], wobble: ["Rattle", 0.15] }],
    heater: ["Fan heater", { speed: ["Speed", 0.5], hum: ["Hum", 0.3], wobble: ["Wobble", 0.1] }],
    hairdryer: ["Hair dryer", { speed: ["Speed", 0.5], hum: ["Motor", 0.4], wobble: ["Movement", 0.2] }],
    vacuum: ["Vacuum", { speed: ["Speed", 0.5], hum: ["Motor", 0.5], wobble: ["Movement", 0.3] }],
    dryer: ["Tumble dryer", { speed: ["Speed", 0.4], hum: ["Hum", 0.5], tumble: ["Tumble", 0.5] }],
    washer: ["Washing machine", { speed: ["Speed", 0.4], hum: ["Hum", 0.4], tumble: ["Slosh", 0.6] }],
    dishwasher: ["Dishwasher", { speed: ["Speed", 0.4], hum: ["Hum", 0.4], tumble: ["Spray", 0.6] }],
    fridge: ["Fridge", { speed: ["Pitch", 0.4], hum: ["Hum", 0.6], wobble: ["Rattle", 0.15] }],
    servers: ["Server room", { speed: ["Speed", 0.5], hum: ["Hum", 0.5], wobble: ["Wobble", 0.1] }],
    clock: ["Clock", { speed: ["Speed", 0.35], pitch: ["Pitch", 0.4], echo: ["Room", 0.4] }],
    cat: ["Cat purr", { speed: ["Speed", 0.4], breath: ["Breath", 0.4], rumble: ["Rumble", 0.5] }],
    heartbeat: ["Heartbeat", { speed: ["Speed", 0.3], deep: ["Depth", 0.5] }],
    womb: ["Womb", { speed: ["Speed", 0.3], flow: ["Flow", 0.6], deep: ["Depth", 0.5] }],
    cafe: ["Cafe", { crowd: ["Crowd", 0.5], cups: ["Cups", 0.3], close: ["Closeness", 0.35] }],
    keyboard: ["Keyboard", { speed: ["Speed", 0.4], pitch: ["Pitch", 0.4], pauses: ["Pauses", 0.5] }],
    vinyl: ["Vinyl", { crackle: ["Crackle", 0.3], hiss: ["Hiss", 0.2], speed: ["Speed", 0.3] }],
  },
  Tones: {
    drone: ["Drone", { pitch: ["Pitch", 0.35], colour: ["Colour", 0.4], sway: ["Sway", 0.6] }],
    hum: ["Planet hum", { pitch: ["Pitch", 0.4], strange: ["Strangeness", 0.3], sway: ["Sway", 0.7] }],
    throb: ["Throb", { pitch: ["Pitch", 0.35], speed: ["Speed", 0.3], colour: ["Colour", 0.3] }],
    bowls: ["Singing bowls", { often: ["How often", 0.35], pitch: ["Pitch", 0.4], ring: ["Ring", 0.6] }],
    chimes: ["Wind chimes", { often: ["Wind", 0.35], pitch: ["Pitch", 0.4], ring: ["Ring", 0.5] }],
    foghorn: ["Foghorn", { often: ["How often", 0.3], pitch: ["Pitch", 0.4], echo: ["Echo", 0.7] }],
    binaural: ["Binaural", { pitch: ["Pitch", 0.35], beat: ["Beat", 0.15] }],
  },
  Creatures: {
    crickets: ["Crickets", { many: ["How many", 0.4], speed: ["Speed", 0.4], pitch: ["Pitch", 0.35] }],
    frogs: ["Frogs", { many: ["How many", 0.4], speed: ["Speed", 0.4], pitch: ["Pitch", 0.4] }],
    birds: ["Birds", { many: ["How many", 0.3], speed: ["Speed", 0.4], pitch: ["Pitch", 0.4] }],
    owl: ["Owl", { often: ["How often", 0.4], pitch: ["Pitch", 0.4], echo: ["Echo", 0.6] }],
    whales: ["Whales", { often: ["How often", 0.4], pitch: ["Pitch", 0.35], echo: ["Echo", 0.7] }],
  },
};

export const SOUNDS = Object.fromEntries(Object.entries(GROUPS).flatMap(([family, list]) => Object.entries(list).map(([id, [label, dials]]) => [id, { id, label, family, dials: Object.entries(dials).map(([key, [title, start]]) => ({ key, title, start })) }])));

// ─── MUFFLING ───

const NEAR = new Set([...["Noise", "Fire", "Home", "Tones", "Space"].flatMap((family) => Object.keys(GROUPS[family])).filter((id) => !["foghorn", "chimes"].includes(id)), "window_rain", "tin_rain", "tent_rain", "car_rain", "umbrella_rain", "shower", "car", "plane", "ship", "submarine"]);
const HEARD_IN = { cave: ["drips", "stream", "waterfall"], water: ["underwater", "whales", "submarine"] };

export function muffledBy(id, place) {
  if (place === "open") return false;
  if (["bedroom", "blanket"].includes(place)) return true;
  if (HEARD_IN[place]?.includes(id)) return false;
  return place === "water" || !NEAR.has(id);
}

// ─── PLACES ───

export const PLACES = {
  open: { label: "Outdoors", top: 20000, floor: 10, peak: 400, boost: 0, room: 0, secs: 0.5, bright: 0.5, loud: 1 },
  house: { label: "House", top: 1500, floor: 40, peak: 220, boost: 0.35, room: 0.12, secs: 0.6, bright: 0.35, loud: 1.35 },
  bedroom: { label: "Next room", top: 520, floor: 40, peak: 160, boost: 0.5, room: 0.12, secs: 0.5, bright: 0.25, loud: 1.8 },
  tent: { label: "Tent", top: 4200, floor: 60, peak: 500, boost: 0.25, room: 0.04, secs: 0.2, bright: 0.4, loud: 1.1 },
  car: { label: "Car", top: 750, floor: 30, peak: 110, boost: 0.8, room: 0.05, secs: 0.2, bright: 0.3, loud: 1.5 },
  cabin: { label: "Metal cabin", top: 1300, floor: 30, peak: 330, boost: 0.7, room: 0.22, secs: 1.1, bright: 0.45, loud: 1.2 },
  hall: { label: "Hall", top: 6000, floor: 40, peak: 300, boost: 0.1, room: 0.4, secs: 2.6, bright: 0.45, loud: 0.8 },
  cave: { label: "Cave", top: 3200, floor: 40, peak: 240, boost: 0.3, room: 0.6, secs: 4.5, bright: 0.35, loud: 0.75 },
  water: { label: "Underwater", top: 330, floor: 20, peak: 140, boost: 0.7, room: 0.3, secs: 2, bright: 0.15, loud: 1.9 },
  blanket: { label: "Blanket", top: 900, floor: 20, peak: 200, boost: 0.1, room: 0, secs: 0.3, bright: 0.3, loud: 1.4 },
};
