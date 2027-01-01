# Where the code comes from

TRACE PDF was cut out of [PaperMirror for Zotero](https://github.com/wandonwe/PaperMirror-for-Zotero) (AGPL-3.0-or-later)
on 2026-12-28, at commit `e47a89b`. This page states why it may be under Apache-2.0, what was left out or written again, and what
is not certain.

## Right to relicense

PaperMirror's history (996 commits) has one human author, Dongwei Wang, who also owns this repository; the other
commits were made at his request with AI tools (Claude, Codex) working in his repository. There are no outside contributors. He licenses the
modules listed below under Apache-2.0 here; the same files stay under AGPL-3.0-or-later in PaperMirror's history.
This repository starts with a fresh history, so that no commit of it contains the code named under "Kept out".

## How it was checked

1. Every statement of origin ever added to PaperMirror's source, in all of its history (`移植自`, `ported from`,
   `参照`, …), its notices and its design notes was listed. A file that called itself a port was treated as restricted,
   whatever its licence and however much it had changed.
2. The sources were compared with full copies of PDFMathTranslate, PDFMathTranslate-next, BabelDOC, MinerU,
   RetainPDF, zotero-pdf2zh, zotero-pdf-translate, zotero-plugin-template, zotero/reader, Read Frog and
   old-immersive-translate: runs of 8 equal words, long string and number constants, regular expressions. Outside the files below,
   the matches were URLs, model names, CSS and idioms.
3. `npm run check` looks for the marks of the known ports on every push.

## Kept out

These stay in PaperMirror, under its licence and with their notices, and are not in any release of the engine.

| In PaperMirror | Origin | Licence |
| --- | --- | --- |
| `reader/glyphFormula.ts` | PDFMathTranslate `converter.py::vflag`, BabelDOC `formular_helper` | AGPL-3.0 |
| `reader/blockBuilder.ts` (character path) | uses the above | AGPL-3.0 |
| `translation/providers/{bingFree,googleFree,freeEngineUtils}.ts` | old-immersive-translate | MPL-2.0 |

## Written again

The replacements were written by an implementer (an AI model in a fresh context) that was given only the
[specification](provenance/cleanroom-spec.md) and no access to the old code, the repositories above or the web; its
[report](provenance/cleanroom-report.md) names the basis of each algorithm and constant. The specification was written from requirements
and from the line-breaking and PDF text models, by the side that had read the old code.

| New module | Replaces in PaperMirror | Origin of the old one |
| --- | --- | --- |
| `translate/markers.ts` | `reader/styleRuns.ts`; tokens, variants and risk score of `reader/formulaGuard.ts` | BabelDOC (AGPL-3.0), RetainPDF (MIT) |
| `translate/fidelity.ts` | `translation/residueRules.ts`; parts of `translationValidation.ts`, `responseValidator.ts` | RetainPDF (MIT) |
| `structure/lineCues.ts` | short-line, leader and list rules of `reader/paragraphHeuristics.ts` | BabelDOC (AGPL-3.0), MinerU |
| `typeset/growth.ts` | `computeExpansionAllowance` in `ui/strictPageReplacement.ts` | BabelDOC (AGPL-3.0) |

Changed afterwards, against real pages, by the side that wired the modules in:

- `lineCues`: a type size up to a fifth larger is judged too (a 10.5 pt heading over 9 pt text); a comma with a footnote mark
  continues a list; without a full stop before a small letter, or after a semicolon, a line never ends a paragraph.
- `growth`: steps of 0.1 em and at least 1.25 px instead of half a line.
- `fidelity`: sentences in Title Case; names followed by a title are not a list of names.

The choice of the column edge around a line and the test for centred lines (`structure/spanBlockBuilder.ts`,
`measureAround`, `centred`) are new as well.

## Ideas taken from elsewhere

No code, but the idea was seen there first and is acknowledged with thanks:

