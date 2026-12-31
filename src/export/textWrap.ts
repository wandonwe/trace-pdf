// SPDX-License-Identifier: Apache-2.0
/**
 * Text wrapping & fitting for the in-plugin translated-PDF builder.
 * Pure logic — the font is abstracted to a measure function, so this is fully
 * unit-testable without pdf-lib.
 */
import { WORD_CHAR } from '../text/characters.js';

export interface WrapOptions {
	/** Actual glyph ink above/below the alphabetic baseline, in PDF units. */
	verticalMetrics?: (text: string, size: number) => { ascent: number; descent: number };
	/** Smallest font size before giving up and clipping. */
	minSize?: number;
	/** Line height as a multiple of the font size. */
	leading?: number;
	/** A closing mark that no line may begin with goes beyond the right edge (default). false: it stays inside, and the character before it goes down with it. */
	hang?: boolean;
}

export interface WrapResult {
	/** Baseline distances from the top; shared by fitting and drawing. */
	baselineOffsets: number[];
	lines: string[];
	fontSize: number;
	/** Line advance in the same unit as fontSize. */
	lineHeight: number;
	/** True when even minSize could not fit everything into the box. */
	overflow: boolean;
}

/** Width of `text` at `size`, in PDF units. */
export type Measure = (text: string, size: number) => number;

/**
 * Tokenise for wrapping: words with spaces between them (Latin with its accents,
 * Greek, Korean; with attached digits/punctuation) are atomic and never split; CJK breaks between any two characters; whitespace
 * is its own token so it can be dropped at line starts.
 */
export function tokenize(text: string): string[] {
	return text.match(TOKEN) ?? [];
}

/** A number is one word, its decimals too ("15.5%"). French sets its colon, semicolon, question mark and quotation marks off by a space no line may break at. */
const TOKEN = new RegExp(`(?:«\u00a0)?${WORD_CHAR}+(?:['’]${WORD_CHAR}+|(?<=\\d)[.,·]\\d+)*(?:[''\\-.,;:%)\\]}»""’]|\u00a0[;:!?»%])*|\\s+|.`, 'gsu');

/**
 * CJK 标点禁则 (2.3.4, 第四批 item6 · LO-4) — pure。
 * 行首禁则: 收尾标点(。,、;:?!)】》」』…等)不得顶行首 → 悬挂到上一行行尾
 * (可微越界,典型中文排版做法);行尾禁则: 起始标点((【《「『)不得吊行尾 →
 * 下移到下一行行首。每行至多迁移 2 个字符,防病态循环;迁空的行被删除,行数只
 * 减不增 —— 已通过高度检查的排版应用禁则后仍然适配。
 */
/** Japanese: no line begins with a small kana or the mark that lengthens a vowel. */
const KINSOKU_NO_START = new Set('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶー々ゝゞヽヾ。，、；：？！）〉》」』】〕…‰′″℃·—－,.;:!?)]}%~');
const KINSOKU_NO_END = new Set('（〈《「『【〔([{');

export function applyKinsoku(lines: string[]): string[] {
	const out = [...lines];
	for (let i = 1; i < out.length; i++) {
		// 行首禁则: 把顶行首的收尾标点悬挂到上一行(至多 2 个)。
		let moved = 0;
		while (moved < 2 && out[i]!.length > 0 && KINSOKU_NO_START.has(out[i]![0]!)) {
			out[i - 1] = out[i - 1]! + out[i]![0]!;
			out[i] = out[i]!.slice(1);
			moved++;
		}
		// 行尾禁则: 上一行行尾的起始标点下移到本行行首(至多 2 个)。
		moved = 0;
		while (moved < 2 && out[i - 1]!.length > 1 && KINSOKU_NO_END.has(out[i - 1]![out[i - 1]!.length - 1]!)) {
			out[i] = out[i - 1]![out[i - 1]!.length - 1]! + out[i]!;
			out[i - 1] = out[i - 1]!.slice(0, -1);
			moved++;
		}
	}
	return out.filter(l => l.length > 0);
}

