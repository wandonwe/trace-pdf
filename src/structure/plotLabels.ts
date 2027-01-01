// SPDX-License-Identifier: Apache-2.0
/**
 * The words round a plot. What stands right under an axis or right over a plot, in the size of the axis' numbers, are
 * labels: names of groups, the name of the axis, the title of the next panel. Set closely they read like lines of one
 * paragraph ("fewer deaths more deaths | new deaths", "0 20 40 | indoor RH (%)"), and a translation of the whole has no
 * place where its parts stood. Each becomes a label of its own; the numbers of the axis stay as printed.
 */
import type { SourceBlock } from '../types/models.js';
import { type AxisRect, type AxisRun, type ScaleAxis, scaleAxes } from './scaleAxes.js';

/** In sizes of the axis' numbers. Under an axis: its numbers, the groups, its name and the next title. Over it: a title. */
const UNDER = 4.5, OVER = 2.5;
/** Panels share the axis of the first in their row: how far the row may go on, in heights of the axis. */
const ROW_REACH = 5;
const MAX_WORDS = 8;

interface Piece {
	text: string;
	lines: AxisRect[];
	runs: AxisRun[];
}
type PlacedRun = AxisRun & { sid?: number };

const mid = (r: AxisRect, k: 0 | 1): number => (r[k] + r[k + 2]!) / 2;
const union = (
	list: readonly AxisRect[]
): AxisRect => [Math.min(...list.map(r => r[0])), Math.min(...list.map(r => r[1])), Math.max(...list.map(r => r[2])), Math.max(...list.map(r => r[3]))];
const holds = (zone: AxisRect, r: AxisRect): boolean =>
	mid(r, 0) >= zone[0] - 1 && mid(r, 0) <= zone[2] + 1 && mid(r, 1) >= zone[1] - 1 && mid(r, 1) <= zone[3] + 1;

/** Few words and no sentence. Asked of whole pieces: some PDFs keep every word of a text in a run of its own. */
const isLabelText = (text: string): boolean => text.split(/\s+/).length <= MAX_WORDS && !/[.;,]$/.test(text) && !/^\d+(\.\d+)*\.?\s+\p{L}/u.test(text);

function standsAtPlot(run: AxisRun, axes: readonly ScaleAxis[]): boolean {
	const size = run.rect[3] - run.rect[1], y = mid(run.rect, 1);
	return axes.some(a => {
		const em = a.ticks[0]!.rect[3] - a.ticks[0]!.rect[1], height = a.rect[3] - a.rect[1];
		if (Math.abs(size - em) > em * 0.1) return false;
		// The name of an axis that runs along the page stands under its numbers, or in line with them.
		if (!a.upright) return mid(run.rect, 0) >= a.rect[0] && mid(run.rect, 0) <= a.rect[2] && y < a.rect[3] && y >= a.rect[1] - em * OVER;
		return true
			&& run.rect[0] >= a.rect[0] - em && run.rect[2] <= a.rect[2] + height * ROW_REACH
			&& (y <= a.rect[1] + em * 0.3 && y >= a.rect[1] - em * UNDER || y >= a.rect[3] - em * 0.3 && y <= a.rect[3] + em * OVER);
	});
}

/** The pieces of one line: what stands apart by more than a word's space is another label. */
function piecesOf(runs: readonly AxisRun[]): Piece[][] {
	const rows: AxisRun[][] = [];
	for (const r of [...runs].sort((a, b) => mid(b.rect, 1) - mid(a.rect, 1))) {
		const row = rows[rows.length - 1];
		if (row && Math.abs(mid(row[0]!.rect, 1) - mid(r.rect, 1)) <= (r.rect[3] - r.rect[1]) * 0.35) row.push(r);
		else rows.push([r]);
	}
	return rows.map(row => {
		const out: Piece[] = [];
		for (const r of row.sort((a, b) => a.rect[0] - b.rect[0])) {
			const last = out[out.length - 1], em = r.rect[3] - r.rect[1];
			if (last && r.rect[0] - last.lines[0]![2] <= em * 0.6) {
				last.text += (r.rect[0] - last.lines[0]![2] > em * 0.12 ? ' ' : '') + r.text.trim();
				last.lines = [union([last.lines[0]!, r.rect])];
				last.runs.push(r);
			}
			else out.push({ text: r.text.trim(), lines: [r.rect], runs: [r] });
		}
		return out;
	});
}

