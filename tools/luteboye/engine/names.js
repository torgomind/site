// names.js
import { readCode, writeCode } from "./share.js";
import { WORDS } from "./words.js";

const LONG = 3;

function mixed(text) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

export function nameOf(song) {
  let mark = mixed(writeCode(readCode(writeCode({ ...song, locks: {} }))));
  const picked = [];
  while (picked.length < LONG) {
    const word = WORDS[mark % WORDS.length];
    mark = Math.floor(mark / WORDS.length);
    if (!picked.includes(word)) picked.push(word);
    else mark += 1;
  }
  return picked.join("_");
}
