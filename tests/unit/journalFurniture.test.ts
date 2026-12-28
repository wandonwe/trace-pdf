import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isJournalFurniture, isRunningHeadOrFoot, type Rect } from '../../src/structure/metaFilter.js';
import { buildBlocksFromSpans, type SpanItem } from '../../src/structure/spanBlockBuilder.js';

const locator = 'Radiology: Volume 256: Number 1—July 2010';
const baeFooter: Rect = [408.335, 57.389, 581.990, 64.389];

test('complete journal locators just beyond the old eight-percent margin are furniture', () => {
	assert.equal(isRunningHeadOrFoot(baeFooter, 783, 1, locator), false, 'the actual Bae footer is outside the old band');
	for (const text of [
		locator,
		`radiology.rsna.org n ${locator}`,
		`${locator} ■ radiology.rsna.org`,
		`40 radiology.rsna.org ▪ ${locator}`,
		`${locator} ■ radiology.rsna.org 40`,
		'Journal of Examples: Volume 12: Issue 3—March 2025',
		'Imaging Research: Vol. 42; No. 7–Sep. 2024'
	]) {
		assert.ok(isJournalFurniture(text, baeFooter, 783), text);
	}
});

test('journal furniture recognition is invariant to page scale and accepts headers', () => {
	for (const scale of [0.5, 1, 2]) {
		assert.ok(isJournalFurniture(locator, baeFooter.map(x => x * scale) as Rect, 783 * scale));
		assert.ok(isJournalFurniture(locator, [40, 735, 400, 745].map(x => x * scale) as Rect, 783 * scale));
	}
});

test('margin location, complete locator grammar and bounded height are all required', () => {
	for (const text of [
		'Radiology',
		'Volume 256',
		'radiology.rsna.org',
		'The volume was measured in July 2010.',
		`The report cited ${locator} and other sources.`,
		`“${locator}” was printed on the cover.`,
		'Radiology: Volume 256: Number 1',
		'Volume CT dose index was 2.48 mGy in the patient.',
		`${locator} We measured the blood volume.`
	]) assert.ok(!isJournalFurniture(text, baeFooter, 783), text);
	assert.ok(!isJournalFurniture(locator, [40, 300, 400, 310], 783), 'same wording inside body stays translatable');
	assert.ok(!isJournalFurniture(locator, [40, 10, 400, 70], 783), 'a multi-line body extent cannot be furniture');
	for (const height of [0, -1, NaN, Infinity]) assert.ok(!isJournalFurniture(locator, baeFooter, height));
	assert.ok(!isJournalFurniture(locator, [40, 30, 40, 40], 783));
});

test('explicit journal locators override title classification without suppressing article titles', () => {
	const items: SpanItem[] = [
		{ text: 'Assessment of blood volume', rect: [50, 748, 400, 768], fontSize: 20 },
		{ text: 'The study examined contrast enhancement in patients.', rect: [50, 600, 400, 610], fontSize: 10 },
		{ text: locator, rect: [50, 65, 500, 80], fontSize: 15 }
	];
	const blocks = buildBlocksFromSpans(items, { pageIndex: 0, pageWidth: 600, pageHeight: 840 }).blocks;
	assert.equal(blocks.find(b => b.sourceText === locator)?.translationMode, 'preserve');
	assert.notEqual(blocks.find(b => b.sourceText === 'Assessment of blood volume')?.translationMode, 'preserve');
});
