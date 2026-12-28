import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { columnMeasure, endsOnPurpose, isItemList, isLeaderLine, type LineBox } from '../../src/structure/lineCues.js';
import { randomSource, randomStrings, timed } from '../support/random.js';

/** A line set in 10 px type, half an em per letter, a full em per CJK character. */
function line(text: string, left = 0, fontSize = 10): LineBox {
	const width = Array.from(text).reduce((sum, char) => sum + (/\p{Script=Han}|[，。]/u.test(char) ? 1 : 0.5) * fontSize, 0);
	return { text, left, right: left + width, fontSize };
}
const ending = (right: number, left = 0): LineBox => ({ text: 'x', left, right, fontSize: 10 });
const edge = (...rights: number[]): number => columnMeasure(rights.map((right) => ending(right))).right;

describe('columnMeasure', () => {
	it('finds the edge of justified lines', () => {
		assert.deepEqual(columnMeasure([ending(300, 20), ending(300, 10), ending(300, 10), ending(120, 10)]), { left: 10, right: 300 });
	});
	it('ignores a few long outliers', () => {
		assert.equal(edge(500, 300, 299, 300, 150), 300);
		assert.equal(edge(520, 500, ...Array(20).fill(300)), 300);
	});
	it('ignores many short lines', () => {
		assert.equal(edge(300, 299.5, 40, 55, 72, 90, 110, 125, 140, 160), 300);
	});
	it('ignores outliers and short lines together', () => {
		assert.equal(edge(480, 300, 300, 40, 55, 72, 90, 110, 125, 140), 300);
	});
	it('stays within an em of a ragged edge', () => {
		const right = edge(300, 290, 283, 282.5, 281, 275, 270, 268, 262, 291, 279, 120);
		assert.ok(right >= 290 && right <= 300, String(right));
	});
	it('ignores an outlier on the left', () => {
		assert.equal(columnMeasure([ending(300, -40), ending(300, 10), ending(300, 10), ending(300, 25)]).left, 10);
	});
	it('is total', () => {
		assert.deepEqual(columnMeasure([]), { left: 0, right: 0 });
		assert.deepEqual(columnMeasure([ending(NaN)]), { left: 0, right: 0 });
		assert.deepEqual(columnMeasure([ending(300, 10)]), { left: 10, right: 300 });
		assert.equal(edge(300, 100), 300);
		assert.equal(columnMeasure([{ ...ending(300), fontSize: 0 }, { ...ending(100), fontSize: NaN }]).right, 300);
	});
});

