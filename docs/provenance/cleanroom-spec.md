<!-- The specification the clean-room side worked from, unchanged. Paths in it are those of its working directory. -->
# Clean-room functional specification — TRACE PDF modules R1–R4

Written by the specification side from product requirements, typographic first principles and the ISO 32000 text
model. It describes WHAT is needed, never how any existing program does it. The implementation side works from this
file only.

**Rules for the implementer**
- Read nothing outside this directory (except the Node/TypeScript toolchain). Do not search the web, do not open other
  repositories or folders on this machine, do not look for "how others do it".
- Do not reproduce code you remember from any project (in particular PDFMathTranslate/pdf2zh, BabelDOC, RetainPDF,
  MinerU). If a formulation comes to mind from such a source, choose a different one. Derive constants from the
  reasoning given here or your own, and say where each comes from in a comment.
- Pure TypeScript (strict, ES2022, no DOM, no dependencies). Tabs. Small functions, plain names, comments that say why.
- Deliver `src/*.ts`, `tests/*.test.ts` (node:test, node:assert/strict) and `PROVENANCE.md`: for each algorithm its
  idea, derivation, constants, complexity, and what it does badly.

Texts are academic papers (English mostly, also German/French), translated to Simplified/Traditional Chinese, or the
other way round.

---
## R1  `src/markers.ts` — tokens that carry fragile content through a translation model

Fragile content is replaced by tokens `⟦PM<n>⟧` (n ≥ 0, decimal) before a request and put back afterwards. Bold/italic
spans are wrapped in pairs `⟦b⟧…⟦/b⟧`, `⟦i⟧…⟦/i⟧`. (The syntax is fixed: it is in stored data and prompts.)

```ts
export interface PlaceholderEntry { token: string; original: string }
export function makePlaceholder(index: number): string;
/** Issues tokens that cannot be confused with token-like text already in `text`. */
export class TokenIssuer { constructor(text: string); issue(original: string): string; readonly entries: PlaceholderEntry[]; /** token-shaped text already in the source, to be protected first */ readonly literals: readonly string[] }
/** Repairs a model's damaged spelling of ISSUED tokens; never invents or duplicates one. */
export function repairTokens(text: string, entries: readonly PlaceholderEntry[]): string;
export interface TokenReport { ok: boolean; missing: string[]; unexpected: string[] }
export function checkTokens(text: string, entries: readonly PlaceholderEntry[]): TokenReport;
export function restoreTokens(text: string, entries: readonly PlaceholderEntry[]): string;
export function stripTokens(text: string): string;           // each token → one space
/** Is this paragraph better sent alone than in a batch, because of its tokens? */
export function needsOwnRequest(maskedText: string): boolean;

export interface StyleRun { text: string; style: 'b' | 'i' }
export interface StyledSegment { text: string; style: 'b' | 'i' | null }
export function stripStyleMarkers(text: string): string;
export function insertStyleMarkers(text: string, runs: readonly StyleRun[] | undefined): string;
export function finalizeStyleMarkers(text: string): string;
export function parseStyledSegments(text: string): StyledSegment[];
```
Requirements
1. Models damage tokens: other brackets (`【PM3】 [PM3] [[PM3]] (PM3)`), inner spaces, full-width letters/digits, lower
   case, or bare `PM3`. Repair only a token that was issued and is absent in its exact form; at most one repair per
   token; prefer bracketed damage over a bare form. `PM1` inside `PM10`, `PM2.5` (air quality!) or a longer word is never
   a damaged token. Parenthesised `(PM3)` counts as bracketed only when token 3 was issued and missing.
2. `missing`: issued, and still absent after repair. `unexpected`: exact-form tokens in the text never issued.
   Order is free (languages reorder), repetition of an issued token is not reported.
3. Restoring puts the original back verbatim for every occurrence, including originals containing `$&` or text that looks
   like another token (no double substitution: restore in one pass). A damaged token that could be repaired is restored.
