# Releasing

Versions follow SemVer. For this engine **output is interface**: a change that alters the blocks of an unchanged page is
at least a minor version, and one that invalidates caches is named in the changelog.

1. `npm test && npm run check`, the paper tests and the browser gate.
2. Corpus comparison against the last release; every changed page explained. Scores not below `docs/RESULTS.md`.
3. Raise `version` in package.json, add the entry to CHANGELOG.md, merge to `main`.
4. Tag `v<version>`. `release.yml` tests, builds, packs and attaches `trace-pdf-<version>.tgz` with its SHA-256 to a
   GitHub release. Nothing is published to npm (`"private": true`) until the owner decides to.

## How a consumer takes a version

PaperMirror and DuoLeaf keep the released archive in `vendor/` and pin it in package.json
(`"trace-pdf": "file:vendor/trace-pdf-1.2.0.tgz"`); package-lock.json holds its hash. In the consumer:

```sh
npm run engine -- 1.2.0                  # from the GitHub release
npm run engine -- ../trace-pdf           # pack a working copy, to try a change on both platforms before releasing it
```

Each platform upgrades when it is ready, with its own tests, and goes back by reverting one commit.
