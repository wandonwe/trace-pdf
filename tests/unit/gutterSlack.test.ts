import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossesLineGutter } from '../../src/structure/spanBlockBuilder.js';

const weak = (x: number) => ({ x, top: Infinity });

test('a two-point vote shift cannot use slack to cut the same ordinary word gap', () => {
	// Actual Wu p6: glyph runs end/start at 231.108/232.988 pt, font10.
	// Before attaching χ² the global gutter voted225; afterwards it voted227.
	for (const x of [225, 226, 227, 228, 229]) {
		assert.equal(crossesLineGutter(231.108, 232.988, weak(x), 6, 10), false);
	}
});

test('a real compact table gap and a genuine overhang still permit column splitting', () => {
	assert.equal(crossesLineGutter(231.108, 232.988, weak(232), 6, 10), true, 'the gutter physically lies between two runs; no artificial minimum gap');
	assert.equal(crossesLineGutter(231.108, 237, weak(227), 6, 10), true, 'a real horizontal gap can support the original overhang allowance');
	assert.equal(crossesLineGutter(234, 240, weak(227), 6, 10), false, 'overhang still cannot exceed the existing slack limit');
	assert.equal(
		crossesLineGutter(231.108, 232.988, { x: 227, top: 500 }, 6, 10),
		true,
		'a gutter with a matching vertical channel retains its established behaviour'
	);
});

test('weak-gutter word-gap protection is invariant under coordinate shifts and zoom', () => {
	for (const scale of [.5, 1.5, 2]) {
		for (const offset of [-31, 19]) {
			assert.equal(crossesLineGutter(231.108 * scale + offset, 232.988 * scale + offset, weak(227 * scale + offset), 6 * scale, 10 * scale), false);
			assert.equal(crossesLineGutter(231.108 * scale + offset, 232.988 * scale + offset, weak(232 * scale + offset), 6 * scale, 10 * scale), true);
		}
	}
});
