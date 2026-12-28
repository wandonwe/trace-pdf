# TRACE PDF

**Reads the structure of a PDF page, translates it, and sets the translation back into the original layout.**

New text, old form: columns, tables, formulas and captions stay where the author put them, and every block can be traced
back to the text of the PDF it came from. The name is the design:

- **T**raceable evidence — each block knows the runs of text it was made of.
- **R**ule baseline — structure is read by rules, the same every time.
- **A**daptive refiners — doubtful places get a second, local look.
- **C**onfidence-gated checks — confidence decides where to look again, and a gate what may change.
- **E**ngine shared across platforms — the host is a value it is given.

It is the shared core of [PaperMirror for Zotero](https://github.com/wandonwe/PaperMirror-for-Zotero) (AGPL) and of
DuoLeaf 霜叶 for iPhone and iPad, and knows neither of them.

- **Pure TypeScript, no service of its own, no model weights.** Runs in a browser, a web view, a Gecko sandbox or Node.
- **Structure first.** Columns, paragraphs, lists, tables with and without rules, captions, formulas, references,
  running heads, reading order, sentences that go on over a column or a page.
- **Nothing is lost silently.** Formulas, citations, units and numbers travel as tokens and are checked on return; a
  block whose translation does not fit or does not hold keeps its original and says why.
- **Measured.** Every change is scored against 317 annotated pages (140 open, 177 scored as totals only).

## Use

```ts
import { setPlatform } from 'trace-pdf/host/platform';
import { readDocumentSpans, structureDocumentSpans } from 'trace-pdf/pdf/pdfDocumentStructure';

setPlatform(myHost);                                   // settings, files, secrets, HTTP — see docs/ARCHITECTURE.md
const spans = await readDocumentSpans('paper', pdf);   // `pdf`: a PDF.js document
structureDocumentSpans(spans, (_run, page, result) => console.log(page, result.blocks), { refine: 'on' });
```

There is one entry per module (`trace-pdf/<folder>/<module>`), so a program bundles only what it uses.

| Folder | What is in it |
| --- | --- |
| `host/` | what the engine asks of the program around it |
| `pdf/` | text runs, rules, images and glyph evidence out of PDF.js |
| `structure/` | from runs to blocks, tables and reading order |
| `translate/` | requests, tokens, checks, retries, services |
| `typeset/` | the translated page, laid out in the DOM over the original |
| `export/`, `cache/` | translated PDF, archives; the translation cache |
| `eval/` | scoring against annotated pages |

## Work on it

```sh
npm ci
npm test            # unit and integration tests
npm run check       # boundaries and licences
npm run build       # dist/
```

[Architecture](docs/ARCHITECTURE.md) · [Where the code comes from](docs/PROVENANCE.md) ·
[Contributing](CONTRIBUTING.md) · [Releasing](docs/RELEASING.md) · [Measured results](docs/RESULTS.md)

## Licence

[Apache-2.0](LICENSE). Shipped third-party software: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
