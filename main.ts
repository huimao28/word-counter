// Fastest top-10 word counter (make.fun, node22).
//
// Reads the single <id>.in file in MAKEFUN_INPUT_DIR (/input), counts ASCII
// words case-insensitively, writes the 10 most frequent words with counts to
// <id>.out in MAKEFUN_OUTPUT_DIR (/output), one "word count" line each,
// sorted by count descending, ties by word in byte order.
//
// Speed design:
// - One pass over the input bytes. A-Z is lowercased in place, so the stored
//   word bytes are already lowercase and need no string work later.
// - Words are never turned into strings while counting: a custom
//   open-addressing hash table stores (hash, offset, length, count) into the
//   input buffer itself, so a repeated word costs one hash probe and no
//   allocation. Only the final 10 words are materialised as strings.
// - Top-10 selection is a single linear scan keeping a sorted 10-slot array.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Byte classes: 0 = separator, 1 = lowercase letter, 2 = uppercase letter.
const CLS = new Uint8Array(256);
for (let c = 97; c <= 122; c++) CLS[c] = 1;
for (let c = 65; c <= 90; c++) CLS[c] = 2;

const FNV_BASIS = 2166136261;
const FNV_PRIME = 16777619;

const files = readdirSync(INPUT_DIR);
let inName = '';
for (const f of files) {
  if (f.endsWith('.in')) {
    inName = f;
    break;
  }
}
const id = inName.slice(0, -3);
const buf = readFileSync(join(INPUT_DIR, inName));
const n = buf.length;

// ---- hash table: (hash, offset, length, count), open addressing ----
let cap = 1024;
let mask = cap - 1;
let hashes = new Uint32Array(cap);
let offs = new Int32Array(cap);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let occ = new Uint8Array(cap);
let used = 0;

function wordsEqual(aOff: number, bOff: number, len: number): boolean {
  for (let j = 0; j < len; j++) {
    if (buf[aOff + j] !== buf[bOff + j]) return false;
  }
  return true;
}

function grow(): void {
  const ncap = cap * 2;
  const nmask = ncap - 1;
  const nh = new Uint32Array(ncap);
  const no = new Int32Array(ncap);
  const nl = new Int32Array(ncap);
  const nc = new Int32Array(ncap);
  const nocc = new Uint8Array(ncap);
  for (let i = 0; i < cap; i++) {
    if (occ[i] === 0) continue;
    let j = hashes[i] & nmask;
    while (nocc[j] !== 0) j = (j + 1) & nmask;
    nocc[j] = 1;
    nh[j] = hashes[i];
    no[j] = offs[i];
    nl[j] = lens[i];
    nc[j] = counts[i];
  }
  cap = ncap;
  mask = nmask;
  hashes = nh;
  offs = no;
  lens = nl;
  counts = nc;
  occ = nocc;
}

function addWord(start: number, len: number, h: number): void {
  let idx = h & mask;
  for (;;) {
    if (occ[idx] === 0) {
      occ[idx] = 1;
      hashes[idx] = h;
      offs[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      used++;
      if (used * 10 > cap * 7) grow();
      return;
    }
    if (hashes[idx] === h && lens[idx] === len && wordsEqual(offs[idx], start, len)) {
      counts[idx]++;
      return;
    }
    idx = (idx + 1) & mask;
  }
}

// ---- single scan: lowercase in place, hash each word as it is read ----
let start = -1;
let h = 0;
for (let i = 0; i < n; i++) {
  const c = buf[i];
  const k = CLS[c];
  if (k === 0) {
    if (start >= 0) {
      addWord(start, i - start, h);
      start = -1;
    }
  } else {
    if (start < 0) {
      start = i;
      h = FNV_BASIS;
    }
    if (k === 2) buf[i] = c + 32;
    h = Math.imul(h ^ (c | 32), FNV_PRIME) >>> 0;
  }
}
if (start >= 0) addWord(start, n - start, h);

// ---- top 10: linear scan, sorted 10-slot array (count desc, word asc) ----
function wordLess(a: number, b: number): boolean {
  // Is the word in slot a smaller (byte order) than the word in slot b?
  const la = lens[a];
  const lb = lens[b];
  const m = la < lb ? la : lb;
  const oa = offs[a];
  const ob = offs[b];
  for (let j = 0; j < m; j++) {
    const d = buf[oa + j] - buf[ob + j];
    if (d !== 0) return d < 0;
  }
  return la < lb;
}

function better(a: number, b: number): boolean {
  // Does slot a rank ahead of slot b?
  if (counts[a] !== counts[b]) return counts[a] > counts[b];
  return wordLess(a, b);
}

const top: number[] = [];
for (let i = 0; i < cap; i++) {
  if (occ[i] === 0) continue;
  if (top.length < 10) {
    let p = top.length;
    while (p > 0 && better(i, top[p - 1])) {
      top[p] = top[p - 1];
      p--;
    }
    top[p] = i;
  } else if (better(i, top[9])) {
    let p = 9;
    while (p > 0 && better(i, top[p - 1])) {
      top[p] = top[p - 1];
      p--;
    }
    top[p] = i;
  }
}

let out = '';
for (const s of top) {
  out += buf.toString('latin1', offs[s], offs[s] + lens[s]) + ' ' + counts[s] + '\n';
}
writeFileSync(join(OUTPUT_DIR, id + '.out'), out);
