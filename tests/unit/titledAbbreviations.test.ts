import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from '../fixtures/regression/bell2026-extraction.json';
import { extractAbbreviationTables } from '../../src/structure/abbreviationTable.js';
const page = fixture.pages[1]!;
const items = page.items as any;
test('paired glossary requires a title, enough aligned keys, and every definition baseline', () => {
	assert.equal(extractAbbreviationTables(items.filter((i: any) => !i.text.includes('Nonstandard Abbreviations')), 1, 585, 783).cells.length, 0);
	assert.equal(extractAbbreviationTables(items.filter((i: any) => i.text !== 'adjusted hazard ratio'), 1, 585, 783).cells.length, 0);
});
