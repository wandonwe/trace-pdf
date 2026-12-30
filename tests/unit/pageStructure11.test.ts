import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { structureSpanPage } from '../../src/structure/pagePipeline.js';
import type { SpanItem } from '../../src/structure/spanBlockBuilder.js';
import type { SourceBlock } from '../../src/types/models.js';
import { continuityLinks } from '../../src/translate/sourceContinuity.js';
import { correctColumns } from '../../src/structure/columnStamps.js';
import { canMerge } from '../../src/structure/regionCoalescer.js';
import { FIGURE_OR_TABLE, TABLE_CAPTION } from '../../src/structure/captionLabel.js';
import { isSectionNumberHeading } from '../../src/structure/paragraphHeuristics.js';
import { isSectionNameLine } from '../../src/structure/metaFilter.js';

/** Whole pages with invented words, set as journals set them. */
const at = (text: string, left: number, right: number, top: number, size = 10): SpanItem => ({ text, rect: [left, top - size, right, top], fontSize: size });
const WORDS = 'the samples were kept in a cool room and each was read twice by one of us before the second visit which came after some weeks of rest'.split(
	' '
);
/** `n` lines of running text, filled to the right edge but for the last. */
const prose = (left: number, right: number, top: number, n: number, seed: number, size = 10, step = size * 1.2): SpanItem[] =>
	Array.from({ length: n }, (_, i) => {
		const words = Array.from({ length: Math.round((right - left) / (size * 3.4)) }, (_, k) => WORDS[(seed * 7 + i * 5 + k) % WORDS.length]!);
		if (i === 0) words[0] = `Study ${seed}`;
		return i === n - 1
			? at(`${words.slice(0, 3).join(' ')} end${seed}.`, left, left + (right - left) * 0.4, top - i * step, size)
			: at(words.join(' '), left, right, top - i * step, size);
	});
const page = (items: SpanItem[], context = {}): SourceBlock[] =>
	structureSpanPage(
		{ items, pageWidth: 612, pageHeight: 792 },
		{ pageIndex: 0, includeReferences: true, referencesAlreadyStarted: false, bodyFontSize: 10, ...context }
	).blocks;
/** Real pages, their words replaced by invented ones (scripts/mask-fixture.py); geometry and context as the document gives them. */
const real = (name: string): SourceBlock[] => {
	const { context, ...rest } = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'regression', `${name}.page.json`), 'utf8'));
	return structureSpanPage(rest, context).blocks;
};
/** Numbers of the entries, one block each, in the order they are read. */
const entries = (blocks: SourceBlock[]): number[] => blocks.flatMap(b => (b.isReference ? /^(\d+)\. \S/.exec(b.sourceText)?.[1] ?? [] : [])).map(Number);
const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

describe('pages that change their columns, tables and text', () => {
	it('reads a three-column list under text in two columns, an entry a block, and makes no table of it (2609 p8, 2699 p12)', () => {
		for (const [name, n, last] of [['2609-p8', 21, 'C O N C L U S I O N S'], ['2699-p12', 10, 'CONCLUSIONS']] as const) {
			const blocks = real(name);
			assert.deepEqual(entries(blocks), upTo(n), name);
			assert.equal(blocks.filter(b => b.tableId).length, 0, name);
			assert.equal(blocks.find(b => b.sourceText.startsWith(last))!.sourceText, last, 'a heading of its own');
			assert.ok(!blocks.find(b => b.sourceText.startsWith(last))!.isReference);
		}
	});

	it('ends a table where the text under it begins (3064 p8)', () => {
		const blocks = real('3064-p8');
		const cells = blocks.filter(b => b.tableId);
		assert.equal(cells.length, 30, 'ten rows of three');
		assert.equal(new Set(cells.map(b => b.tableCol)).size, 3);
		const foot = Math.min(...cells.flatMap(b => b.lineRectsPdf!.map(r => r[1])));
		assert.ok(blocks.filter(b => !b.tableId && b.lineRectsPdf![0]![3] < foot).length > 8);
		assert.deepEqual(entries(blocks), upTo(4), 'numbers in a column of their own go to their entries');
	});

	it('reads two columns each to its end where the left one is ragged (3276 p4)', () => {
		const body = real('3276-p4').filter(b => b.sourceText.length > 60).map(b => Math.round(b.lineRectsPdf![0]![0]));
		const turn = body.findIndex(x => x > 300);
		assert.ok(turn > 2 && body.slice(turn).every(x => x > 300) && body.slice(0, turn).every(x => x < 300), body.join(' '));
	});

	it('keeps the text under a figure in its two columns (3244 p8)', () => {
		const under = real('3244-p8').filter(b => b.sourceText.length > 200 && b.type === 'paragraph');
		assert.equal(under.length, 2, 'one block a column; it was one a line, left and right in turn');
	});

	it('finds a supplementary table without numbers by its caption, a column beyond the caption too', () => {
		const rows = ['Rest', 'Cold', 'Heat', 'Light', 'Sleep', 'Water'].flatMap((
			n,
			i
		) => [
			at(`${n} care`, 50, 110, 680 - i * 30, 9),
			at(`Keeps the ${n.toLowerCase()} away`, 190, 310, 680 - i * 30, 9),
			at('from the samples.', 190, 270, 669 - i * 30, 9),
			at(`Seen to help in ${n.toLowerCase()} rooms`, 350, 500, 680 - i * 30, 9),
			at('and in small groups.', 350, 450, 669 - i * 30, 9)
		]);
		const blocks = page([
			at('Table S2. What was done and why it was done', 50, 300, 700, 9),
			...rows,
			...prose(50, 290, 480, 22, 7),
			...prose(310, 550, 476, 22, 8)
		]);
		const cells = blocks.filter(b => b.tableId);
		assert.equal(new Set(cells.map(b => b.tableCol)).size, 3);
		assert.ok(cells.some(b => b.sourceText === 'Seen to help in heat rooms and in small groups.'), cells.map(b => b.sourceText).join(' | '));
	});
});

