<!-- The implementer's report, unchanged. Later changes: ../PROVENANCE.md. -->
# Provenance

## What was and was not consulted

- Written by an AI model (Claude Opus 5.6) from `SPEC.md` alone, on 2026-12-28.
- Read: `SPEC.md`, `package.json` and `tsconfig.json` in this directory, and the output of `tsc`, `node` and the tests.
- One throw-away edit script of the implementer's own was written to `/tmp` and deleted; nothing else outside was touched.
- Not read, listed or searched: any other directory, repository, project document, past chat or web page.
- For completeness: the environment that started the work showed the implementer some background, namely the name and
  a short description of the surrounding project, the *titles* of its documents, and a few unrelated chat lines
  about colours. No code, algorithm or constant was in it, and nothing was taken from it.
- A language model has general knowledge from training and cannot list its origin. No code was knowingly reproduced from any
  project, in particular none from PDFMathTranslate/pdf2zh, BabelDOC, RetainPDF or MinerU. The one published algorithm used
  knowingly is the suffix automaton (textbook knowledge, Blumer et al. 1985), written out afresh.
- Constants come from the reasoning below. They were **not** fitted to a corpus; where a value was chosen between
  plausible ones, that is said. They should be checked against real papers.

`src/characters.ts` is a small internal helper (script classes, whole characters at an index) shared by three modules.

## R1 `markers.ts`

**Issuing.** Every number the source uses in a token-like way (`⟦PM3⟧`, `[pm 3]`, `PM10`, `PM2.5`) is skipped, so genuine text can
never look like the remains of a lost token. `literals` holds exact token shapes, each once. Style-marker text in a source is
not a literal, because sources may arrive with their markers already inserted.

**Repair.** One scan finds all `PM<n>` cores; the surroundings decide. Order of trust: brackets of one family on both
sides, or half of our own `⟦ ⟧`; then the bare form. Principle: a wrong repair corrupts silently, a missing one is
reported, so doubt means no repair.
- Up to 2 spaces are allowed at each place in brackets, none in the bare form (`3 PM 4` is a time).
- Bare forms may not touch a letter, digit, `_`, a hyphen leading to a word, or a decimal sign with a digit. CJK neighbours are fine.
- `[[PM3]]` is one bracket; of `((PM3))` only the inner pair is taken, since the outer is usually the author's.

