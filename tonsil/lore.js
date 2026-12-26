// lore.js
const PLURALS = { ox: "oxen", goose: "geese", mouse: "mice", louse: "lice", foot: "feet", tooth: "teeth", larva: "larvae", wolf: "wolves", thief: "thieves", knife: "knives", moose: "moose", sheep: "sheep", bison: "bison", trout: "trout", salmon: "salmon", squid: "squid", carp: "carp", pike: "pike", tench: "tench", herring: "herring", sturgeon: "sturgeon", vertebra: "vertebrae", cortex: "cortexes", antenna: "antennae", scarf: "scarves", watchman: "watchmen", fisherman: "fishermen", footman: "footmen", helmsman: "helmsmen", spy: "spies", spectacle: "spectacles", tweezer: "tweezers", binocular: "binoculars", bellows: "bellows", trouser: "trousers", "post office": "post offices", swine: "swine", buffalo: "buffalo", elk: "elk", cavalry: "cavalry", octopus: "octopuses", dwarf: "dwarves", shoal: "shoals", barracks: "barracks", hoof: "hooves", calf: "calves" };
const PAIRS = { spectacle: "pair of spectacles", tweezer: "pair of tweezers", binocular: "pair of binoculars", trouser: "pair of trousers", bellows: "set of bellows" };
const PASTS = { swell: "swelled", burst: "burst", shed: "shed", spasm: "spasmed", grind: "ground", hide: "hid", weave: "wove", freeze: "froze", bleed: "bled", steal: "stole", rot: "rotted", cast: "cast" };
const TWINNED = /^(throb|drip|hum|sag|flap|rot|snap|wrap|scrub|snip|unwrap|distil)$/;
const PRONOUNS = {
  he: { he: "he", him: "him", his: "his", himself: "himself" },
  she: { he: "she", him: "her", his: "her", himself: "herself" },
  they: { he: "they", him: "them", his: "their", himself: "themselves", many: true },
  it: { he: "it", him: "it", his: "its", himself: "itself" },
  we: { he: "we", him: "us", his: "our", himself: "ourselves", many: true },
  one: { he: "one", him: "one", his: "one's", himself: "oneself" },
};
const MANY_VERBS = { is: "are", was: "were", has: "have", does: "do", VERBS: "VERB", ACTIONS: "ACTION" };
const SECOND_VERBS = "is|has|goes|smells|leaves|finds|lives|eats|stands|keeps|makes|sleeps|feels|wears";

const manyVerb = (verb) => MANY_VERBS[verb] || (/^[a-z]+[^aeious]ies$/.test(verb) ? `${verb.slice(0, -3)}y` : /(sh|ch|x|ss|o)es$/.test(verb) ? verb.slice(0, -2) : /[^s]s$/.test(verb) ? verb.slice(0, -1) : verb);

function choosePronoun(dice, seed) {
  const usual = dice.odds(0.5) ? "she" : "he";
  const luck = seededDice(seed * 53 + 19).uniform();
  return luck < 0.015 ? "one" : luck < 0.04 ? "we" : luck < 0.11 ? "it" : luck < 0.23 ? "they" : usual;
}

function inPerson(line, pronoun) {
  const forms = PRONOUNS[pronoun];
  let text = line;
  if (forms.many) {
    if (/\b[Hh]e\b/.test(text) && !text.startsWith("Everything")) text = text.replace(new RegExp(`(\\b[Hh]e\\b.*?(?:,| and| but)) (${SECOND_VERBS})\\b`, "g"), (all, start, verb) => `${start} ${manyVerb(verb)}`);
    if (!text.startsWith("Everything")) text = text.replace(new RegExp(`(\\b[Hh]e\\b.* and) (${SECOND_VERBS})\\b`), (all, start, verb) => `${start} ${manyVerb(verb)}`);
    text = text.replace(/\b([Hh]e (?:always |once |only |never |still |often )?)([A-Za-z]+)/g, (all, start, verb) => start + manyVerb(verb));
  }
  if (pronoun === "we") text = text.replace(/^NAME (\w+)/, (all, verb) => `We, NAME, ${manyVerb(verb)}`);
  if (pronoun === "one") text = text.replace(/^NAME /, "One is called NAME, and ");
  if (pronoun === "she") text = text.replace(/^Widows wear/, "Widowers wear");
  return text.replace(/\b(he|him|his|himself)\b/gi, (word) => (word[0] === "H" ? forms[word.toLowerCase()].replace(/^./, (letter) => letter.toUpperCase()) : forms[word]));
}

const manyOf = (word) => PLURALS[word] || (/(s|x|z|ch|sh)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`);
const withDoubled = (word) => (TWINNED.test(word) ? word + word.at(-1) : word);
const pastOf = (word) => PASTS[word] || (/e$/.test(word) ? `${word}d` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ied` : `${withDoubled(word)}ed`);

function readLists(text) {
  const lists = {};
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const title = /^\[(.+)\]\s*$/.exec(line);
    if (title) lists[(current = title[1])] = [];
    else if (current && line.trim()) lists[current].push(line.trim());
  }
  return lists;
}

