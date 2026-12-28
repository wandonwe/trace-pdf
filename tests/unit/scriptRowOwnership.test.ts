import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupIntoRows, type SpanItem } from '../../src/structure/spanBlockBuilder.js';

function assertSpanOwnership(items: SpanItem[]): void {
	const rows = groupIntoRows(items), actual = rows.flat();
	assert.equal(actual.length, items.length, 'every source object is assigned once');
	assert.equal(new Set(actual).size, items.length, 'a script must not be duplicated in two rows');
	for (const item of items) assert.ok(actual.includes(item), 'original span identities remain intact');
}

const run = (text: string, x: number, y: number, width: number, fontSize: number): SpanItem => ({ text, rect: [x, y, x + width, y + fontSize], fontSize });
test('a nested script chain resolves to its larger root and retains every original glyph', () => {
	const base = run('x', 20, 200, 12, 12),
		sub = run('i', 32, 197, 5, 7),
		power = run('2', 37, 199, 3, 4),
		next = run('next normal baseline', 20, 182, 130, 12);
	for (const input of [[power, next, base, sub], [sub, base, next, power]]) {
		assertSpanOwnership(input);
		const rows = groupIntoRows(input), own = rows.find(row => row.includes(base))!;
		assert.ok(own.includes(sub) && own.includes(power));
		assert.deepEqual(rows.find(row => row.includes(next)), [next]);
	}
});

test('the real CT subscript stays with FFR instead of moving into the following source clause', () => {
	const base: SpanItem = { text: 'coronary CT angiography, FFR', rect: [53.9, 692.7, 155.4, 701.2], fontSize: 8.5 };
	const sub: SpanItem = { text: 'CT ', rect: [155.4, 690.8, 164.3, 695.7], fontSize: 5 };
	const tail: SpanItem = { text: '= CT-derived fractional flow reserve,', rect: [164.3, 692.7, 281.9, 701.2], fontSize: 8.5 };
	const next: SpanItem = { text: 'HR = hazard ratio, MACE = major adverse', rect: [53.9, 683.2, 281.9, 691.7], fontSize: 8.5 };
	const items = [tail, next, sub, base];
	assertSpanOwnership(items);
	const rows = groupIntoRows(items), own = rows.find(row => row.includes(base))!;
	assert.deepEqual(own.map(item => item.text), [base.text, sub.text, tail.text]);
	assert.deepEqual(rows.find(row => row.includes(next)), [next]);
});

test('a smaller-font prose sentence is not deferred as a script of a nearby heading', () => {
	const heading = run('Larger heading', 20, 240, 140, 16);
	const first = run('A normal smaller-font sentence is still prose.', 20, 217, 210, 9);
	const second = run('Its next baseline remains a separate source row.', 20, 205, 210, 9);
	const items = [second, heading, first];
	assertSpanOwnership(items);
	const rows = groupIntoRows(items);
	assert.equal(rows.length, 3);
	assert.deepEqual(rows.find(row => row.includes(heading)), [heading]);
	assert.deepEqual(rows.find(row => row.includes(first)), [first]);
	assert.deepEqual(rows.find(row => row.includes(second)), [second]);
});
