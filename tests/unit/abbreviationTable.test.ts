import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from '../fixtures/regression/stroke2026-e321.json';
import { extractAbbreviationTables } from '../../src/structure/abbreviationTable.js';
import type { SpanItem } from '../../src/structure/spanBlockBuilder.js';
const items = fixture.items as SpanItem[];
test('a header alone does not turn ordinary prose into a glossary', () => {
	const few = items.filter(i => i.rect[3] > 680);
	assert.equal(extractAbbreviationTables(few, 5, 585, 783).cells.length, 0);
});