- [RetainPDF](https://github.com/wxyhgk/retain-pdf) (MIT): separate lanes for hard blocks, a plain-text retry, reasons kept per
  untranslated block, terms remembered within a document, one base type size per page.
- [BabelDOC](https://github.com/funstory-ai/BabelDOC) (AGPL-3.0): the thought of a staged document model; that growth should come before
  shrinking.
- [Read Frog](https://github.com/mengxi-ream/read-frog) (GPL-3.0): explaining a selected sentence; a list of ready-made services.
- The vendors' API references for `translate/providers`.

- T. M. Breuel, *High Performance Document Layout Analysis* (2003): the two relations between text lines, "above" and "left of
  with nothing across between them", and sorting by them. `structure/pageFlow` was written from that description; the other
  rules there, and all its constants, come from pages looked at here.

## New after 1.0.0

Written in this repository for it, no counterpart in PaperMirror: `structure/pageFlow.ts`, `structure/runningText.ts`,
`structure/columnStamps.ts`, `structure/captionLabel.ts`, `structure/floatNotes.ts`,
`structure/pageScale.ts`, `structure/sizeVote.ts`.

## Not certain

- Large parts were written with AI models. No match with other projects was found beyond those above, but absence of a match is
  not proof, and the protection of AI-written code differs between countries.
- The specification was written by a side that knew the old code, and the implementer's model may have seen public
  repositories in training. The method lowers the risk; it is not a court's finding.
- Unit tests quote single sentences and headings of papers, and translations of them, to name the case they guard.

## File by file

| Here (`src/`) | PaperMirror (`src/`) | First commit there |
| --- | --- | --- |
| `cache/cacheManager.ts` | `cache/cacheManager.ts` | 69315f3 2026-08-07 |
| `cache/cacheSchema.ts` | `cache/cacheSchema.ts` | 69315f3 2026-08-07 |
| `eval/bootstrap.ts` | `eval/bootstrap.ts` | eb8ed00 2026-12-06 |
| `eval/config.ts` | `eval/config.ts` | 8e3b52e 2026-12-06 |
| `eval/gold.ts` | `eval/gold.ts` | fa6a63d 2026-12-02 |
| `eval/governance.ts` | `eval/governance.ts` | f120858 2026-12-06 |
| `eval/lint.ts` | `eval/lint.ts` | 02d8e10 2026-12-19 |
| `eval/prelabel.ts` | `eval/prelabel.ts` | fa6a63d 2026-12-02 |
| `eval/retest.ts` | `eval/retest.ts` | a95dd34 2026-12-06 |
| `eval/score.ts` | `eval/score.ts` | fa6a63d 2026-12-02 |
| `export/corpusJsonl.ts` | `export/corpusJsonl.ts` | d0c08fc 2026-09-08 |
| `export/jsonlWriter.ts` | `export/jsonlWriter.ts` | d0c08fc 2026-09-08 |
| `export/pageArchive.ts` | `export/pageArchive.ts` | 8539060 2026-09-16 |
| `export/structureMatch.ts` | `export/structureMatch.ts` | d0c08fc 2026-09-08 |
| `export/textWrap.ts` | `pdfgen/textWrap.ts` | 69315f3 2026-08-07 |
| `export/translatedPdfBuilder.ts` | `pdfgen/translatedPdfBuilder.ts` | 69315f3 2026-08-07 |
| `host/abortPolyfill.ts` | `utils/abortPolyfill.ts` | 69315f3 2026-08-07 |
| `host/credentialStore.ts` | `security/credentialStore.ts` | 69315f3 2026-08-07 |
| `host/languageDetector.ts` | `utils/languageDetector.ts` | 69315f3 2026-08-07 |
| `host/logSanitizer.ts` | `security/logSanitizer.ts` | 69315f3 2026-08-07 |
| `host/logger.ts` | `utils/logger.ts` | 69315f3 2026-08-07 |
| `host/messages.ts` | `utils/l10n.ts` | 69315f3 2026-08-07 |
| `host/platform.ts` | `platform/platform.ts` | 817aeca 2026-12-19 |
| `host/prefs.ts` | `utils/prefs.ts` | 69315f3 2026-08-07 |
| `pdf/embeddedFontSymbols.ts` | `reader/embeddedFontSymbols.ts` | 2044ee2 2026-10-30 |
| `pdf/imageObstacles.ts` | `reader/imageObstacles.ts` | 72b988b 2026-08-09 |
| `pdf/legacyPdfSymbols.ts` | `pdfgen/legacyPdfSymbols.ts` | 00f02b9 2026-09-18 |
| `pdf/legacyTextEncoding.ts` | `reader/legacyTextEncoding.ts` | f23c192 2026-09-29 |
| `pdf/overlayGeometry.ts` | `reader/overlayGeometry.ts` | d6ed6f1 2026-10-28 |
| `pdf/pageOrigin.ts` | `reader/pageOrigin.ts` | 6f09894 2026-11-29 |
| `pdf/pdfDocumentStructure.ts` | `reader/pdfDocumentStructure.ts` | c8562fe 2026-12-19 |
| `pdf/spanTypes.ts` | `reader/spanTypes.ts` | 5a39703 2026-12-01 |
| `pdf/symbolFontSemantics.ts` | `reader/symbolFontSemantics.ts` | 2044ee2 2026-10-30 |
| `pdf/tableBorders.ts` | `reader/tableBorders.ts` | 76b3329 2026-09-12 |
| `pdf/textContentRect.ts` | `reader/textContentRect.ts` | c8562fe 2026-12-19 |
| `structure/abbreviationTable.ts` | `reader/abbreviationTable.ts` | 99275a5 2026-09-16 |
| `structure/bodyColumnContinuity.ts` | `reader/bodyColumnContinuity.ts` | 2044ee2 2026-10-30 |
| `structure/cacheIdentity.ts` | `reader/cacheIdentity.ts` | 707832d 2026-11-29 |
| `structure/captionOwnership.ts` | `reader/captionOwnership.ts` | 7fe54bf 2026-09-16 |
| `structure/collapsedTextCopies.ts` | `reader/collapsedTextCopies.ts` | f23c192 2026-09-29 |
| `structure/compositePlotGuard.ts` | `reader/compositePlotGuard.ts` | 00f02b9 2026-09-18 |
| `structure/conservationAudit.ts` | `reader/conservationAudit.ts` | a2cfb42 2026-12-01 |
| `structure/descriptiveTable.ts` | `reader/descriptiveTable.ts` | 996a86c 2026-09-23 |
| `structure/displayFormula.ts` | `reader/displayFormula.ts` | 00f02b9 2026-09-18 |
| `structure/documentIR.ts` | `ir/documentIR.ts` | e51c8c1 2026-08-15 |
| `structure/documentStyle.ts` | `reader/documentStyle.ts` | d0bc5f1 2026-11-21 |
| `structure/figureBarriers.ts` | `reader/figureBarriers.ts` | 1da1118 2026-08-14 |
| `structure/formulaTables.ts` | `reader/formulaTables.ts` | 5da92e2 2026-12-03 |
| `structure/furniture.ts` | `reader/furniture.ts` | 5a39703 2026-12-01 |
| `structure/imageCaption.ts` | `reader/imageCaption.ts` | 9cc8e20 2026-09-15 |
| `structure/layoutModules.ts` | `reader/layoutModules.ts` | e5271f9 2026-08-10 |
| `structure/legendItems.ts` | `reader/legendItems.ts` | 2044ee2 2026-10-30 |
| `structure/metaFilter.ts` | `reader/metaFilter.ts` | 69315f3 2026-08-07 |
| `structure/pagePipeline.ts` | `reader/pagePipeline.ts` | d0bc5f1 2026-11-21 |
| `structure/pageRegions.ts` | `reader/pageRegions.ts` | 49b1f77 2026-09-16 |
| `structure/panelTitles.ts` | `reader/panelTitles.ts` | f23c192 2026-09-29 |
| `structure/paragraphHeuristics.ts` | `reader/paragraphHeuristics.ts` | 69315f3 2026-08-07 |
| `structure/readingOrder.ts` | `reader/readingOrder.ts` | d2074cd 2026-08-14 |
| `structure/referenceDetect.ts` | `reader/referenceDetect.ts` | e3f3095 2026-11-20 |
| `structure/refine/builtin.ts` | `reader/refine/builtin.ts` | 3c2be0e 2026-12-03 |
| `structure/refine/figureLabels.ts` | `reader/refine/figureLabels.ts` | ecc5b25 2026-12-03 |
| `structure/refine/gate.ts` | `reader/refine/gate.ts` | 284047a 2026-12-03 |
| `structure/refine/nullRefiner.ts` | `reader/refine/nullRefiner.ts` | 284047a 2026-12-03 |
| `structure/refine/registry.ts` | `reader/refine/registry.ts` | 284047a 2026-12-03 |
| `structure/refine/rotatedTable.ts` | `reader/refine/rotatedTable.ts` | 1bf1b7b 2026-12-03 |
| `structure/refine/tableSpill.ts` | `reader/refine/tableSpill.ts` | fc74987 2026-12-03 |
| `structure/refine/types.ts` | `reader/refine/types.ts` | 284047a 2026-12-03 |
| `structure/refine/vectorFigures.ts` | `reader/refine/vectorFigures.ts` | bbcf4f8 2026-12-06 |
| `structure/regionCoalescer.ts` | `reader/regionCoalescer.ts` | 5b45536 2026-08-07 |
| `structure/semanticBoundary.ts` | `reader/semanticBoundary.ts` | 8539060 2026-09-16 |
| `structure/semanticSpans.ts` | `reader/semanticSpans.ts` | 2044ee2 2026-10-30 |
| `structure/spanBlockBuilder.ts` | `reader/spanBlockBuilder.ts` | 69315f3 2026-08-07 |
| `structure/spanProvenance.ts` | `reader/spanProvenance.ts` | 27c4deb 2026-12-01 |
| `structure/structureConfidence.ts` | `reader/structureConfidence.ts` | c55bb05 2026-12-01 |
| `structure/tableGuard.ts` | `reader/tableGuard.ts` | 72b988b 2026-08-09 |
| `structure/tableModel.ts` | `ir/tableModel.ts` | 8539060 2026-09-16 |
| `structure/tableOwnership.ts` | `reader/tableOwnership.ts` | a525650 2026-09-16 |
| `structure/tableStructure.ts` | `reader/tableStructure.ts` | fa74423 2026-08-09 |
| `structure/textRules.ts` | `reader/textRules.ts` | 2044ee2 2026-10-30 |
| `structure/twoColumnTable.ts` | `reader/twoColumnTable.ts` | 876933c 2026-10-27 |
| `translate/contentPreservation.ts` | `translation/contentPreservation.ts` | bc0aa3a 2026-11-28 |
| `translate/continuationRequest.ts` | `translation/continuationRequest.ts` | 2044ee2 2026-10-30 |
| `translate/continuationUnitStore.ts` | `translation/continuationUnitStore.ts` | 2044ee2 2026-10-30 |
| `translate/docMemory.ts` | `translation/docMemory.ts` | f6ec355 2026-08-14 |
| `translate/errors.ts` | `translation/errors.ts` | 69315f3 2026-08-07 |
| `translate/explainer.ts` | `translation/explainer.ts` | 69315f3 2026-08-07 |
| `translate/formulaGuard.ts` | `reader/formulaGuard.ts` | 69315f3 2026-08-07 |
| `translate/glossary.ts` | `translation/glossary.ts` | 69315f3 2026-08-07 |
| `translate/noTranslateList.ts` | `translation/noTranslateList.ts` | 59a53db 2026-12-20 |
| `translate/numericPowers.ts` | `translation/numericPowers.ts` | 2044ee2 2026-10-30 |
| `translate/pageBlockDigest.ts` | `translation/pageBlockDigest.ts` | f082cfa 2026-09-08 |
| `translate/pageRetention.ts` | `translation/pageRetention.ts` | 684f204 2026-09-08 |
| `translate/pageRun.ts` | `translation/pageRun.ts` | c7c8801 2026-11-20 |
| `translate/pageState.ts` | `translation/pageState.ts` | 5a39703 2026-12-01 |
| `translate/placeholderRegistry.ts` | `translation/placeholderRegistry.ts` | e51c8c1 2026-08-15 |
| `translate/promptBuilder.ts` | `translation/promptBuilder.ts` | 69315f3 2026-08-07 |
| `translate/promptPolicies.ts` | `translation/promptPolicies.ts` | 4d462b3 2026-11-22 |
| `translate/providerPool.ts` | `translation/providerPool.ts` | 2c67373 2026-08-07 |
| `translate/providerProfiles.ts` | `translation/providerProfiles.ts` | e5271f9 2026-08-10 |
| `translate/providerSettings.ts` | `translation/providerSettings.ts` | c575394 2026-12-20 |
| `translate/providers/advancedParams.ts` | `translation/providers/advancedParams.ts` | f176306 2026-08-10 |
| `translate/providers/anthropic.ts` | `translation/providers/anthropic.ts` | 69315f3 2026-08-07 |
| `translate/providers/deepl.ts` | `translation/providers/deepl.ts` | 69315f3 2026-08-07 |
| `translate/providers/geminiNative.ts` | `translation/providers/geminiNative.ts` | d2671cb 2026-08-10 |
| `translate/providers/httpClient.ts` | `translation/providers/httpClient.ts` | 69315f3 2026-08-07 |
| `translate/providers/modelCatalog.ts` | `translation/providers/modelCatalog.ts` | e5271f9 2026-08-10 |
| `translate/providers/modelFamilies.ts` | `translation/providers/modelFamilies.ts` | c5321aa 2026-11-20 |
| `translate/providers/modelMigrations.ts` | `translation/providers/modelMigrations.ts` | af6ec69 2026-09-16 |
| `translate/providers/openaiCompatible.ts` | `translation/providers/openaiCompatible.ts` | 69315f3 2026-08-07 |
| `translate/providers/providerTraits.ts` | `translation/providers/providerTraits.ts` | ed93de9 2026-12-01 |
| `translate/providers/registry.ts` | `translation/providers/registry.ts` | 69315f3 2026-08-07 |
| `translate/providers/types.ts` | `translation/providers/types.ts` | 69315f3 2026-08-07 |
| `translate/providers/urls.ts` | `translation/providers/urls.ts` | e5271f9 2026-08-10 |
| `translate/referenceAlignment.ts` | `translation/referenceAlignment.ts` | 996a86c 2026-09-23 |
| `translate/requestExit.ts` | `reader/requestExit.ts` | 2d7ea8a 2026-12-01 |
| `translate/requestGate.ts` | `translation/requestGate.ts` | 1aa9d97 2026-08-23 |
| `translate/requestScheduler.ts` | `translation/requestScheduler.ts` | 69315f3 2026-08-07 |
| `translate/responseValidator.ts` | `translation/responseValidator.ts` | 69315f3 2026-08-07 |
| `translate/segmenter.ts` | `translation/segmenter.ts` | 69315f3 2026-08-07 |
| `translate/sentenceBoundaries.ts` | `translation/sentenceBoundaries.ts` | c7f21f0 2026-11-28 |
| `translate/sourceContinuity.ts` | `translation/sourceContinuity.ts` | 2044ee2 2026-10-30 |
| `translate/tableCellContext.ts` | `translation/tableCellContext.ts` | 54c8f2d 2026-11-27 |
| `translate/technicalUnits.ts` | `translation/technicalUnits.ts` | 2044ee2 2026-10-30 |
| `translate/translationManager.ts` | `translation/translationManager.ts` | 69315f3 2026-08-07 |
| `translate/translationValidation.ts` | `translation/translationValidation.ts` | d530b13 2026-11-20 |
| `translate/usageMeter.ts` | `translation/usageMeter.ts` | bcff326 2026-09-04 |
| `types/models.ts` | `types/models.ts` | 69315f3 2026-08-07 |
| `typeset/deviceSnap.ts` | `ui/deviceSnap.ts` | 97c1dd6 2026-12-19 |
| `typeset/layoutSafety.ts` | `ui/layoutSafety.ts` | e51c8c1 2026-08-15 |
| `typeset/measurementCache.ts` | `ui/measurementCache.ts` | 8539060 2026-09-16 |
| `typeset/pageLayout.ts` | `ui/pageLayout.ts` | 69315f3 2026-08-07 |
| `typeset/strictPageReplacement.ts` | `ui/strictPageReplacement.ts` | 314b010 2026-08-09 |
| `typeset/textInkBounds.ts` | `ui/textInkBounds.ts` | 00f02b9 2026-09-18 |
| `typeset/translatedPageView.ts` | `ui/translatedPageView.ts` | 69315f3 2026-08-07 |
| `typeset/unplacedTranslations.ts` | `ui/unplacedTranslations.ts` | 8539060 2026-09-16 |

Not from PaperMirror: `text/characters.ts`, `translate/markers.ts`, `translate/fidelity.ts`, `structure/lineCues.ts`, `structure/scaleAxes.ts`,
`structure/plotTables.ts`, `structure/plotLabels.ts`, `structure/indexTables.ts`, `pdf/symbolRuns.ts`, `translate/seamJudge.ts`, `typeset/growth.ts`.
Rewritten for this repository: `host/platform.ts`, `host/prefs.ts`, `host/messages.ts`.
