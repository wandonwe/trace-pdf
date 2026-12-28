import { test } from 'node:test';
import assert from 'node:assert/strict';
import sixColumn from '../fixtures/layout/radiology2023-p11.spans.json';
import { extractTwoColumnTables } from '../../src/structure/twoColumnTable.js';
import type { SpanItem } from '../../src/structure/spanBlockBuilder.js';

test('a real six-column contrast-material survey is left to the multi-column table extractor', () => {
	const result = extractTwoColumnTables(sixColumn.items as SpanItem[], 10, sixColumn.pageHeight);
	assert.equal(result.blocks.length, 0);
	assert.equal(result.used.size, 0);
});
