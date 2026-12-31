// SPDX-License-Identifier: Apache-2.0
/**
 * What the engine knows about a language it translates into: its name for the model, the script that shows a text is
 * in it, how much of it fits on a line, and the words an explanation's sections go by. A code that is not here still
 * works: it is named to the model as it is, and only checked for being the source again.
 */

export interface SectionLabels {
	translation: string;
	terms: string;
	syntax: string;
	abbreviations: string;
}

interface TargetLanguage {
	/** For the model: the English name and the language's own. */
	name: string;
	/** Its own name, as "explain it in …" uses it. */
	own: string;
	/** Characters only a text in this language's script has (global). None: it is written in Latin letters. */
	script?: RegExp;
	/** Characters that fit in the width of one em, on the average of running text. */
	perEm: number;
	/** Longer than its source, letter for letter: the page sets it smaller and closer (see `latinSetting`). */
	runsLong?: boolean;
	labels: SectionLabels;
}

const HAN = '㐀-鿿豈-﫿', LATIN_PER_EM = 1.85;
const ZH: SectionLabels = { translation: '整体翻译', terms: '关键术语', syntax: '句法结构', abbreviations: '缩写与符号' };

const LANGUAGES: Record<string, TargetLanguage> = {
	'zh': { name: 'Chinese', own: '简体中文', script: new RegExp(`[${HAN}]`, 'g'), perEm: 1, labels: ZH },
	'zh-CN': { name: 'Simplified Chinese (简体中文)', own: '简体中文', script: new RegExp(`[${HAN}]`, 'g'), perEm: 1, labels: ZH },
	'zh-TW': {
		name: 'Traditional Chinese (繁體中文)',
		own: '繁體中文',
		script: new RegExp(`[${HAN}]`, 'g'),
		perEm: 1,
		labels: { translation: '整體翻譯', terms: '關鍵術語', syntax: '句法結構', abbreviations: '縮寫與符號' }
	},
	'en': {
		name: 'English',
		own: 'English',
		perEm: LATIN_PER_EM,
		labels: { translation: 'Full translation', terms: 'Key terms', syntax: 'Sentence structure', abbreviations: 'Abbreviations and symbols' }
	},
	'ja': {
		name: 'Japanese (日本語)',
		own: '日本語',
		script: new RegExp(`[${HAN}\\u3041-\\u30ff々]`, 'g'),
		perEm: 1,
		labels: { translation: '全文訳', terms: '重要な用語', syntax: '文の構造', abbreviations: '略語と記号' }
	},
	'ko': {
		name: 'Korean (한국어)',
		own: '한국어',
		script: new RegExp(`[${HAN}\\uac00-\\ud7a3]`, 'g'),
		// A syllable is a little narrower than an em, and its words are set apart by narrow spaces.
		perEm: 1.2,
		labels: { translation: '전체 번역', terms: '핵심 용어', syntax: '문장 구조', abbreviations: '약어와 기호' }
	},
	'de': {
		name: 'German (Deutsch)',
		own: 'Deutsch',
		perEm: LATIN_PER_EM,
		runsLong: true,
		labels: { translation: 'Übersetzung', terms: 'Schlüsselbegriffe', syntax: 'Satzbau', abbreviations: 'Abkürzungen und Symbole' }
	},
	'fr': {
		name: 'French (français)',
		own: 'français',
		perEm: LATIN_PER_EM,
		runsLong: true,
		labels: { translation: 'Traduction', terms: 'Termes clés', syntax: 'Structure de la phrase', abbreviations: 'Abréviations et symboles' }
	}
};

/** "zh-Hant", "de-AT", "ja_JP" are the languages above too. */
export function targetLanguage(code: string): TargetLanguage | undefined {
	const known = LANGUAGES[code];
	if (known) return known;
	const tag = code.toLowerCase().replace('_', '-');
	if (/^zh-/.test(tag)) return LANGUAGES[/hant|-tw|-hk|-mo/.test(tag) ? 'zh-TW' : 'zh-CN'];
	return LANGUAGES[tag.split('-')[0]!];
}

/**
 * German and French take a fifth more letters than their English source, and the system's sans is wider than the serif
 * a paper is printed in, while its small letters are taller: at 86 % it looks as large. The whole page is set so, not
 * the paragraph that happens to be long. Lines may close up to 1.2, as Latin letters are read at.
 */
export const latinSetting = { scale: 0.86, smallestPt: 7, lineHeight: 1.2 };

/** French sets its colon, semicolon, question mark and quotation marks off by a space; no line may break there. */
export function keepTogether(text: string, code = ''): string {
	return baseLanguage(code) === 'fr' ? text.replace(/ (?=[:;!?»%](?:\s|$))/g, '\u00a0').replace(/« /g, '«\u00a0') : text;
}

/** The language without its region: 'zh', 'ja', 'de' … */
export function baseLanguage(code: string): string {
	return code.toLowerCase().split(/[-_]/)[0]!;
}

export const allSectionLabels = (): string[] => [...new Set(Object.values(LANGUAGES).flatMap(l => Object.values(l.labels)))];
