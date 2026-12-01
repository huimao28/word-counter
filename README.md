# Fastest Top-10 Word Counter

Finds the 10 most frequent words in a large text, as fast as possible. Pure
TypeScript, Node.js 22, standard library only.

## Usage

The program reads the single `<id>.in` file in `MAKEFUN_INPUT_DIR`
(`/input`) and writes its answer to `<id>.out` in `MAKEFUN_OUTPUT_DIR`
(`/output`):

```sh
MAKEFUN_INPUT_DIR=input MAKEFUN_OUTPUT_DIR=out node main.ts
```

A word is a maximal run of ASCII letters (a-z, A-Z); every other byte
separates words. Words are compared case-insensitively and printed in lower
case. Output is up to 10 lines, each `word count`, sorted by count highest
first; equal counts are sorted by word in byte order. Fewer than 10 distinct
words prints them all; no words prints nothing.

## Method

- One pass over the input bytes. Uppercase letters are lowercased in place,
  so stored word bytes are already lowercase.
- Words are never turned into strings while counting: a custom
  open-addressing hash table stores (hash, offset, length, count) pointing
  into the input buffer, so a repeated word costs one hash probe and no
  allocation. Only the final 10 words are materialised as strings.
- Top-10 selection is a single linear scan keeping a sorted 10-slot array.

## Results

- Public examples: 6/6, `grade-local` score 100, checks 100/100.
- 88 fuzz cases against an independent brute-force reference: 0 failures.
- CPU time (best of 5, this machine, including ~130 ms Node start-up):
  5 MiB natural text 413 ms, 1.4 MiB / 250k distinct words 354 ms,
  3 MiB random words 336 ms, 1 MiB mixed-case 297 ms, 1 MiB
  separator-dense 309 ms, 1 MiB non-ASCII dense 247 ms.
  2M distinct words (11.5 MiB) in 821 ms wall; 64 MiB natural text in
  1.8 s wall.
