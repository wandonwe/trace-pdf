import test from 'node:test';
import assert from 'node:assert/strict';
import { isFooterDate } from '../../src/structure/metaFilter.js';
test('footer date recognition requires date-only wording and bottom margin', () => {
	for (const text of ['xxx xxx, 2026', 'September 29, 2026', '29 September 2026', 'Jan. 1, 2025']) {
		assert.ok(isFooterDate(text, [300, 22, 400, 30], 783), text);
	}
	for (const text of ['Event rates were higher in 2026', 'xxx xxx, 2026 results', 'In September 2026']) {
		assert.ok(!isFooterDate(text, [300, 22, 400, 30], 783));
	}
	assert.ok(!isFooterDate('September 29, 2026', [300, 300, 400, 310], 783));
});
