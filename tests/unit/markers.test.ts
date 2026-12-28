import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	TokenIssuer,
	checkTokens,
	finalizeStyleMarkers,
	insertStyleMarkers,
	makePlaceholder,
	needsOwnRequest,
	parseStyledSegments,
	repairTokens,
	restoreTokens,
	stripStyleMarkers,
	stripTokens,
	type PlaceholderEntry
} from '../../src/translate/markers.js';
import { randomSource, randomStrings, timed } from '../support/random.js';

const issued = (...numbers: number[]): PlaceholderEntry[] => numbers.map((n) => ({ token: makePlaceholder(n), original: `<${n}>` }));

describe('TokenIssuer', () => {
	it('numbers tokens from 0 and records them', () => {
		const issuer = new TokenIssuer('plain');
		assert.equal(issuer.issue('a'), '⟦PM0⟧');
		assert.equal(issuer.issue('b'), '⟦PM1⟧');
		assert.deepEqual(issuer.entries, [{ token: '⟦PM0⟧', original: 'a' }, { token: '⟦PM1⟧', original: 'b' }]);
		assert.deepEqual(issuer.literals, []);
	});
	it('avoids every number the source uses in a token-like way', () => {
		const issuer = new TokenIssuer('⟦PM0⟧ and ⟦PM0⟧, PM2.5, [pm 3], PM1');
		assert.deepEqual(issuer.literals, ['⟦PM0⟧']);
		assert.equal(issuer.issue('x'), '⟦PM4⟧');
	});
	it('a genuine PM10 is never taken for a lost token', () => {
		const issuer = new TokenIssuer('PM10 rose');
		for (let i = 0; i < 12; i++) issuer.issue(`o${i}`);
		assert.equal(repairTokens('PM10 上升', issuer.entries), 'PM10 上升');
	});
	it('protects literals through a round trip', () => {
		const source = 'the token ⟦PM0⟧ stays';
		const issuer = new TokenIssuer(source);
		let masked = source;
		for (const literal of issuer.literals) masked = masked.replaceAll(literal, issuer.issue(literal));
		assert.equal(masked, 'the token ⟦PM1⟧ stays');
		assert.equal(restoreTokens(masked, issuer.entries), source);
	});
});

describe('repairTokens', () => {
	const damaged = [
		'\uff08PM3\uff09',
		'\uff3bPM3\uff3d',
		'⟦\uff30\uff2d\uff13⟧',
		'\uff30\uff2d3',
		'【\uff50\uff4d \uff13】',
		'⟦\u3000PM3\u3000⟧',
		'【PM3】',
		'[PM3]',
		'[[PM3]]',
		'(PM3)',
		'(PM3)',
		'{PM3}',
		'⟦ PM3 ⟧',
		'⟦PM 3⟧',
		'⟦P M 3⟧',
		'⟦PM3⟧',
		'⟦pm3⟧',
		'[ pm 3 ]',
		'PM3',
		'pm3',
		'⟦PM3]',
		'【PM3⟧',
		'⟦PM3',
		'PM3⟧',
		'〖PM3〗',
		'《PM3》',
		'<PM3>'
	];
	for (const form of damaged) {
		it(`repairs ${form}`, () => {
			assert.equal(repairTokens(`见 ${form} 。`, issued(3)), '见 ⟦PM3⟧ 。');
			assert.equal(repairTokens(`参见${form}和`, issued(3)), '参见⟦PM3⟧和');
		});
	}
	const untouched = [
		'PM10',
		'PM2.5',
		'PM2,5',
		'PM2·5',
		'(PM2.5)',
		'⟦PM2.5⟧',
		'SPM2',
		'PM2a',
		'anti-PM2',
		'PM2-positive',
		'PM2\uff0e5',
		'x_PM2',
		'PM2_x',
		'PM2₅',
		'PM 2',
		'at 3 PM 2 patients',
		'ÄPM2',
		'𝐀PM2',
		'PM22',
		'2PM2',
		'(SPM 2)',
		''
	];
	for (const text of untouched) {
		it(`leaves "${text}" alone`, () => assert.equal(repairTokens(text, issued(1, 2)), text));
	}
	it('keeps the brackets of the sentence', () => {
		assert.equal(repairTokens('(see PM3)', issued(3)), '(see ⟦PM3⟧)');
		assert.equal(repairTokens('((PM3))', issued(3)), '(⟦PM3⟧)');
		assert.equal(repairTokens('([PM3])', issued(3)), '(⟦PM3⟧)');
		assert.equal(repairTokens('(PM3]', issued(3)), '(⟦PM3⟧]');
	});
	it('handles tokens merged into one bracket', () => {
		assert.equal(repairTokens('⟦PM1, PM2⟧', issued(1, 2)), '⟦PM1⟧, ⟦PM2⟧');
		assert.equal(repairTokens('[PM1][PM2]', issued(1, 2)), '⟦PM1⟧⟦PM2⟧');
	});
	it('touches neither issued tokens that are present nor numbers never issued', () => {
		assert.equal(repairTokens('⟦PM3⟧ (PM3) PM3', issued(3)), '⟦PM3⟧ (PM3) PM3');
		assert.equal(repairTokens('(PM4) [PM4] PM4', issued(3)), '(PM4) [PM4] PM4');
	});
	it('makes one repair per token and prefers brackets', () => {
		assert.equal(repairTokens('PM3 PM3', issued(3)), '⟦PM3⟧ PM3');
		assert.equal(repairTokens('PM3 then [PM3]', issued(3)), 'PM3 then ⟦PM3⟧');
	});
	it('is idempotent and never makes a token appear twice, on random damage', () => {
		const pieces = ['PM', 'pm', '1', '2', '10', '⟦', '⟧', '[', ']', '【', '】', '(', ')', ' ', '.', '-', 'a', '中', '⟦PM1⟧'];
		const entries = issued(1, 2, 10);
		for (const text of randomStrings(pieces, 5000, 14)) {
			const once = repairTokens(text, entries);
			assert.equal(repairTokens(once, entries), once, text);
			for (const { token } of entries) {
				const before = text.split(token).length - 1;
				assert.ok(once.split(token).length - 1 <= Math.max(1, before), text);
			}
		}
	});
});

