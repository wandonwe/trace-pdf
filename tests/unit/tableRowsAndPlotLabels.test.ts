/** Rows of a closely set table, the room of its heads, and the words round a plot (Zotero, 2027-01-01). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { structureSpanPage } from '../../src/structure/pagePipeline.js';
import { inferredCellBox } from '../../src/structure/tableStructure.js';
import { plotLabels } from '../../src/structure/plotLabels.js';
import type { SourceBlock } from '../../src/types/models.js';

type Rect = [number, number, number, number];
const SIZE = 7.5;
const item = (text: string, x: number, y: number, size = SIZE) => ({
	text,
	rect: [x, y, x + text.length * size * 0.42, y + size] as Rect,
	fontSize: size,
	fontName: 'Body'
});

/** 3145 p22 in small: labels at the margin, one and two steps in, every line 10.4 pt under the last, values in columns. */
function protocolTable() {
	const rows: [label: string, indent: number, values: string[]][] = [
		['Pulmonary study', 0, []],
		['Scan duration (sec)', 7.5, ['20–30', '8–15', '5–7']],
		['50–60 kg', 15, ['30 (3)', '25 (3)', '20 (3)']],
		['60–90 kg', 15, ['30 (4)', '25 (4)', '20 (4)']],
		['90–99 kg', 15, ['30 (5)', '25 (5)', '20 (6)']],
		['Fixed delay (sec)', 7.5, ['15', '20', '25']],
		['Adjusted delay (tracking 100 units in the artery; first', 7.5, ['Tarr + 5 s', 'Tarr + 5 s', 'Tarr + 10 s']],
		['image at 10 seconds after the start of injection)', 15, []],
		['Aortic study', 0, []],
		['Scan duration (sec)', 7.5, ['15–20', '5–10', '3–5']],
		['50–60 kg', 15, ['25 (3)', '20 (3)', '15 (3)']],
		['60–90 kg', 15, ['25 (4)', '20 (4)', '15 (4)']],
		['90–99 kg', 15, ['25 (5)', '20 (5)', '15 (6)']],
		['Adjusted delay (tracking 50–100 units in the aorta)', 7.5, ['Tarr + 5 s', 'Tarr + 5 s', 'Tarr + 5 s']],
		['Peripheral study', 0, ['', 'Slow flow', 'Normal flow']],
		['Scan duration (sec)', 7.5, ['40–60', '40', '20–30']],
		['50–60 kg', 15, ['40 (3)', '35 (3)', '25 (3)']],
		['60–90 kg', 15, ['40 (4)', '35 (4)', '25 (5)']],
		['90–99 kg', 15, ['40 (5)', '35 (5)', '25 (6)']],
		['Fixed delay (sec)', 7.5, ['NA', 'NA', 'NA']],
		['Adjusted delay (tracking 50–100 units in the aorta)', 7.5, ['Tarr + 10 s', 'Tarr + 10 s', 'Tarr + 10 s']]
	];
	const items = [item('Table 2. Three protocols', 96, 680, 9)];
	rows.forEach(([label, indent, values], i) => {
		const y = 650 - i * 10.4;
		items.push(item(label, 99 + indent, y));
		values.forEach((v, c) => v && items.push(item(v, [330, 410, 490][c]!, y)));
	});
	return structureSpanPage(
		{ items, pageWidth: 612, pageHeight: 792 },
		{ pageIndex: 0, includeReferences: false, referencesAlreadyStarted: false, bodyFontSize: 9 }
	).blocks;
}
const rowOf = (blocks: SourceBlock[], text: string): string[] => {
	const at = blocks.find(b => b.sourceText === text);
	assert.ok(at?.tableId, `"${text}" is a cell of its own; cells: ${blocks.filter(b => b.tableId).map(b => b.sourceText).join(' | ')}`);
	return blocks.filter(b => b.tableId === at.tableId && b.tableRow === at.tableRow).sort((a, b) => a.tableCol! - b.tableCol!).map(b => b.sourceText);
};

test('a heading back at the margin is no continuation of the indented label above it', () => {
	const blocks = protocolTable();
	assert.deepEqual(rowOf(blocks, 'Aortic study'), ['Aortic study']);
	assert.deepEqual(rowOf(blocks, 'Peripheral study'), ['Peripheral study', 'Slow flow', 'Normal flow']);
	// A label that does wrap, further in, stays one cell.
	assert.ok(blocks.some(b => b.tableId && /first image at 10 seconds/.test(b.sourceText)));
});

