# Architecture

```
            PDF.js document (from the host)
                     │
   pdf/        runs · rules · images · glyphs
                     │
   structure/  lines → paragraphs → tables → regions → reading order
                     │                     (documentStyle: facts of the whole paper; refine/: careful second looks)
   translate/  units → tokens → requests → checks → repair → cache/
                     │
   typeset/    page in the DOM        export/  PDF, archives
```

## Rules

1. **Dependencies point down this picture.** `structure` never imports `translate`; `typeset` is the only DOM code.
   `npm run check` fails on a host API, a foreign package, a cycle or DOM code elsewhere.
2. **A host is a value.** Everything platform-specific goes through `host/platform.ts`: `Platform` holds settings by
   bare key, files, paths, secrets, a log and (optionally) an HTTP transport. The engine never looks for Zotero, Gecko
   or iOS. A host calls `setPlatform()` first. Its own needs (dialogs, a library, a reader) stay in its repository.
3. **Hosts extend by registration, not by change.** `registerProviders()` adds services, `setMessages()` a language,
   `setFontSource()` the font for PDF export, `makeRefinerSet()` further refiners.
4. **Structure is pure.** The same runs give the same blocks: no clock, no random, no I/O. That is what makes the
   corpus comparison and the page cache possible.
5. **A page's cache identity is part of the interface.** Changing `structure/cacheIdentity.ts`, the identity strings in
   `continuationUnitStore.ts` / `sourceContinuity.ts` or the prompt version throws away users' translations. Say so in
   the changelog.

## What is public

Any module path is importable. Stable across a major version: `host/*`, `pdf/pdfDocumentStructure`,
`structure/pagePipeline`, `translate/translationManager`, `translate/providers/registry` and `types`,
`typeset/strictPageReplacement`, `export/translatedPdfBuilder`, `cache/cacheManager`, `types/models`. Others may change
in a minor version, with a line in the changelog.

## Tests

- `tests/unit`, `tests/integration`: run everywhere. Page fixtures are real geometry with invented words
  (`scripts/mask-fixture.py`).
- **Paper tests**: the same kind of test over the original pages. Their texts are under copyright, so they live in a
  private folder: `TRACE_PDF_PAPERS=<folder> npm run test:papers`, and `npm run gate -- --papers <folder>` in a browser.
- `npm run corpus -- --pdfs <dir> --out <dir> --compare <before> --edges --images`: every page whose structure changed.
- `npm run eval -- --gold eval/gold/dev --pdfs <dir> --cache <corpus out>`: the scores.
