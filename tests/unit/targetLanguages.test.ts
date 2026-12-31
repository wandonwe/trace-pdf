import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExplainPrompt, parseExplanationSections } from '../../src/translate/explainer.js';
import { buildSystemPrompt } from '../../src/translate/promptBuilder.js';
import { contentIssue, missingNumbers } from '../../src/translate/contentPreservation.js';
import { hasEnglishResidue, looksTranslated } from '../../src/translate/translationValidation.js';
import { hasCopiedClause } from '../../src/translate/fidelity.js';
import { initialCharBudget } from '../../src/translate/translationManager.js';
import { allSectionLabels, keepTogether, targetLanguage } from '../../src/translate/targetLanguages.js';
import { layoutBlock, tokenize } from '../../src/export/textWrap.js';
import type { SourceBlock, TranslationRequest } from '../../src/types/models.js';

const EN = 'Motion artifacts were less common at a low heart rate, and most of them were found in the right coronary artery, which moves the most.';
const IN: Record<string, string> = {
	'zh-CN': '低心率时运动伪影较少见，多数伪影位于移动幅度最大的右冠状动脉。',
	'zh-TW': '低心率時運動假影較少見，多數假影位於移動幅度最大的右冠狀動脈。',
	'ja': 'モーションアーチファクトは心拍数が低いときに少なく、その多くは最も大きく動く右冠動脈に認められた。',
	'ko': '심박수가 낮을 때 움직임 인공물이 더 적었으며, 대부분은 가장 많이 움직이는 우관상동맥에서 발견되었다.',
	'de': 'Bewegungsartefakte waren bei niedriger Herzfrequenz seltener; die meisten fanden sich in der rechten Koronararterie, die sich am stärksten bewegt.',
	'fr':
		"Les artéfacts de mouvement étaient moins fréquents à basse fréquence cardiaque ; la plupart se trouvaient dans l'artère coronaire droite, la plus mobile."
};

test('each language takes its own translation, and never the English again', () => {
	for (const [code, text] of Object.entries(IN)) {
		assert.equal(looksTranslated(EN, text, code), true, code);
		assert.equal(looksTranslated(EN, EN, code), false, `${code}: the source again`);
	}
});

test('Chinese is no Japanese and no Korean', () => {
	for (const code of ['ja', 'ko']) assert.equal(looksTranslated(EN, IN['zh-CN']!, code), false, code);
	const zh = '低心率时运动伪影较少见，多数伪影位于移动幅度最大的右冠状动脉。';
	assert.equal(looksTranslated(zh, IN['ja']!, 'ja'), true, 'a Chinese paper into Japanese');
	assert.equal(looksTranslated(zh, IN['ko']!, 'ko'), true);
	assert.equal(looksTranslated(zh, zh, 'ja'), false);
	assert.equal(looksTranslated('冠動脈疾患', '冠動脈疾患', 'ja'), true, 'a heading of Han characters only');
});

test('what stays as it is stays: headings, names, a paper in the target language already', () => {
	assert.equal(looksTranslated('Introduction', 'Introduction', 'fr'), true);
	assert.equal(looksTranslated('Nancy A. Obuchowski, PhD, Wadih Karim, RT', 'Nancy A. Obuchowski, PhD, Wadih Karim, RT', 'de'), true);
	assert.equal(looksTranslated(IN['de']!, IN['de']!, 'de'), true);
	assert.equal(looksTranslated(IN['fr']!, IN['fr']!, 'fr'), true);
});

test('an English clause left in Japanese or Korean is found', () => {
	const tail = ' Most of the artifacts were found in the right coronary artery, which moves the most of all the vessels.';
	for (const code of ['ja', 'ko']) {
		assert.equal(hasEnglishResidue(IN[code]! + tail), true, code);
		assert.equal(hasCopiedClause(`${EN}${tail}`, IN[code]! + tail), true, code);
		assert.equal(hasEnglishResidue(IN[code]!), false, code);
	}
});

