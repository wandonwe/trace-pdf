import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	cjkCount,
	copiedStretches,
	foreignProse,
	hasCopiedClause,
	isEchoOf,
	isNameList,
	isNonAnswer,
	latinWords,
	looksCutOff,
	looksOverfull
} from '../../src/translate/fidelity.js';
import { randomSource, randomStrings, timed } from '../support/random.js';

const EN =
	'The results showed that patients with a high body mass index received a lower dose than expected, although the image quality of the reconstructed series remained sufficient for the diagnosis in all of the cases.';
const ZH = '结果显示，高体重指数患者接受的剂量低于预期，但所有病例的重建序列图像质量仍足以满足诊断需要。';
const DE = 'Die Ergebnisse zeigten, dass die Patienten mit einer höheren Dosis nicht länger im Krankenhaus bleiben mussten als die anderen.';
const FR = 'Les résultats ont montré que les patients avec une dose plus élevée ne sont pas restés plus longtemps à l’hôpital que les autres.';

describe('words', () => {
	it('counts Latin words as written and CJK characters', () => {
		assert.deepEqual(latinWords("Don't use T2, 120 kVp für 中文 naïve-Bayes"), ["Don't", 'use', 'T2', 'kVp', 'für', 'naïve', 'Bayes']);
		assert.equal(cjkCount('CT图像，质量。カー'), 6);
		assert.deepEqual([latinWords(''), cjkCount('')], [[], 0]);
	});
});

describe('copiedStretches', () => {
	it('finds runs whatever their case, punctuation and spacing', () => {
		assert.deepEqual(copiedStretches('We used, in all cases, a low dose.', '我们 “USED in all\ncases a” 低剂量', 4), ['used in all cases a']);
	});
	it('finds maximal runs, not the first that fits', () => {
		assert.deepEqual(copiedStretches('p a x a b c d e f', 'p a b c d e f', 5), ['a b c d e f']);
	});
	it('ignores shared words in another order and runs that are too short', () => {
		assert.deepEqual(copiedStretches('a b c d e f', 'f e d c b a', 2), []);
		assert.deepEqual(copiedStretches('a b c d', 'x a b c y', 4), []);
	});
	for (
		const [name, answer] of [
			['replaced', 'one two three four FIVE six seven eight nine'],
			['dropped', 'one two three four six seven eight nine'],
			['added', 'one two three four 5 x5 six seven eight nine'.replace('5 x5', 'five extra')]
		] as const
	) {
		it(`bridges one ${name} word`, () => {
			assert.equal(copiedStretches('one two three four five six seven eight nine', answer.replace('FIVE', 'fife'), 8).length, 1);
		});
	}
	it('does not bridge two differing words or weakly supported gaps', () => {
		assert.deepEqual(copiedStretches('a b c d e f g h i j', 'a b c d X Y g h i j', 5), []);
		assert.deepEqual(copiedStretches('a b c d e f g', 'a b X d e Y g', 4), []);
	});
	it('does not count bridged words', () => {
		assert.deepEqual(copiedStretches('a b c d e f g h i', 'a b c d X f g h i', 9), []);
	});
	it('bridges from the right place when a fragment occurs twice', () => {
		const source = 'a b c d q q q a b c d e f g h i j k l';
		assert.deepEqual(copiedStretches(source, 'a b c d X f g h i j k l', 11), ['a b c d x f g h i j k l']);
	});
	it('agrees with a brute-force search for exact runs', () => {
		const random = randomSource(5);
		const text = (n: number): string[] => Array.from({ length: n }, () => 'abc'[random(3)]!);
		for (let round = 0; round < 500; round++) {
			const source = text(random(14));
			const answer = text(random(14));
			let longest = 0;
			for (let i = 0; i < answer.length; i++) {
				for (let j = i + 1; j <= answer.length; j++) {
					if (` ${source.join(' ')} `.includes(` ${answer.slice(i, j).join(' ')} `)) longest = Math.max(longest, j - i);
				}
			}
			if (longest > 0) assert.ok(copiedStretches(source.join(' '), answer.join(' '), longest).length > 0);
			// Nothing longer unless a bridge (at least 8 equal words) was involved.
			if (longest < 4) assert.deepEqual(copiedStretches(source.join(' '), answer.join(' '), longest + 1), []);
		}
	});
	it('treats an unusable minimum as 1', () => assert.deepEqual(copiedStretches('a', 'a', NaN), ['a']));
});