describe('captions, headings, sizes', () => {
	it('knows how supplements number their tables and figures', () => {
		for (const t of ['Table S4. Definitions', 'eTable 2. Values', 'Supplementary Table 3: Sites', 'Table A.1. Terms', '表 2:数据']) {
			assert.match(t, TABLE_CAPTION, t);
		}
		for (const t of ['Figure S1. Plots', 'Extended Data Fig. 3', 'eFigure 1']) assert.match(t, FIGURE_OR_TABLE, t);
		for (const t of ['Tables of values', 'effective figures', 'Table salt was used']) assert.doesNotMatch(t, FIGURE_OR_TABLE, t);
	});
	it('tells a numbered heading from a measure at the start of a line', () => {
		for (const t of ['2.1 Study design', '3.2. Lack of rest', '4.6.1 Results']) assert.ok(isSectionNumberHeading(t), t);
		for (const t of ['0.6 mGy per scan', '2.5 mm slices', '3.0 T scanner', '1.96 SD']) assert.ok(!isSectionNumberHeading(t), t);
	});
	it('knows the name of a section on a line of its own', () => {
		for (const t of ['Results', '4. Discussion', 'C O N C L U S I O N S']) assert.ok(isSectionNameLine(t), t);
		for (const t of ['results', 'Results of the second visit']) assert.ok(!isSectionNameLine(t), t);
	});
	it('does not weld a new sentence in another size to the lines above it', () => {
		const block = (
			sourceText: string,
			top: number,
			fontSize: number
		): SourceBlock => ({
			id: sourceText.slice(0, 4),
			pageIndex: 0,
			order: 0,
			type: 'paragraph',
			sourceText,
			fontSize,
			lineRectsPdf: [[50, top - fontSize, 540, top]],
			column: -1
		} as SourceBlock);
		const authors = block('Ada Marlow, MD; Ben Teagan, PhD;', 600, 11.5);
		assert.equal(canMerge(authors, block('Background and aims of the study in short.', 585, 10)), false);
		assert.equal(canMerge(authors, block('Cyr Orsini, MD; Dag Hadley, MD', 585, 11.5)), true);
	});
});

describe('columns from the blocks, and the sentence that crosses them', () => {
	const block = (id: string, sourceText: string, rect: [number, number, number, number], column: number): SourceBlock => {
		const n = Math.max(1, Math.round((rect[3] - rect[1]) / 12));
		return {
			id,
			pageIndex: 0,
			order: 0,
			type: 'paragraph',
			sourceText,
			fontSize: 10,
			column,
			lineRectsPdf: Array.from({ length: n }, (_, i) => [rect[0], rect[3] - i * 12 - 10, rect[2], rect[3] - i * 12]),
			boundingBox: { x: rect[0], y: 792 - rect[3], width: rect[2] - rect[0], height: rect[3] - rect[1] }
		} as SourceBlock;
	};
	const long = 'The samples were kept in a cool room and each was read twice by one of us before the visit. ';
	const left = block('left', `${long}Both gave the same value in the`, [40, 40, 246, 400], -1);
	const right = block('right', `derivation group. ${long}`, [258, 40, 464, 680], 2);

	it('numbers them from left to right where the page-wide vote went wrong (2609 p5)', () => {
		assert.deepEqual(correctColumns([left, right]).map(b => b.column), [0, 1]);
		const across = block('across', long, [40, 700, 464, 730], -1);
		assert.deepEqual(correctColumns([across, left, right]).map(b => b.column), [-1, 0, 1]);
		// One column alone, or columns that were right, are left as they are.
		const fine = [{ ...left, column: 0 }, { ...right, column: 1 }];
		assert.equal(correctColumns(fine), fine);
		assert.deepEqual(correctColumns([left]).map(b => b.column), [-1]);
	});

	it('links the two halves of a sentence, and one that ends on "showing a" with a name after it', () => {
		assert.deepEqual(continuityLinks([correctColumns([left, right])]), [['left', 'right']]);
		const open = { ...left, sourceText: `${long}The first group did better, showing a` },
			name = { ...right, sourceText: `C-value of 0.73 in all. ${long}` };
		assert.deepEqual(continuityLinks([correctColumns([open, name])]), [['left', 'right']]);
		const closed = { ...left, sourceText: `${long}The first group did better, see Orsini` };
		assert.deepEqual(continuityLinks([correctColumns([closed, name])]), []);
	});

	it('takes the raised number of an address for no middle of a sentence', () => {
		const address = { ...right, sourceText: '³Institute of Rest, Some Town, Some Country' };
		assert.deepEqual(continuityLinks([correctColumns([{ ...left, sourceText: 'Department of Cold Rooms, Another Town, Another Country' }, address])]), []);
	});
});
