import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { structureSpanPage } from '../../src/structure/pagePipeline.js';
import type { SpanItem } from '../../src/structure/spanBlockBuilder.js';
import type { SourceBlock } from '../../src/types/models.js';
import { continuityLinks } from '../../src/translate/sourceContinuity.js';
import { isMention } from '../../src/structure/captionLabel.js';
import { labelFloatNotes } from '../../src/structure/floatNotes.js';
import { flowOrder } from '../../src/structure/pageFlow.js';

/** Real pages, their words replaced by invented ones (scripts/mask-fixture.py). */
const real = (name: string): SourceBlock[] => {
	const { context, ...rest } = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'regression', `${name}.page.json`), 'utf8'));
	return structureSpanPage(rest, context).blocks;
};
const at = (text: string, left: number, right: number, top: number, size = 10): SpanItem => ({ text, rect: [left, top - size, right, top], fontSize: size });
const WORDS = 'the samples were kept in a cool room and each was read twice by one of us before the second visit which came after some weeks'.split(' ');
const line = (k: number, n = 8): string => Array.from({ length: n }, (_, i) => WORDS[(k * 5 + i) % WORDS.length]).join(' ');

/** A finished block; `top` and `bottom` from the top of the page. */
const block = (id: string, sourceText: string, [left, top, right, bottom]: [number, number, number, number], more: Partial<SourceBlock> = {}): SourceBlock => {
	const size = more.fontSize ?? 10, n = Math.max(1, Math.round((bottom - top) / (size * 1.2)));
	return {
		id,
		pageIndex: 0,
		order: 0,
		type: 'paragraph',
		sourceText,
		fontSize: size,
		column: left < 250 ? 0 : 1,
		lineRectsPdf: Array.from({ length: n }, (_, i) => [left, 792 - top - i * size * 1.2 - size, right, 792 - top - i * size * 1.2]),
		boundingBox: { x: left, y: top, width: right - left, height: bottom - top },
		...more
	} as SourceBlock;
};
const LONG = 'The samples were kept in a cool room and each was read twice by one of us before the visit. ';
const HALF = `${LONG}Both readers gave the same value in the`, REST = `second visit, which came after some weeks of rest. ${LONG}`;

describe('text at the foot of a full page', () => {
	const page = (gap: number, size: number): SourceBlock[] => {
		const items: SpanItem[] = [];
		for (let i = 0; i < 55; i++) items.push(at(i === 54 ? 'the second visit.' : line(i), 54, i === 54 ? 130 : 290, 732 - i * 12.2));
		const foot = 732 - 54 * 12.2 - 10 - gap;
		items.push(at(`Of these ${line(3, 6)}`, size === 10 ? 64 : 54, 290, foot, size), at(`${line(9, 6)} (Table 1). Figure`, 54, 290, foot - 12, size));
		return structureSpanPage(
			{ items, pageWidth: 612, pageHeight: 792 },
			{ pageIndex: 0, includeReferences: true, referencesAlreadyStarted: false, bodyFontSize: 10 }
		).blocks;
	};
	it('is translated: two lines of body text are no running foot (3358 p3, 2721 p2)', () => {
		const last = page(2.2, 10).find(b => b.sourceText.includes('Of these'))!;
		assert.notEqual(last.translationMode, 'preserve', last.preserveReason);
	});
	it('is translated on the real page too (3358 p7)', () => {
		const kept = real('3358-p7').filter(b => b.translationMode === 'preserve' && b.fontSize! > 9.5 && b.sourceText.length > 60);
		assert.deepEqual(kept.map(b => b.sourceText.slice(0, 40)), []);
	});
	it('a foot in smaller type apart from the text is one still', () => {
		const last = page(16, 7).find(b => b.sourceText.includes('Of these'))!;
		assert.equal(last.translationMode, 'preserve');
	});
});