describe('isEchoOf', () => {
	it('recognises the source again, also with a corrected word', () => {
		assert.equal(isEchoOf(EN, EN.toUpperCase().replaceAll(',', '')), true);
		assert.equal(isEchoOf(EN, EN.replace('lower', 'smaller')), true);
		assert.equal(isEchoOf(ZH, ZH), true);
		assert.equal(isEchoOf(DE, DE), true);
	});
	it('is false for translations, parts, and source plus translation', () => {
		assert.equal(isEchoOf(EN, ZH), false);
		assert.equal(isEchoOf(EN, EN.slice(0, 90)), false);
		assert.equal(isEchoOf(EN, `${EN} ${ZH}`), false);
	});
	it('wants equality for short texts', () => {
		assert.equal(isEchoOf('Image Quality', 'image quality.'), true);
		assert.equal(isEchoOf('Image quality in CT', 'Image quality in MRI'), false);
		assert.equal(isEchoOf('CT', 'CT 扫描'), false);
		assert.equal(isEchoOf('', ''), false);
	});
});

describe('hasCopiedClause', () => {
	it('finds a clause left in a Chinese answer', () => {
		assert.equal(
			hasCopiedClause(EN, `结果显示，patients with a high body mass index received a lower dose than expected, although the image quality 仍足够。`),
			true
		);
		assert.equal(hasCopiedClause(DE, `结果：${DE}`), true);
		assert.equal(hasCopiedClause(FR, `结果：${FR}`), true);
	});
	it('needs Chinese in the answer and a dozen words', () => {
		assert.equal(hasCopiedClause(EN, EN), false);
		assert.equal(hasCopiedClause(EN, '结果显示 patients with a high body mass index 接受低剂量'), false);
		assert.equal(hasCopiedClause(EN, ZH), false);
	});
	for (
		const [name, text] of [
			['names', 'Anna Müller, John A. Smith, Wei Zhang, Peter van der Berg, Maria Rossi and Hans Meier'],
			['data', '120 kVp, 100 mAs, 0.6 mm, 5 mm, 3 mm, 10 s, 512 px, 40 keV, 70 keV'],
			['a quoted title', '“Deep learning for the reconstruction of images in low dose computed tomography of the chest”'],
			[
				'a reference',
				'Smith J, Miller K. Deep learning for the reconstruction of images in computed tomography of the chest. Radiology 2019;290(2):123-130'
			]
		] as const
	) {
		it(`tolerates ${name}`, () => assert.equal(hasCopiedClause(`See ${text} for more.`, `参见${text}等内容。`), false));
	}
});

describe('foreignProse', () => {
	it('finds sentences in three languages', () => {
		for (const text of [EN, DE, FR]) assert.deepEqual(foreignProse(`前文。${text}后文`), [text]);
	});
	it('finds a short clause with a lower minimum', () => {
		assert.equal(foreignProse('因此 The results showed that patients with 糖尿病', 5).length, 1);
		assert.equal(foreignProse('因此 The results showed that patients with 糖尿病').length, 0);
	});
	it('finds a sentence among data and across tokens', () => {
		assert.equal(
			foreignProse(`设备：SOMATOM Force, Siemens Healthineers, Forchheim, Germany; Aquilion ONE, Canon Medical Systems, Otawara, Japan. ${EN}`).length,
			1
		);
		assert.equal(foreignProse(`前文 The results ⟦PM0⟧ showed that all of the patients with a high index were included 后文`).length, 1);
	});
	for (const text of [
		'SOMATOM Force, Siemens Healthineers, Forchheim, Germany',
		'120 kVp 100 mAs 0.6 mm',
		'5 mm 3 mm 2 mm 0.6 mm 10 mg 20 ml',
		'Department of Radiology, University Hospital Munich, Munich, Germany',
		'Smith J, Miller K. Deep learning for the reconstruction of images in the chest. Radiology 2019;290:123–130.'
	]) it(`ignores: ${text}`, () => assert.deepEqual(foreignProse(`使用${text}进行`, 3), []));
	it('says nothing about an answer that is not Chinese', () => assert.deepEqual(foreignProse(EN), []));
});

