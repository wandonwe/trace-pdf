// SPDX-License-Identifier: Apache-2.0
/**
 * Where one paragraph ends, seen from single lines.
 *
 * A line breaker moves a word to the next line only when it does not fit. If the word would have fitted, somebody
 * wanted the break.
 */
import { CJK } from '../text/characters.js';

export interface LineBox {
	text: string;
	left: number;
	right: number;
	fontSize: number;
}
export type ItemTest = (line: string) => boolean;

// ---- the column ----

/** Width of the space the line breaker had: a robust right edge for lines of one column. */
export function columnMeasure(lines: readonly LineBox[]): { left: number; right: number } {
	const usable = lines.filter((line) => Number.isFinite(line.left) && Number.isFinite(line.right));
	if (usable.length === 0) return { left: 0, right: 0 };
	const sizes = usable.map((line) => line.fontSize).filter((size) => size > 0 && Number.isFinite(size));
	const em = sizes.sort((a, b) => a - b)[sizes.length >> 1] ?? 10;
	return { left: 0 - sharedEdge(usable.map((line) => -line.left), em), right: sharedEdge(usable.map((line) => line.right), em) };
}

/**
 * The outermost edge that more than a few lines agree on, with no more than a few lines beyond it.
 *
 * "A few" is a tenth of the lines, at least one: these may be formulas or titles. Short lines never matter, as the
 * search comes from outside. Justified lines agree within half an em at once; for ragged ones the tolerance is
 * doubled until the condition holds, at the latest when it spans all lines.
 */
function sharedEdge(edges: number[], em: number): number {
	const sorted = edges.sort((a, b) => b - a);
	const outermost = sorted[0] ?? 0;
	const few = Math.max(1, Math.floor(sorted.length / 10));
	const range = outermost - (sorted.at(-1) ?? 0);
	for (let tolerance = em / 2; tolerance < range; tolerance *= 2) {
		for (let beyond = 0; beyond <= few; beyond++) {
			const edge = sorted[beyond] ?? -Infinity;
			if (edge - (sorted[beyond + few] ?? -Infinity) <= tolerance) return edge;
		}
	}
	return outermost;
}

// ---- the break between two lines ----

/** Sizes a fifth apart are a change of their own, which the caller sees; a 10.5 pt heading over 9 pt text is judged here. */
const SAME_SIZE = 1.2;
/** One em of measuring noise and optical overhang plus half an em for a ragged line set a little short. */
const MARGIN_EM = 1.5;
/** After a full stop a small letter may start an item or a name ("van Everdingen"), but the line must be short by several words. */
const MARGIN_EM_LOWER_CASE = 6;
/** Letters differ in width by about a third; over a word of usual length a quarter of its width covers that. */
const MARGIN_OF_WORD = 0.25;
/** Short words are often tied to the next one ("Fig. 3", "a dose"); take at least a mean word's five letters. */
const SHORTEST_WORD = 5;

