import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { growthSteps, roomBelow, type Box } from '../../src/typeset/growth.js';

const page = { width: 600, height: 800 };
const box: Box = { left: 50, top: 100, width: 200, height: 40 };
const at = (left: number, top: number, width = 200, height = 40): Box => ({ left, top, width, height });

describe('roomBelow', () => {
	it('stops above the next block with a clearance of 0.3 em', () => {
		assert.equal(roomBelow(box, [at(50, 160)], page, 10), 17);
		assert.equal(roomBelow(box, [at(50, 190), at(50, 160)], page, 10), 17);
	});
	it('keeps at least 2 px for tiny type', () => assert.equal(roomBelow(box, [at(50, 144)], page, 4), 2));
	it('is bounded by three lines for short blocks and half the height for tall ones', () => {
		assert.equal(roomBelow(box, [], page, 10), 45);
		assert.equal(roomBelow({ ...box, height: 400 }, [], page, 10), 200);
	});
	it('ignores what lies beside, above, or overlaps by a hair', () => {
		assert.equal(roomBelow(box, [at(260, 100), at(50, 20), at(249, 150), at(-149, 150), box], page, 10), 45);
	});
	it('respects anything overlapping by more than a hair, even a thin rule', () => {
		assert.equal(roomBelow(box, [at(247, 160)], page, 10), 17);
		assert.equal(roomBelow(box, [at(100, 160, 0.5, 100)], page, 10), 17);
		assert.equal(roomBelow(box, [at(50, 160, 200, 0)], page, 10), 17);
	});
	it('gives 0 when something already lies across the bottom edge or is too near', () => {
		assert.equal(roomBelow(box, [at(50, 130)], page, 10), 0);
		assert.equal(roomBelow(box, [at(50, 140)], page, 10), 0);
		assert.equal(roomBelow(box, [at(50, 142)], page, 10), 0);
	});
	it('keeps the clearance at the foot of the page', () => {
		assert.equal(roomBelow({ ...box, top: 740 }, [], page, 10), 17);
		assert.equal(roomBelow({ ...box, top: 900 }, [], page, 10), 0);
	});
	it('gives 0 for unusable input', () => {
		for (const bad of [NaN, -1, Infinity]) {
			assert.equal(roomBelow({ ...box, height: bad }, [], page, 10), 0);
			assert.equal(roomBelow({ ...box, width: bad }, [], page, 10), 0);
			assert.equal(roomBelow(box, [], page, bad), 0);
			assert.equal(roomBelow(box, [], { width: 600, height: bad }, 10), 0);
			assert.equal(roomBelow(box, [at(50, 160, 200, bad)], page, 10), 0);
		}
		assert.equal(roomBelow({ ...box, top: NaN }, [], page, 10), 0);
	});
});

describe('growthSteps', () => {
	it('starts with a tenth of the type size and ends exactly at the full height', () => {
		assert.deepEqual(growthSteps(40, 6, 20), [42, 43, 44, 45, 46]);
		assert.deepEqual(growthSteps(40, 1.5, 10), [41.5]);
		assert.deepEqual(growthSteps(40, 1.3, 10), [41.3]);
	});
	// WebKit, 7 px type: blocks lacking 0.3 to 1 px fitted only at a height that already met the ink below.
	it('misses no height by more than half a pixel in small type, or by an eighth of what a block needs', () => {
		const grown = growthSteps(16, 31.5, 7).map(h => h - 16);
		assert.equal(grown[0], 1.25);
		for (let i = 1; i < grown.length; i++) {
			assert.ok(grown[i]! - grown[i - 1]! <= Math.max(0.5, grown[i - 1]! / 8) + 0.26, `${grown[i - 1]} to ${grown[i]}`);
		}
	});
	it('gives few, strictly rising steps for any room', () => {
		for (const room of [1.5, 3.3, 45, 200, 1e6]) {
			const steps = growthSteps(33.3, room, 9);
			assert.ok(steps.length >= 1 && steps.length <= 32);
			assert.equal(steps.at(-1), 33.3 + room);
			steps.reduce((before, step) => (assert.ok(step > before), step), 33.3);
		}
	});
	it('gives none without room or with unusable input', () => {
		for (const args of [
			[40, 0, 10],
			[40, -5, 10],
			[40, NaN, 10],
			[40, 1.2, 10],
			[NaN, 5, 10],
			[-1, 5, 10],
			[40, 5, 0],
			[40, 5, NaN],
			[40, Infinity, 10],
			[1e20, 1, 10]
		] as [number, number, number][]) {
			assert.deepEqual(growthSteps(...args), []);
		}
	});
});
