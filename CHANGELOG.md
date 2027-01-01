# Changelog

## 2.1.0 — 2027-01-01

Tables and figures as 2.0.0 left them on a real device: 12 pages translated in Zotero. 2.0.0 itself was not released:
whoever comes from 1.0.0 finds the larger changes under 2.0.0 in CHANGELOG.md.

**Pages that are divided differently are translated again** the next time they are opened: 6 of 1,176 pages of the open
papers against 2.0.0. No identity string changed, and no member of a stable module was taken away.

- Closely set tables keep their rows: a heading back at the margin no longer joins the indented label above it, and the
  last rows of a table belong to it though they hold no numbers ("NA | NA | NA").
- The words round a plot are labels of their own: names of groups, the name of the axis and the next panel's title no
  longer read as one paragraph, and the numbers of the axis stay as printed.
- A label of a figure may widen over blank paper at its own size before it is made smaller or stays in the original.
- The head of a column has the paper under it again when a tall cell of another column begins beside it.
- Code that nothing used was taken out; what comes out for a page is the same. Gone from modules that are not on the stable
  list: the older flow layout in `typeset/pageLayout` (`resolveColumnFlow`, `laneOf`, `translatedFontSize` and their like),
  `mapFetchFailure`, `isMarginSidebar`, `explanationLanguageName`, `PageRun.protectedFor`, `ProviderKind`,
  `RequestScheduler.pendingCount`, `chunkByModules`.

## 2.0.0 — 2026-12-31

Pages are divided anew, sentences are followed further, and papers are translated into six languages. Against 1.0.0 on 140
annotated pages: paragraphs 90.1 → 94.2, sentences joined over a break 80.0 → 86.5, tables found that are tables 62.3 →
89.5 (F1, F1, precision). On 177 pages of other papers, scored as totals only: 94.3 → 94.3, 78.0 → 78.5, 62.9 → 75.9. The
first figures are from pages the rules were made on; the second are nearer to what a new paper will show.

**For hosts.** No function was taken away and no identity string changed. The version is a major one because output is
interface here: many unchanged pages give other blocks than in 1.0.0, and their paragraphs are translated again.

- **A language model as a witness, off by default** (`translate/seamJudge`, `TranslationDeps.judgeSeams`): where a column or
  a page ends in mid-sentence, a model may be asked which text goes on with it. It picks from what the page offers; any
  other answer, an error or twelve seconds of silence leave the decision to the rules. A host that does not give
  `judgeSeams` sends nothing. One that does sends the ends and beginnings of a few paragraphs to its own service, about
  1,000 characters on two pages of five.
- An equation with its number at the end of the row is no table, though text runs round it.

### Structure of the page

**Pages that are divided differently are translated again** the next time they are opened; what did
not change is taken from the cache as before. No identity string changed.

- **Reading order from geometry** (`structure/pageFlow`): two blocks are compared by what stands between them, not by the
  number of their column. Lines are put in this order before they become paragraphs, blocks once more at the end.
  Pages with text in two columns over references in three, margins, lists of terms and tables set sideways are read
  as they stand.
- **Text is no table** (`structure/runningText`): a table ends where the text under it begins; references are never cells,
  on a page that holds other text too.
- **Columns from the blocks** (`structure/columnStamps`): the page-wide vote is corrected once the blocks stand, so a
  sentence that goes on in the next column is found.
- Sentences are followed across a break after a word that ends none ("showing a" | "C-statistic").
- Captions of supplements ("Table S2.", "eFigure 1", "Supplementary Table 3"); tables wider than their caption.
- Numbered headings ("3.2. Lack of …") and names of sections on a line of their own.
- A line that came in two pieces is put together again; a step in size before a new sentence ends a paragraph.
- Text that runs to the foot of a full page is translated: its last two lines were taken for a running foot and stayed
  in the original language.
- Columns with a figure across them are read past it, or not, as their sentences go on.
- A sentence is followed past a box, a note in small type, or the names and numbers of a figure, to the next column or
  page. Its two halves are translated together.
- "Table 2 and Supplemental Table 3 show …" is text, no caption; nor is a line of a list of tables. Notes under a table
  ("Values are n (%).", "HU Hounsfield unit; …") are typed as part of it.