describe('length', () => {
	it('accepts translations in both directions', () => {
		for (const [source, answer] of [[EN, ZH], [ZH, EN], [DE, '结果显示，接受较高剂量的患者住院时间并不比其他患者长。']] as const) {
			assert.equal(looksCutOff(source, answer), false);
			assert.equal(looksOverfull(source, answer), false);
		}
	});
	it('notices a cut-off answer', () => {
		assert.equal(looksCutOff(EN, '结果显示，高体重'), true);
		assert.equal(looksCutOff(EN, ''), true);
		assert.equal(looksCutOff(ZH + ZH, 'The results showed'), true);
	});
	it('does not judge short or numeric sources', () => {
		assert.equal(looksCutOff('The results showed that patients did well.', '好'), false);
		assert.equal(looksCutOff('12 14 0.5 mean 33 21 '.repeat(20), '均值'), false);
		assert.equal(looksCutOff('', ''), false);
	});
	it('notices swallowed context', () => {
		assert.equal(looksOverfull('The dose was lower in all of the patients.', ZH + ZH), true);
		assert.equal(looksOverfull('所有患者的剂量均较低，图像质量良好。', `${EN} ${EN}`), true);
	});
	it('is quiet below 80 characters, below 8 words, and for long compounds', () => {
		assert.equal(looksOverfull('The dose was lower in all the patients.', ZH), false);
		assert.equal(looksOverfull('Lower dose', ZH + ZH), false);
	});
});

describe('isNameList', () => {
	for (const text of [
		'Anna Müller, John A. Smith and Wei Zhang',
		'John Smith, Mary Jones, Peter Brown',
		'Smith J, Müller A, Lee KH, et al.',
		'Smith, J. A., Müller, K., Lee, H.',
		'Jan van der Berg¹, Maria de la Cruz²,³ & Jean-Pierre Dupont¹*',
		'John Smith, MD, PhD, Anna Müller, MSc, Peter Brown, MD',
		'John Smith MD; Anna Müller MD; Peter Brown PhD',
		'Prof. Dr. Hans Meier, Dr. Eva Weiß, Dr. Karl Braun',
		'Wang Xiaoming\uff0c Li Jianping\uff1b Zhang Wei',
		'Hans Meier, Karl Schmidt und Eva Weiß',
		'Luc Besson, Marie Curie et Jean Moulin',
		"Sean O'Brien a, Kevin McDonald b, Carlo D'Angelo a,b"
	]) it(`true: ${text}`, () => assert.equal(isNameList(text), true));
	for (const text of [
		'',
		'Contrast, Resolution, and Noise',
		'Image Quality, Radiation Dose, Contrast Media',
		'Chest CT, Cardiac CT, Abdominal CT',
		'John Smith, Anna Müller',
		'John Smith, Anna Müller, a@b.org, Peter Brown',
		'https://x.org, John Smith, Anna Müller, Peter Brown',
		'Department of Radiology, University of Munich, City of Berlin',
		'The patients, the nurses, and the doctors',
		'SOMATOM Force, Siemens Healthineers, Forchheim, Germany',
		'Anna Müller, John Smith, Wei Zhang, '.repeat(9),
		'张三, 李四, 王五'
	]) it(`false: ${text.slice(0, 60)}`, () => assert.equal(isNameList(text), false));
	it('known failure: capitalised terms without a tell-tale ending pass for names', () => {
		assert.equal(isNameList('Lung Cancer, Contrast Media, Breast Tissue'), true);
	});
});

describe('isNonAnswer', () => {
	for (const text of [
		'',
		'  ',
		'{}',
		'[]',
		'""',
		'```\n```',
		'```json\n{"translation": ""}\n```',
		'{"translations": []}',
		'[{"id": 1, "text": " "}]',
		'{"text": "',
		'Please provide the text you would like me to translate.',
		'Sure! Please paste the text here.',
		'Could you share the paragraph that you want translated?',
		"I don't see any text in your message.",
		'It seems you have not included any text to translate.',
		'请提供原文。',
		'请提供需要翻译的文本。',
		'好的，请您把需要翻译的内容发给我。',
		'請提供要翻譯的文字',
		'抱歉，我没有看到需要翻译的内容。',
		'请将原文粘贴到这里'
	]) it(`true: ${JSON.stringify(text)}`, () => assert.equal(isNonAnswer(text), true));
	for (const text of [
		'请勿移动。',
		'请勿移动，并保持呼吸平稳。',
		'请提供知情同意书。',
		'请患者阅读以下内容。',
		'请参阅原文。',
		'作者未提供原文。',
		'Please do not move.',
		'Please provide the participants with the text of the questionnaire.',
		'No text messages were sent to the patients.',
		'[12]',
		'—',
		'*',
		'…',
		'12',
		'{"text": "剂量"}',
		'[见图1]',
		'{x | x > 0}',
		'{"text": "剂',
		ZH,
		EN
	]) it(`false: ${text.slice(0, 50)}`, () => assert.equal(isNonAnswer(text), false));
});

