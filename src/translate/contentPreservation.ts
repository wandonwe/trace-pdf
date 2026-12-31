// SPDX-License-Identifier: Apache-2.0
/**
 * 内容保真核对 (5.2, 审核 C-P1-1 / C-P1-2 / C-P2-1):
 * 在**恢复路径**上接受一段译文之前,确认它没有丢掉原文的数字或否定。
 *
 * 主验收 looksTranslated 判断「是不是译文」;这里判断「译文有没有丢内容」。
 * 两条路径最需要它:
 *  - 版面压缩重译 (compressBlocks): 模型被要求缩到字数预算以内,最先被删的
 *    就是数字、条件和否定;
 *  - 不掩码的纯文本兜底: P 值、CI、引用不再有占位符保护。
 *
 * 规则刻意保守,只看「原文有、译文没有」:
 *  - 数字: 原文里的每个数字(多重集)都要在译文里出现。译文多出来的数字不算
 *    (月份 "August" → 8 月、"twofold" → 2 倍是正常的)。千分位与空格分组、
 *    上标数字、全角数字先归一。≤10 的整数允许写成目标语言的数词
 *    ("2 readers" → 两名、"2-sided" → 双侧、"2 Reader" → zwei)。
 *  - 否定 (SMALL / NEGATION 里有的语言): 原文有 not / no / never / without … 时,译文要有
 *    不 / 未 / 无 / 没 / 非 / 否 … 之一。
 *
 * 在 7 份真实译文样例 (582 段) 上,数字规则命中 14 段,逐段看过的都是真缺陷
 * ("≤0.80" 写成 "0。80"、截断、漏引用) 或样例本身的块对不齐;否定规则命中 1 段
 * (块对不齐)。所以只用于恢复路径,主验收暂不拒收。
 *
 * 纯函数,不依赖 Zotero / DOM。
 */

import { stripStyleMarkers } from './markers.js';
import { baseLanguage } from './targetLanguages.js';

export type ContentIssue = 'numbers-missing' | 'negation-lost';

const SUPERSCRIPT: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

/** Spellings a faithful translation may use for a small integer. */
const ZH_SMALL: Record<string, RegExp> = {
	'0': /零/,
	'1': /[一单首壹]/,
	'2': /[二两双俩贰]/,
	'3': /[三叁]/,
	'4': /[四肆]/,
	'5': /[五伍]/,
	'6': /[六陆]/,
	'7': /[七柒]/,
	'8': /[八捌]/,
	'9': /[九玖]/,
	'10': /[十拾]/
};

const words = (list: string): Record<string, RegExp> => Object.fromEntries(list.split(' ').map((w, n) => [String(n), new RegExp(`(?<!\\p{L})(?:${w})`, 'iu')]));
const SMALL: Record<string, Record<string, RegExp>> = {
	zh: ZH_SMALL,
	ja: ZH_SMALL,
	ko: {
		'0': /영|없/,
		'1': /한|하나|일|단/,
		'2': /두|둘|이|양/,
		'3': /세|셋|삼/,
		'4': /네|넷|사/,
		'5': /다섯|오/,
		'6': /여섯|육/,
		'7': /일곱|칠/,
		'8': /여덟|팔/,
		'9': /아홉|구/,
		'10': /열|십/
	},
	de: words('null ein|erst zwei|beid drei|dritt vier fünf sechs sieb acht neun zehn'),
	fr: words('zéro une?|premi deux|second trois|tiers quatr cinq six sept huit neuf dix')
};

const EN_NEGATION = /\b(?:not|never|neither|nor|without|cannot|none|no(?![.\d])|\w+n['’]t)\b/i;
/** Generous on purpose: a word that may deny is enough, only a text with none has lost the negation. */
const NEGATION: Record<string, RegExp> = {
	zh: /[未不无没非否勿免]|缺乏|缺少|尚无|零|排除/,
	ja: /[未不無非否免欠]|な[いくかしき]|ず|ませ|ぬ|除/,
	ko: /않|없|못|아니|아닌|안|불|비|무|미|부|제외|배제|결여|말/,
	de: /(?<!\p{L})(?:nicht|nie|kein|ohne|weder|noch|un|ausgeschl)|los|frei/iu,
	fr: /(?<!\p{L})(?:ne|n['’]|non|pas|sans|aucun|jamais|ni|in|im|exclu|absence)/iu
};

/**
 * The numbers in a text, normalised so formatting differences do not count.
 * `spaces`: also read a space as a thousands separator ("90 553" → 90553).
 */
export function numbersIn(text: string, spaces = false): string[] {
	const group = spaces ? /(\d)[,，\u0020\u00a0\u2009\u202f](?=\d{3}(?!\d))/g : /(\d)[,，](?=\d{3}(?!\d))/g;
	const t = text.normalize('NFKC').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, d => SUPERSCRIPT[d]!).replace(group, '$1');
	return (t.match(/\d+(?:\.\d+)?/g) ?? []).map(n => n.replace(/^0+(?=\d)/, ''));
}

function missingUnder(source: string, translation: string, small: Record<string, RegExp> | undefined, spaces: boolean): string[] {
	const have = new Map<string, number>();
	for (const n of numbersIn(translation, spaces)) have.set(n, (have.get(n) ?? 0) + 1);
	const missing: string[] = [];
	for (const n of numbersIn(source, spaces)) {
		const left = have.get(n) ?? 0;
		if (left) {
			have.set(n, left - 1);
			continue;
		}
		if (small?.[n]?.test(translation)) continue;
		missing.push(n);
	}
	return missing;
}

/**
 * Source numbers that do not appear in the translation (multiset difference),
 * under whichever thousands reading fits better: "2 300" is one number in
 * "90 553 patients" but two in "Table 2 300 patients".
 */
export function missingNumbers(source: string, translation: string, targetLang = 'zh'): string[] {
	const small = SMALL[baseLanguage(targetLang)];
	const a = missingUnder(source, translation, small, false);
	if (!a.length) return a;
	const b = missingUnder(source, translation, small, true);
	return b.length < a.length ? b : a;
}

/**
 * Why a translation may not replace or stand in for the source, or null.
 * `source` and `translation` are both the restored (unmasked) texts.
 */
export function contentIssue(source: string, translation: string, targetLang: string): ContentIssue | null {
	if (missingNumbers(source, translation, targetLang).length) return 'numbers-missing';
	const denies = NEGATION[baseLanguage(targetLang)];
	if (denies && EN_NEGATION.test(source) && !denies.test(translation)) return 'negation-lost';
	return null;
}

/**
 * Every literal a placeholder mask protected is still in the translation,
 * verbatim up to whitespace (5.2, 审核 C-P1-2) — the check the masks did
 * before the unmasked plain retry took them away.
 */
export function keepsLiterals(originals: string[], translation: string): boolean {
	const squash = (s: string): string => stripStyleMarkers(s).normalize('NFKC').replace(/\s+/g, '');
	const t = squash(translation);
	return originals.every(o => {
		const lit = squash(o);
		return !lit || t.includes(lit);
	});
}
