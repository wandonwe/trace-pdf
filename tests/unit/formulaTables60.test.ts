/**
 * TRACE P2 (A6) · aligned display mathematics found as a table. Its fragment
 * cells are kept in the source language (they came back "untranslated" when
 * sent one by one, 3200 p641); a sentence among them is still translated; a
 * data table — short numbers, comparators, units — is not touched.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isFormulaFragment, preserveFormulaTables } from '../../src/structure/formulaTables.js';
import type { SourceBlock } from '../../src/types/models.js';

const cell = (tableId: string, i: number, text: string, extra: Partial<SourceBlock> = {}): SourceBlock =>
	({ id: `${tableId}-c${i}`, pageIndex: 0, order: i, type: 'paragraph', sourceText: text, tableId, ...extra }) as SourceBlock;

test('formula fragments are recognised, words are not', () => {
	for (const t of ['logSn∗ =', 'logb∗tXi', '1 ∑n n i', '→ W∗', '=1', 'h(X1, X2, . . . , Xn) ≤ h(X2, X3, . . . , Xn) + h(X1).', 'k']) {
		assert.ok(isFormulaFragment(t), t);
	}
	for (const t of ['with probability 1.', 'Adding these n inequalities', 'Lognormal', 'Distribution', 'logistic regression']) {
		assert.ok(!isFormulaFragment(t), t);
	}
});

test('a table of aligned mathematics keeps its fragments; a sentence among them is still translated', () => {
	const texts = ['1 ∑n n i', 'logSn∗ =', 'logb∗tXi', '=1', '→ W∗', 'with probability 1.', '1 n'];
	const out = preserveFormulaTables(texts.map((t, i) => cell('m', i, t)));
	for (const b of out) {
		if (b.sourceText === 'with probability 1.') assert.equal(b.translationMode, undefined, 'the sentence is translated');
		else assert.deepEqual([b.translationMode, b.preserveReason], ['preserve', 'display-formula'], b.sourceText);
	}
});

test('a data table is untouched: short numbers, comparators and units are not algebra', () => {
	const texts = [
		'BMI (kg/m²)',
		'CO (l/min)/ EF (%)',
		'21 (16;5)',
		'59 (34–74)',
		'<0.001',
		'55 ± 9',
		'HR (95% CI)',
		'1.72 (0.98–3.01)',
		'n = 126',
		'COR',
		'LOE',
		'2b'
	];
	const blocks = texts.map((t, i) => cell('d', i, t));
	assert.deepEqual(preserveFormulaTables(blocks), blocks);
});

test('blocks outside tables are never changed', () => {
	const prose = { id: 'p', pageIndex: 0, order: 0, type: 'paragraph', sourceText: 'x = y + z' } as SourceBlock;
	assert.deepEqual(preserveFormulaTables([prose]), [prose]);
});

/** Cells set out in rows, 60 pt apart and 14 pt under each other, from y = 300. */
const grid = (rows: string[][], extra: Partial<SourceBlock> = {}): SourceBlock[] =>
	rows.flatMap((row, r) =>
		row.map((text, c) =>
			cell('page-0-inferred-0', r * row.length + c, text, {
				tableRow: r,
				tableCol: c,
				tableSource: 'text-alignment',
				tableGeometry: 'inferred',
				tableConfidence: 'strong',
				tableRectPdf: [0, 0, 1, 1],
				fontSize: 10,
				boundingBox: { x: 100 + c * 60, y: 300 + r * 14, width: 40, height: 10 },
				sourceRegion: { id: 'cell', kind: 'table-cell', boundsPdf: [0, 0, 1, 1], evidence: 'table-cell' } as unknown as SourceBlock['sourceRegion'],
				...extra
			})
		)
	);
const caption = (y: number): SourceBlock =>
	({
		id: 'cap',
		pageIndex: 0,
		order: 99,
		type: 'table',
		sourceText: 'Table 2. Fit of the models',
		boundingBox: { x: 100, y, width: 200, height: 10 }
	}) as SourceBlock;
const tabled = (blocks: SourceBlock[]) => blocks.filter(b => Object.keys(b).some(k => /^table[A-Z]/.test(k)) || b.sourceRegion?.kind === 'table-cell').length;
const EQUATIONS = [['H(X, Y)', '= H(X) + H(Y|X)', '(2.14)'], ['h(X)', '≤ ∑ h(Xi)', '(2.15)'], ['I(X; Y)', '= H(Y) − H(Y|X)', '(2.16)']];

test('equations under each other are no table: they lose every mark of one and stay as they are', () => {
	const before = grid(EQUATIONS), out = preserveFormulaTables(before);
	assert.equal(tabled(out), 0);
	assert.deepEqual(out.map(b => [b.id, b.sourceText]), before.map(b => [b.id, b.sourceText]), 'the same blocks in the same order');
	assert.ok(out.every(b => b.translationMode === 'preserve' && b.preserveReason === 'display-formula'));
	assert.equal(tabled(before), before.length, 'what came in is not changed');
});

