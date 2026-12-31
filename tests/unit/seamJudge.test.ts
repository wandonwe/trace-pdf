/** The optional word of a language model on whether a sentence goes on: what is asked, what is believed, what happens without. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SourceBlock } from '../../src/types/models.js';
import { buildContinuityContexts, openSeams } from '../../src/translate/sourceContinuity.js';
import { buildSeamPrompt, readSeamAnswer } from '../../src/translate/seamJudge.js';
import { TranslationManager, type TranslationDeps } from '../../src/translate/translationManager.js';

const HEAD = 'The scanner was replaced after the first year of the study, and all later images were acquired with a routine';
const RIGHT = 'Protocol C for contrast enhanced imaging of the abdomen. The images were read by two radiologists.';
const WRONG = 'dysfunction of the kidney was reported in patients with diabetes. The images were read by two radiologists.';
const body = (id: string, sourceText: string, column: number, y: number): SourceBlock => {
	const x = column ? 310 : 40, height = 24;
	return {
		id,
		pageIndex: 0,
		order: 0,
		type: 'paragraph',
		sourceText,
		column,
		fontSize: 8,
		boundingBox: { x, y, width: 240, height },
		lineRectsPdf: [[x, 792 - y - height, x + 240, 792 - y - height + 8]],
		sourceRegion: { id: `${id}-body`, kind: 'body-column', boundsPdf: [x, 792 - y - height, x + 240, 792 - y], evidence: 'column-geometry' }
	};
};
/** The rules take the first text of the next column, for it begins small; the right one is a name and stands below. */
const page = (): SourceBlock[] => [body('a', HEAD, 0, 700), body('wrong', WRONG, 1, 60), body('right', RIGHT, 1, 200)];

test('a break is asked with the texts that may go on with it', () => {
	const seams = openSeams(page());
	assert.deepEqual(seams.map(s => [s.from.id, s.to.map(b => b.id)]), [['a', ['wrong', 'right']]]);
	const prompt = buildSeamPrompt(seams);
	assert.match(prompt, /END 1: "….*routine"/);
	assert.match(prompt, /START 2: "Protocol C/);
});

test('the model corrects the rules; without it, or without an answer, they stand', () => {
	const seams = openSeams(page()),
		after = (answer?: string) =>
			buildContinuityContexts(page(), {}, answer === undefined ? undefined : readSeamAnswer(answer, openSeams(page()))).get('a')?.after ?? '';
	assert.equal(seams.length, 1);
	assert.match(after(), /^dysfunction/);
	assert.match(after('1:2'), /^Protocol C/);
	assert.equal(after('1:0'), '');
	for (const nothing of ['', 'START 2 goes on with END 1.', '1:7', '4:1', '1:1\n1:2', '1:2 because it fits']) {
		assert.match(after(nothing), /^dysfunction/, nothing);
	}
});

const manager = (extra: Partial<TranslationDeps>): TranslationManager =>
	new TranslationManager(
		{
			extractPage: async () => page(),
			translateRequest: async req => ({ translations: req.blocks.map(b => ({ id: b.id, translatedText: '译文' })) }),
			readCache: async () => null,
			writeCache: async () => {},
			getLanguages: () => ({ source: 'en', target: 'zh-CN' }),
			getDocumentTitle: () => 'A paper',
			getGlossary: () => [],
			useContext: () => true,
			pageCount: () => 1,
			...extra
		},
		{ onPageUpdate: () => {} },
		{ prefetch: false, delayFn: () => Promise.resolve() }
	);
const afterA = async (m: TranslationManager): Promise<string> =>
	(await m.contextualizeSource(0, page())).find(b => b.id === 'a')!.continuationContext?.after ?? '';

test('it is asked once a page, and what it said is kept for the next session', async () => {
	const store = new Map<string, string>();
	let asked = 0;
	const deps: Partial<TranslationDeps> = {
		judgeSeams: async () => (asked++, '1:2'),
		readSegments: async (_page, hashes) => new Map(hashes.flatMap(h => (store.has(h) ? [[h, store.get(h)!] as const] : []))),
		writeSegments: async (_page, entries) => entries.forEach(e => store.set(e.hash, e.translatedText))
	};
	const first = manager(deps);
	assert.match(await afterA(first), /^Protocol C/);
	assert.match(await afterA(first), /^Protocol C/);
	assert.match(await afterA(manager(deps)), /^Protocol C/);
	assert.equal(asked, 1);
	assert.ok([...store.values()].every(v => v === 'yes' || v === 'no'), 'no text of the paper is kept with it');
});

test('off by default; a failure leaves the page as the rules had it', async () => {
	assert.match(await afterA(manager({})), /^dysfunction/);
	assert.match(
		await afterA(manager({
			judgeSeams: async () => {
				throw new Error('quota');
			}
		})),
		/^dysfunction/
	);
});
