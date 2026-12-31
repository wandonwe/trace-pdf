// SPDX-License-Identifier: Apache-2.0
/**
 * An index or a list of contents that alignment made a table of. Its lines end in page numbers, in every column; the
 * columns of a table differ in kind. Its entries become a list, each a line for itself.
 */
import type { SourceBlock } from '../types/models.js';
import { withoutTable } from './formulaTables.js';
import { isTableCaptionAnchor } from './tableGuard.js';

/** "exporting images 91", "scrolling 6, 12–14". */
const INDEX_ENTRY = /\p{L}{2}.*\s\d{1,4}(?:\s*[,–-]\s*\d{1,4})*$/u;
/** "Chow et al. 2010" ends in a year, not in a page. */
const YEAR = /\b(?:19|20)\d\d$/;
/** What an index has none of: a share, a spread, a decimal ("52%", "65 ± 9", "0.81"). */
const DATA = /%|±|\d\.\d|[<>≤≥=]/;
const INDEX_SHARE = 0.6, COLUMN_SHARE = 0.25, OTHER_SHARE = 0.2, LEAST_ENTRIES = 20;
/** How far a table's caption may stand from it, in type sizes. */
const CAPTION_REACH = 8;

const isEntry = (c: SourceBlock): boolean => INDEX_ENTRY.test(c.sourceText.trim()) && !YEAR.test(c.sourceText.trim());

function isIndex(cells: readonly SourceBlock[]): boolean {
	if (cells.length < LEAST_ENTRIES || cells.some(c => !isEntry(c) && DATA.test(c.sourceText))) return false;
	const columns = new Map<number, SourceBlock[]>();
	for (const c of cells) columns.set(c.tableCol ?? 0, [...(columns.get(c.tableCol ?? 0) ?? []), c]);
	// The letters of the alphabet and the ends of wrapped entries stand in columns of their own, short ones.
	const others = [...columns.values()].filter(col => col.filter(isEntry).length < col.length * COLUMN_SHARE).reduce((n, col) => n + col.length, 0);
	return cells.filter(isEntry).length >= cells.length * INDEX_SHARE && others <= cells.length * OTHER_SHARE;
}

function hasCaption(cells: readonly SourceBlock[], captions: readonly SourceBlock[]): boolean {
	const boxes = cells.flatMap(c => (c.boundingBox ? [c.boundingBox] : []));
	if (!boxes.length) return true;
	const left = Math.min(...boxes.map(b => b.x)), right = Math.max(...boxes.map(b => b.x + b.width));
	const top = Math.min(...boxes.map(b => b.y)), bottom = Math.max(...boxes.map(b => b.y + b.height));
	const reach = Math.max(...cells.map(c => c.fontSize ?? 0), 6) * CAPTION_REACH;
	return captions.some(({ boundingBox: c }) => !!c && c.x < right && c.x + c.width > left && top - (c.y + c.height) <= reach && c.y - bottom <= reach);
}

function entryOf(cell: SourceBlock): SourceBlock {
	const entry = withoutTable(cell), lines = cell.lineRectsPdf;
	if (cell.translationMode === 'preserve' || !lines?.length) return entry;
	const boundsPdf: [number, number, number, number] = [
		Math.min(...lines.map(r => r[0])),
		Math.min(...lines.map(r => r[1])),
		Math.max(...lines.map(r => r[2])),
		Math.max(...lines.map(r => r[3]))
	];
	return { ...entry, type: 'list', sourceRegion: { id: `${cell.id}-entry`, kind: 'list-entry', boundsPdf, evidence: 'column-geometry' } };
}

export function indexesAreNoTables(blocks: SourceBlock[]): SourceBlock[] {
	const groups = new Map<string, SourceBlock[]>();
	for (const b of blocks) if (b.tableId && b.tableSource !== 'border') groups.set(b.tableId, [...(groups.get(b.tableId) ?? []), b]);
	const captions = blocks.filter(b => isTableCaptionAnchor(b.sourceText, b.type)), indexes = new Set<string>();
	for (const [id, cells] of groups) if (isIndex(cells.filter(c => c.sourceText.trim())) && !hasCaption(cells, captions)) indexes.add(id);
	return indexes.size ? blocks.map(b => (b.tableId && indexes.has(b.tableId) ? entryOf(b) : b)) : blocks;
}
