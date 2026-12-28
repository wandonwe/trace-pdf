# Contributing

## Where code may come from

The engine is Apache-2.0 and is used inside a closed-source app. So:

- **Write it yourself, or bring it with a permissive licence** (Apache-2.0, MIT, BSD, ISC) and add its notice.
- **Nothing from copyleft or source-available projects**, in particular PDFMathTranslate, BabelDOC,
  PDFMathTranslate-next, zotero-pdf2zh, zotero-pdf-translate, Read Frog (AGPL/GPL), old-immersive-translate (MPL) and
  MinerU (its own licence). That includes translating their code to TypeScript, asking a model to rewrite it, and
  copying constants or regular expressions. Do not have their source open while writing a module that solves the same
  problem.
- Ideas are free, expression is not. If another project's published *idea* helped, say so in `docs/PROVENANCE.md`.
- If a module must do what a restricted implementation does, do it clean-room: one side writes a functional
  specification (what, never how), another implements it without having seen the original. Keep both papers in
  `docs/provenance/`.
- Code written with an AI model is welcome under the same rules. Say which tool in the commit; you answer for it.

Sign off each commit (`git commit -s`): the [Developer Certificate of Origin](https://developercertificate.org/).
Contributions are licensed under Apache-2.0 (section 5).

## Papers

Never commit a paper's text, images or PDF. Turn a page into a fixture with `scripts/mask-fixture.py`.

## A change to layout or structure needs

1. a test that fails without it;
2. a corpus comparison with every changed page explained;
3. scores not worse on the open set, and only totals looked at on the validation set;
4. a line in `docs/PROVENANCE.md` when it is a new algorithm.

`npm run format`, `npm test`, `npm run check` before pushing.
