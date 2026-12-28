// SPDX-License-Identifier: Apache-2.0
/**
 * Tokens that carry fragile content (formulas, citations, …) through a translation model, and the
 * light style markers around bold and italic words.
 *
 * Guiding rule: a wrong repair corrupts the text silently, a repair not made is reported as missing.
 * So every doubtful case is left alone.
 */
import { CJK, WORD_CHAR, charBefore, charFrom, isWordChar } from '../text/characters.js';

export interface PlaceholderEntry {
	token: string;
	original: string;
}
export interface TokenReport {
	ok: boolean;
	missing: string[];
	unexpected: string[];
}
export interface StyleRun {
	text: string;
	style: 'b' | 'i';
}
export interface StyledSegment {
	text: string;
	style: 'b' | 'i' | null;
}

const EXACT_TOKEN = /⟦PM[0-9]+⟧/g;
// Full-width signs are written as escapes throughout: they look like ASCII and are easily lost in editing.
/** `PM<n>` in any width, case and spacing; what stands around it is judged separately. */
const TOKEN_CORE = /[Pp\uff30\uff50](\s{0,2})[Mm\uff2d\uff4d](\s{0,2})([0-9\uff10-\uff19]+)/g;

export function makePlaceholder(index: number): string {
	return `⟦PM${index}⟧`;
}

/** Issues tokens that cannot be confused with token-like text already in `text`. */
export class TokenIssuer {
	readonly entries: PlaceholderEntry[] = [];
	/** Token-shaped text already in the source (each once, in order), to be protected first. */
	readonly literals: readonly string[];
	readonly #taken = new Set<number>();
	#next = 0;

	constructor(text: string) {
		this.literals = [...new Set(text.match(EXACT_TOKEN))];
		// Any "PM10" of the source blocks number 10, not only exact tokens: were ⟦PM10⟧ issued and lost,
		// the genuine "PM10" of an air-quality paper would look like its damaged remains.
		for (const core of text.matchAll(TOKEN_CORE)) this.#taken.add(Number(asciiDigits(core[3])));
	}

