import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probeStrictPlacement } from '../../src/typeset/strictPageReplacement.js';
test('placement probe forwards the lightweight mode to the renderer', () => {
	let sampled: boolean | undefined;
	const e = {
		pmProbe: (value: boolean) => {
			sampled = value;
			return [];
		}
	} as unknown as HTMLElement;
	assert.deepEqual(probeStrictPlacement(e, false), []);
	assert.equal(sampled, false);
	probeStrictPlacement(e);
	assert.equal(sampled, true);
});