describe('endsOnPurpose', () => {
	const next = line('The second paragraph starts with a new line here.');
	it('fires when the next word had ample room', () => {
		assert.equal(endsOnPurpose(line('This is the end.'), next, 300), true);
		assert.equal(endsOnPurpose(line('A heading without a stop'), next, 300), true);
	});
	it('needs room for the word and the margin', () => {
		// Word space and five letters 30, a quarter of it 7.5, one and a half em 15.
		assert.equal(endsOnPurpose({ ...line('End.'), right: 300 - 52 }, next, 300), false);
		assert.equal(endsOnPurpose({ ...line('End.'), right: 300 - 53 }, next, 300), true);
	});
	it('does not fire before a long word the breaker could not fit', () => {
		const long = line('Strahlenexpositionsbestimmungen wurden');
		assert.equal(endsOnPurpose({ ...line('Ende.'), right: 200 }, long, 300), false);
	});
	it('never fires on a line that announces more', () => {
		for (const end of [
			'首先\uff0c',
			'其中\uff08',
			'dose reduc-',
			'dose reduc\u00ad',
			'first,',
			'首先，',
			'甲、',
			'as follows (',
			'其中（',
			'signal and',
			'die Dosis und',
			'le taux de',
			'x =',
			'pages 3–'
		]) {
			assert.equal(endsOnPurpose(line(end), next, 400), false, end);
		}
	});
	it('never fires on a comma with a footnote mark, or a semicolon', () => {
		for (const end of ['Mathias Prokop, MD, PHD,k', 'Willem Mali, MD, PHD,*†', '11.1% ± 16.1;']) {
			assert.equal(endsOnPurpose({ ...line(end), right: 100 }, next, 400), false, end);
		}
	});
	it('does not take a unit for a dangling word', () => {
		assert.equal(endsOnPurpose(line('Slice thickness 5 mm'), next, 300), true);
	});
	it('asks for much more before a small letter', () => {
		const lower = line('the sentence goes on');
		assert.equal(endsOnPurpose({ ...line('Short line'), right: 220 }, lower, 300), false);
		assert.equal(endsOnPurpose({ ...line('Short line'), right: 220 }, next, 300), true);
		assert.equal(endsOnPurpose({ ...line('Short line'), right: 100 }, lower, 300), false, 'both signs that the sentence goes on');
		assert.equal(endsOnPurpose({ ...line('It ends.'), right: 220 }, lower, 300), false);
		assert.equal(endsOnPurpose({ ...line('It ends.'), right: 100 }, lower, 300), true);
	});
	it('measures one character where the next line is Chinese', () => {
		const chinese = line('第二段从这里开始，内容如下所示');
		assert.equal(endsOnPurpose({ ...line('第一段结束。'), right: 260 }, chinese, 300), true);
		assert.equal(endsOnPurpose({ ...line('第一段还没有结束'), right: 280 }, chinese, 300), false);
	});
	it('is false for other sizes, a line past the edge, and unusable input', () => {
		assert.equal(endsOnPurpose(line('Heading', 0, 14), next, 300), false);
		assert.equal(endsOnPurpose(line('End.', 0, 10), { ...next, fontSize: 8 }, 300), false);
		assert.equal(endsOnPurpose(line('Results', 0, 10.5), { ...next, fontSize: 9 }, 300), true, 'a heading a little larger than its text');
		assert.equal(endsOnPurpose({ ...line('End.'), right: 310 }, next, 300), false);
		assert.equal(endsOnPurpose(line(''), next, 300), false);
		assert.equal(endsOnPurpose(line('End.'), line(' '), 300), false);
		assert.equal(endsOnPurpose(line('End.'), next, NaN), false);
		assert.equal(endsOnPurpose(line('End.'), { ...next, right: NaN }, 300), false);
		assert.equal(endsOnPurpose(line('End.'), { ...next, fontSize: 0 }, 300), false);
	});
	it('property: greedily broken prose never fires inside, ragged and with noise', () => {
		const random = randomSource(11);
		const vocabulary = ['The', 'a', 'Dose', 'of', 'Reconstruction', 'image', 'CT', 'Results', 'quality', 'Electroencephalography', '12', 'in'];
		for (let round = 0; round < 300; round++) {
			const lines: string[] = [''];
			for (let i = 0; i < 80; i++) {
				const word = vocabulary[random(vocabulary.length)]!;
				const current = lines.at(-1)!;
				if (current === '') lines[lines.length - 1] = word;
				else if (current.length + 1 + word.length <= 50) lines[lines.length - 1] = `${current} ${word}`;
				else lines.push(word);
			}
			const boxes = lines.map((text) => ({ ...line(text), right: line(text).right + random(5) - 2 }));
			for (let i = 0; i + 2 < boxes.length; i++) {
				assert.equal(endsOnPurpose(boxes[i]!, boxes[i + 1]!, 250), false, `${lines[i]} / ${lines[i + 1]}`);
			}
		}
	});
});