test('the last rows of a table belong to it though they hold no numbers', () => {
	const blocks = protocolTable(), na = blocks.filter(b => b.sourceText === 'NA');
	assert.equal(na.length, 3);
	assert.ok(na.every(b => b.tableId && b.tableRow === na[0]!.tableRow));
	assert.ok(!blocks.some(b => /NA\s+Tarr/.test(b.sourceText)));
});

test('a tall cell beside a head takes nothing from the paper under the head', () => {
	const cell = (row: number, col: number, left: number, top: number, width: number, height: number) => ({
		id: `${row}${col}`,
		memberIds: [],
		box: { left, top, width, height },
		text: '',
		row,
		col,
		kind: 'text' as const
	});
	const head = cell(1, 2, 170, 154, 62, 6), tall = cell(3, 3, 260, 145, 200, 200), under = cell(2, 2, 217, 166, 24, 6);
	const box = inferredCellBox(head, { region: { left: 40, top: 140, width: 430, height: 300 }, rowCount: 4, colCount: 4, cells: [head, tall, under] }, 6);
	assert.ok(Math.abs(box.top + box.height - (166 - 0.72)) < 0.01, String(box.top + box.height));
});

const run = (text: string, x: number, y: number, w: number, sid: number) => ({ text, rect: [x, y, x + w, y + 6.5] as Rect, sid });
const axis = [30, 35, 40, 45, 50].map((n, i) => run(String(n), 68, 542 + i * 21, 6, i));
const along = [0, 3, 6, 9, 12].map((n, i) => run(String(n), 385 + i * 36, 533, n > 9 ? 7 : 3.5, 10 + i));
const block = (
	id: string,
	text: string,
	rects: Rect[]
): SourceBlock => ({
	id,
	pageIndex: 0,
	order: 0,
	type: 'paragraph',
	sourceText: text,
	fontSize: 6.5,
	lineRectsPdf: rects,
	boundingBox: { x: rects[0]![0], y: 792 - rects[0]![3], width: 70, height: 15 }
} as unknown as SourceBlock);

test('names of groups and the name of their axis are labels of their own', () => {
	const words = [run('fewer deaths', 82, 531, 33, 20), run('more deaths', 124, 531, 32, 21), run('new deaths', 105, 522, 29, 22)];
	const out = plotLabels([block('b', 'fewer deaths more deaths new deaths', [[82, 531, 156, 537.5], [105, 522, 134, 528.5]])], [...axis, ...along, ...words]);
	assert.deepEqual(out.map(b => [b.sourceText, b.figureLabel, b.sourceSpanIds]), [
		['fewer deaths', true, undefined],
		['more deaths', true, undefined],
		['new deaths', true, undefined]
	]);
	assert.equal(new Set(out.map(b => b.id)).size, 3);
	assert.deepEqual(out[2]!.boundingBox, { x: 105, y: 792 - 528.5, width: 29, height: 6.5 });
});

test('a label of two lines stays one; text under a plot stays text', () => {
	const two = [run('outdoor', 110, 531, 24, 20), run('weather', 110, 523.5, 24, 21)];
	const label = plotLabels([block('b', 'outdoor weather', [[110, 531, 134, 537.5], [110, 523.5, 134, 530]])], [...axis, ...along, ...two]);
	assert.deepEqual(label.map(b => [b.id, b.sourceText, b.figureLabel]), [['b', 'outdoor weather', true]]);
	const prose = [run('The models were created on the pooled data of all regions.', 68, 531, 200, 20)];
	const text = [block('t', prose[0]!.text, [[68, 531, 268, 537.5]])];
	assert.equal(plotLabels(text, [...axis, ...along, ...prose])[0], text[0]);
	// The same text, every word a run of its own.
	const words = prose[0]!.text.split(' ').map((w, i) => run(w, 68 + i * 18, 531, 16, 30 + i));
	assert.equal(plotLabels(text, [...axis, ...along, ...words])[0], text[0]);
	// Without a second axis a column of numbers proves nothing.
	const alone = [block('b', 'outdoor weather', [[110, 531, 134, 537.5]])];
	assert.equal(plotLabels(alone, [...axis, ...two]), alone);
});