function readLore(words, templates) {
  const bank = Object.fromEntries(Object.entries(readLists(words)).map(([kind, lines]) => [kind, [...new Set(lines.join(",").split(",").map((word) => word.trim()).filter(Boolean))]]));
  return { bank, topics: readLists(templates) };
}

class Storyteller {
  constructor({ bank, topics }, dice, facts) {
    this.bank = bank;
    this.topics = topics;
    this.dice = dice;
    this.facts = facts;
    this.used = new Set();
    this.gap = new RegExp(`\\b(NAME2|${Object.keys(facts.fixed).join("|")}|(${Object.keys(bank).sort((a, b) => b.length - a.length).join("|")})(S|ED)?)\\b`, "g");
  }

  word(kind) {
    let found = "";
    for (let tries = 0; tries < 30; tries++) {
      found = this.dice.pick(this.bank[kind]);
      if (!this.used.has(found)) break;
    }
    this.used.add(found);
    return found;
  }

  fill(line) {
    let text = line.replace(this.gap, (all, whole, kind, ending) => {
      if (whole === "NAME2") return this.facts.newName(this.dice.whole(1, 9999));
      if (Object.hasOwn(this.facts.fixed, whole)) return this.facts.fixed[whole];
      const word = this.word(kind);
      if (kind === "VERB" || kind === "ACTION") return ending === "S" ? manyOf(word) : ending === "ED" ? pastOf(word) : word;
      return ending === "S" ? manyOf(word) : PAIRS[word] || word;
    });
    text = text.replace(/\b([Aa]) (?=[aeiou])(?!uni|use|one)/g, "$1n ");
    return text[0].toUpperCase() + text.slice(1);
  }

  some(topic, count) {
    const left = this.topics[topic].filter((line) => { const tag = /^([a-z]+): /.exec(line); return !tag || this.facts.tags.has(tag[1]); });
    const order = new Map(left.map((line, i) => [line, i]));
    const chosen = [];
    while (chosen.length < count && left.length) chosen.push(left.splice(this.dice.whole(0, left.length - 1), 1)[0]);
    return chosen.sort((a, b) => order.get(a) - order.get(b)).map((line) => this.fill(inPerson(line.replace(/^[a-z]+: /, ""), this.facts.pronoun))).join(" ");
  }

  tell() {
    const intro = [this.some("intro origin", 1), this.some("intro size", 1), this.some("intro skin", 1), this.some("intro eyes", 1), this.some("intro voice", 1)].join(" ");
    const left = Object.keys(this.topics).filter((topic) => !topic.startsWith("intro"));
    const parts = [];
    while (parts.length < 3) { const [topic] = left.splice(this.dice.whole(0, left.length - 1), 1); parts.push({ topic, text: this.some(topic, this.dice.whole(4, 5)) }); }
    return { intro, parts };
  }
}

// ─── POEMS ───

const LIMP_ENDINGS = new Set("the a an of and to in with his its their that as by for on at from or but is was my your this into upon be which were had has have very so if he they it i we no not are her than like some our all these those would could should will been being more most such when who what where every any him them do did may can must one".split(" "));

class Poet {
  constructor(chain) {
    Object.assign(this, chain);
    this.copied = new Set(new Uint32Array(Uint8Array.from(atob(chain.copied), (letter) => letter.charCodeAt(0)).buffer));
    this.starts = this.words.map((_, i) => i).filter((i) => this.counts[i] < 14 && this.words[i].length > 4 && this.ones[i].length > 1);
  }

  fingerprint(words) {
    let state = 2166136261;
    for (const letter of words.join(" ")) state = Math.imul(state ^ letter.charCodeAt(0), 16777619) >>> 0;
    return state;
  }

  write(dice, refrain) {
    let tail = [dice.pick(this.starts)];
    const lines = [];
    let stuck = 0;
    for (let tries = 0; lines.length < 16 && tries < 6000; tries++) {
      if (++stuck > 80) { tail = [dice.pick(this.starts)]; stuck = 0; }
      const want = dice.whole(4, 8);
      const line = [];
      let recent = tail;
      while (line.length < 14) {
        const two = this.twos[recent.join(" ")];
        const one = this.ones[recent.at(-1)];
        const next = two && dice.odds(0.6) ? dice.pick(two) : one.length ? dice.pick(one) : dice.pick(this.starts);
        line.push(next);
        recent = [recent.at(-1), next];
        if (line.length >= want && !LIMP_ENDINGS.has(this.words[next])) break;
      }
      const words = line.map((i) => this.words[i]);
      if (LIMP_ENDINGS.has(words.at(-1)) || line.filter((i) => this.counts[i] < 30 && this.words[i].length > 3).length < 2) continue;
      if (words.some((_, i) => i + 4 <= words.length && this.copied.has(this.fingerprint(words.slice(i, i + 4))))) continue;
      lines.push(words.join(" "));
      tail = recent;
      stuck = 0;
    }
    return [0, 4, 8, 12].map((from) => [...lines.slice(from, from + 4), ...(from % 8 === 4 ? [refrain] : [])]);
  }
}
