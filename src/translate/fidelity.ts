// SPDX-License-Identifier: Apache-2.0
/**
 * Is this answer a translation of that source?
 *
 * Copying shows in the ORDER of words: a translation shares names and numbers with its source, never a dozen
 * consecutive words of a sentence. Completeness is judged by information, counted in words.
 */
import { CJK, WORD_CHAR } from '../text/characters.js';

// ---- words ----

interface Word {
	raw: string;
	key: string;
	start: number;
	end: number;
}

/** A word may hold apostrophes and soft hyphens. Every CJK character is a word of its own. */
const WORD = new RegExp(`[${CJK}]|${WORD_CHAR}+(?:['’\\u00ad]${WORD_CHAR}+)*`, 'gu');
const CJK_CHARS = new RegExp(`[${CJK}]`, 'gu');
const CJK_ONLY = new RegExp(`^[${CJK}]`, 'u');
const LATIN_LETTER = /\p{Script=Latin}/u;
const NUMBER = /^\p{N}+$/u;
/** Korean writes words, but its letters tell a translation from the Latin text left in it as Han characters do. */
const HANGUL = '\\p{Script=Hangul}';
const OWN_SCRIPT = new RegExp(`[${CJK}${HANGUL}]`, 'gu');
/** 。 ends a Chinese sentence even where the next one was left in English. */
const PASSAGE_BREAK = new RegExp(`[${CJK}${HANGUL}。]`, 'gu');
const PLACEHOLDER = /⟦\/?[A-Za-z]{1,2}[0-9]*⟧/g;