test('a table of formulas stays a table: its caption above or below it, or drawn borders, say so', () => {
	const cells = grid(EQUATIONS);
	// The cells stand from y = 300 to 338; 60 pt leave room for a line of units or a note.
	for (const y of [275, 230, 345, 390]) {
		assert.equal(tabled(preserveFormulaTables([...cells, caption(y)])), cells.length, `caption at ${y}`);
	}
	assert.equal(tabled(preserveFormulaTables([...cells, caption(700)])), 0, 'the caption of another table, far below');
	assert.equal(tabled(preserveFormulaTables(grid(EQUATIONS, { tableSource: 'border' }))), cells.length, 'borders');
});

test('a small table of numbers stays a table without any caption', () => {
	const cells = grid([['k', 'R²', 'β'], ['1', '= 0.81', '0.2'], ['2', '= 0.84', '0.3'], ['3', '= 0.86', '0.4']]);
	assert.equal(tabled(preserveFormulaTables(cells)), cells.length);
});

test('results are no algebra, equations named by the same letters are', () => {
	const results = grid([['AUC = 0.80', 'P = 0.041'], ['HR = 1.4 (1.1–1.8)', 'P < .001'], ['CTA', 'n = 126'], ['MRI', 'OR = 2.3']]);
	assert.deepEqual(preserveFormulaTables(results), results);
	for (const t of ['OR = a/b', 'HR = h(t)/h0(t)', 'CI = [a, b]', 'SNR = S/N', 'n = 2']) assert.ok(isFormulaFragment(t), t);
	const equations = grid([['OR = a/b', 'HR = h(t)/h0(t)'], ['SNR = S/N', 'CI = [a, b]']]);
	assert.ok(preserveFormulaTables(equations).every(b => b.translationMode === 'preserve'));
});

test('words among the equations are translated, the rest of an equation is not', () => {
	const out = preserveFormulaTables(grid([...EQUATIONS, ['with probability one', '= nlim→∞', '(2.17)']]));
	assert.equal(tabled(out), 0);
	assert.equal(out.find(b => b.sourceText === 'with probability one')!.translationMode, undefined);
	assert.equal(out.find(b => b.sourceText === '= nlim→∞')!.translationMode, 'preserve');
});

test('through the regions of the page, equations set free join no paragraph', async () => {
	const { finalizePageRegions } = await import('../../src/structure/pageRegions.js');
	const rect = (
		b: SourceBlock
	) => [b.boundingBox!.x, 792 - b.boundingBox!.y - b.boundingBox!.height, b.boundingBox!.x + b.boundingBox!.width, 792 - b.boundingBox!.y];
	const prose = (id: string, y: number, text: string) =>
		cell('', 0, text, { id, tableId: undefined, fontSize: 10, column: 0, boundingBox: { x: 100, y, width: 300, height: 10 } });
	const page = [
		prose('p1', 280, 'By the chain rule we have'),
		...grid(EQUATIONS, { column: 0 }),
		prose('p2', 348, 'where the last step follows from the definition of entropy.')
	].map((b, i) => ({ ...b, order: i, lineRectsPdf: [rect(b)] })) as SourceBlock[];
	const out = finalizePageRegions(preserveFormulaTables(page), 792);
	const words = out.filter(b => b.translationMode !== 'preserve').map(b => b.sourceText).join(' ');
	assert.ok(words.includes('By the chain rule we have') && words.includes('definition of entropy'));
	assert.ok(!/[=≤∑]/.test(words), words);
	assert.equal(
		out.filter(b => b.translationMode === 'preserve').map(b => b.sourceText).join('').replace(/\s/g, ''),
		EQUATIONS.flat().join('').replace(/\s/g, '')
	);
});

test('an equation with its number at the end of the row is no table, though text runs round it; a spread is none (3244 p12, 3200 p580)', () => {
	const at = (i: number, row: number, col: number, text: string): SourceBlock =>
		cell(
			'e',
			i,
			text,
			{
				tableRow: row,
				tableCol: col,
				tableSource: 'inferred',
				fontSize: 10,
				boundingBox: { x: 50 + col * 60, y: 100 + row * 14, width: 50, height: 10 }
			} as unknown as Partial<SourceBlock>
		);
	const round = [
		at(0, 0, 0, 'where the pressure is given'),
		at(1, 1, 0, 'H(X) = ∑ p(x)'),
		at(2, 1, 2, '(5.10)'),
		at(3, 2, 0, '= K(x)'),
		at(4, 3, 0, 'and the comparison showed'),
		at(5, 3, 1, '→ W'),
		at(6, 4, 0, 'of the second method')
	];
	assert.ok(preserveFormulaTables(round).every(b => b.tableId === undefined));
	assert.equal(preserveFormulaTables(round).find(b => b.id === 'e-c0')!.translationMode, undefined, 'its text is translated');
	const data = [at(0, 0, 0, 'Mean age'), at(1, 0, 1, '65.2'), at(2, 0, 2, '(12.3)'), at(3, 1, 0, 'P value'), at(4, 1, 1, 'P = 0.01'), at(5, 1, 2, '(11.1)')];
	assert.equal(preserveFormulaTables(data), data);
});