**`needsOwnRequest`.** Load = sum over gaps between tokens of 2^(−words/2); true from 2, or when there are no more words than
tokens; never below 4 tokens. Half-value of two words: `a and b` still leans on its neighbour, a clause of 6 words does not
(1/8). 2 = three touching tokens, or four one word apart (2.1). 1.75 CJK characters = one word (middle of the spec's 1.5–2).

**Style markers.** A left-to-right split accepts only closed, unnested pairs. Removal works as a stack, so markers formed by
removing others go too; a split that disagrees with that removal is rejected, which gives the round-trip property.
Inner spaces, capitals and full-width letters are accepted inside `⟦ ⟧`.

**Complexity.** Linear in the text (plus entries); insertion is linear per distinct run.

**Weaknesses.** `⟦PM1⟧-⟦PM2⟧` damaged to `PM1-PM2` is not repaired. A second, damaged copy of a token stays visible. `⟦PM03⟧` is
not read as 3. A cluster of four touching citations makes a long paragraph "own request" (cost only). Other markers (`⟦u⟧`) and
other brackets (`【b】`) are kept as text, as `⟦e⟧` is genuine notation in computer science. A run is wrapped at its
first *possible* place, which need not be where it stood in the source. Token strings not made by `makePlaceholder` are unsupported.

## R2 `lineCues.ts`

**`columnMeasure`.** The outermost edge that more than "a few" lines share, with at most "a few" beyond. A few = a tenth of the lines,
at least 1. Tolerance starts at half an em (justified lines agree within that) and doubles for ragged setting. The left edge is
the same function mirrored. O(n log n).
*Badly:* with 2 lines the longer one wins; one full line above two equally short ones is taken for an outlier (then no
break is reported, the safe side); a ragged edge may come out up to about an em or two short.

**`endsOnPurpose`.** Fires when `space > word space + word + margin`.
- Widths in cells (Latin 1, CJK 2), scaled by the next line's own width. The spec's plain average would be wrong for mixed lines.
- Margin = 1.5 em (1 em noise and optical overhang, ½ em ragged) + ¼ of the word (letter widths vary by about a third; covers most
  of that for whole words). Before a small letter 6 em: four times as much.
- A word counts at least 5 letters, since short words are often tied to the next (`Fig. 3`).
- Never after hyphens, dashes, commas, opening brackets, operators, or a last word of 1–3 small letters not preceded by a
  number: function words are short, and a sentence that ends there would have a full stop. `5 mm` is a unit.
- Sizes differing by more than 10 % are different (10 against 9 pt; rounding by ½ pt at 9 pt is 6 %).

*Badly:* paragraphs whose last line is nearly full; new paragraphs starting in lower case; headings ending in a short word; verse.
A right edge that is too large (wide outliers in tiny samples) can cause false breaks.

**`isLeaderLine`.** Walks back from the page number. Dots needed: 4 before a page number (ellipsis + 1), 5 at the end (ellipsis + full stop + 1).
`…` counts 2, so the Chinese `……` (4) at a line's end is no leader. A run of two letters must stand before. Linear.
*Badly:* `Age ...... 45` in a table is identical to a contents line; underscores and dashes as leaders are not known.

**`isItemList`.** "Most" = more than half. Otherwise every line must end a clause (`. ! ? ; :`), inner ones filling at most 85 % (a wrapped line ends
short by less than a word, about 15 % of a 45-letter column), from 3 lines, or 4 when any width is missing. Commas do not count as
clause ends. A small letter after a full stop means an abbreviation. *Badly:* one full-width item spoils the third
criterion; items without punctuation need `startsItem`.

## R3 `growth.ts`

- Clearance 0.3 em: descenders are 0.2–0.25 em and, with tight leading, lie wholly below the block; the rest is a sliver of white. Floor 2 px (rounding, anti-aliasing).
- Hair 1 px (half a pixel of rounding on both boxes), or half the width of anything thinner, so vertical rules still count.
- Bound: the larger of 3 lines at 1.5 em (comfortable Chinese leading) and half the block's height.
- Steps of half a line, at most 16: each costs a layout.
- An unreadable obstacle (NaN, negative size) gives 0: it might be anywhere. Negative `left`/`top` are valid positions.

O(n). *Badly:* knows nothing of background colour or images unless they are passed as obstacles; a block overlapping
its lower neighbour by a fraction of a pixel cannot grow (as specified).

## R4 `fidelity.ts`

**Copying.** Words are compared in lower case after NFKC; each CJK character is a word, so echoes of Chinese sources are seen too. A
suffix automaton gives all maximal runs. From runs of 4 or more words it walks on over single replaced, dropped or added
words when 4 equal words follow, so at most one word in five differs. Bridged words do not count towards `minWords`. Stretches
come back in lower case and may overlap. Building and matching are linear; walking is linear for ordinary text (contrived texts could
make walks overlap; 10 000 repetitive or periodic words are tested). When a run occurs several times, one occurrence is
followed, so a bridge can be missed.

**`isEchoOf`.** 90 % of the answer and 85 % of the source in stretches of 4+; equality below 6 words. A text of numbers only
that is returned unchanged *is* an echo; the caller must know that this is right for data.

**Prose test** (`hasCopiedClause`, `foreignProse`). At least 1/6 of the words are lower case with ≤ 4 letters, and more than half are lower case (German
capitalises nouns). Words after a number count as units. Passages with year + volume/pages are references, 60 words per entry at
most. Quoted spans are removed first. If a passage fails as a whole, its sentences are tried singly. Clause = 12 words.
*Badly:* very terse sentences; a sentence in the same passage as a reference is excused; quoted prose is excused; Latin
passages in capitals; both functions are silent with fewer than 2 CJK characters in the answer.

**Length.** Size in words: a CJK character is 1/1.5 to 1/2 of a word, taken in each place so as to avoid an alarm. Cut off: under 1/3, from 30
words, unless over 40 % are numbers. Overfull: over 2×, from 8 words and 80 characters; long compounds count one word per 6
letters. *Badly:* an answer that is only half missing is not noticed, nor is source plus translation (about 2×).

**`isNameList`.** At least 3 names and 80 % of the parts name-like. Particles and degrees are closed lists. Terms are told apart by (a) a word that
returns in half of the parts (`Chest CT, Cardiac CT`) or (b) a third of the parts with an abstract-noun ending (`-ity`, `-tion` …), unless most parts show initials.
**Known failures:** `Lung Cancer, Contrast Media, Breast Tissue` passes (tested as such), as do lists of cities (`New York, Los
Angeles, San Francisco`); three members of one family are refused; undotted double initials set off by commas (`Smith, JA, …`) are refused.

**`isNonAnswer`.** Requests up to 240 characters: English and Chinese patterns with bounded gaps, needing a request verb, a word for "text", and either a
reference to the user/translation or the sentence ending there. Shells: fences, brackets and JSON without any text value
outside label fields such as `id` or `lang`. An empty answer is a non-answer. `*`, `—`, `[12]` are answers.
*Badly:* a source sentence that itself says "Please enter the text" / "请输入文本" is reported; other languages are not known.

## Reading of the specification where it was open

- "First occurrence" of a style run: the first allowed one. Two equal runs mark two places.
- Text that already carries style markers is returned unchanged by `insertStyleMarkers`.
- `stripTokens` removes `⟦PM<n>⟧` only, not style markers.
- `latinWords` returns words as written; `copiedStretches` returns them in lower case.
- `parseStyledSegments` accepts unfinalised text too.