function splitWords(text: string): Word[] {
	return Array.from(text.matchAll(WORD), (match) => ({
		raw: match[0],
		// NFKC also resolves ligatures ("ﬁ") and full-width letters.
		key: match[0].normalize('NFKC').toLowerCase().replace(/['’\u00ad]/g, ''),
		start: match.index,
		end: match.index + match[0].length
	}));
}

/** Words with at least one Latin letter, as written ("T2" and "don't" are words, "120" is not). */
export function latinWords(text: string): string[] {
	return splitWords(text).map((word) => word.raw).filter((raw) => LATIN_LETTER.test(raw));
}

/** Han characters and kana, without punctuation. */
export function cjkCount(text: string): number {
	return text.match(CJK_CHARS)?.length ?? 0;
}

// ---- copied stretches ----

/** Inclusive word ranges in the answer and the source; `matched` leaves bridged words out. */
interface Stretch {
	from: number;
	to: number;
	sourceFrom: number;
	sourceTo: number;
	matched: number;
}

/** Equal words needed on both sides of a differing one: so at most one word in five differs. */
const BRIDGE_SUPPORT = 4;

/**
 * Suffix automaton over the source's words: it recognises every run of consecutive source words and knows where one
 * occurrence ends. Unlike a list of positions per word it stays linear when a word fills the whole text.
 */
class RunIndex {
	readonly #next: Map<number, number>[] = [new Map()];
	readonly #link: number[] = [-1];
	readonly #length: number[] = [0];
	readonly #end: number[] = [-1];

	constructor(words: readonly number[]) {
		let last = 0;
		words.forEach((word, position) => {
			last = this.#append(last, word, position);
		});
	}

	#state(next: Map<number, number>, link: number, length: number, end: number): number {
		this.#next.push(next);
		this.#link.push(link);
		this.#length.push(length);
		return this.#end.push(end) - 1;
	}

	#append(last: number, word: number, position: number): number {
		const added = this.#state(new Map(), 0, this.#length[last]! + 1, position);
		let state = last;
		for (; state >= 0 && !this.#next[state]!.has(word); state = this.#link[state]!) this.#next[state]!.set(word, added);
		if (state < 0) return added;
		const target = this.#next[state]!.get(word)!;
		const length = this.#length[state]! + 1;
		if (this.#length[target] === length) {
			this.#link[added] = target;
			return added;
		}
		// `target` also stands for longer runs that did not just recur: split the shorter ones off.
		const split = this.#state(new Map(this.#next[target]), this.#link[target]!, length, this.#end[target]!);
		for (; state >= 0 && this.#next[state]!.get(word) === target; state = this.#link[state]!) {
			this.#next[state]!.set(word, split);
		}
		this.#link[target] = split;
		this.#link[added] = split;
		return added;
	}

	/** All runs of `words` that occur in the source and cannot be made longer at either end, from left to right. */
	maximalRuns(words: readonly number[]): Stretch[] {
		const runs: Stretch[] = [];
		let state = 0;
		let length = 0;
		for (let i = 0; i <= words.length; i++) {
			const word = words[i] ?? -1;
			const before = { state, length };
			while (state > 0 && !this.#next[state]!.has(word)) {
				state = this.#link[state]!;
				length = this.#length[state]!;
			}
			const following = this.#next[state]!.get(word);
			if (following === undefined) length = 0;
			else {
				state = following;
				length++;
			}
			if (before.length > 0 && length <= before.length) {
				const sourceTo = this.#end[before.state]!;
				const { length: matched } = before;
				runs.push({ from: i - matched, to: i - 1, sourceFrom: sourceTo - matched + 1, sourceTo, matched });
			}
		}
		return runs;
	}
}

/** Ways to step over one differing word: replaced, left out of the answer, added to the answer. */
const BRIDGES = [[1, 1], [0, 1], [1, 0]] as const;

/** Walks on from a matching pair in one direction, over single differing words. Returns the last matching pair. */
function walk(answer: readonly number[], source: readonly number[], a: number, s: number, step: 1 | -1) {
	const same = (i: number, j: number): boolean => answer[i] !== undefined && answer[i] === source[j];
	let matched = 0;
	for (;;) {
		while (same(a + step, s + step)) {
			a += step;
			s += step;
			matched++;
		}
		const bridge = BRIDGES.find(([inAnswer, inSource]) => {
			for (let k = 1; k <= BRIDGE_SUPPORT; k++) {
				if (!same(a + step * (inAnswer + k), s + step * (inSource + k))) return false;
			}
			return true;
		});
		if (!bridge) return { a, s, matched };
		a += step * bridge[0];
		s += step * bridge[1];
	}
}

/** Stretches of at least `minWords` equal words. Neighbours may overlap when they come from different places. */
function findStretches(source: readonly Word[], answer: readonly Word[], minWords: number): Stretch[] {
	const least = minWords >= 1 ? minWords : 1; // also for NaN
	const ids = new Map<string, number>();
	for (const { key } of source) if (!ids.has(key)) ids.set(key, ids.size);
	const sourceIds = source.map((word) => ids.get(word.key)!);
	const answerIds = answer.map((word) => ids.get(word.key) ?? -1);

	const stretches: Stretch[] = [];
	for (const run of new RunIndex(sourceIds).maximalRuns(answerIds)) {
		if (run.to <= (stretches.at(-1)?.to ?? -1)) continue; // reached over a bridge already
		if (run.matched >= BRIDGE_SUPPORT) {
			const back = walk(answerIds, sourceIds, run.from, run.sourceFrom, -1);
			const on = walk(answerIds, sourceIds, run.to, run.sourceTo, 1);
			run.from = back.a;
			run.sourceFrom = back.s;
			run.to = on.a;
			run.sourceTo = on.s;
			run.matched += back.matched + on.matched;
		}
		if (run.matched >= least) stretches.push(run);
	}
	return stretches;
}

/** Stretches of the answer copied from the source, in lower case, words joined by one space (CJK by none). */
export function copiedStretches(source: string, answer: string, minWords: number): string[] {
	const words = splitWords(answer);
	return findStretches(splitWords(source), words, minWords).map(({ from, to }) => {
		let text = '';
		for (const { key } of words.slice(from, to + 1)) {
			const glued = text === '' || (CJK_ONLY.test(key) && CJK_ONLY.test(charEnd(text)));
			text += glued ? key : ` ${key}`;
		}
		return text;
	});
}

function charEnd(text: string): string {
	return Array.from(text.slice(-2)).at(-1) ?? '';
}

/** How many places the ranges cover together. */
function covered(ranges: readonly (readonly [from: number, to: number])[]): number {
	let total = 0;
	let done = -1;
	for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
		if (to <= done) continue;
		total += to - Math.max(from, done + 1) + 1;
		done = to;
	}
	return total;
}