describe('order past a figure', () => {
	it('as the sentences of a real page say (3098 p5)', () => {
		const text = real('3098-p5').filter(b => b.type === 'paragraph' && b.sourceText.length > 150);
		for (let i = 1; i < text.length; i++) {
			if (/^\p{Ll}/u.test(text[i]!.sourceText)) assert.doesNotMatch(text[i - 1]!.sourceText, /[.!?]$/, `block ${i}`);
		}
		assert.ok(text.some(b => /^\p{Ll}/u.test(b.sourceText)), 'a sentence crosses the columns');
	});
	it('goes down each column under the figure where the sentences say so', () => {
		const unit = (rect: [number, number, number, number], open = false, midway = false) => ({ rect, size: 10, chars: 400, open, midway });
		// Two columns, white where the figure is, two columns. The left one above goes on in the right one above.
		const units = [
			unit([50, 500, 290, 700], true),
			unit([50, 100, 290, 300], true, false),
			unit([310, 500, 550, 700], false, true),
			unit([310, 100, 550, 300], false, true)
		];
		assert.deepEqual(flowOrder(units), [0, 2, 1, 3]);
		// A capital in the middle of a sentence is no break to be mended by another order (3386 p6).
		assert.deepEqual(flowOrder(units.map((u, i) => ({ ...u, open: i === 1, midway: false, size: i === 3 ? 8 : 10 }))), [0, 1, 2, 3]);
		assert.deepEqual(flowOrder([]), [], 'nothing to read');
		// Without that evidence each column is read to its end.
		assert.deepEqual(flowOrder(units.map(u => ({ ...u, open: false, midway: false }))), [0, 1, 2, 3]);
	});
});

describe('captions and notes', () => {
	it('tells a sentence that speaks of a table from its caption (2699 p6)', () => {
		for (const t of ['Table 2 and Supplemental Table 3 show', 'Fig. 3, which was', 'Figure 2a) gives', 'Table 4 is']) assert.ok(isMention(t), t);
		for (const t of ['Table 2. Values', 'Figure 3 Mean dose', 'Table 1 continued', 'Fig. 2 A second reading']) assert.ok(!isMention(t), t);
		assert.ok(isMention('Table S1. Search strategy .................... 4'), 'a line of a list of tables');
	});
	it('gives a note under a table to the table, and leaves body text alone', () => {
		const cell = block('cell', '4.2', [54, 100, 290, 200], { type: 'table', tableId: 't' });
		const typed = (text: string, top = 206, fontSize = 8): string =>
			labelFloatNotes([cell, block('n', text, [54, top, 290, top + 20], { fontSize })], 10)[1]!.type;
		for (const t of [
			'Values are n (%).',
			'Note.—Data are means.',
			'Abbreviations: BMI, body mass index.',
			'HU Hounsfield unit; SNR Signal-to-noise ratio',
			'HRP indicates high-risk plaque; LAP, low-attenuation plaque'
		]) assert.equal(typed(t), 'caption', t);
		assert.equal(typed('Values are n (%).', 206, 10), 'paragraph', 'in the size of the text');
		assert.equal(typed('Values are n (%).', 400), 'paragraph', 'far from any table');
		assert.equal(typed('The readers agreed; the values did not.'), 'paragraph');
	});
});

describe('a sentence followed past what stands in its way', () => {
	const left = block('left', HALF, [50, 100, 290, 600]), right = block('right', REST, [310, 60, 550, 500]);
	it('past a box under the first column (3145 p2)', () => {
		assert.deepEqual(continuityLinks([[left, block('box', 'Key points. Rest is good.', [50, 640, 290, 664]), right]]), [['left', 'right']]);
	});
	it('past a note in small type that ends without a stop (2757 p1)', () => {
		const note = block('note', 'Supplementary data are available at the end of the article', [50, 640, 290, 660], { fontSize: 7 });
		assert.deepEqual(continuityLinks([[left, note, right]]), [['left', 'right']]);
	});
	it('not past a heading, nor to a new sentence', () => {
		const head = block('head', 'Results', [50, 640, 290, 652], { type: 'heading' });
		assert.deepEqual(continuityLinks([[left, head, right]]), []);
		assert.deepEqual(continuityLinks([[left, block('box', 'Rest is good.', [50, 640, 290, 652]), { ...right, sourceText: LONG }]]), []);
	});
	it('over the page past the names and numbers of a figure (2699 p10)', () => {
		const next = (
			label: string
		): SourceBlock[] => [
			block('label', label, [50, 60, 90, 70], { type: 'heading', pageIndex: 1 }),
			block('rest', REST, [50, 400, 290, 600], { pageIndex: 1 })
		];
		const before = [{ ...left, boundingBox: { x: 50, y: 100, width: 240, height: 640 } }];
		assert.deepEqual(continuityLinks([before, next('100')]), [['left', 'rest']]);
		assert.deepEqual(continuityLinks([before, next('CTA 1VD')]), [['left', 'rest']]);
		const heading = next('Results of the visit');
		heading[0] = block('label', 'Results of the visit', [50, 384, 290, 396], { type: 'heading', pageIndex: 1 });
		assert.deepEqual(continuityLinks([before, heading]), []);
	});
});
