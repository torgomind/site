// speech.js
globalThis.Speech = (() => {
  // ─── MOUTH SHAPES ───

  const SOUNDS = {
    a: { at: 0.28, up: 0.72, lips: 1.25, vowel: "a" }, A: { at: 0.42, up: 0.3, lips: 1.3, vowel: "a" },
    e: { at: 0.72, up: 0.5, lips: 1, vowel: "e" }, i: { at: 0.77, up: 0.8, lips: 0.85, vowel: "i" },
    o: { at: 0.42, up: 0.68, lips: 0.5, vowel: "o" }, O: { at: 0.32, up: 0.7, lips: 0.75, vowel: "o" },
    u: { at: 0.58, up: 0.76, lips: 0.3, vowel: "u" }, "@": { at: 0.5, up: 0.15, lips: 0.9, vowel: "neutral" },
    p: { lips: 0, voiced: 0, stop: true }, b: { lips: 0, voiced: 0.5, stop: true }, m: { lips: 0, voiced: 0.9 },
    t: { gapAt: 0.88, close: 1, voiced: 0, stop: true }, d: { gapAt: 0.88, close: 1, voiced: 0.5, stop: true }, n: { gapAt: 0.88, close: 1, voiced: 0.9 },
    k: { gapAt: 0.62, close: 1, voiced: 0, stop: true }, g: { gapAt: 0.62, close: 1, voiced: 0.5, stop: true }, N: { gapAt: 0.62, close: 1, voiced: 0.9 },
    s: { gapAt: 0.9, close: 0.86, voiced: 0, hiss: 1 }, z: { gapAt: 0.9, close: 0.86, voiced: 0.6, hiss: 0.6 },
    S: { gapAt: 0.8, close: 0.82, voiced: 0, hiss: 1 }, Z: { gapAt: 0.8, close: 0.82, voiced: 0.6, hiss: 0.6 },
    f: { lips: 0.12, voiced: 0, hiss: 0.6 }, v: { lips: 0.15, voiced: 0.7, hiss: 0.3 },
    T: { gapAt: 0.95, close: 0.84, voiced: 0, hiss: 0.5 }, D: { gapAt: 0.95, close: 0.8, voiced: 0.7, hiss: 0.2 },
    h: { voiced: 0.1, hiss: 0.7 }, x: { gapAt: 0.55, close: 0.82, voiced: 0.35, hiss: 1 },
    l: { gapAt: 0.86, close: 0.6, voiced: 0.9 }, r: { gapAt: 0.74, close: 0.55, voiced: 0.9, lips: 0.6 },
    R: { gapAt: 0.8, close: 0.7, voiced: 1, trill: 1 }, w: { at: 0.58, up: 0.8, lips: 0.15, voiced: 0.9 }, y: { at: 0.78, up: 0.88, lips: 0.9, voiced: 0.9 },
    _: { rest: true },
  };

  // ─── KANA ───

  const KANA = {};
  const ROWS = {
    "": "あいうえお", k: "かきくけこ", g: "がぎぐげご", s: "さしすせそ", z: "ざじずぜぞ", t: "たちつてと", d: "だぢづでど",
    n: "なにぬねの", h: "はひふへほ", b: "ばびぶべぼ", p: "ぱぴぷぺぽ", m: "まみむめも", r: "らりるれろ",
  };
  for (const [head, row] of Object.entries(ROWS)) [...row].forEach((kana, i) => { KANA[kana] = head + "aiueo"[i]; });
  Object.assign(KANA, { し: "shi", じ: "ji", ち: "chi", ぢ: "ji", つ: "tsu", づ: "zu", ふ: "fu", や: "ya", ゆ: "yu", よ: "yo", わ: "wa", を: "o", ん: "n", ゔ: "vu", ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o" });

  function kanaToRomaji(written) {
    const text = written.replace(/(こんにち|こんばん)は/g, "$1わ").replace(/は(?=[、。！？\s]|$)/g, "わ");
    let out = "";
    let doubled = false;
    for (const raw of text) {
      const code = raw.charCodeAt(0);
      const kana = code >= 0x30a1 && code <= 0x30f4 ? String.fromCharCode(code - 0x60) : raw;
      if (kana === "っ") { doubled = true; continue; }
      if (raw === "ー" || raw === "〜") { out += out.slice(-1); continue; }
      const small = { ゃ: "a", ゅ: "u", ょ: "o" }[kana];
      if (small) { out = out.replace(/i$/, "") + (/(sh|ch|j)i$/.test(out) ? "" : "y") + small; continue; }
      let sound = KANA[kana];
      if (!sound) { out += { "。": ". ", "、": ", ", "！": "!", "？": "?" }[raw] ?? raw; continue; }
      if ("ぁぃぅぇぉ".includes(kana) && /[aiueo]$/.test(out)) out = out.slice(0, -1);
      if (doubled) { sound = sound[0] + sound; doubled = false; }
      out += sound;
    }
    return out;
  }

  // ─── SPELLING ───

  const ENGLISH = [
    ["tion", "S@n"], ["ough", "o"], ["augh", "O"], ["eigh", "ei"], ["igh", "ai"], ["tch", "tS"], ["dge", "dZ"], ["sch", "sk"],
    ["ch", "tS"], ["sh", "S"], ["th", "T"], ["ph", "f"], ["wh", "w"], ["ng", "N"], ["ck", "k"], ["qu", "kw"], ["gh", "x"], ["kn", "n"], ["wr", "r"],
    ["oo", "u"], ["ee", "i"], ["ea", "i"], ["ou", "au"], ["ow", "au"], ["oa", "ou"], ["oi", "Oi"], ["oy", "Oi"], ["ai", "ei"], ["ay", "ei"], ["ie", "i"], ["ey", "ei"],
    ["au", "O"], ["aw", "O"], ["ew", "yu"], ["ue", "u"], ["ar", "a"], ["or", "O"], ["er", "@"], ["ir", "@"], ["ur", "@"],
    ["a", "A"], ["e", "e"], ["i", "e"], ["o", "O"], ["u", "@"], ["c", "k"], ["j", "dZ"], ["q", "k"], ["x", "ks"], ["y", "y"],
  ];
  const LONG = { a: "ei", e: "i", i: "ai", o: "ou", u: "yu" };
  const HELD = { a: "a", e: "e", i: "i", o: "o", u: "u" };
  const WORDS = {
    the: "D@", a: "@", i: "ai", you: "yu", to: "tu", of: "Ov", is: "ez", was: "wOz", are: "a", my: "mai", me: "mi", he: "hi", she: "Si", we: "wi", be: "bi",
    no: "nou", go: "gou", so: "sou", do: "du", who: "hu", what: "wOt", your: "yO", have: "hAv", come: "k@m", one: "w@n", love: "l@v", hello: "helou", by: "bai", this: "Des", that: "DAt", they: "Dei", them: "Dem", there: "De@", eyes: "aiz",
  };
  const JAPANESE = [["shi", "Si"], ["chi", "tSi"], ["tsu", "tsu"], ["sh", "S"], ["ch", "tS"], ["ts", "ts"], ["j", "dZ"], ["r", "l"], ["c", "k"], ["q", "k"]];

  const plain = (letter) => (SOUNDS[letter] ? letter : "");

  function spellWord(word, japanese) {
    const parts = [];
    const lower = word.toLowerCase();
    if (!japanese && WORDS[lower]) return [...WORDS[lower]].map((sound) => ({ sound, hold: 1, loud: isLoud(word, 0) }));
    const silent = !japanese && /[aeiou][^aeiouwxy]e$/.test(lower);
    for (let i = 0; i < word.length;) {
      const letter = lower[i];
      let run = 1;
      while (lower[i + run] === letter) run++;
      const loud = isLoud(word, i);
      const push = (codes, hold) => [...codes].forEach((sound, k, all) => parts.push({ sound, hold: k === all.length - 1 || SOUNDS[sound].vowel ? hold : 1, loud }));
      if (letter === "r" && run > 1) { push("R", run); i += run; continue; }
      if (HELD[letter] && (japanese || run > 2)) {
        const held = !japanese && letter === "o" && lower[i + run] === "h" ? "u" : HELD[letter];
        push(held, run); i += run; continue;
      }
      if (run > 2 || (run > 1 && !HELD[letter])) { push(rule(letter, japanese) || plain(letter), run); i += run; continue; }
      if (silent && i === word.length - 3 && LONG[letter]) { push(LONG[letter], 1); i++; continue; }
      if (silent && i === word.length - 1) break;
      if (!japanese && letter === "y" && i > 0) { push(i === word.length - 1 && word.length < 4 ? "ai" : "i", 1); i++; continue; }
      if (!japanese && letter === "o" && i === word.length - 1) { push("ou", 1); i++; continue; }
      if (letter === "h" && parts.length && SOUNDS[parts.at(-1).sound].vowel && !HELD[lower[i + 1]]) { push("h", 1.5); i++; continue; }
      const [from, codes] = (japanese ? JAPANESE : ENGLISH).find(([spelling]) => lower.startsWith(spelling, i)) || [letter, plain(letter)];
      if (codes) push(codes, 1);
      i += from.length;
    }
    return parts;
  }

  function rule(letter, japanese) {
    const found = (japanese ? JAPANESE : ENGLISH).find(([spelling]) => spelling === letter);
    return found ? found[1] : "";
  }

  const isLoud = (word, i) => {
    const upper = (c) => c !== undefined && c !== c.toLowerCase();
    return upper(word[i]) && (upper(word[i + 1]) || upper(word[i - 1])) ? 1 : 0;
  };

  // ─── TIMELINE ───

  function read(text, reads = "English", pace = 1) {
    const kana = /[\u3041-\u30ff]/.test(text);
    const japanese = kana || reads === "Japanese";
    const romaji = kana ? kanaToRomaji(text) : text;
    const events = [];
    let time = 0;
    let slope = 0;
    const add = (sound, seconds, extra = {}) => { events.push({ sound, from: time, to: time + seconds / pace, loud: 0, tilt: slope, ...extra }); time += seconds / pace; };
    for (const chunk of romaji.match(/[a-zA-Z']+|[^a-zA-Z'\s]|\s+/g) || []) {
      if (/^\s+$/.test(chunk)) { add("_", 0.05); continue; }
      if (chunk === ",") { add("_", 0.18); continue; }
      if (chunk === ".") { add("_", 0.32); slope = 0; continue; }
      if (chunk === "/") { slope += 4; continue; }
      if (chunk === "\\") { slope -= 4; continue; }
      if (chunk === "-") { add("_", 0.09); continue; }
      if (chunk === "?" || chunk === "!") {
        const last = events.findLastIndex((e) => SOUNDS[e.sound].vowel);
        if (last >= 0) { events[last].rise = chunk === "?" ? 7 : 3; if (chunk === "!") events[last].loud = 1; }
        add("_", 0.2);
        continue;
      }
      if (!/^[a-zA-Z']+$/.test(chunk)) continue;
      for (const part of spellWord(chunk.replaceAll("'", ""), japanese)) {
        const spec = SOUNDS[part.sound];
        const seconds = spec.vowel ? 0.115 + (part.hold - 1) * 0.13 : (spec.trill ? 0.11 : spec.hiss ? 0.09 : 0.062) + (part.hold - 1) * 0.08;
        add(part.sound, seconds, { loud: part.loud });
      }
    }
    while (events.length && events.at(-1).sound === "_") time = events.pop().from;
    return { events, seconds: time, unread: /[\u4e00-\u9fff]/.test(text) };
  }

  return { read, SOUNDS };
})();

if (typeof module !== "undefined") module.exports = globalThis.Speech;
