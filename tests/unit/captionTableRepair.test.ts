import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBlocksFromSpans } from '../../src/structure/spanBlockBuilder.js';

test('reference requests translate titles in both structured and plain recovery modes', async () => {
	const { buildSystemPrompt } = await import('../../src/translate/promptBuilder.js');
	const request = {
		sourceLanguage: 'en',
		targetLanguage: 'zh-CN',
		documentTitle: 'T',
		previousContext: '',
		blocks: [{ id: 'r', type: 'list' as const, text: '1. Smith A. A clinical study. Journal 2021;1:2.' }]
	};
	for (const plain of [false, true]) {
		assert.match(buildSystemPrompt({ ...request, plain, referenceContent: true }), /article or book TITLE/);
		assert.doesNotMatch(buildSystemPrompt({ ...request, plain }), /article or book TITLE/);
	}
});

test('grid partitioning retains isolated one-character symbols', () => {
	const items = [
		{ text: 'Heading', rect: [0, 90, 30, 100] as [number, number, number, number], fontSize: 8 },
		{ text: '¼', rect: [5, 65, 10, 73] as [number, number, number, number], fontSize: 8 },
		{ text: 'value', rect: [55, 65, 78, 73] as [number, number, number, number], fontSize: 8 }
	];
	const grid = { columns: [0, 50, 100], rows: [0, 20, 40], region: { left: 0, top: 0, width: 100, height: 40 } };
	const blocks = buildBlocksFromSpans(items, { pageIndex: 0, pageWidth: 100, pageHeight: 100, grid });
	assert.ok(blocks.blocks.some(b => b.sourceText.includes('¼')));
});