test('numbers and denials are looked for in the words of the language', () => {
	for (const [code, text] of [['de', 'Zwei Reader'], ['fr', 'Deux lecteurs'], ['ko', '판독자 두 명'], ['ja', '読影者二名']] as const) {
		assert.deepEqual(missingNumbers('2 readers', text, code), [], code);
	}
	assert.deepEqual(missingNumbers('12 readers', 'Zwei Reader', 'de'), ['12']);
	const source = 'Heart rate was not associated with dose.';
	const [kept, lost] = [
		{
			de: 'Die Herzfrequenz war nicht mit der Dosis assoziiert.',
			fr: "La fréquence cardiaque n'était pas associée à la dose.",
			ja: '心拍数は線量と関連しなかった。',
			ko: '심박수는 선량과 관련이 없었다.'
		},
		{
			de: 'Die Herzfrequenz war mit der Dosis assoziiert.',
			fr: 'La fréquence cardiaque était associée à la dose.',
			ja: '心拍数は線量と関連した。',
			ko: '심박수는 선량과 관련이 있었다.'
		}
	];
	for (const code of ['de', 'fr', 'ja', 'ko'] as const) {
		assert.equal(contentIssue(source, kept[code], code), null, code);
		assert.equal(contentIssue(source, lost[code], code), 'negation-lost', code);
	}
});

test('the model is told the language by name, and to keep the decimal point where the language would not', () => {
	const request = (targetLanguage: string): TranslationRequest => ({
		pageIndex: 0,
		sourceLanguage: 'en',
		targetLanguage,
		documentTitle: '',
		previousContext: '',
		blocks: [{ id: 'a', type: 'paragraph', text: 'x' }]
	});
	for (const [code, name] of [['ja', '日本語'], ['ko', '한국어'], ['de', 'Deutsch'], ['fr', 'français']] as const) {
		assert.match(buildSystemPrompt(request(code)), new RegExp(name));
	}
	for (const code of ['de', 'fr']) assert.match(buildSystemPrompt(request(code)), /never 0,85/);
	for (const code of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko']) assert.doesNotMatch(buildSystemPrompt(request(code)), /never 0,85/);
});

test('an explanation is asked for, and taken apart, in the language itself', () => {
	for (const code of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr']) {
		const { own, labels } = targetLanguage(code)!;
		const prompt = buildExplainPrompt({ text: 'x', targetLanguage: code });
		assert.ok(prompt.includes(`in ${own}.`), code);
		const names = Object.values(labels);
		for (const label of names) assert.ok(prompt.includes(label), `${code}: ${label}`);
		assert.deepEqual(
			parseExplanationSections(names.map((l, i) => `${i + 1}. ${l} — text ${i}`).join('\n')),
			names.map((label, i) => ({ label, text: `text ${i}` })),
			code
		);
	}
	assert.equal(new Set(allSectionLabels()).size, allSectionLabels().length);
});

test('room on the page is counted in the letters of the language', () => {
	const block = { id: 'a', type: 'paragraph', sourceText: EN, fontSize: 10, lineRectsPdf: [[0, 0, 400, 10], [0, 12, 400, 22]] } as unknown as SourceBlock;
	assert.equal(initialCharBudget(block, 'zh-CN'), 72);
	assert.equal(initialCharBudget(block, 'ja'), 72);
	assert.equal(initialCharBudget(block, 'ko'), 86);
	assert.equal(initialCharBudget(block, 'de'), undefined);
});

test('a line of the exported page never breaks inside a word', () => {
	assert.deepEqual(tokenize('für die Größe').filter(t => t.trim()), ['für', 'die', 'Größe']);
	assert.deepEqual(tokenize("l'artère œdémateuse").filter(t => t.trim()), ["l'artère", 'œdémateuse']);
	assert.deepEqual(tokenize('심박수가 낮을 때').filter(t => t.trim()), ['심박수가', '낮을', '때']);
	const width = (text: string, size: number): number => [...text].length * size * 0.5;
	const lines = layoutBlock('Les résultats : « un artéfact » ; le débit est élevé', 60, 400, 10, width).lines;
	assert.ok(lines.every(l => !/^[:;»]/.test(l) && !/«$/.test(l)), lines.join(' | '));
	const ja = layoutBlock('モーションアーチファクトがあった', 40, 400, 10, (t, s) => [...t].length * s).lines;
	assert.ok(ja.every(l => !/^[ーョッァ]/.test(l)), ja.join(' | '));
	assert.deepEqual(tokenize('(15.5%) 和 0.29；1,234').filter(t => t.trim()), ['(', '15.5%)', '和', '0.29', '；', '1,234'], 'nor inside a number');
});

test('French keeps its colon with the word before it; other languages are left as they are', () => {
	assert.equal(keepTogether('les groupes : « un » ; oui', 'fr'), 'les groupes\u00a0: «\u00a0un\u00a0»\u00a0; oui');
	for (const code of ['de', 'en', 'zh-CN', undefined]) assert.equal(keepTogether('a : b', code), 'a : b');
});