/** Greedy wrap at a fixed size. Returns null if any single token exceeds the width. */
export function wrapAt(text: string, size: number, maxWidth: number, measure: Measure, hang = true): string[] | null {
	const lines: string[] = [];
	let line = '';
	for (const token of tokenize(text)) {
		if (/^\s+$/.test(token)) {
			if (line) {
				line += ' ';
			}
			continue;
		}
		const candidate = line + token;
		if (measure(candidate, size) <= maxWidth) {
			line = candidate;
			continue;
		}
		if (!line) {
			// A single token wider than the box (a long URL, a formula token):
			// hard-split it rather than failing the whole block.
			let piece = '';
			for (const ch of token) {
				if (measure(piece + ch, size) > maxWidth && piece) {
					lines.push(piece);
					piece = ch;
				}
				else {
					piece += ch;
				}
			}
			line = piece;
			continue;
		}
		const kept = hang ? line : lineBefore(line, token);
		const carried = line.slice(kept.length).trimStart() + token;
		if (measure(carried, size) > maxWidth) {
			lines.push(line.trimEnd());
			line = token;
			continue;
		}
		lines.push(kept.trimEnd());
		line = carried;
	}
	if (line.trim()) {
		lines.push(line.trimEnd());
	}
	// CJK 标点禁则 (LO-4): 「。,)」不顶行首、「(《「」不吊行尾。
	return hang ? applyKinsoku(lines) : lines;
}

/**
 * What stays on a line that `next` has no room on, when no mark may stand outside: words and characters go down with `next`
 * until neither a closing mark begins the next line nor an opening one ends this. The whole line when that takes too many.
 */
function lineBefore(line: string, next: string): string {
	const tokens = tokenize(line);
	for (let i = tokens.length; i > Math.max(0, tokens.length - 5); i--) {
		const first = i === tokens.length ? next : tokens[i]!, last = tokens[i - 1]!;
		if (!KINSOKU_NO_START.has(first[0]!) && !KINSOKU_NO_END.has(last.at(-1)!)) return tokens.slice(0, i).join('');
	}
	return line;
}

/**
 * Fit `text` into a box: start at the source's own size and step down until
 * the wrapped lines fit the height. 与原文字号一致 by construction — shrink
 * only happens when the translation is genuinely longer than the original.
 */
export function layoutBlock(text: string, boxWidth: number, boxHeight: number, startSize: number, measure: Measure, options?: WrapOptions): WrapResult {
	const minSize = options?.minSize ?? 5;
	const leading = options?.leading ?? 1.32;
	const trimmed = text.replace(/«\s/g, '«\u00a0').replace(/\s(?=[;:!?»%](?:\s|$))/g, '\u00a0').replace(/[^\S\u00a0]+|(?<!«)\u00a0+(?![;:!?»%])/g, ' ').trim();
	if (!trimmed || boxWidth <= 1 || boxHeight <= 1) {
		return { baselineOffsets: [], lines: [], fontSize: startSize, lineHeight: startSize * leading, overflow: false };
	}
	let size = Math.max(minSize, startSize);
	for (;;) {
		const lines = wrapAt(trimmed, size, boxWidth, measure, options?.hang ?? true) ?? [];
		const ink = lines.map(line => options?.verticalMetrics?.(line, size) ?? { ascent: size * 0.86, descent: size * 0.25 });
		const padding = size * 0.02;
		const baselineOffsets: number[] = [];
		for (let i = 0; i < lines.length; i++) {
			baselineOffsets.push(
				i === 0 ? ink[i]!.ascent + padding : baselineOffsets[i - 1]! + Math.max(size * leading, ink[i - 1]!.descent + ink[i]!.ascent + padding * 2)
			);
		}
		const needed = lines.length ? baselineOffsets.at(-1)! + ink.at(-1)!.descent + padding : 0;
		if (needed <= boxHeight) {
			return { lines, baselineOffsets, fontSize: size, lineHeight: size * leading, overflow: false };
		}
		if (size <= minSize) {
			// Callers must retain the original block when overflow is true.
			const keep = baselineOffsets.filter((baseline, i) => baseline + ink[i]!.descent + padding <= boxHeight).length;
			const kept = lines.slice(0, keep);
			if (kept.length && kept.length < lines.length) {
				kept[kept.length - 1] = `${kept[kept.length - 1]}…`;
			}
			return { lines: kept, baselineOffsets: baselineOffsets.slice(0, keep), fontSize: size, lineHeight: size * leading, overflow: true };
		}
		size = Math.max(minSize, size * 0.92);
	}
}