describe('checkTokens', () => {
	it('reports missing and unexpected tokens, each once', () => {
		assert.deepEqual(checkTokens('⟦PM1⟧ ⟦PM9⟧ ⟦PM9⟧', issued(0, 1)), { ok: false, missing: ['⟦PM0⟧'], unexpected: ['⟦PM9⟧'] });
	});
	it('accepts other order, repetition and repairable damage', () => {
		assert.deepEqual(checkTokens('⟦PM1⟧ [PM0] ⟦PM1⟧', issued(0, 1)), { ok: true, missing: [], unexpected: [] });
	});
	it('accepts nothing for nothing', () => assert.equal(checkTokens('', []).ok, true));
});

describe('restoreTokens and stripTokens', () => {
	it('restores verbatim, everywhere, in one pass', () => {
		const entries = [{ token: '⟦PM0⟧', original: '$& $1 $$ ⟦PM1⟧' }, { token: '⟦PM1⟧', original: '⟦PM0⟧' }];
		assert.equal(restoreTokens('⟦PM0⟧|⟦PM1⟧|⟦PM0⟧', entries), '$& $1 $$ ⟦PM1⟧|⟦PM0⟧|$& $1 $$ ⟦PM1⟧');
	});
	it('restores repaired tokens and leaves unknown ones', () => {
		assert.equal(restoreTokens('【PM0】 ⟦PM7⟧', issued(0)), '<0> ⟦PM7⟧');
	});
	it('property: masking, shuffling and restoring random originals gives them back', () => {
		const random = randomSource(3);
		const pieces = ['$&', '$1', '⟦PM0⟧', '⟦PM1⟧', '[PM2]', 'x', ' ', '中', '⟦', 'PM', '3', '\n', '\\'];
		const originals = randomStrings(pieces, 3000, 6);
		for (let i = 0; i + 4 <= originals.length; i += 4) {
			const issuer = new TokenIssuer('');
			const order = originals.slice(i, i + 4).map((original) => ({ original, token: issuer.issue(original) })).sort(() => random(3) - 1);
			assert.equal(restoreTokens(order.map((o) => o.token).join(' 与 '), issuer.entries), order.map((o) => o.original).join(' 与 '));
		}
	});
	it('strips each token to one space', () => {
		assert.equal(stripTokens('a⟦PM0⟧⟦PM12⟧b ⟦b⟧'), 'a  b ⟦b⟧');
	});
});