/** Below this a single shared term is most of the text; only equality proves anything. */
const ECHO_MIN_WORDS = 6;
/** One word in ten of the answer may be new, as a corrected typo; a little more of the source may be lost. */
const ECHO_ANSWER_SHARE = 0.9;
const ECHO_SOURCE_SHARE = 0.85;

/** The answer is, as a whole, the source again. */
export function isEchoOf(source: string, answer: string): boolean {
	const sourceWords = splitWords(source);
	const answerWords = splitWords(answer);
	if (sourceWords.length === 0 || answerWords.length === 0) return false;
	if (Math.min(sourceWords.length, answerWords.length) < ECHO_MIN_WORDS) {
		return sourceWords.length === answerWords.length && sourceWords.every((word, i) => word.key === answerWords[i]?.key);
	}
	const stretches = findStretches(sourceWords, answerWords, BRIDGE_SUPPORT);
	return covered(stretches.map((stretch) => [stretch.from, stretch.to])) >= ECHO_ANSWER_SHARE * answerWords.length
		&& covered(stretches.map((stretch) => [stretch.sourceFrom, stretch.sourceTo])) >= ECHO_SOURCE_SHARE * sourceWords.length;
}

// ---- prose or data? ----

/**
 * Function words are short, and in running text every second or third word is one. Names, addresses and devices are
 * capitalised, data are numbers with units. One in six leaves room for sentences dense with terms.
 */
const SHORT_WORD_SHARE = 1 / 6;
/** Even in German, with its capitalised nouns, more than half of the words are in lower case. */
const LOWER_CASE_SHARE = 0.5;

/** Title case hides function words' small letters; those of up to three letters still show, about one word in eight. */
const TITLE_CASE_SHARE = 0.9;
const TITLE_SHORT_SHARE = 1 / 8;