- **One size for every page** (`structure/pageScale`): a page is brought to a body size of 10 pt before it is divided, and
  back after. Rules in points were set on papers of about that size; a paper set smaller or larger was treated otherwise.
- **Aligned equations are no table**: found by its alignment alone, without a caption above or below it, and with hardly
  anything but mathematics in it, such a "table" becomes formulas of the page. Results ("AUC = 0.80") are no mathematics.
- **Signs of publishers' symbol fonts are read as what the page shows** (`pdf/symbolRuns`): "P ¼ 0.011" is "P = 0.011", so
  too plus and brackets; before, the translator was given the wrong sign. Paragraphs that hold one are translated again.
- The number of an equation is known when its brackets are set in a font of their own ("(5:7)").
- **An index is no table** (`structure/indexTables`): its entries are a list, each translated for itself.
- **The paper itself says whether a sentence goes on** (`translate/sourceContinuity`): "from Canon" | "Medical Systems" are
  one sentence when these pages write the two words together elsewhere. A word that opens sentences ("However", "The")
  no longer continues one. A page that opens with a name looks at the page before it, so both halves know of each other.
- **A plot is no table** (`structure/scaleAxes`, `structure/plotTables`): on the axis of a plot a number stands where its
  value says, at even steps or at powers of ten. A table found by its alignment alone, without a caption over it, whose
  numbers are mostly those of such scales becomes a figure: its numbers stay as printed, its words are labels.
- **Numbered equations are set apart first**, on every page that has them. Their pieces no longer join the sentences
  around them or make a table.
- Type sizes are compared as they are, not to the half point (`structure/sizeVote`): a bold heading at 9.2 over text at
  9.8 is a paragraph of its own. `SourceBlock.fontSize` is therefore no longer a multiple of 0.5.
- The words of a justified line stay together where the lines above and below run across the space; what touches is one
  word ("67%" | ")").
- A paragraph that stands at the same place on three pages, text over it and under it, is read in its place, not as a
  running head before the title.

### Languages

`translate/targetLanguages`: Japanese, Korean, German and French beside Chinese and English.

- An answer is checked in its own script: Chinese is no Japanese, English handed back is no German. Numbers written as
  words and words that deny are known in each; German and French keep the decimal point of the source.
- Explanations are asked for in the target language, under headings in it. They were in Chinese before, whatever was chosen.
- The room of a paragraph is counted in the letters of the language: a German text was asked to shrink to half of what fits.
- German and French run a fifth longer than their source: their pages are set at 86 % of its size, where the system's sans
  looks as large as a paper's serif, with lines as close as 1.2; a heading of one line may go on to the edge of its column.
- An exported page never divides a number ("15." | "5%").
- `buildStrictPage({ lang })` sets the page's language: its fonts, and words divided at the end of a line (page.css).
- Exported pages: a word with an accent or in Korean is not broken; nor is a French colon parted from its word.

### Export to PDF

- A paragraph that has room is no longer left in the original because a full stop or a bracket hung beyond its edge; the
  marks are kept inside instead.
- The caption of a table is exported in translation, as that of a figure.
- No line begins with a full-width closing mark or ends with an opening one: the list held their half-width forms only.

## 1.0.0 — 2026-12-28

First version of its own. The engine was part of PaperMirror for Zotero until 5.7.1 / 6.0 (see docs/PROVENANCE.md).

New, written for this version from specifications (docs/provenance):

- **Paragraph ends** are judged by the room a line leaves: if the next word would have fitted, the break was meant.
  Replaces a comparison with the page's median line width.
- **Tokens** (`translate/markers`): one-pass restore, repair of damaged tokens only on proof, style marks that always
  round-trip.
- **Fidelity checks** (`translate/fidelity`): copying is found by word order (suffix automaton) instead of similarity.
- **Growth** (`typeset/growth`): a translation takes empty paper below its block, never beside it.

Hosts: settings by bare key, `registerProviders()`, `setMessages()`, `setFontSource()` with a loader,
`EngineError` (was `PaperMirrorError`).

Measured against the code it replaces: docs/RESULTS.md.
