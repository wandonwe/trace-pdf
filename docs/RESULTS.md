# Measured results

## 2.1.0

2027-01-01, same machine, papers and extracted runs. 6 of 1,176 open pages changed: a table and an index whose lines had run
together, four pages with plots.

| | dev 2.0.0 | dev 2.1.0 | totals only 2.0.0 | totals only 2.1.0 |
| --- | --- | --- | --- | --- |
| Block F1 | 94.2 | 94.2 | 94.3 | 94.3 |
| Exact blocks | 90.0 | 90.3 | 87.1 | 87.1 |
| Boundary F1 | 94.8 | 94.9 | 95.2 | 95.2 |
| Type macro-F1 | 74.9 | 74.6 | 72.5 | 73.2 |
| Links between fragments F1 | 86.5 | 86.5 | 78.5 | 77.9 |
| Table recall / precision | 89.5 / 89.5 | 89.5 / 89.5 | 84.6 / 75.9 | 84.6 / 75.9 |

Two figures are lower. Type on the dev pages: one page (3244 p7) was annotated before labels of figures were a type of their
own and calls the words of its plots `table`; 72 of its 87 blocks match now, 67 before. Links on the totals-only pages: about one
link, not looked into, as these pages are never opened.

**On a device** (Zotero 11.0 on macOS, 12 pages of 7 papers, translated by the reader's own services):

| | add-on 5.7.1 | with 2.0.0 | with 2.1.0 |
| --- | --- | --- | --- |
| Blocks with a translation | 357 | 281 | 302 |
| Left in the original for want of room | 10 | 19 | 7 |
| Blocks with clipped ink | 0 | 1 | 0 |

## 2.0.0

2026-12-31, same machine, papers and extracted runs. Intervals by document are wide; see the sections below.

| | dev 1.0.0 | dev 2.0.0 | totals only 1.0.0 | totals only 2.0.0 |
| --- | --- | --- | --- | --- |
| Block F1 | 90.1 | **94.2** | 94.3 | 94.3 |
| Exact blocks | 89.3 | 90.0 | 88.4 | 87.1 |
| Boundary F1 | 91.6 | **94.8** | 94.8 | 95.2 |
| Type macro-F1 | 65.8 | **74.9** | 70.8 | 72.5 |
| Links between fragments F1 | 80.0 | **86.5** | 78.0 | 78.5 |
| Table recall | 86.8 | 89.5 | 84.6 | 84.6 |
| Table precision | 62.3 | **89.5** | 62.9 | **75.9** |
| Reading order τ, text | 0.815 | 0.843 | 0.899 | 0.888 |

The totals-only pages were scored many times on the way here, and once used to choose between parts of a change. They are
the more honest column, not an independent test; that would take papers not used so far.

**Equations with numbers.** An inferred table that holds one, at the right end of its row, is no table: dev table precision
87.2 → 89.5, 20 of 1,176 open pages changed, the totals-only pages level.

**Can a language model tell whether a sentence goes on?** 90 breaks from the open papers, 50 of them false and all
linked by the rules for the words alone: 40 right halves, 40 halves of another paragraph, 10 other paragraphs. Claude
answered from the 90 characters before and the 70 after, without the key: 89 right, one true link missed, no false one
accepted. This was one model, once, on texts cut on purpose, in one sitting and not through `judgeSeams`; real breaks have
been mostly right already. No figure for whole papers exists, which is one reason why it is off by default.

## Signs of symbol fonts, and indexes

2026-12-31. In 4 of 21 open papers the publisher's font gives "¼" for an equals sign. All 168 such runs of these papers hold
nothing but signs, and none is a quarter.

| | dev before | dev after | totals only before | totals only after |
| --- | --- | --- | --- | --- |
| Table precision | 85.0 | 87.2 | 75.9 | 75.9 |
| Table recall | 89.5 | 89.5 | 84.6 | 84.6 |
| Type macro-F1 | 71.4 | **74.9** | 72.5 | 72.5 |
| Links between fragments F1 | 86.5 | 86.5 | 78.5 | 78.5 |
| Reading order τ | 0.883 | 0.885 | 0.851 | 0.851 |

The gain in types comes from one page, the index of a manual (3225 p137); the rule for indexes rests on that one document
and is held narrow for it: twenty entries at least, no shares or decimals, hardly a column of another kind. What the
signs give is not in these scores: 22 pages of open papers changed, and the text sent to the translator is now right.

**Two rules were taken out again.** A frame round a single cell was made text: the dev scores rose, and on the totals-only
pages table recall fell from 84.6 to 76.9. The annotation does call such frames tables (3101 p3). Plots with scales along
the bottom only were known on one page of one paper, and the head of a table may look the same. To find which rule did the
harm the totals-only pages were scored ten times, with parts switched on and off; the parts were chosen between by these
totals, so for this change they are no longer an independent test. No page of them was looked at.

## Does the sentence go on?

Annotated breaks are few (95 on the dev pages), so a test was made from the papers themselves: 1,424 paragraphs of 21 open
papers cut in mid-sentence, and as many wrong pairs of each kind. Share of pairs that are linked, 2026-12-31:

| | before | now |
| --- | --- | --- |
| The two halves of a paragraph (should be linked) | 90.7 | 90.7 |
| First half, then another whole paragraph | 31.2 | **16.4** |
| First half, then the second half of another | 92.3 | 92.2 |
| A finished paragraph, then anything | 0 | 0 |

These pairs are cut in the middle of a page and carry no page to look words up in; the second rule is counted on the papers:
of 1,176 open pages, 3 links are new and 4 are gone, all 7 read and right. Link F1 on the dev pages goes from 86.9 to 86.5:
one of the new links (3278 p2, "Forchheim," | "Germany)") is not in the annotation, which was not changed.
On the pages scored as totals only it goes from 78.9 to 78.5 (scored once, after the work). That is about one link; those pages
are not looked at, so whether it is a mistake or a gap in the annotation is not known.

**Not adopted: a small model.** Logistic regression on closed-class words, shapes and suffixes, trained on such pairs and
tested on papers left out, tells the right second half from another one hardly better than chance (AUC 0.59) and in no
combination improved on the rules. Whether the two words stand together elsewhere in the paper tells more (0.69).
The third line is the open problem: that two halves fit is seen from where they stand, not from their words.

## Plots are no tables

One change, scored before and after on the same machine, papers and extracted runs. 2026-12-31.

| | dev before | dev after | totals only before | totals only after |
| --- | --- | --- | --- | --- |
| Table precision | 70.8 | **85.0** | 65.7 | **75.9** |
| Table recall | 89.5 | 89.5 | 84.6 | 84.6 |
| Table F1 | 79.1 | **87.2** | 73.9 | **80.0** |
| Type macro-F1 | 68.0 | 71.4 | 70.4 | 72.5 |
| Block F1 | 94.2 | 94.2 | 94.3 | 94.3 |
| Links between fragments F1 | 86.9 | 86.9 | 78.9 | 78.9 |
| Reading order τ | 0.883 | 0.883 | 0.851 | 0.851 |

The intervals by document are wide (table F1 on the totals-only pages: 56–88 before, 66–90 after): few papers hold most of
the false tables. The totals-only pages were scored three times in this work: an earlier version, the state before, this
state. No rule was changed after a look at them.

Of 1,176 open pages the text or its treatment changed on 7. Each was looked at, and each is a plot; no real table was lost.
Speed is unchanged (median of pages with 200–499 runs 20.1–20.2 ms before, 20.0–20.3 after).

With the optional `vector-figures` as well: type macro-F1 72.5 (71.4 without this change), tables as above.

**Against a vision model.** Tables of the 140 dev pages, matched where the runs inside overlap by half. The detector is
the one that comes with rapid-layout 1.2.1 (`layout_cdla`, 7 MB, about 0.15 s a page), run locally.

| | recall | precision | F1 |
| --- | --- | --- | --- |
| Rules before | 90.0 | 75.0 | 81.8 |
| **Rules now** | 90.0 | 90.0 | **90.0** |
| Detector | 72.5 | 72.5 | 72.5 |
| Only what both find | 72.5 | 96.7 | 82.9 |
| What either finds | 90.0 | 73.5 | 80.9 |

The rules were made on these pages and the detector was not, which favours the rules; and it is a small model trained on
other papers. It says that this detector adds nothing here, not that none would.

## Unreleased, against 1.0.0

Same machine, papers and extracted runs. 2026-12-30.

| | dev 1.0.0 | dev now | totals only 1.0.0 | totals only now |
| --- | --- | --- | --- | --- |
| Block F1 | 90.1 | **94.2** | 94.3 | 94.3 |
| Block F1, by characters | 91.6 | **94.9** | 91.0 | 91.1 |
| Exact blocks | 89.3 | 90.0 | 88.4 | 87.1 |
| Boundary F1 | 91.6 | **94.9** | 94.8 | 95.2 |
| Type macro-F1 | 65.8 | 68.0 | 70.8 | 70.4 |
| Links between fragments F1 | 80.0 | **86.9** | 78.0 | 78.9 |
| Table recall / precision | 86.8 / 62.3 | 89.5 / 68.0 | 84.6 / 62.9 | 84.6 / 64.7 |
| Reading order τ, text | 0.815 | 0.841 | 0.899 | 0.888 |
| Reading order τ, cells | 0.873 | 0.934 | 0.757 | 0.856 |
| Ownership | 89.6 | 93.3 | 88.7 | 88.9 |

**The gain on the dev pages does not show on the validation pages**, whose scores stand where they stood; exact blocks,
types and the order of text are a point lower there, inside the uncertainty. The rules were found on dev pages, so the
truth for a new paper lies nearer the right-hand columns. Those pages were scored seven times during the work, as
totals. No rule was chosen by them (the last change, for a mistake seen on an open page, cost 0.1 there and stayed); the first score, no better than before, was the reason to go through changed
open pages once more. No page of a validation paper was looked at.

Signs of a wrong division that need no annotation, over all 1,733 pages:

| | open papers, 1.0.0 → now | validation papers, 1.0.0 → now |
| --- | --- | --- |
| Paragraph that begins in small letters after a full stop | 547 → 231 | 83 → 61 |
| Paragraph that ends in mid-sentence before a capital | 514 → 526 | 212 → 201 |
| Numbers of references going backwards | 30 → 1 | 50 → 47 |

The second line no longer falls on the open papers, for a reason in the mathematics textbook: text that runs into a
displayed equation now ends there, and the next paragraph begins with a capital. Counted without an equation between
(whole paragraphs of the book, a stricter count), such breaks went from 171 to 95 in the last round.

850 of 1,733 pages are divided differently, 562 of them in the mathematics textbook. Outside it, 126 are open
pages. About 100 changed open pages, some of the book among them, were gone through by eye: text under a figure or a table that had been cut into a block a line, and
entries of references cut or run together, make up most of it.

Same page, other size or other order of input (698 pages, papers of up to 100 pages): divided alike for 98 % of pages at
1.25 and 0.8 times the size (1.0.0: 91 %), 99.4 % with the runs shuffled (99.3 %).

Speed, 311 pages, three alternating runs: median 13.8 ms against 13.1 of 1.0.0 before the last round, which changed it by
less than the runs differ among themselves.

Known, and left: equations without a number are still taken for tables, and plots whose upright axis has fewer than four
numbers, and of a ragged table some columns
may be left as text (2721 p19); labels inside figures are not told from
text; in lists of terms and in cells the type of a block is often wrong. In the dev annotations, 2609 p8 marks a table
among references and 3276 p3, 3285 p3 hold an order that looks like a slip; they were not changed.

# 1.0.0

1.0.0 against the code it was cut out of (PaperMirror `e47a89b`), on the same machine, the same papers and the same
extracted runs. 2026-12-28, Node 22, two shared cores.

## Structure, against annotated pages

140 open pages (dev) and 177 pages scored as totals only (validation). One person annotated both.

| | dev before | dev 1.0.0 | validation before | validation 1.0.0 |
| --- | --- | --- | --- | --- |
| Block F1 | 90.1 | 90.1 | 94.5 | 94.3 |
| Exact blocks | 89.2 | 89.3 | 88.5 | 88.4 |
| Boundary F1 | 91.6 | 91.6 | 94.9 | 94.8 |
| Type macro-F1 | 65.7 | 65.8 | 70.5 | 70.8 |
| Links between fragments F1 | 80.0 | 80.0 | 78.3 | 78.0 |
| Table recall / F1 | 86.8 / 72.5 | 86.8 / 72.5 | 84.6 / 72.1 | 84.6 / 72.1 |
| Ownership | 89.5 | 89.6 | 88.7 | 88.7 |
| Zone contamination | 0.0 | 0.0 | 0.3 | 0.2 |

**No difference here is larger than its uncertainty** (95 % intervals by document are 4 to 9 points wide). The rewritten
rules are as good as the ones they replace, not better by this measure. 439 of 2,244 pages in 70 papers are divided
differently, 192 of them in one mathematics textbook. What was seen on the changed open pages: headings near body size
separated from their paragraph, references that ran together separated.

## Placement in a browser

Gate over real translations, Chromium, same scenes:

| | before | 1.0.0 |
| --- | --- | --- |
| Blocks placed | 415 | 415 |
| Blocks with an ink pixel at the edge / such pixels | 51 / 138 | 51 / 138 |

Chromium is stricter about edge pixels than the browsers the hosts use. Three checks fail in Chromium, before and now:
a shared source line, a watermark, and the count of real translations.

## Speed

Structure of a page, 1,733 pages, median of three alternating runs, each with the median of three passes per page:

| | before | 1.0.0 |
| --- | --- | --- |
| p50 | 15.3 ms | 15.9 ms |
| p90 | 37.4 ms | 38.6 ms |
| p99 | 65.1 ms | 68.5 ms |

About 4 % slower at the median: the room test looks at the lines around each break.

## Tests

1,780 public tests, 270 more over real pages, all passing.

## Not measured

Languages other than English papers into Chinese; scanned pages; how readers judge the translations.