const STARTS_WITH_CJK = new RegExp(`^[^\\p{L}\\p{N}\\s]*[${CJK}]`, 'u');
const LATIN_WORD = new RegExp(`^(?:(?![${CJK}])\\S)+`, 'u');
const WIDE = new RegExp(`[${CJK}\\u3000-\\u303f\\uff01-\\uff60]`, 'u');
/** Latin, Greek and Cyrillic: one half-width cell each. */
const NARROW = /^[\u0000-\u04ff]*$/;
// Full-width signs are written as escapes throughout: they look like ASCII and are easily lost in editing.
/** A comma with a footnote mark or two after it goes on like the comma itself ("Prokop, MD,k", "Mali, PhD,*†"). */
const DANGLING_MARK = /[,\uff0c]\s?[^\s\p{Lu}\p{N}.,;:!?]{1,2}$/u;
/** Hyphens and dashes, commas, opening brackets and operators all announce something. */
const DANGLING_SIGN = /[-\u00ad‐‑–—,\uff0c、(\uff08[\uff3b{\uff5b【〔「『《〈„+=×÷/&±]$/;
/** A last word of one to three small letters is a function word in European languages — unless it is a unit ("5 mm"). */
const DANGLING_WORD = /(?:^|[^\p{N}\s]\s)\p{Ll}{1,3}$/u;
const STARTS_LOWER_CASE = /^[^\p{L}\p{N}]*\p{Ll}/u;

/** Width in half-width cells: a CJK character fills an em, a Latin letter about half of one. */
function cells(text: string): number {
	if (NARROW.test(text)) return text.length;
	let sum = 0;
	for (const char of text) sum += WIDE.test(char) ? 2 : 1;
	return sum;
}

/** Was the break between `line` and `next` made on purpose? `right`: the column's right edge. */
export function endsOnPurpose(line: LineBox, next: LineBox, right: number): boolean {
	const text = line.text.trim();
	const following = next.text.trim();
	if (text === '' || following === '') return false;
	const em = Math.max(line.fontSize, next.fontSize);
	if (!(line.fontSize > 0 && next.fontSize > 0) || em > SAME_SIZE * Math.min(line.fontSize, next.fontSize)) return false;
	const space = right - line.right;
	const nextWidth = next.right - next.left;
	if (!(space > 0) || !Number.isFinite(space) || !(nextWidth > 0)) return false;
	if (DANGLING_SIGN.test(text) || DANGLING_MARK.test(text.slice(-5)) || DANGLING_WORD.test(text.slice(-8))) return false;

	const cell = nextWidth / cells(following);
	const cjk = STARTS_WITH_CJK.exec(following);
	const word = cjk ? cells(cjk[0]) * cell : (1 + Math.max(SHORTEST_WORD, cells(LATIN_WORD.exec(following)?.[0] ?? ''))) * cell; // 1: the word space
	const lowerCase = STARTS_LOWER_CASE.test(following);
	if (lowerCase && !ENDS_SENTENCE.test(text)) return false; // the sentence goes on: no gap outweighs that
	if (/[;\uff1b]$/.test(text)) return false;
	const margin = (lowerCase ? MARGIN_EM_LOWER_CASE : MARGIN_EM) * em + MARGIN_OF_WORD * word;
	return space > word + margin;
}

// ---- lists ----

/** Arabic, roman, or with a chapter letter ("A-3", "S12"). */
const PAGE_NUMBER = /(?:[A-Z][-.]?[0-9]{1,3}|[0-9]{1,4}|[ivxlc]{1,7}|[IVXLC]{1,7})$/;
const LEADER_DOTS = '.\uff0e․·•∙⋅‧・';
const ELLIPSES = '…⋯';
/** Before a page number, four dots: one more than the ellipsis of a sentence. */
const LEADERS_BEFORE_PAGE = 4;
/** At the line's end, five: an ellipsis plus the sentence's full stop makes four. */
const LEADERS_AT_END = 5;
/** An ellipsis character counts two, so that the Chinese "……" ending a sentence (four) stays below five. */
const ELLIPSIS_WEIGHT = 2;

/** A table-of-contents line: words, a run of leaders, a page number (or the leaders at the line's end). */
export function isLeaderLine(text: string): boolean {
	const line = text.trim();
	const page = PAGE_NUMBER.exec(line.slice(-8))?.[0] ?? '';
	let index = line.length - page.length;
	let leaders = 0;
	for (; index > 0; index--) {
		const char = line.charAt(index - 1);
		if (LEADER_DOTS.includes(char)) leaders++;
		else if (ELLIPSES.includes(char)) leaders += ELLIPSIS_WEIGHT;
		else if (!/\s/.test(char)) break;
	}
	if (leaders < (page ? LEADERS_BEFORE_PAGE : LEADERS_AT_END)) return false;
	return /\p{L}{2}/u.test(line.slice(0, index)); // "p<.001 ......" has no word
}

const ENDS_CLAUSE = /[.!?;:。\uff01\uff1f\uff1b\uff1a]["'”’»)\]\uff09】」』]{0,3}$/;
const ENDS_SENTENCE = /[.!?。\uff01\uff1f]["'”’»)\]\uff09】」』]{0,3}$/;
/** Wrapped lines end short by less than a word: about 15 % of a narrow column of 45 letters. */
const FULL_LINE = 0.85;

/** Do these lines form a list or an index rather than wrapped prose? `startsItem` recognises an item's first line. */
export function isItemList(lines: readonly { text: string; fill?: number }[], startsItem: ItemTest): boolean {
	const rows = lines.map((line) => ({ text: line.text.trim(), fill: line.fill })).filter((row) => row.text !== '');
	if (rows.length < 2) return false;
	const most = (test: ItemTest): boolean => rows.filter((row) => test(row.text)).length * 2 > rows.length;
	if (most(startsItem) || most(isLeaderLine)) return true;

	// In prose about one line in ten ends with a clause by chance. Without widths, a third such inner line is asked for.
	const measured = rows.every((row) => row.fill !== undefined && Number.isFinite(row.fill));
	if (rows.length < (measured ? 3 : 4)) return false;
	return rows.every((row, i) => {
		if (!ENDS_CLAUSE.test(row.text)) return false;
		const next = rows[i + 1];
		if (!next) return true; // the last line ends freely in prose as well
		if (row.fill !== undefined && row.fill > FULL_LINE) return false;
		// "et al." or "approx." followed by a small letter: an abbreviation, not an end.
		return !(ENDS_SENTENCE.test(row.text) && STARTS_LOWER_CASE.test(next.text));
	});
}