describe('robustness', () => {
	const all = (
		a: string,
		b: string
	): unknown[] => [
		latinWords(a),
		cjkCount(a),
		copiedStretches(a, b, 3),
		isEchoOf(a, b),
		hasCopiedClause(a, b),
		foreignProse(a),
		looksCutOff(a, b),
		looksOverfull(a, b),
		isNameList(a),
		isNonAnswer(a)
	];
	it('property: total and deterministic on random strings', () => {
		const pieces = [
			'a',
			'B',
			' ',
			'中',
			'。',
			',',
			'{',
			'}',
			'[',
			']',
			'"',
			'\\',
			'1',
			'2019;',
			':',
			'-',
			"'",
			'\ud800',
			'\u0301',
			'⟦PM0⟧',
			'ß',
			'и',
			'\n',
			'请',
			'文本',
			'the '
		];
		const texts = randomStrings(pieces, 4000, 25);
		for (let i = 0; i + 1 < texts.length; i += 2) assert.deepEqual(all(texts[i]!, texts[i + 1]!), all(texts[i]!, texts[i + 1]!));
	});
	it('handles 10 000 words, ordinary, repetitive and periodic, in reasonable time', () => {
		const random = randomSource(9);
		const n = 10_000;
		const make = (word: (i: number) => string): string => Array.from({ length: n }, (_, i) => word(i)).join(' ');
		const texts = [
			make(() => `w${random(400)}`),
			make(() => 'the'),
			make((i) => 'abcdefg'[i % 7]!),
			make((i) => (i % 5 === 4 ? `x${random(9)}` : 'abcd'[i % 5]!)),
			make((i) => (i % 6 === 5 ? `y${i}` : 'abcde'[i % 6]!)),
			make(() => 'ab'[random(2)]!)
		];
		for (const a of texts) {
			for (const b of texts) {
				const ms = timed(() => all(a, `${b}中文`));
				assert.ok(ms < 3000, `${ms} ms: ${a.slice(0, 30)} / ${b.slice(0, 30)}`);
			}
		}
	});
	it('has no catastrophic pattern', () => {
		for (
			const piece of ['a', ' ', '1', '"', '{', '[', '请', "a'", '2019', 'please ', 'no text ', 'A. ', '`', '(', '; ', '1:1', '“a', '"a":', 'et ', 'A, ']
		) {
			const text = `${piece.repeat(100_000)}中文`;
			const ms = timed(
				() => [latinWords(text), foreignProse(text), isNameList(text), isNonAnswer(text), looksCutOff(text, ''), hasCopiedClause('a b', text)]
			);
			assert.ok(ms < 3000, `${ms} ms: ${piece}`);
		}
	});
});

describe('found on real papers', () => {
	it('sees a clause left in Title Case', () => {
		const answer = '该方法优于基线。 The Proposed Method Consistently Outperforms Existing Baselines On Every Benchmark Considered Here. 其余正常。';
		assert.equal(foreignProse(answer).length, 1);
		assert.deepEqual(
			foreignProse('扫描仪为 SOMATOM Force, Siemens Healthineers, Forchheim, Germany, Naeotom Alpha, Siemens Healthineers, Erlangen, Germany。'),
			[]
		);
		assert.deepEqual(foreignProse('作者 Van Der Berg, De La Cruz, Thomas Flohr, Bernhard Krauss, Karl Stierstorfer, Martin Petersilka。'), []);
	});
	it('does not take a reference with its title for a list of names', () => {
		const names = 'Katsanos AH, Giannopoulos S, Frogoudaki A, Vrettou AR, Ikonomidis I, Paraskevaidis I, Zompola C, Vadikolias K, et al. ';
		assert.equal(isNameList(names), true);
		assert.equal(isNameList(`${names}The diagnostic yield of transesophageal echocardiography in patients`), false);
	});
});
