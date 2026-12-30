// SPDX-License-Identifier: Apache-2.0
/**
 * The column a finished block stands in, corrected from the blocks themselves.
 *
 * Column numbers are given line by line from a vote of the whole page, which a
 * table or a wide figure upsets: the left column of the text under it was put
 * down as "full width", the right one as the third of three. Then the text had
 * no column of its own, and a sentence going from one column to the next was
 * translated in two halves. Once the blocks stand, it is plain to see: a block
 * with text beside it, that reaches over no two others, is in a column.
 */
import type { SourceBlock } from '../types/models.js';
import { hairOf, overX, overY, pageSettings } from './pageFlow.js';
import { REFERENCES_HEADINGS } from './referenceDetect.js';

type Rect = [number, number, number, number];
function bounds(b: SourceBlock): Rect | undefined {
	const rs = (b.lineRectsPdf ?? []).filter(r => r.every(Number.isFinite) && r[2] > r[0] && r[3] > r[1]);
	if (!rs.length) return undefined;
	return [Math.min(...rs.map(r => r[0])), Math.min(...rs.map(r => r[1])), Math.max(...rs.map(r => r[2])), Math.max(...rs.map(r => r[3]))];
}

interface Text {
	block: SourceBlock;
	rect: Rect;
}
const isText = (b: SourceBlock): boolean =>
	!b.tableId && b.tableRow === undefined && b.preserveReason !== 'running-head' && (!b.sourceRegion || b.sourceRegion.kind === 'body-column');

/** A function from a rectangle to its column among these blocks; undefined when they do not stand in columns. */
function columnsOf(all: readonly Text[], hair: number): { spans(r: Rect): boolean; of(r: Rect): number; wrong: boolean } | undefined {
	const text = all.filter(({ block: b }) => isText(b) && (b.type === 'paragraph' || b.type === 'list') && b.sourceText.length >= 60);
	const spans = (r: Rect): boolean => {
		const under = text.filter(t => t.rect !== r && overX(t.rect, r, hair));
		return under.some(t => under.some(u => u !== t && t.rect[2] <= u.rect[0] + hair && overY(t.rect, u.rect, hair)));
	};
	const columns: Array<{ area: Rect; units: Rect[] }> = [];
	const narrow = text.filter(t => !spans(t.rect));
	for (const { rect } of narrow) {
		const mine = columns.filter(c => overX(c.area, rect, hair));
		const units = [rect, ...mine.flatMap(c => c.units)];
		// Two that stand side by side are not one column.
		if (units.some(a => units.some(b => a[2] <= b[0] + hair && overY(a, b, hair)))) return undefined;
		const area: Rect = [
			Math.min(...units.map(u => u[0])),
			Math.min(...units.map(u => u[1])),
			Math.max(...units.map(u => u[2])),
			Math.max(...units.map(u => u[3]))
		];
		for (const c of mine) columns.splice(columns.indexOf(c), 1);
		columns.push({ area, units });
	}
	// Columns stand beside each other, somewhere on the page.
	if (columns.length < 2 || !columns.every(c => columns.some(d => d !== c && overY(c.area, d.area, hair)))) return undefined;
	columns.sort((a, b) => a.area[0] - b.area[0]);
	const of = (r: Rect): number =>
		spans(r) ? -1 : columns.findIndex(c => overX(c.area, r, hair) && r[0] >= c.area[0] - hair * 3 && r[2] <= c.area[2] + hair * 3);
	return { spans, of, wrong: narrow.some(({ block, rect }) => (block.column ?? -1) % 100 !== of(rect)) };
}

/**
 * The same blocks, columns numbered from left to right where the numbers they came with cannot be right. A page may
 * hold text in two columns over references in three; each such setting is numbered by itself, the second from 100.
 */
export function correctColumns(blocks: SourceBlock[]): SourceBlock[] {
	const all = blocks.flatMap((block): Text[] => {
		const rect = bounds(block);
		return rect ? [{ block, rect }] : [];
	});
	const units = all.map(({ block: b, rect }) => ({
		rect,
		size: b.fontSize ?? 0,
		chars: b.sourceText.length,
		references: REFERENCES_HEADINGS.test(b.sourceText.trim()),
		furniture: b.preserveReason === 'running-head' || b.sourceRegion?.kind === 'page-furniture'
	}));
	const parts = pageSettings(units), hair = hairOf(units);
	const stamps = new Map<SourceBlock, number>();
	const found = parts.map(part => columnsOf(part.map(i => all[i]!), hair));
	parts.forEach((part, k) => {
		const columns = found[k];
		if (!columns?.wrong && !(parts.length > 1 && found.some(f => f?.wrong))) return;
		if (!columns) return;
		for (const i of part) {
			const { block, rect } = all[i]!;
			if (!isText(block) || typeof block.column !== 'number') continue;
			const column = columns.of(rect);
			if (column >= 0 || columns.spans(rect)) stamps.set(block, column < 0 ? -1 : k * 100 + column);
		}
	});
	return stamps.size ? blocks.map(b => (stamps.has(b) && stamps.get(b) !== b.column ? { ...b, column: stamps.get(b)! } : b)) : blocks;
}