function readsAsProse(words: readonly Word[]): boolean {
	let lower = 0;
	let short = 0;
	let capitalised = 0;
	let shortCapitalised = 0;
	words.forEach(({ raw }, i) => {
		if (NUMBER.test(words[i - 1]?.raw ?? '')) return; // most likely a unit: "0.6 mm"
		if (/^\p{Lu}[\p{Ll}\p{M}'’\u00ad]+$/u.test(raw)) {
			capitalised++;
			if (raw.length <= 3) shortCapitalised++;
		}
		if (!/^[\p{Ll}\p{M}'’\u00ad]+$/u.test(raw)) return;
		lower++;
		if (raw.length <= 4) short++;
	});
	if (lower > LOWER_CASE_SHARE * words.length && short >= SHORT_WORD_SHARE * words.length) return true;
	// A sentence In Title Case: nearly all words capitalised, "The", "On" and "Of" among them. Names have no such words.
	return capitalised + lower >= TITLE_CASE_SHARE * words.length && shortCapitalised + short >= TITLE_SHORT_SHARE * words.length
		&& shortCapitalised + short >= 2;
}

/** "2019;45(3):123", "2019, 45, 123", or "45(3):123–130 (2019)". */
const YEAR_THEN_PAGES = /(?:19|20)[0-9]{2}[a-z]?\)?[;,.:]?\s{0,2}[0-9]{1,4}\s?(?:\([0-9–-]{1,9}\))?\s?[:,]\s?[A-Za-z]?[0-9]/g;
const PAGES_THEN_YEAR = /[0-9]\s?(?:\([0-9–-]{1,9}\))?\s?[:,]\s?[A-Za-z]?[0-9]{1,6}\s?[-–]\s?[0-9]{1,6}[,.;]?\s?\(?(?:19|20)[0-9]{2}/g;
const PAGES_WORD = /\bpp?\.\s?[0-9]/g;
/** Long titles and many authors included, one entry of a bibliography rarely has more words. */
const WORDS_PER_REFERENCE = 60;

function isReference(text: string, wordCount: number): boolean {
	const count = (pattern: RegExp): number => text.match(pattern)?.length ?? 0;
	const pagesWord = /\b(?:19|20)[0-9]{2}\b/.test(text) ? count(PAGES_WORD) : 0;
	return Math.max(count(YEAR_THEN_PAGES), count(PAGES_THEN_YEAR), pagesWord) * WORDS_PER_REFERENCE >= wordCount;
}

const QUOTED = /["“„«《「『][^"”“»》」』]{1,300}["”“»》」』]/g;

/** The parts of a Latin passage that are sentences: all of it, or else single sentences standing among data. */
function proseParts(passage: string, minWords: number): string[] {
	const isSentence = (text: string): boolean => {
		const words = splitWords(text);
		return words.filter((word) => LATIN_LETTER.test(word.raw)).length >= minWords && readsAsProse(words) && !isNameList(text);
	};
	const text = passage.replace(QUOTED, ' ');
	// Punctuation of the Chinese sentence before it is not part of the passage.
	const tidy = (part: string): string => part.trim().replace(/^[^\p{L}\p{N}([]+/u, '');
	if (isReference(text, splitWords(text).length)) return [];
	if (isSentence(text)) return [tidy(passage)];
	return text.split(/(?<=[.!?;])\s/).filter(isSentence).map(tidy);
}

/** Fewer characters may be a stray sign in a text that was never meant to be Chinese. */
const SOME_CHINESE = 2;
/** Fixed terms, titles of guidelines and names of institutions stay below a dozen words. */
const CLAUSE_WORDS = 12;

const ownScript = (text: string): number => text.match(OWN_SCRIPT)?.length ?? 0;

/** Answer into Chinese, Japanese or Korean that still carries a clause copied from the source. */
export function hasCopiedClause(source: string, answer: string): boolean {
	if (ownScript(answer) < SOME_CHINESE) return false;
	const words = splitWords(answer);
	return findStretches(splitWords(source), words, CLAUSE_WORDS).some(({ from, to }) => {
		// Two characters more on either side, to see the quotation marks around a title.
		const passage = answer.slice(Math.max(0, words[from]!.start - 2), words[to]!.end + 2);
		return proseParts(passage, CLAUSE_WORDS).length > 0;
	});
}

/** Untranslated Latin prose (not data, names, references) left in an otherwise Chinese answer. */
export function foreignProse(answer: string, minWords = 10): string[] {
	if (ownScript(answer) < SOME_CHINESE) return [];
	const least = minWords >= 1 ? minWords : 1;
	return answer.replace(PLACEHOLDER, ' ').split(PASSAGE_BREAK).flatMap((passage) => proseParts(passage, least));
}

// ---- length ----

/** A European word is worth 1.5–2 CJK characters. Each comparison uses the end that speaks against an alarm. */
const CJK_PER_WORD_LOW = 1.5;
const CJK_PER_WORD_HIGH = 2;
const CUT_OFF_MIN_WORDS = 30; // = 60 CJK characters
const CUT_OFF_SHARE = 1 / 3;
const OVERFULL_MIN_WORDS = 8;
const OVERFULL_FACTOR = 2;
const OVERFULL_MIN_CHARS = 80;
/** Letters per word of academic English. Compounds (German) count for as many words as their length suggests. */
const LETTERS_PER_WORD = 6;
/** Prose, even a results section, stays well below; tables lie above. Decimals count twice, in both. */
const NUMBER_SHARE = 0.4;

interface Size {
	words: number;
	numbers: number;
	letters: number;
	cjk: number;
}

function measure(text: string): Size {
	const size: Size = { words: 0, numbers: 0, letters: 0, cjk: 0 };
	for (const { raw } of splitWords(text.replace(PLACEHOLDER, ' '))) {
		if (CJK_ONLY.test(raw)) size.cjk++;
		else {
			size.words++;
			size.letters += raw.length;
			if (NUMBER.test(raw)) size.numbers++;
		}
	}
	return size;
}

/** Much too short to be the whole translation. */
export function looksCutOff(source: string, answer: string): boolean {
	const from = measure(source);
	const least = from.words + from.cjk / CJK_PER_WORD_HIGH;
	if (least < CUT_OFF_MIN_WORDS || from.numbers > NUMBER_SHARE * least) return false;
	const to = measure(answer);
	return to.words + to.cjk / CJK_PER_WORD_LOW < CUT_OFF_SHARE * least;
}

/** Much too long: it swallowed text that was given as context only. */
export function looksOverfull(source: string, answer: string): boolean {
	if (answer.trim().length < OVERFULL_MIN_CHARS) return false;
	const from = measure(source);
	if (from.words + from.cjk / CJK_PER_WORD_HIGH < OVERFULL_MIN_WORDS) return false;
	const most = Math.max(from.words, from.letters / LETTERS_PER_WORD) + from.cjk / CJK_PER_WORD_LOW;
	const to = measure(answer);
	return to.words + to.cjk / CJK_PER_WORD_HIGH > OVERFULL_FACTOR * most;
}

// ---- persons ----

const NAME_LIST_MAX_CHARS = 300;
const ADDRESS = /@|:\/\/|\bwww\./i;
const PARTICLE = /^(?:van|von|vom|zu|zur|zum|de|der|den|del|della|di|da|do|dos|das|du|la|le|el|al|bin|ibn|ter|ten|af|av|d['’]\p{Lu}[\p{L}\p{M}-]*)$/u;
const NAME_WORD = /^\p{Lu}[\p{L}\p{M}'’-]*\.?$/u;
const INITIALS = /^(?:\p{Lu}\.?-?){1,3}$/u;
/** A closed set; by shape alone "MD" could not be told from the "CT" of "Low Dose CT". */
const DEGREE = /^(?:MD|DO|RN|PhD|DPhil|PharmD|MBBS|MBChB|MBA|MPH|DDS|DVM|FRC[A-Z]|FAC[A-Z]|[BMD]Sc|ScD|[BM][AS])$/;
const FOOTNOTE_MARKS = /[\p{N}*†‡§¶#‖|^]+/gu;
/** Endings of English, French and partly German abstract nouns that family names hardly ever have. */
const ABSTRACT_NOUN = /(?:[ts]ions?|ity|ness|ology|ography|metry|scopy|ics|ism|[aeiy]sis|\p{L}{4}ments?)$/iu;

/** The words of a name, without degrees and footnote letters; null when `part` is not name-like. */
function readName(part: string): string[] | null {
	const words = part.split(/\s+/);
	while (words.length > 2 && (DEGREE.test(words.at(-1)!.replaceAll('.', '')) || /^\p{Ll}$/u.test(words.at(-1)!))) words.pop();
	if (words.length === 2 && /^\p{Ll}$/u.test(words[1]!)) words.pop();
	if (words.length < 2 || words.length > 5) return null;
	if (!words.every((word) => PARTICLE.test(word) || INITIALS.test(word) || NAME_WORD.test(word))) return null;
	return words.some((word) => /^\p{Lu}.*\p{L}{2}/u.test(word) || /^d['’]/.test(word)) ? words : null;
}

/** A list of persons: may stay in Latin letters. */
export function isNameList(text: string): boolean {
	const list = text.trim();
	if (list.length > NAME_LIST_MAX_CHARS || ADDRESS.test(list) || cjkCount(list) > 0) return false;

	const parts: string[] = [];
	const pieces = list.replace(/\bet al\b\.?/g, ' ').replace(FOOTNOTE_MARKS, ' ').split(/[,;\uff0c\uff1b、&]|\s(?:and|und|et)\s/);
	for (const piece of pieces) {
		const part = piece.trim().replace(/^(?:and|und|et)\s/, '');
		const previous = parts.at(-1);
		if (!/\p{L}/u.test(part) || /^\p{Ll}$/u.test(part)) continue; // what footnote marks leave behind
		// "Smith, J. A., Müller, K.": initials belong to the family name before them.
		if (/^(?:\p{Lu}\.[\s-]?){1,3}$|^\p{Lu}$/u.test(part) && previous && !/\s/.test(previous)) {
			parts[parts.length - 1] = `${previous} ${part}`;
		} else if (!previous || !DEGREE.test(part.replaceAll('.', ''))) parts.push(part);
	}

	// "…, Parissis J, et al. The diagnostic yield of … in patients": names followed by a title are more than names.
	if (parts.some((part) => (part.match(/(?<![\p{L}\p{N}])\p{Ll}{4,}/gu)?.length ?? 0) >= 3)) return false;
	const names = parts.map(readName).filter((name) => name !== null);
	if (names.length < 3 || names.length < 0.8 * parts.length) return false;
	return !looksLikeTerms(names);
}

/**
 * "Image Quality, Radiation Dose, Contrast Media" has the shape of names. What tells terms apart: one word comes back
 * in half of the parts ("Chest CT, Cardiac CT"), or, unless most parts show initials, a third ends like abstract nouns.
 */
function looksLikeTerms(names: readonly string[][]): boolean {
	const uses = new Map<string, number>();
	for (const name of names) {
		// "Dr." and "Prof." may come back.
		for (const word of new Set(name)) if (/\p{L}{2}$/u.test(word)) uses.set(word, (uses.get(word) ?? 0) + 1);
	}
	for (const [word, count] of uses) if (count >= 2 && count * 2 >= names.length && !PARTICLE.test(word)) return true;
	const share = (test: (word: string) => boolean): number => names.filter((name) => name.some(test)).length / names.length;
	return share((word) => INITIALS.test(word)) <= 0.5 && share((word) => ABSTRACT_NOUN.test(word)) >= 1 / 3;
}

// ---- no answer at all ----

/** A request for input is a sentence or two. */
const REQUEST_MAX_CHARS = 240;

const EN_TEXT = '(?:text|passage|paragraph|sentence|excerpt|content|article|source|original)s?';
const EN_ASKS = new RegExp(
	`\\b(?:please|kindly|(?:could|can|would) you)\\b[^.!?\\n]{0,40}\\b(?:provide|send|paste|share|supply|enter|upload|input|give)\\b[^.!?\\n]{0,40}\\b${EN_TEXT}\\b[^.!?\\n]{0,80}`,
	'i'
);
/** The request speaks about the translating or to the user … */
const EN_ABOUT_US = /\btranslat|\byou(?:['’]d| would)? (?:want|like|wish|need)|\b(?:me|I)\b/i;
/** … or ends with the text asked for. Otherwise ("the text of the consent form") it is content. */
const EN_ENDS_THERE = new RegExp(`\\b${EN_TEXT}(?: (?:here|below|again|first))?\\s*$`, 'i');
const EN_MISSES = new RegExp(
	`\\b(?:no|not|any|without|missing|empty)\\b[^.!?\\n]{0,40}\\b${EN_TEXT}\\b|\\b${EN_TEXT}\\b[^.!?\\n]{0,30}\\b(?:missing|empty|not)\\b`,
	'i'
);
const EN_TO_USER =
	/\bsorry\b|\bI (?:do not|don['’]t|can(?:no|['’])t|did not|didn['’]t|see)\b|\byour (?:message|request)\b|\byou (?:have|haven|did)|\bto translate\b/i;

const ZH_FILLER = '(?:一下|[给給]我|[给給]|[您你我]|需要|想要|希望|要|待|的|翻[译譯]|英文|中文|完整|[这這][段篇]|[进進]行|具[体體]|[论論]文){0,8}';
const ZH_TEXT = '(?:原文|源文本|文本|[内內]容|段落|文字|句子|正文|文章|文段)';
const ZH_GIVE = '(?:提供|[发發]送|[发發][给給來来]|[发發]|[传傳]送|[粘黏][贴貼]|[贴貼]上|[贴貼]|[输輸]入|[给給]出|上[传傳]|[补補]充)';
const ZH_ASKS = new RegExp(
	`[请請][您你]?(?:先|再次|重新|直接|[继繼][续續])?(?:${ZH_GIVE}${ZH_FILLER}${ZH_TEXT}(?=[^\\p{L}]|[以我并並]|$)|[把将將]${ZH_FILLER}${ZH_TEXT}.{0,4}${ZH_GIVE})`,
	'u'
);
const ZH_MISSES = new RegExp(`(?:[没沒]有|未能?|[无無]法)(?:看到|收到|提供|找到|[检檢][测測]到|[发發][现現]|[获獲]取)${ZH_FILLER}.{0,6}${ZH_TEXT}`, 'u');
const ZH_TO_USER = /[您你我]|抱歉|[对對]不起|翻[译譯]/;

/** Instead of translating, the model asked for the text, or returned an empty envelope. */
export function isNonAnswer(answer: string): boolean {
	const text = answer.trim();
	if (isEmptyShell(text)) return true;
	if (text.length > REQUEST_MAX_CHARS) return false;
	const asks = EN_ASKS.exec(text)?.[0];
	if (asks && (EN_ABOUT_US.test(asks) || EN_ENDS_THERE.test(asks))) return true;
	return (EN_MISSES.test(text) && EN_TO_USER.test(text)) || ZH_ASKS.test(text) || (ZH_MISSES.test(text) && ZH_TO_USER.test(text));
}

/** Fields that describe a text and are none. */
const LABEL_KEY = /^(?:id|index|idx|key|n|no|lang|language|source_?lang(?:uage)?|target_?lang(?:uage)?|type|status|role)$/i;

function isEmptyShell(text: string): boolean {
	const body = text.replace(/^```[\w-]*/, '').replace(/```$/, '').trim();
	if (body === '') return true;
	// Only signs of an envelope. "*", "–" and "…" are left out: they are the whole text of some table cells.
	if (/^[\s{}[\]"':,`#]*$/.test(body)) return /[{["`#]/.test(body);
	if (!/^[{[]/.test(body)) return false;
	try {
		return !holdsText(JSON.parse(body), body.startsWith('['));
	} catch {
		// Broken off: with the field names gone, is anything left?
		return /^\{\s*"/.test(body) && !/[\p{L}\p{N}]/u.test(body.replace(/"[^"\n]{0,40}"\s?:/g, ''));
	}
}

/** `bareNumbers`: "[12]" is a citation and an answer, {"id": 12} is not. Uses its own stack: JSON can be deep. */
function holdsText(value: unknown, bareNumbers: boolean): boolean {
	const open: unknown[] = [value];
	while (open.length > 0) {
		const item = open.pop();
		if (typeof item === 'string' && item.trim() !== '') return true;
		if (typeof item === 'number' && bareNumbers) return true;
		if (Array.isArray(item)) { for (const child of item) open.push(child); }
		else if (item !== null && typeof item === 'object') {
			for (const [key, child] of Object.entries(item)) {
				if (!LABEL_KEY.test(key) && !(typeof child === 'number')) open.push(child);
			}
		}
	}
	return false;
}