describe('isLeaderLine', () => {
	for (const text of [
		'1 Introduction ........ 5',
		'Methods . . . . . . 12',
		'Results ······ 7',
		'Preface ……… xii',
		'引言…………3',
		'Appendix ..... A-3',
		'Einführung.....................17',
		'Discussion ..............',
		'方法………………',
		'Conclusion .... 20'
	]) it(`true: ${text}`, () => assert.equal(isLeaderLine(text), true));
	for (const text of [
		'and so on...',
		'and so on....',
		'等等……',
		'p<.001 ...... n.s.',
		'p<.001 ...... 12',
		'...... 5',
		'',
		' ',
		'We waited ... 12',
		'BMI ..... 24.3',
		'The end.',
		'0.5 ..... 0.7',
		'See Fig. 3',
		'a . b . c . d . e'
	]) it(`false: ${text}`, () => assert.equal(isLeaderLine(text), false));
});

describe('isItemList', () => {
	const numbered = (text: string): boolean => /^(?:\d+[.)]|[-•])\s/.test(text);
	const none = (): boolean => false;
	const rows = (...items: [string, number?][]) => items.map(([text, fill]) => (fill === undefined ? { text } : { text, fill }));
	it('counts items and leader lines', () => {
		assert.equal(isItemList(rows(['1. One'], ['2. Two']), numbered), true);
		assert.equal(isItemList(rows(['1. One that is'], ['wrapped'], ['2. Two'], ['3. Three']), numbered), true);
		assert.equal(isItemList(rows(['Methods ..... 3'], ['Results ..... 5']), none), true);
	});
	it('needs two lines, and most of them', () => {
		assert.equal(isItemList([], numbered), false);
		assert.equal(isItemList(rows(['1. One']), numbered), false);
		assert.equal(isItemList(rows(['1. One'], ['goes on here']), numbered), false);
	});
	it('accepts lines that each end on their own with space left', () => {
		assert.equal(isItemList(rows(['Age over 18 years;', 0.4], ['no contrast allergy;', 0.5], ['informed consent.', 0.4]), none), true);
		assert.equal(isItemList(rows(['年龄大于18岁；', 0.4], ['无对比剂过敏；', 0.5], ['签署知情同意。', 0.4]), none), true);
	});
	it('knows full-width punctuation', () => {
		assert.equal(isItemList(rows(['年龄\uff1b', 0.4], ['结果\uff1f\uff09', 0.5], ['如下\uff1a', 0.4]), none), true);
	});
	it('rejects prose, also when inner lines end in a full stop', () => {
		assert.equal(isItemList(rows(['The dose was low.', 0.97], ['It was measured twice.', 0.99], ['It ended.', 0.3]), none), false);
		assert.equal(isItemList(rows(['The dose was', 0.97], ['measured twice.', 0.7], ['It was low.', 0.6], ['and ended.', 0.3]), none), false);
		assert.equal(isItemList(rows(['as shown by Smith et al.', 0.8], ['in their large study.', 0.8], ['It ended.', 0.3]), none), false);
	});
	it('is stricter without widths', () => {
		assert.equal(isItemList(rows(['One.'], ['Two.'], ['Three.']), none), false);
		assert.equal(isItemList(rows(['One.'], ['Two.'], ['Three.'], ['Four.']), none), true);
		assert.equal(isItemList(rows(['One.'], ['Two.'], ['Three'], ['four.']), none), false);
	});
});

it('lineCues: total and fast on hostile input', () => {
	const pieces = ['.', '…', ' ', '·', '1', 'x', '中', 'IV', '(', '-', '。', ')', '\u0000', '\ud800'];
	const texts = randomStrings(pieces, 2000, 12);
	for (const text of texts) {
		isLeaderLine(text);
		isItemList([{ text }, { text, fill: 0.5 }, { text }], () => false);
		endsOnPurpose({ ...ending(20), text }, { ...ending(90), text }, 300);
	}
	const ms = timed(() => {
		for (const piece of [...pieces, '. ', ' (', ' 1']) {
			const text = piece.repeat(100_000);
			isLeaderLine(text);
			isItemList([{ text }, { text }, { text }, { text }], () => false);
			endsOnPurpose({ ...ending(20), text }, { ...ending(90), text: `${text}x` }, 300);
		}
	});
	assert.ok(ms < 5000, `${ms} ms`);
});
