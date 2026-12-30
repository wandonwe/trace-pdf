import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { structureSpanPage } from '../../src/structure/pagePipeline.js';
import { buildDocumentStyle } from '../../src/structure/documentStyle.js';
import type { SpanItem } from '../../src/structure/spanBlockBuilder.js';
import type { SourceBlock } from '../../src/types/models.js';
import { continuityLinks } from '../../src/translate/sourceContinuity.js';

const load = (name: string) => JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'regression', `${name}.page.json`), 'utf8'));
/** Every number that is a length, times `k`. */
const LENGTHS = new Set(['rect', 'fontSize', 'pageWidth', 'pageHeight', 'bodyFontSize', 'knownGutters', 'paragraphIndent', 'grid', 'grids', 'obstacles']);
const times = (v: unknown, k: number): unknown =>
	typeof v === 'number' ?
		v * k :
		Array.isArray(v) ?
		v.map(x => times(x, k)) :
		v && typeof v === 'object'
		? Object.fromEntries(Object.entries(v).map(([name, x]) => [name, name === 'spans' ? x : times(x, k)]))
		: v;
const scaled = (page: Record<string, unknown>, k: number): any =>
	Object.fromEntries(
		Object.entries(page).map((
			[name, v]
		) => [
			name,
			LENGTHS.has(name)
				? times(v, k)
				: name === 'items'
				? (v as SpanItem[]).map(i => scaled(i as never, k))
				: name === 'context'
				? scaled(v as never, k)
				: v
		])
	);
const blocks = (page: any): SourceBlock[] => {
	const { context, ...rest } = page;
	return structureSpanPage(rest, context).blocks;
};
const division = (list: SourceBlock[]): string[] => list.map(b => `${b.type}${b.tableId ? 'T' : ''} ${(b.sourceSpanIds ?? []).join()}`);

describe('a page is divided the same way at any size', () => {
	for (const name of ['2609-p8', '2699-p12', '3064-p8', '3098-p5', '3244-p8', '3276-p4', '3358-p7']) {
		it(name, () => {
			const page = load(name), as = blocks(page);
			for (const k of [0.8, 1.25, 1.6]) {
				const other = blocks(scaled(page, k));
				assert.deepEqual(division(other), division(as), `×${k}`);
				// What comes out is in the size that went in.
				other.forEach((b, i) =>
					b.lineRectsPdf?.forEach((r, n) => r.forEach((v, m) => assert.ok(Math.abs(v - as[i]!.lineRectsPdf![n]![m]! * k) < 0.01, `${b.id} ×${k}`)))
				);
			}
		});
	}

	it('and so is the style of a document', () => {
		const pages = ['3276-p4', '3358-p7', '3244-p8', '3098-p5'].map(load);
		const as = buildDocumentStyle(pages);
		const other = buildDocumentStyle(pages.map(p => scaled(p, 1.3)));
		assert.ok(Math.abs(other.bodyFontSize - as.bodyFontSize * 1.3) < 0.02);
		assert.deepEqual(other.referenceRanges, as.referenceRanges);
		assert.equal(other.furniture.length, as.furniture.length);
	});
});

describe('numbered equations', () => {
	const at = (text: string, left: number, bottom: number, right: number, size = 10): SpanItem => ({
		text,
		rect: [left, bottom, right, bottom + size],
		fontSize: size
	});
	const words = 'the samples were kept in a cool room and each was read twice by one of us'.split(' ');
	const prose = (y: number, n: number): SpanItem[] =>
		Array.from({ length: n }, (_, i) => at(Array.from({ length: 12 }, (_, k) => words[(i * 5 + k) % words.length]).join(' '), 60, y - i * 12, 400));
	it('stand by themselves on a page without a table too, their numbers out of the sentence (3085 p3)', () => {
		const items = [
			...prose(700, 5),
			at('The two are related by', 60, 640, 170),
			at('a', 200, 612, 206),
			at('=', 212, 612, 219),
			at('b', 232, 619, 238),
			at('1 + b', 225, 605, 247),
			at('(3)', 386, 612, 400),
			at('where b is the value kept in the room and read by one of us', 60, 584, 400),
			...prose(572, 5)
		];
		const { blocks } = structureSpanPage(
			{ items, pageWidth: 460, pageHeight: 780 },
			{ pageIndex: 0, includeReferences: true, referencesAlreadyStarted: false, bodyFontSize: 10 }
		);
		const equation = blocks.filter(b => b.preserveReason === 'display-formula');
		assert.equal(equation.length, 2, 'the equation and its number');
		assert.ok(blocks.filter(b => b.translationMode !== 'preserve').every(b => !/\(3\)|1 \+ b/.test(b.sourceText)));
		assert.ok(blocks.some(b => b.sourceText.startsWith('where b is')));
	});
});

describe('sizes are compared as they are', () => {
	it('links 9 pt text to 10 pt text, the least step allowed, whatever the last decimals (2609 p5)', () => {
		const block = (id: string, sourceText: string, x: number, y: number, fontSize: number): SourceBlock => ({
			id,
			pageIndex: 0,
			order: 0,
			type: 'paragraph',
			sourceText,
			fontSize,
			column: x < 250 ? 0 : 1,
			lineRectsPdf: Array.from({ length: 20 }, (_, i) => [x, 792 - y - i * 12 - 10, x + 240, 792 - y - i * 12]),
			boundingBox: { x, y, width: 240, height: 238 }
		});
		const long = 'The samples were kept in a cool room and each was read twice by one of us before the visit. ';
		const pair = [block('a', `${long}Both gave the`, 50, 400, 8.9639), block('b', `same value in the end. ${long}`, 310, 80, 9.96)];
		assert.deepEqual(continuityLinks([pair]), [['a', 'b']]);
	});
});