4. `needsOwnRequest`: a model loses tokens when they are many AND closely packed relative to words, or when nearly the
   whole paragraph is tokens. Design a score from the masked text alone (counts, words between tokens, adjacency). No word
   lists. It must be false with fewer than 4 tokens; true for `where ⟦PM0⟧ is ⟦PM1⟧, ⟦PM2⟧ and ⟦PM3⟧ are ⟦PM4⟧`; false for a
   200-word paragraph with 5 citations spread over it.
5. Style markers are decoration: any unbalanced, crossed, nested or unknown state → all markers stripped, text kept.
   Whitespace-only pairs vanish. Insertion wraps the first occurrence of each run that is not inside another wrapped run
   and does not contain/overlap a token; longer runs first; a run that begins or ends inside a word is skipped ("in" must
   not mark "within"); CJK has no word boundaries. `parseStyledSegments(finalizeStyleMarkers(x))` concatenated equals the
   text without markers, always.

---
## R2  `src/lineCues.ts` — where one paragraph ends, seen from single lines

A paragraph on paper is a sequence of lines broken by a greedy or optimal line breaker: a word goes to the next line only
when it does not fit. Hence the physical test for a paragraph end: **if the first word of the next line would have
fitted in the space left on this line, the break was made on purpose.** True for justified and ragged setting alike.

```ts
export interface LineBox { text: string; left: number; right: number; fontSize: number }
/** Width of the space the line breaker had: a robust right edge for lines of one column. */
export function columnMeasure(lines: readonly LineBox[]): { left: number; right: number };
/** Was the break between `line` and `next` made on purpose? `right`: the column's right edge. */
export function endsOnPurpose(line: LineBox, next: LineBox, right: number): boolean;
/** A table-of-contents line: words, a run of leaders, a page number (or the leaders at the line's end). */
export function isLeaderLine(text: string): boolean;
export type ItemTest = (line: string) => boolean;
/** Do these lines form a list or an index rather than wrapped prose? `startsItem` recognises an item's first line. */
export function isItemList(lines: readonly { text: string; fill?: number }[], startsItem: ItemTest): boolean;
```
Requirements
1. `endsOnPurpose`: estimate the next line's first word's width from that line's own average advance (its width / its
   characters; CJK: one character is a "word"), plus a word space. Demand a safety margin so that measurement noise,
   a slightly narrower ragged line, or a hyphenation the breaker declined (long words!) do not fire: state your margin.
   Never when `line` ends with a hyphen that splits a word, or with a comma/opening bracket/`and`-like dangling end you
   can justify without a word list; when `next` begins in lower case the margin must be much larger, as the sentence
   evidently goes on. Lines of clearly different font size: false (another cue handles that).
   One column's `right` may be a bad guess: when the line passes `right`, return false.
2. `columnMeasure`: robust against a few long outliers (a formula, a running title) and against many short lines.
3. `isLeaderLine`: dots, spaced dots, middle dots, ellipsis characters, at least a visible run (justify), with words before
   it. An ellipsis in a sentence ("and so on...") or "p<.001 ...... n.s." table filler with no words: false.
4. `isItemList`: at least 2 lines. True when most lines start items or most are leader lines. Also true for ≥ 3 lines that
   each end a sentence/clause on their own although they leave space on the line (`fill` = line width / measure; when
   absent rely on the endings alone and be stricter). Wrapped prose, where only the last line ends freely, must be false
   even if one or two inner lines happen to end in a full stop.

---
## R3  `src/growth.ts` — room to grow for a translated block

A translation may need more lines than the original. It may grow into empty paper below it, never sideways (space
beside a paragraph may be a column gutter), never onto something else.

```ts
export interface Box { left: number; top: number; width: number; height: number }   // CSS px, y down
export function roomBelow(box: Box, obstacles: readonly Box[], page: { width: number; height: number }, fontPx: number): number;
/** Heights to try, smallest first, last = height + room. */
export function growthSteps(height: number, room: number, fontPx: number): number[];
```
Requirements
1. Obstacles matter only where they overlap the box horizontally by more than a hair, and only if they reach below the
   box's bottom edge; one that already overlaps the bottom edge gives 0. Keep a clearance proportional to the type size
   (descenders of the last line must not touch the next ascender: derive it), with a small floor. Same at the page's foot.
