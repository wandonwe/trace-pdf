# Changelog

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
