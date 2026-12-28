import { test } from 'node:test';
import assert from 'node:assert/strict';
import f from '../fixtures/regression/gulati2021-e378.spans.json';
import { groupIntoLines, type SpanItem } from '../../src/structure/spanBlockBuilder.js';
import { extractDescriptiveTables } from '../../src/structure/descriptiveTable.js';
const items = f.items as SpanItem[];
const extract = (xs: SpanItem[]) => extractDescriptiveTables(groupIntoLines(xs, f.pageWidth, f.pageHeight), 10, f.pageHeight);
test('without a table caption repeated category prose is not promoted to a table', () => {
	assert.equal(extract(items.filter(i => !/^Table 3/.test(i.text))).blocks.length, 0);
});
test('short numeric rows and a single label are insufficient evidence', () => {
	const lines = groupIntoLines(items, f.pageWidth, f.pageHeight);
	const first = lines.find(l => l.items.some(i => /^Table 3/.test(i.text)))!;
	const short = lines.filter(l => l.rect[3] <= first.rect[3] && l.rect[1] > 430 && l.rect[0] < 285);
	assert.equal(extractDescriptiveTables(short, 10, f.pageHeight).blocks.length, 0);
});