export function plotLabels(blocks: SourceBlock[], runs: readonly PlacedRun[]): SourceBlock[] {
	const axes = scaleAxes(runs);
	// One column of numbers may be anything; a plot has a second axis, a figure a second plot.
	if (axes.length < 2 || !axes.some(a => a.upright)) return blocks;
	const isTick = (r: AxisRun): boolean => axes.some(a => a.ticks.some(t => holds(r.rect, t.rect)));
	const found = new Map<SourceBlock, { rows: Piece[][]; ticks: AxisRun[]; apart: boolean }>();
	const levels: number[] = [];
	for (const b of blocks) {
		if (b.tableId || b.translationMode === 'preserve' || b.isReference || (b.type !== 'paragraph' && b.type !== 'heading')) continue;
		const lines = (b.lineRectsPdf ?? []) as AxisRect[];
		if (!lines.length || lines.length > 4) continue;
		const own = runs.filter(r => r.text.trim() && lines.some(l => holds(l, r.rect)));
		const ticks = own.filter(isTick), words = own.filter(r => !ticks.includes(r));
		if (!words.length || !words.every(r => standsAtPlot(r, axes)) || !words.some(r => /\p{L}{2}/u.test(r.text))) continue;
		const rows = piecesOf(words);
		if (!rows.flat().every(p => isLabelText(p.text)) || rows.length > 2 && rows.every(row => row.length === 1 && row[0]!.text.split(/\s+/).length > 4)) {
			continue;
		}
		const apart = ticks.length > 0 || rows.some(row => row.length > 1);
		found.set(b, { rows, ticks, apart });
		if (apart) levels.push(...own.map(r => mid(r.rect, 1)));
	}
	if (!found.size) return blocks;
	return blocks.flatMap(b => {
		const f = found.get(b);
		if (!f) return [b];
		const lines = b.lineRectsPdf as AxisRect[], all = union(lines), pageTop = (b.boundingBox?.y ?? 0) + all[3];
		// A label of two lines is one label, unless a panel beside it shows that these lines are two things.
		const known = (p: Piece): boolean => levels.some(y => Math.abs(y - mid(p.lines[0]!, 1)) <= (p.lines[0]![3] - p.lines[0]![1]) * 0.35);
		const pieces = f.apart || f.rows.slice(0, -1).some(row => known(row[0]!))
			? f.rows.flat()
			: [{ text: b.sourceText, lines, runs: f.rows.flat().flatMap(p => p.runs) }];
		const label = (p: Piece, i: number): SourceBlock => {
			const rect = union(p.lines), sids = p.runs.map(r => (r as PlacedRun).sid).filter((s): s is number => s !== undefined);
			const { sourceRegion: _region, continuationContext: _context, ...plain } = b;
			const words = /\p{L}{2}/u.test(p.text);
			return {
				...plain,
				id: pieces.length + f.ticks.length > 1 ? `${b.id}-l${i}` : b.id,
				type: 'paragraph',
				sourceText: p.text,
				...(b.sourceSpanIds && sids.length ? { sourceSpanIds: [...sids].sort((x, y) => x - y) } : {}),
				lineRectsPdf: p.lines,
				boundingBox: { x: rect[0], y: pageTop - rect[3], width: rect[2] - rect[0], height: rect[3] - rect[1] },
				...(words
					? { translationMode: 'translate' as const, figureLabel: true as const, imageTextRegionPdf: rect }
					: { translationMode: 'preserve' as const, preserveReason: 'figure-text' as const })
			};
		};
		const numbers = f.ticks.length
			? piecesOf(f.ticks).map(row => ({
				text: row.map(p => p.text).join(' '),
				lines: [union(row.map(p => p.lines[0]!))],
				runs: row.flatMap(p => p.runs)
			}))
			: [];
		return [...numbers, ...pieces].map(label);
	});
}
