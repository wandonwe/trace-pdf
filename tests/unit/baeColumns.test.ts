import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFlowRegions } from '../../src/typeset/layoutSafety.js';
test('retained old page state: an outdented footer cannot widen the body flow region', () => {
	const f = JSON.parse(readFileSync('tests/fixtures/regression/bae2010-old-right-column.json', 'utf8'));
	const regions = sourceFlowRegions(f.map((r: number[]) => ({ left: r[0]!, top: 783 - r[3]!, width: r[2]! - r[0]!, height: r[3]! - r[1]! })), 9);
	assert.ok(regions.length >= 2);
	assert.ok(regions[0]!.left >= 423.9);
	assert.ok(regions[0]!.width < 159);
});
