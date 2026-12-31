/** A plot found as a table by alignment stops being one; a table with even numbers in it stays. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { structureSpanPage } from '../../src/structure/pagePipeline.js';
import { plotsAreNoTables } from '../../src/structure/plotTables.js';
import { scaleAxes, type AxisRun } from '../../src/structure/scaleAxes.js';
import type { SourceBlock } from '../../src/types/models.js';

type Rect = [number, number, number, number];
const run = (text: string, right: number, middle: number): AxisRun => ({ text, rect: [right - text.length * 4, middle - 4, right, middle + 4] });
const cells = (runs: readonly AxisRun[], extra: Partial<SourceBlock> = {}): SourceBlock[] =>
	runs.map((r, i) => {
		const rect = [...r.rect] as Rect;
		return {
			id: `c${i}`,
			pageIndex: 0,
			order: i,
			type: 'table',
			sourceText: r.text,
			fontSize: 8,
			tableId: 't',
			tableRow: i,
			tableCol: 0,
			tableSource: 'inferred',
			translationMode: 'translate',
			lineRectsPdf: [rect],
			boundingBox: { x: rect[0], y: 800 - rect[3], width: rect[2] - rect[0], height: 8 },
			...extra
		} as SourceBlock;
	});

const upright = [0, 20, 40, 60, 80, 100].map(n => run(String(n), 100, 300 + n * 2));
const along = [0, 20, 40, 60, 80, 100].map(n => run(String(n), 120 + n * 2, 285));
const plot = [...upright, ...along, run('Sensitivity', 220, 450)];
const rows = [0, 20, 40, 60, 80, 100].flatMap(
	n => [run(String(n), 100, 300 + n * 2), run(`${n + 3}.7 mg`, 180, 300 + n * 2), run('placebo', 260, 300 + n * 2)]
);

test('numbers at even steps, each standing where its value says, are a scale', () => {
	assert.deepEqual(scaleAxes(plot).map(a => a.upright).sort(), [false, true]);
	const uneven = [0, 20, 40, 60, 80, 100].map((n, i) => run(String(n), 100, 300 + n * 2 + (i % 2) * 14));
	assert.equal(scaleAxes(uneven).filter(a => a.upright).length, 0);
});

test('a plot is no table: its numbers stay as printed, its words are labels', () => {
	const out = plotsAreNoTables(cells(plot), plot);
	assert.ok(out.every(b => b.tableId === undefined && b.tableRow === undefined));
	for (const b of out) {
		if (b.sourceText === 'Sensitivity') assert.deepEqual([b.translationMode, b.figureLabel], ['translate', true]);
		else assert.deepEqual([b.translationMode, b.preserveReason], ['preserve', 'figure-text']);
	}
});

test('what was kept as printed is not sent to be translated', () => {
	const kept = plotsAreNoTables(cells(plot, { translationMode: 'preserve', preserveReason: 'display-formula' }), plot);
	assert.ok(kept.every(b => b.translationMode === 'preserve'));
});

test('a table whose first column counts evenly stays a table', () => {
	const table = cells(rows);
	assert.equal(plotsAreNoTables(table, rows), table);
});

test('a ruled table, and one with a caption over it, stay tables', () => {
	const ruled = cells(plot, { tableSource: 'border' });
	assert.equal(plotsAreNoTables(ruled, plot), ruled);
	const caption = {
		id: 'cap',
		pageIndex: 0,
		order: 0,
		type: 'caption',
		sourceText: 'Table 2. Doses',
		boundingBox: { x: 90, y: 270, width: 200, height: 10 }
	} as SourceBlock;
	const named = [caption, ...cells(plot)];
	assert.equal(plotsAreNoTables(named, plot), named);
});

test('on a real page of twelve plots no table is left (3244 p8, its words replaced)', () => {
	const { context, ...page } = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'regression', '3244-p8.page.json'), 'utf8'));
	const { blocks } = structureSpanPage(page, context);
	assert.deepEqual(blocks.filter(b => b.tableId).map(b => b.sourceText), []);
	assert.ok(blocks.some(b => b.preserveReason === 'figure-text'));
});
