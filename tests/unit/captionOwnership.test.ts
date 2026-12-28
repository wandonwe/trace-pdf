import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captionOwnership } from '../../src/structure/captionOwnership.js';

test('caption detector leaves an adjacent prose column unclaimed', () => {
	const rows = Array.from(
		{ length: 4 },
		(
			_,
			i
		) => [
			{
				text: i ? 'caption continuation' : 'Figure 1: caption',
				rect: [50, 700 - i * 11, 250, 709 - i * 11] as [number, number, number, number],
				fontSize: 9
			},
			{ text: 'other column', rect: [270, 700 - i * 11, 500, 709 - i * 11] as [number, number, number, number], fontSize: 9 }
		]
	);
	assert.equal(captionOwnership(rows, 0, 612).length, 0);
});
