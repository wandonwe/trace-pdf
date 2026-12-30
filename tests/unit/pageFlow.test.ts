import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { flowOrder, type FlowUnit, linePieces } from '../../src/structure/pageFlow.js';

type Rect = [number, number, number, number];
/** A unit called `name`, from its left, bottom, right and top. */
const units = (list: Array<[string, Rect, Partial<FlowUnit>?]>) =>
	list.map(([name, rect, more]) => ({ name, rect, size: 10, chars: Math.round((rect[2] - rect[0]) * (rect[3] - rect[1]) / 60), ...more }));
const read = (list: Array<[string, Rect, Partial<FlowUnit>?]>): string[] => {
	const all = units(list);
	const order = flowOrder(all).map(i => all[i]!.name);
	// Whatever order the blocks come in, they are read the same way.
	const back = [...all].reverse();
	assert.deepEqual(flowOrder(back).map(i => back[i]!.name), order);
	return order;
};
/** `n` lines of text down a column. */
const column = (name: string, left: number, right: number, top: number, n: number, step = 12): Array<[string, Rect]> =>
	Array.from({ length: n }, (_, i) => [`${name}${i}`, [left, top - i * step - 10, right, top - i * step]]);

describe('the order a page is read in', () => {
	it('reads one column to its end before the next', () => {
		const left = column('l', 50, 290, 700, 6), right = column('r', 310, 550, 700, 6);
		assert.deepEqual(read([...left, ...right]), [...left, ...right].map(u => u[0]));
	});

	it('lets what reaches over both columns cut them, and nothing else', () => {
		const order = read([
			['upper left', [50, 500, 290, 700]],
			['upper right', [310, 500, 550, 700]],
			['across', [50, 460, 550, 490]],
			['lower left', [50, 200, 290, 450]],
			// Reaches a little into the gutter: still a column.
			['lower right', [287, 200, 550, 450]]
		]);
		assert.deepEqual(order, ['upper left', 'upper right', 'across', 'lower left', 'lower right']);
	});

	it('reads a margin in small type after the text beside it', () => {
		assert.deepEqual(read([['how to cite', [40, 300, 140, 500], { size: 7, chars: 300 }], ['text', [170, 100, 550, 700], { chars: 3000 }]]), [
			'text',
			'how to cite'
		]);
	});

	it('takes the narrow column of a table for no margin', () => {
		const rows = Array.from(
			{ length: 6 },
			(
				_,
				i
			): Array<[string, Rect, Partial<FlowUnit>]> => [
				[`label${i}`, [50, 480 - i * 14, 130, 488 - i * 14], { size: 8, chars: 20 }],
				[`value${i}`, [240, 480 - i * 14, 280, 488 - i * 14], { size: 8, chars: 12 }]
			]
		).flat();
		const order = read([['above', [50, 500, 290, 700], { chars: 1200 }], ...rows, ['right', [310, 100, 550, 700], { chars: 3000 }]]);
		assert.equal(order.at(-1), 'right');
	});

	it('reads a term with its meaning, and a heading set out with the text it stands beside', () => {
		const rows = ['a', 'b', 'c'].flatMap((
			n,
			i
		): Array<[string, Rect, Partial<FlowUnit>]> => [
			[`term ${n}`, [50, 640 - i * 60, 110, 650 - i * 60], { chars: 9 }],
			[`meaning ${n}`, [160, 610 - i * 60, 540, 650 - i * 60], { chars: 200 }]
		]);
		assert.deepEqual(read(rows), ['term a', 'meaning a', 'term b', 'meaning b', 'term c', 'meaning c']);
	});

	it('does not break a sentence for a box of keywords that starts beside the middle of it (3009 p1)', () => {
		const lines = column('line', 190, 550, 520, 18, 13).map((
			[name, rect],
			i
		): [string, Rect, Partial<FlowUnit>] => [name, rect, { midway: i > 0, open: i < 17, chars: 80 }]);
		const order = read([
			['abstract', [70, 510, 120, 521], { chars: 8 }],
			...lines,
			['keywords', [70, lines[15]![1][1], 118, lines[15]![1][3]], { chars: 8 }],
			['first', [70, lines[16]![1][1], 125, lines[16]![1][3]], { chars: 8 }]
		]);
		const at = lines.map(l => order.indexOf(l[0]));
		assert.ok(at.every((x, i) => i === 0 || x === at[i - 1]! + 1), order.join(' '));
	});

	it('reads text in two columns to its end, then the list under it in three', () => {
		const body = [...column('l', 110, 316, 680, 16), ...column('r', 330, 536, 680, 16)];
		const list = [...column('a', 110, 246, 430, 20), ...column('b', 257, 391, 430, 20), ...column('c', 402, 536, 430, 20)];
		const order = read([...body, ['REFERENCES', [110, 440, 164, 448], { references: true }], ...list]);
		assert.deepEqual(order, [...body.map(u => u[0]), 'REFERENCES', ...list.map(u => u[0])]);
	});

	it('never reads a column upwards, however labels of a figure are strewn beside it', () => {
		// The labels stand so that left-before-right runs in a circle.
		const labels = Array.from(
			{ length: 12 },
			(_, i): [string, Rect, Partial<FlowUnit>] => [`tick${i}`, [200 + i * 13, 540, 203 + i * 13, 543], { size: 3, chars: 2 }]
		);
		const text = column('t', 134, 477, 520, 8);
		const order = read([['legend', [336, 630, 371, 640], { size: 3, chars: 30 }], ...labels, ...text]);
		assert.deepEqual(order.filter(n => n.startsWith('t') && !n.startsWith('tick')), text.map(u => u[0]));
	});

	it('reads what repeats on every page in its place when text stands over it and under it', () => {
		const same: Partial<FlowUnit> = { furniture: true };
		assert.deepEqual(
			read([
				['head', [50, 740, 200, 750], same],
				['title', [50, 700, 550, 730]],
				['above', [50, 500, 290, 690]],
				['again', [50, 440, 290, 490], same],
				['below', [50, 100, 290, 430]],
				['right', [310, 100, 550, 690]],
				['foot', [50, 40, 200, 50], same]
			]),
			['head', 'title', 'above', 'again', 'below', 'right', 'foot']
		);
	});

	it('gives the same order at any size of page', () => {
		const list = [...column('l', 50, 290, 700, 9), ...column('r', 310, 550, 706, 9), ['foot', [50, 40, 550, 60]] as [string, Rect]];
		const order = read(list);
		for (const k of [0.5, 1.7, 3]) {
			assert.deepEqual(read(list.map(([n, r]) => [n, r.map(v => v * k) as Rect, { size: 10 * k }])), order, `×${k}`);
		}
	});
});

describe('the pieces of a line', () => {
	it('puts a justified line that came in two together, between lines that run across', () => {
		const list = units([
			['above', [50, 690, 290, 700]],
			['first', [50, 678, 200, 688]],
			['rest', [215, 678, 290, 688]],
			['second', [50, 666, 190, 676]],
			['its rest', [205, 666, 290, 676]],
			['below', [50, 654, 288, 664]]
		]);
		assert.deepEqual(linePieces(list).map(p => p.map(i => list[i]!.name)), [['first', 'rest'], ['second', 'its rest']]);
	});
	it('leaves two columns under a full-width line, and a table, apart', () => {
		assert.deepEqual(linePieces(units([['across', [50, 690, 550, 700]], ...column('l', 50, 290, 688, 8), ...column('r', 310, 550, 688, 8)])), []);
		const rows = Array.from(
			{ length: 5 },
			(_, i): Array<[string, Rect]> => [[`a${i}`, [50, 678 - i * 12, 120, 688 - i * 12]], [`b${i}`, [135, 678 - i * 12, 290, 688 - i * 12]]]
		).flat();
		assert.deepEqual(linePieces(units([['title', [50, 690, 290, 700]], ...rows, ['note', [50, 618, 290, 628]]])), []);
	});
});