describe('needsOwnRequest', () => {
	const words = (n: number): string => Array.from({ length: n }, () => 'word').join(' ');
	it('is true for a dense definition list', () => {
		assert.equal(needsOwnRequest('where ⟦PM0⟧ is ⟦PM1⟧, ⟦PM2⟧ and ⟦PM3⟧ are ⟦PM4⟧'), true);
	});
	it('is false below four tokens, however dense', () => {
		assert.equal(needsOwnRequest('⟦PM0⟧⟦PM1⟧⟦PM2⟧'), false);
		assert.equal(needsOwnRequest(''), false);
	});
	it('is true when nearly everything is tokens', () => {
		assert.equal(needsOwnRequest('⟦PM0⟧ ⟦PM1⟧ ⟦PM2⟧ = ⟦PM3⟧'), true);
	});
	it('is false for citations spread over a long paragraph', () => {
		const text = Array.from({ length: 5 }, (_, i) => `${words(40)} ⟦PM${i}⟧`).join(' ');
		assert.equal(needsOwnRequest(text), false);
		assert.equal(needsOwnRequest(text.replaceAll('word', '字词')), false);
	});
	it('is true for many tokens close together in a longer text, also in Chinese', () => {
		const dense = Array.from({ length: 10 }, (_, i) => `⟦PM${i}⟧ of the`).join(' ');
		assert.equal(needsOwnRequest(`${words(30)} ${dense}`), true);
		assert.equal(needsOwnRequest('其中⟦PM0⟧为⟦PM1⟧，⟦PM2⟧和⟦PM3⟧为⟦PM4⟧'), true);
	});
});

describe('style markers', () => {
	it('strips markers, also damaged and nested ones', () => {
		assert.equal(stripStyleMarkers('a ⟦\uff42⟧c⟦\uff0fb⟧ ⟦ I ⟧d⟦/i⟧'), 'a c d');
		assert.equal(stripStyleMarkers('⟦⟦b⟧b⟧x'), 'x');
		assert.equal(stripStyleMarkers('⟦PM0⟧ ⟦x⟧ [b]'), '⟦PM0⟧ ⟦x⟧ [b]');
	});
	it('keeps clean pairs and normalises their spelling', () => {
		assert.equal(finalizeStyleMarkers('⟦b⟧方法⟦/b⟧：⟦ I ⟧体内⟦/i⟧'), '⟦b⟧方法⟦/b⟧：⟦i⟧体内⟦/i⟧');
	});
	for (
		const [name, text, plain] of [
			['unclosed', '⟦b⟧a', 'a'],
			['unopened', 'a⟦/b⟧', 'a'],
			['crossed', '⟦b⟧a⟦i⟧b⟦/b⟧c⟦/i⟧', 'abc'],
			['nested', '⟦b⟧a⟦i⟧b⟦/i⟧⟦/b⟧', 'ab'],
			['wrong closer', '⟦b⟧a⟦/i⟧', 'a'],
			['one good, one bad', '⟦b⟧a⟦/b⟧⟦i⟧c', 'ac'],
			['whitespace only', 'a⟦b⟧ ⟦/b⟧c', 'a c'],
			['empty pair', 'a⟦b⟧⟦/b⟧c', 'ac'],
			['empty', '', '']
		] as const
	) {
		it(`drops markers: ${name}`, () => assert.equal(finalizeStyleMarkers(text), plain));
	}
	it('parses segments', () => {
		assert.deepEqual(parseStyledSegments('a ⟦b⟧c⟦/b⟧⟦i⟧d⟦/i⟧'), [{ text: 'a ', style: null }, { text: 'c', style: 'b' }, { text: 'd', style: 'i' }]);
		assert.deepEqual(parseStyledSegments(''), []);
	});
	it('property: parsing what was finalised gives back the text without markers', () => {
		const pieces = ['⟦b⟧', '⟦/b⟧', '⟦i⟧', '⟦/i⟧', '⟦', '⟧', 'b', '/', 'i', ' ', 'x', '中', '⟦PM0⟧', '⟦ B ⟧', '𝐱', '⟦/'];
		for (const text of randomStrings(pieces, 20000, 12)) {
			const final = finalizeStyleMarkers(text);
			const joined = (x: string): string => parseStyledSegments(x).map((segment) => segment.text).join('');
			assert.equal(joined(final), stripStyleMarkers(text), JSON.stringify(text));
			assert.equal(joined(text), stripStyleMarkers(text), JSON.stringify(text));
			assert.equal(finalizeStyleMarkers(final), final, JSON.stringify(text));
			assert.equal(stripStyleMarkers(stripStyleMarkers(text)), stripStyleMarkers(text));
		}
	});
});

