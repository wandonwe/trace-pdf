/** Signs of publishers' symbol fonts, equation numbers in three runs, and "tables" that are an index. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSymbolRuns } from '../../src/pdf/symbolRuns.js';
import { numberedEquations } from '../../src/structure/displayFormula.js';
import { structureSpanPage } from '../../src/structure/pagePipeline.js';
import { indexesAreNoTables } from '../../src/structure/indexTables.js';
import type { SourceBlock } from '../../src/types/models.js';

type Rect = [number, number, number, number];
const row = (y: number, x: number, ...texts: string[]) =>
	texts.map(text => {
		const rect: Rect = [x, y, x + text.length * 5, y + 10];
		x = rect[2] + 2;
		return { text, rect, fontSize: 10 };
	});
const read = (...texts: string[]): string[] => readSymbolRuns(row(700, 50, ...texts)).map(r => r.text);

test('signs of a symbol font are read as what the page shows (2699 p1, 3244 p12)', () => {
	assert.deepEqual(read('0.81; P', '¼', '0.011)'), ['0.81; P', '=', '0.011)']);
	assert.deepEqual(read('CABG', '¼', 'coronary artery bypass'), ['CABG', '=', 'coronary artery bypass']);
	assert.deepEqual(read('T', 'þ', '273', ', ð', '5:2', 'Þ'), ['T', '+', '273', ', (', '5:2', ')']);
});

test('a quarter is a quarter, and words keep their letters', () => {
	assert.deepEqual(read('about ¼ of the patients'), ['about ¼ of the patients']);
	assert.deepEqual(read('in', '¼', 'of the patients'), ['in', '¼', 'of the patients']);
	assert.deepEqual(read('1', '¼', 'inch'), ['1', '¼', 'inch']);
	assert.deepEqual(read('Þórður og Guðrún'), ['Þórður og Guðrún']);
});

test('the translator is given the sign, not the letter that stood for it', () => {
	const items = [...row(700, 50, 'The value was improved in the first group of patients (P', '¼', '0.011) but not in the second.')];
	const { blocks } = structureSpanPage(
		{ items, pageWidth: 612, pageHeight: 792 },
		{ pageIndex: 0, includeReferences: true, referencesAlreadyStarted: false, bodyFontSize: 10 }
	);
	assert.match(blocks.map(b => b.sourceText).join(' '), /P = 0\.011/);
	assert.deepEqual(blocks.flatMap(b => b.sourceSpanIds ?? []).sort(), [0, 1, 2]);
});

test('an equation is known by a number whose brackets are runs of their own', () => {
	const bracket: Rect = [400, 700, 404, 710], digits: Rect = [404, 700, 416, 710], close: Rect = [416, 700, 420, 710];
	const items = [
		...row(700, 200, 'y', '=', 'a x', '+ b'),
		{ text: '(', rect: bracket, fontSize: 10 },
		{ text: '5:7', rect: digits, fontSize: 10 },
		{ text: ')', rect: close, fontSize: 10 }
	];
	const [found] = numberedEquations(items);
	assert.equal(found?.number.text, '(5:7)');
	assert.equal(found?.parts.length, 3);
	assert.equal(found?.members.length, 4);
	const count = items.map(i => (i.text === '5:7' ? { ...i, text: '45' } : i));
	assert.equal(numberedEquations(count).length, 0, 'a count in brackets is none');
});

const cell = (i: number, sourceText: string, extra: Partial<SourceBlock> = {}): SourceBlock =>
	({
		id: `c${i}`,
		pageIndex: 0,
		order: i,
		type: 'table',
		sourceText,
		fontSize: 10,
		tableId: 't',
		tableRow: i,
		tableCol: 0,
		tableSource: 'inferred',
		translationMode: 'translate',
		sourceSpanIds: [i],
		lineRectsPdf: [[50, 700 - i * 12, 200, 710 - i * 12]],
		boundingBox: { x: 50, y: 82 + i * 12, width: 150, height: 10 },
		...extra
	}) as SourceBlock;
test('lines that end in page numbers are a list; a table with a caption stays (3225 p137)', () => {
	const entries = Array.from({ length: 24 }, (_, i) => cell(i, `loading images ${i + 3}`));
	const out = indexesAreNoTables(entries);
	assert.ok(out.every(b => b.type === 'list' && b.tableId === undefined && b.sourceRegion?.kind === 'list-entry'));
	const caption = {
		...cell(99, 'Table 3. Counts by group'),
		tableId: undefined,
		type: 'caption',
		boundingBox: { x: 50, y: 66, width: 150, height: 10 }
	} as SourceBlock;
	assert.ok(indexesAreNoTables([caption, ...entries]).slice(1).every(b => b.tableId === 't'));
	const data = Array.from({ length: 24 }, (_, i) => cell(i, i % 2 ? `${i}.4` : `group ${i}`));
	assert.equal(indexesAreNoTables(data), data);
	const groups = Array.from({ length: 24 }, (_, i) => cell(i, i % 4 ? `Stage ${i}` : '12%'));
	assert.equal(indexesAreNoTables(groups), groups, 'names that end in a number beside shares are data');
	const studies = Array.from({ length: 24 }, (_, i) => cell(i, `Chow et al. ${1995 + i}`));
	assert.equal(indexesAreNoTables(studies), studies, 'a year is no page');
	const kinds = Array.from({ length: 48 }, (_, i) => cell(i, i % 3 ? `Reader ${i}` : 'retrospective', { tableCol: i % 3 }));
	assert.equal(indexesAreNoTables(kinds), kinds, 'a column of another kind makes it a table');
});