2. Growth is bounded by what reads as the same paragraph in the same place: justify a bound in lines and in proportion
   to the block (short blocks: at least about three lines; tall ones about half their height).
3. O(n) in the obstacles. NaN/negative input → 0. `growthSteps` gives few steps (≤ 32), none when room ≤ 0.

---
## R4  `src/fidelity.ts` — is this answer a translation of that source?

```ts
export function latinWords(text: string): string[];
export function cjkCount(text: string): number;
/** Stretches of the answer copied from the source, as word sequences (case, punctuation, spacing ignored). */
export function copiedStretches(source: string, answer: string, minWords: number): string[];
/** The answer is, as a whole, the source again. */
export function isEchoOf(source: string, answer: string): boolean;
/** Answer into Chinese that still carries a clause copied from the source. */
export function hasCopiedClause(source: string, answer: string): boolean;
/** Untranslated Latin prose (not data, names, references) left in an otherwise Chinese answer. */
export function foreignProse(answer: string, minWords?: number): string[];
/** Much too short to be the whole translation. */
export function looksCutOff(source: string, answer: string): boolean;
/** Much too long: it swallowed text that was given as context only. */
export function looksOverfull(source: string, answer: string): boolean;
/** A list of persons: may stay in Latin letters. */
export function isNameList(text: string): boolean;
/** Instead of translating, the model asked for the text, or returned an empty envelope. */
export function isNonAnswer(answer: string): boolean;
```
Requirements
1. Copying is a matter of word ORDER: find maximal runs of consecutive words of the answer that occur consecutively in the
   source (index the source's word positions; linear-ish time; sources up to 10 000 words). Do not use character-bigram
   similarity nor a global similarity ratio. One differing word inside a long run (a corrected typo, a dropped article) may be
   bridged.
2. `isEchoOf`: nearly all words of the answer lie in copied stretches and they cover nearly all of the source; for texts under
   about six words only an exact match (ignoring case/punctuation) counts.
3. `hasCopiedClause` needs some Chinese in the answer and a copied stretch long enough to be a clause (about a dozen words) that is
   prose: not a list of names, not mostly numbers/units/abbreviations, not a title in quotation marks or a reference
   (year + volume/pages).
4. `foreignProse`: Latin runs between CJK text (allow digits and light punctuation inside) that read as sentences: justify
   a measure that separates "The results showed that patients with …" from "SOMATOM Force, Siemens Healthineers, Forchheim,
   Germany" and from "120 kVp 100 mAs 0.6 mm" (e.g. the share of lower-case words of ≤ 4 letters: function words are short
   and frequent in every European language — no word list needed). Default minWords 10.
5. `looksCutOff`: English→Chinese keeps roughly 0.3–0.6 characters per source character, Chinese→English grows; short sources vary
   wildly. Compare information, not characters: a source word ≈ 1.5–2 CJK characters. Only for sources of at least ~30 words (or
   ~60 CJK characters); fire below about a third of the least plausible size. Sources that are mostly numbers: false.
6. `looksOverfull`: the reverse, above about twice the most plausible size, from 8 words up, and never under 80 characters.
7. `isNameList`: ≥ 3 parts separated by commas/semicolons/`and`/`&`/`und`/`et`; nearly every part 2–5 words that look like names
   (initials, particles such as van/de/der, hyphens, diacritics, degrees and footnote marks allowed); no e-mail/URL; ≤ 300
   characters. "Contrast, Resolution, and Noise" (single words) is not one; "Image Quality, Radiation Dose, Contrast Media"
   looks like one word-wise: find a cue (initials, repetition of name-like rarity …) or document the failure.
8. `isNonAnswer`: short requests for input in English/Chinese (please send/provide/paste the text, 请提供原文 …), or JSON/markdown
   shells holding no text. A real translation beginning with "请" (instructions to patients: "请勿移动") is not one.

Every function must be total (any string, empty included), deterministic and free of catastrophic regular expressions.
Test each numbered requirement, including the negative cases, and property tests (random strings) for R1.3, R1.5 and totality.
