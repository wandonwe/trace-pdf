# Measured results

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