	issue(original: string): string {
		while (this.#taken.has(this.#next)) this.#next++;
		const token = makePlaceholder(this.#next++);
		this.entries.push({ token, original });
		return token;
	}
}

function asciiDigits(digits: string | undefined): string {
	return (digits ?? '').normalize('NFKC');
}

// ---- repair ----

/** Bracket shapes a model exchanges for one another. Our own ⟦ ⟧ go with any partner. */
const BRACKETS: readonly [family: string, open: string, close: string][] = [
	['own', '⟦', '⟧'],
	['square', '[\uff3b【〔〖', ']\uff3d】〕〗'],
	['round', '(\uff08', ')\uff09'],
	['curly', '{\uff5b', '}\uff5d'],
	['angle', '<\uff1c〈《⟨⟪', '>\uff1e〉》⟩⟫'],
	['corner', '「『', '」』']
];
const OPENERS = new Map(BRACKETS.flatMap(([family, open]) => [...open].map((char) => [char, family] as const)));
const CLOSERS = new Map(BRACKETS.flatMap(([family, , close]) => [...close].map((char) => [char, family] as const)));

interface Bracket {
	index: number;
	family: string;
}
interface Damage {
	start: number;
	end: number;
	bracketed: boolean;
}

/** The bracket next to a core, at most two spaces away. `step` is -1 to the left, 1 to the right. */
function bracketBeside(text: string, from: number, step: 1 | -1): Bracket | null {
	let index = from;
	for (let spaces = 0; spaces < 2 && /\s/.test(text.charAt(index)); spaces++) index += step;
	const family = (step < 0 ? OPENERS : CLOSERS).get(text.charAt(index));
	return family === undefined ? null : { index, family };
}

/** Nothing before `start` makes the core the tail of a longer word ("SPM3", "anti-PM3"). */
function beginsWord(text: string, start: number): boolean {
	const before = charBefore(text, start);
	if (isWordChar(before)) return false;
	return !/[-‐‑]/.test(before) || !isWordChar(charBefore(text, start - 1));
}

/** Nothing after `end` continues the word or the number ("PM3a", "PM2.5", "PM2,5", "PM3-positive"). */
function endsWord(text: string, end: number): boolean {
	const after = charFrom(text, end);
	if (isWordChar(after)) return false;
	const second = charFrom(text, end + after.length);
	if (/[-‐‑]/.test(after)) return !isWordChar(second);
	return !(/[.\uff0e,\uff0c·⋅]/.test(after) && /\p{N}/u.test(second));
}

/** Decides whether the core at start…end is the remains of a token, and how far those remains reach. */
function damageAround(text: string, start: number, end: number, spaced: boolean): Damage | null {
	const left = bracketBeside(text, start - 1, -1);
	const right = bracketBeside(text, end, 1);
	if (left && right && (left.family === right.family || left.family === 'own' || right.family === 'own')) {
		// "[[PM3]]" is one damaged bracket. "((PM3))" is not: the outer pair is usually the author's.
		const doubled = left.family === 'square' && right.family === 'square'
			&& text[left.index - 1] === text[left.index] && text[right.index + 1] === text[right.index];
		const extra = doubled ? 1 : 0;
		return { start: left.index - extra, end: right.index + 1 + extra, bracketed: true };
	}
	// Half of our own bracket is proof enough; half of an ordinary one belongs to the sentence.
	if (left?.family === 'own') return endsWord(text, end) ? { start: left.index, end, bracketed: true } : null;
	if (right?.family === 'own') return beginsWord(text, start) ? { start, end: right.index + 1, bracketed: true } : null;
	// Bare "PM 3" with a space may be a time of day, hence only the closed form.
	if (spaced || !beginsWord(text, start) || !endsWord(text, end)) return null;
	return { start, end, bracketed: false };
}

/** Repairs a model's damaged spelling of ISSUED tokens; never invents or duplicates one. */
export function repairTokens(text: string, entries: readonly PlaceholderEntry[]): string {
	const present = new Set(text.match(EXACT_TOKEN));
	const lost = new Set(entries.map((entry) => entry.token).filter((token) => !present.has(token)));
	if (lost.size === 0) return text;

	const best = new Map<string, Damage>();
	for (const core of text.matchAll(TOKEN_CORE)) {
		const token = `⟦PM${asciiDigits(core[3])}⟧`;
		if (!lost.has(token) || best.get(token)?.bracketed) continue;
		const damage = damageAround(text, core.index, core.index + core[0].length, Boolean(core[1] || core[2]));
		if (damage && (damage.bracketed || !best.has(token))) best.set(token, damage);
	}

	// Openers are claimed only by the core on their right, closers by the one on their left: no overlaps.
	const repairs = [...best].sort((a, b) => a[1].start - b[1].start);
	let result = '';
	let done = 0;
	for (const [token, { start, end }] of repairs) {
		result += text.slice(done, start) + token;
		done = end;
	}
	return result + text.slice(done);
}

export function checkTokens(text: string, entries: readonly PlaceholderEntry[]): TokenReport {
	const present = new Set(repairTokens(text, entries).match(EXACT_TOKEN));
	const issued = new Set(entries.map((entry) => entry.token));
	const missing = [...issued].filter((token) => !present.has(token));
	const unexpected = [...present].filter((token) => !issued.has(token));
	return { ok: missing.length === 0 && unexpected.length === 0, missing, unexpected };
}

export function restoreTokens(text: string, entries: readonly PlaceholderEntry[]): string {
	const originals = new Map(entries.map((entry) => [entry.token, entry.original]));
	// One pass with a function: neither "$&" nor a token inside an original is ever looked at again.
	return repairTokens(text, entries).replace(EXACT_TOKEN, (token) => originals.get(token) ?? token);
}

export function stripTokens(text: string): string {
	return text.replace(EXACT_TOKEN, ' ');
}

// ---- batching ----

const WORD_OR_CJK = new RegExp(`${WORD_CHAR}+|[${CJK}]`, 'gu');
const CJK_CHAR = new RegExp(`^[${CJK}]$`, 'u');
/** A European word corresponds to 1.5–2 Chinese characters; the middle is used. */
const CJK_PER_WORD = 1.75;

function countWords(text: string): number {
	let words = 0;
	for (const [unit] of text.matchAll(WORD_OR_CJK)) words += CJK_CHAR.test(unit) ? 1 / CJK_PER_WORD : 1;
	return words;
}

/**
 * Is this paragraph better sent alone than in a batch, because of its tokens?
 *
 * Words between two tokens are what anchors them. Each gap adds a load of 1 when the tokens touch, halved for
 * every two words between them. A load of 2 is what three touching tokens, or four one word apart, amount to.
 */
export function needsOwnRequest(maskedText: string): boolean {
	const pieces = stripStyleMarkers(maskedText).split(EXACT_TOKEN).map(countWords);
	const tokens = pieces.length - 1;
	if (tokens < 4) return false;
	const words = pieces.reduce((sum, count) => sum + count, 0);
	if (words <= tokens) return true;
	const load = pieces.slice(1, -1).reduce((sum, gap) => sum + 2 ** (-gap / 2), 0);
	return load >= 2;
}

// ---- style markers ----

/** Accepts the inner spaces, capitals and full-width forms models produce; the brackets must be ours. */
const STYLE_MARKER = /⟦\s{0,2}([/\uff0f]?)\s{0,2}([biBI\uff42\uff49\uff22\uff29])\s{0,2}⟧/g;
const MARKER_AT_END = new RegExp(`${STYLE_MARKER.source}$`);
/** ⟦, slash, letter, ⟧ and three times two spaces. */
const LONGEST_MARKER = 10;

/**
 * Removes every style marker, also those that only appear once another is gone ("⟦⟦b⟧b⟧").
 * Works like a stack so that deep nesting stays linear.
 */
export function stripStyleMarkers(text: string): string {
	if (!text.includes('⟦')) return text;
	const kept: string[] = [];
	for (const unit of text.split('')) {
		kept.push(unit);
		if (unit !== '⟧') continue;
		const marker = MARKER_AT_END.exec(kept.slice(-LONGEST_MARKER).join(''));
		if (marker) kept.length -= marker[0].length;
	}
	return kept.join('');
}

/** Splits well-formed text at its markers; null when the markers are not simple, closed, unnested pairs. */
function splitStyles(text: string): StyledSegment[] | null {
	const segments: StyledSegment[] = [];
	const add = (piece: string, style: StyledSegment['style']): void => {
		if (piece === '') return;
		const kind = piece.trim() === '' ? null : style;
		const last = segments.at(-1);
		if (last && last.style === null && kind === null) last.text += piece;
		else segments.push({ text: piece, style: kind });
	};
	let open: 'b' | 'i' | null = null;
	let done = 0;
	for (const marker of text.matchAll(STYLE_MARKER)) {
		const style = (marker[2] ?? '').normalize('NFKC').toLowerCase() === 'b' ? 'b' : 'i';
		const closes = marker[1] !== '';
		if (closes ? open !== style : open !== null) return null;
		add(text.slice(done, marker.index), open);
		open = closes ? null : style;
		done = marker.index + marker[0].length;
	}
	if (open !== null) return null;
	add(text.slice(done), null);
	// Taking markers out may have pushed the halves of another one together; such text is not well formed.
	const plain = segments.map((segment) => segment.text).join('');
	return plain === stripStyleMarkers(text) ? segments : null;
}

const wrap = (text: string, style: StyledSegment['style']): string => (style ? `⟦${style}⟧${text}⟦/${style}⟧` : text);

/** Keeps clean pairs, written in the exact form; otherwise drops all markers. Never drops text. */
export function finalizeStyleMarkers(text: string): string {
	const segments = splitStyles(text);
	return segments ? segments.map((segment) => wrap(segment.text, segment.style)).join('') : stripStyleMarkers(text);
}

/** Total: malformed input yields one plain segment, empty input none. */
export function parseStyledSegments(text: string): StyledSegment[] {
	const segments = splitStyles(text);
	if (segments) return segments;
	const plain = stripStyleMarkers(text);
	return plain === '' ? [] : [{ text: plain, style: null }];
}

export function insertStyleMarkers(text: string, runs: readonly StyleRun[] | undefined): string {
	// Text that is already marked would end up nested, and nested markers are thrown away later.
	if (!runs?.length || stripStyleMarkers(text) !== text) return text;

	const occupied = new Uint8Array(text.length);
	for (const token of text.matchAll(EXACT_TOKEN)) occupied.fill(1, token.index, token.index + token[0].length);

	const wanted = runs.map((run) => ({ text: run.text.trim(), style: run.style })) // A run without a letter or digit (a bold full stop) would mark an arbitrary place.
		.filter((run) => /[\p{L}\p{N}]/u.test(run.text) && !run.text.includes('⟦') && !run.text.includes('⟧')).sort((a, b) => b.text.length - a.text.length);
	const found: { start: number; end: number; style: 'b' | 'i' }[] = [];
	const searchFrom = new Map<string, number>(); // a place refused once stays refused
	for (const run of wanted) {
		let start = text.indexOf(run.text, searchFrom.get(run.text) ?? 0);
		while (start >= 0 && !isFree(text, occupied, start, start + run.text.length)) {
			start = text.indexOf(run.text, start + 1);
		}
		const end = start < 0 ? text.length : start + run.text.length;
		searchFrom.set(run.text, end);
		if (start < 0) continue;
		occupied.fill(1, start, end);
		found.push({ start, end, style: run.style });
	}

	let result = '';
	let done = 0;
	for (const { start, end, style } of found.sort((a, b) => a.start - b.start)) {
		result += text.slice(done, start) + wrap(text.slice(start, end), style);
		done = end;
	}
	return result + text.slice(done);
}

/**
 * Looking at the two ends is enough: earlier runs are at least as long and so cannot lie strictly inside,
 * and a run holding a whole token was refused before.
 */
function isFree(text: string, occupied: Uint8Array, start: number, end: number): boolean {
	if (occupied[start] || occupied[end - 1]) return false;
	const cutsStart = isWordChar(charBefore(text, start)) && isWordChar(charFrom(text, start));
	const cutsEnd = isWordChar(charBefore(text, end)) && isWordChar(charFrom(text, end));
	return !cutsStart && !cutsEnd;
}
