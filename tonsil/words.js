// words.js
const ADJECTIVES = ["speckled", "wobbling", "plump", "damp", "muffled", "gurgling", "bearded", "buttered", "crooked", "drowsy", "spotted", "pickled", "bottled", "tufted", "wandering", "velvet", "knotted", "dripping", "waxy", "hooked", "soggy", "sleepy", "ticklish", "dainty", "milky", "oily", "freckled", "boneless", "toothless", "hungry", "courteous", "bashful"];
const NOUNS = ["porpoise", "gudgeon", "grub", "bishop", "tench", "quohog", "barnacle", "parrot", "dumpling", "pudding", "bladder", "kettle", "bonnet", "heron", "loach", "ruffe", "chub", "otter", "badger", "leech", "mushroom", "radish", "squid", "pigeon", "caterpillar", "snail", "toad", "cheese", "gizzard", "mole", "beetle", "minnow"];
const PHRASES = ["Hand it me.", "How the three pines shake!", "But never mind.", "Now, repeat after me.", "Read it if you can.", "There is magic in it.", "All legs go to harvest soon.", "They were hidden down there.", "Avast the chorus!", "Oh, my pipe!", "Death and devils!", "I knew no one in the place.", "Some sinew cracks!", "See the sun!", "Take a tonic, follow me!", "His oil is not very valuable.", "Oh, sweet friends!", "Look ye, sun, moon, and stars!", "Pass along that return bucket.", "Stop that thunder!", "Only three were left.", "Do you want a kick?", "Turn up the socket!", "Eight bells there below!", "Away, and bring us napkins!", "He turns to meet us!", "It was the whale.", "Oh, the gold!", "Ding, dong, ding!", "Grain and crusts.", "But what does he want of them?", "And now, sing when you will.", "I must have partners!", "Ah, the world!", "Round with it, round!", "I felt dreadfully.", "Sixteen hours in bed!", "Look ye here!", "Not drowned entirely, though.", "He has no proper nose.", "Up with it!", "Plenty too much thunder up here.", "Is not mine host a witty man?", "Freeze his blood, and he dies.", "And this empties the decanter.", "Signs and wonders, eh?", "Come, then, to my cabin.", "Speak, but speak!", "Which way heading?", "Let it leak!", "Such a phiz!", "Look you, scholar!"];

// ─── LANGUAGES ───

const MOUTHS = {
  sweet: { heads: ["m", "n", "p", "l", "y", "w", "f", "mi", "nu", "po", "lu", "pl"], hearts: ["a", "i", "u", "o", "ee", "oo", "ia"], tails: ["", "", "", "m", "n", "l", "p"] },
  odd: { heads: ["b", "d", "t", "z", "k", "v", "sh", "st", "dr", "gl", "m", "ts", "br"], hearts: ["a", "e", "i", "o", "u", "ao", "ei", "oo"], tails: ["", "", "s", "n", "r", "k", "sh", "lb", "m", "th"] },
  horrid: { heads: ["g", "k", "kh", "gr", "ng", "sk", "zh", "r", "th", "ghr", "b", "str", "x"], hearts: ["a", "o", "u", "aa", "e", "uo", "oa"], tails: ["g", "kh", "rk", "sh", "ng", "th", "gn", "zz", "b", "rg", ""] },
};

function wordDice(text) {
  let state = 2166136261;
  for (const c of text) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507) + 0x6d2b79f5;
    return ((state ^ (state >>> 13)) >>> 0) / 4294967296;
  };
}

function translate(meaning, tribe, mood) {
  const roll = wordDice(meaning + tribe + mood);
  const from = (list) => list[Math.floor(roll() * list.length)];
  const { heads, hearts, tails } = MOUTHS[mood];
  let word = from(heads) + from(hearts) + from(tails);
  if (roll() < 0.62) word += from(heads) + from(hearts) + (roll() < 0.6 ? from(tails) : "");
  return word.replace(/(.)\1\1+/g, "$1$1").replace(/ii/g, "i");
}

function nameSpecies(seed, mood) {
  const roll = wordDice("species" + seed);
  const from = (list) => list[Math.floor(roll() * list.length)];
  const tribe = Math.floor(roll() * 40);
  const capital = (word) => word[0].toUpperCase() + word.slice(1);
  const say = (meaning) => translate(meaning, tribe, mood);
  const [a, b] = [from(ADJECTIVES), from(NOUNS)];
  let c = from(NOUNS);
  while (c === b) c = from(NOUNS);
  const plural = (word) => (/(cheese|squid|tench|loach)$/.test(word) ? word : word + "s");
  const shape = Math.floor(roll() * 4);
  if (shape === 0) return { alien: capital(say(a) + say(b)), english: `the ${a} ${b}` };
  if (shape === 1) return { alien: `${capital(say(b))} ${capital(say(a) + say(c))}`, english: `the ${b} of ${a} ${plural(c)}` };
  if (shape === 2) return { alien: `${capital(say(a))} ${capital(say(b))}`, english: `the ${a} ${b}` };
  return { alien: `${capital(say(b) + say(c))}`, english: `the ${b}-${c}` };
}
