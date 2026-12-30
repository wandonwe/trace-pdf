// SPDX-License-Identifier: Apache-2.0
/**
 * Lines that are running text: a paragraph set in a column.
 *
 * A table is found by its numbers and grows over what stands level with its
 * rows. On a page with two columns of text under a table everything stands
 * level with something, and the growth ran on to the foot of the page: every
 * line of the text became a cell, and was translated by itself. What a cell
 * never has is what makes a text a text: line after line filled to the same
 * edge, each going on with the sentence of the one above.
 */
import { looksTabularSeed } from './tableGuard.js';

type Rect = [number, number, number, number];
export interface TextLine {
	rect: Rect;
	fontSize: number;
	text: string;
}

const lowerWords = (t: string): number => (t.match(/(?:^|[\s(])\p{Ll}{2,}/gu) ?? []).length;

/** The paragraphs of five lines or more, each as the positions of its lines from the top. */
export function runningText(lines: readonly TextLine[]): number[][] {
	const out: number[][] = [];
	const down = lines.map((_, i) => i).filter(i => lines[i]!.fontSize > 0).sort((i, j) => lines[j]!.rect[3] - lines[i]!.rect[3]);
	const taken = new Set<number>();
	for (const start of down) {
		if (taken.has(start)) continue;
		const stack = [start];
		taken.add(start);
		for (let at = 0; at < stack.length; at++) {
			const a = lines[stack[at]!]!, em = a.fontSize;
			const next = down.find(j => {
				const b = lines[j]!, gap = a.rect[1] - b.rect[3];
				return !taken.has(j) && gap > -em * 0.4 && gap < em * 0.9 && b.rect[3] < a.rect[3] - em * 0.5
					&& Math.abs(b.fontSize - em) <= em * 0.08 && Math.abs(b.rect[0] - a.rect[0]) <= em * 2;
			});
			if (next === undefined) break;
			stack.push(next);
			taken.add(next);
		}
		if (stack.length < 5) continue;
		const own = stack.map(i => lines[i]!), em = own[0]!.fontSize;
		const left = Math.min(...own.map(l => l.rect[0])), right = Math.max(...own.map(l => l.rect[2]));
		if (right - left < em * 14) continue;
		const inner = own.slice(0, -1);
		const full = inner.filter(l => l.rect[2] >= right - em * 2.5).length;
		const goesOn = inner.filter((l, i) => !/[.:;!?]["”’)\]]?$/.test(l.text.trim()) && /^[\p{Ll}(\d]/u.test(own[i + 1]!.text.trim())).length;
		const words = own.reduce((n, l) => n + lowerWords(l.text), 0);
		if (full >= inner.length * 0.6 && goesOn >= inner.length * 0.4 && words >= own.length * 3) out.push(stack);
	}
	return out;
}

/** The paragraphs that no other line starts level with, but for lines of such paragraphs: no cell looks like that. */
export function standsAlone(lines: readonly TextLine[], text: readonly number[][]): number[][] {
	const inText = new Set(text.flat());
	const others = lines.filter((_, i) => !inText.has(i));
	return text.filter(stack => {
		const first = lines[stack[0]!]!;
		return !others.some(l => Math.abs(l.rect[3] - first.rect[3]) <= first.fontSize * 0.35);
	});
}

/**
 * The lines of a table region that are the table's, once running text that the region grew over is given back.
 *
 * A paragraph may fill a cell; then its first line stands level with the first line of another cell of the row. One
 * that starts level with nothing is text. Where such a text stands under rows of the table, the table has ended, and
 * what is level with the text or below it goes too, unless there are numbers enough for another table.
 */
export function tableWithoutText(lines: readonly TextLine[], members: readonly number[], text: readonly number[][]): number[] {
	let kept = [...members];
	const seed = (i: number): boolean => looksTabularSeed(lines[i]!.text) && !/^\W*\d{1,3}\W*$/.test(lines[i]!.text);
	for (const stack of [...text].sort((a, b) => lines[b[0]!]!.rect[3] - lines[a[0]!]!.rect[3])) {
		if (!stack.some(i => kept.includes(i))) continue;
		const first = lines[stack[0]!]!.rect, em = lines[stack[0]!]!.fontSize, own = new Set(stack);
		const others = kept.filter(i => !own.has(i));
		if (others.some(i => Math.abs(lines[i]!.rect[3] - first[3]) <= em * 0.35)) continue;
		const above = others.filter(i =>
			lines[i]!.rect[1] >= first[3] - em * 0.4 && Math.min(lines[i]!.rect[2], first[2]) > Math.max(lines[i]!.rect[0], first[0])
		);
		kept = others;
		if (above.length < 3) continue;
		const below = others.filter(i => lines[i]!.rect[3] <= first[3] + em * 0.4);
		if (below.filter(seed).length < 6) kept = others.filter(i => !below.includes(i));
	}
	return kept.length < 4 ? [] : kept;
}