describe('insertStyleMarkers', () => {
	const b = (text: string) => ({ text, style: 'b' as const });
	const i = (text: string) => ({ text, style: 'i' as const });
	it('wraps the first whole-word occurrence', () => {
		assert.equal(insertStyleMarkers('within it, in vivo', [i('in')]), 'within it, ⟦i⟧in⟦/i⟧ vivo');
		assert.equal(insertStyleMarkers('within', [i('in')]), 'within');
		assert.equal(insertStyleMarkers('größer', [i('gr')]), 'größer');
	});
	it('takes longer runs first and does not nest', () => {
		assert.equal(insertStyleMarkers('in vivo and in', [i('in'), b('in vivo')]), '⟦b⟧in vivo⟦/b⟧ and ⟦i⟧in⟦/i⟧');
		assert.equal(insertStyleMarkers('in vivo', [i('in'), b('in vivo')]), '⟦b⟧in vivo⟦/b⟧');
	});
	it('gives equal runs one occurrence each', () => {
		assert.equal(insertStyleMarkers('p and p and p', [i('p'), i('p')]), '⟦i⟧p⟦/i⟧ and ⟦i⟧p⟦/i⟧ and p');
	});
	it('knows no word boundaries in CJK', () => {
		assert.equal(insertStyleMarkers('本研究方法如下', [b('方法')]), '本研究⟦b⟧方法⟦/b⟧如下');
	});
	it('stays clear of tokens', () => {
		assert.equal(insertStyleMarkers('⟦PM0⟧ PM0', [b('PM0')]), '⟦PM0⟧ ⟦b⟧PM0⟦/b⟧');
		assert.equal(insertStyleMarkers('a ⟦PM0⟧ c', [b('a ⟦PM0⟧ c')]), 'a ⟦PM0⟧ c');
	});
	it('ignores missing, empty, punctuation and absent runs, and marked text', () => {
		assert.equal(insertStyleMarkers('a.', undefined), 'a.');
		assert.equal(insertStyleMarkers('a.', [b(''), b(' '), b('.'), b('zz')]), 'a.');
		assert.equal(insertStyleMarkers('⟦b⟧a⟦/b⟧ c', [b('c')]), '⟦b⟧a⟦/b⟧ c');
	});
	it('property: only adds markers, and markers that survive finalising', () => {
		const texts = randomStrings(['a', 'b', ' ', '中', '⟦PM0⟧', '.', 'ab', '⟦'], 3000, 12);
		for (let n = 0; n + 3 < texts.length; n += 3) {
			const text = texts[n]!;
			const marked = insertStyleMarkers(text, [b(texts[n + 1]!), i(texts[n + 2]!), i('a')]);
			assert.equal(stripStyleMarkers(marked), text);
			assert.equal(finalizeStyleMarkers(marked), marked);
		}
	});
});

it('markers: hostile long input takes linear time', () => {
	const n = 100_000;
	const entries = issued(...Array.from({ length: 2000 }, (_, i) => i));
	const ms = timed(() => {
		for (const text of ['⟦'.repeat(n), '⟦b'.repeat(n) + '⟧'.repeat(n), 'PM'.repeat(n), 'PM1 '.repeat(n), ' '.repeat(n), '1'.repeat(n), '⟦⟦b⟧'.repeat(n)]) {
			restoreTokens(text, entries);
			finalizeStyleMarkers(text);
			needsOwnRequest(text);
			new TokenIssuer(text).issue('');
		}
		insertStyleMarkers('a'.repeat(n), Array.from({ length: 1000 }, () => ({ text: 'a', style: 'b' as const })));
		insertStyleMarkers('a '.repeat(n), Array.from({ length: 1000 }, () => ({ text: 'a', style: 'b' as const })));
	});
	assert.ok(ms < 5000, `${ms} ms`);
});
