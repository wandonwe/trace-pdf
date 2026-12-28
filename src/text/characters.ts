// SPDX-License-Identifier: Apache-2.0
/** Character classes shared by the modules. Internal helper, not part of the specified API. */

/**
 * Scripts written without spaces between words, as the inside of a `u` character class.
 * Hangul is left out on purpose: Korean separates words by spaces, so it behaves like Latin here.
 */
export const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Bopomofo}ー';

/** A letter, digit or combining mark that joins its neighbours into one word. */
export const WORD_CHAR = `(?:(?![${CJK}])[\\p{L}\\p{N}\\p{M}])`;

const wordChar = new RegExp(`^(?:${WORD_CHAR}|_)$`, 'u');

export function isWordChar(char: string): boolean {
	return wordChar.test(char);
}

/** The whole character (both halves of a surrogate pair) that ends just before `index`; '' at the start. */
export function charBefore(text: string, index: number): string {
	const pair = text.slice(Math.max(0, index - 2), index);
	return pair.length === 2 && (pair.codePointAt(0) ?? 0) > 0xffff ? pair : pair.slice(-1);
}

/** The whole character that starts at `index`; '' at the end. */
export function charFrom(text: string, index: number): string {
	const code = text.codePointAt(index);
	return code === undefined ? '' : String.fromCodePoint(code);
}
