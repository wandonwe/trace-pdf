// SPDX-License-Identifier: Apache-2.0
/**
 * A "table" that is a plot. The numbers of its axes stand in rows and columns, the names of its curves beside them, and
 * where nothing marks the drawing as one, alignment alone made a table of it: "40 | 20 | n = 126 | 0". A table found by
 * alignment that has a scale in it (scaleAxes) stops being a table: its numbers stay as printed, its words are labels of
 * a figure, each translated for itself.
 */
import type { SourceBlock } from '../types/models.js';
import { type AxisRect, type AxisRun, type ScaleAxis, scaleAxes } from './scaleAxes.js';
import { isTableCaptionAnchor } from './tableGuard.js';
import { withoutTable } from './formulaTables.js';

const NUMERIC = /^[\s\d.,:;%±+\-–−×*/()[\]<>=≤≥|^°']*$/u;
/** How far a table's caption may stand from it, in type sizes. */
const CAPTION_REACH = 8;

const bounds = (
	list: readonly (readonly number[])[]
): AxisRect => [Math.min(...list.map(r => r[0]!)), Math.min(...list.map(r => r[1]!)), Math.max(...list.map(r => r[2]!)), Math.max(...list.map(r => r[3]!))];
const within = (r: AxisRect, zone: AxisRect, room: number): boolean => {
	const x = (r[0] + r[2]) / 2, y = (r[1] + r[3]) / 2;
	return x >= zone[0] - room && x <= zone[2] + room && y >= zone[1] - room && y <= zone[3] + room;
};

/** Whether the numbers of a scale stand by themselves: in a table there is something else in most of their rows. */
function standsAlone(axis: ScaleAxis, runs: readonly AxisRun[], ticks: ReadonlySet<string>, zone: AxisRect): boolean {
	const beside = axis.ticks.filter(({ rect }) => {
		const y = (rect[1] + rect[3]) / 2, size = rect[3] - rect[1];
		return runs.some(r => r.text.trim() && !ticks.has(r.rect.join()) && within(r.rect, zone, 0) && Math.abs((r.rect[1] + r.rect[3]) / 2 - y) < size * 0.3);
	}).length;
	return beside <= axis.ticks.length / 2;
}

export function plotsAreNoTables(blocks: SourceBlock[], runs: readonly AxisRun[]): SourceBlock[] {
	const groups = new Map<string, SourceBlock[]>();
	for (const b of blocks) if (b.tableId && b.tableSource !== 'border') groups.set(b.tableId, [...(groups.get(b.tableId) ?? []), b]);
	if (!groups.size) return blocks;
	const axes = scaleAxes(runs);
	if (!axes.some(a => a.upright)) return blocks;
	// A run that holds a whole scale ("0 20 40 60") is no neighbour either.
	const ticks = new Set(runs.filter(r => axes.some(a => a.ticks.some(t => within(t.rect, r.rect, 0.5)))).map(r => r.rect.join()));
	const captions = blocks.filter(b => b.boundingBox && isTableCaptionAnchor(b.sourceText));
	const plots = new Set<string>();
	for (const [id, cells] of groups) {
		const lines = cells.flatMap(c => c.lineRectsPdf ?? []), boxes = cells.flatMap(c => (c.boundingBox ? [c.boundingBox] : []));
		if (!lines.length || boxes.length < cells.length) continue;
		const zone = bounds(lines), sizes = cells.map(c => c.fontSize ?? 0).filter(n => n > 0).sort((a, b) => a - b), em = sizes[sizes.length >> 1] ?? 10;
		const top = Math.min(...boxes.map(b => b.y));
		if (
			captions.some(({ boundingBox: c }) =>
				c!.x < zone[2] && c!.x + c!.width > zone[0] && top - (c!.y + c!.height) <= em * CAPTION_REACH && c!.y < top
			)
		) continue;
		// Most of its numbers are those of scales, and one of these goes up its side.
		const numbers = runs.filter(r => /\d/.test(r.text) && NUMERIC.test(r.text) && within(r.rect, zone, 0));
		if (numbers.filter(r => ticks.has(r.rect.join())).length * 2 < numbers.length || !numbers.length) continue;
		const here = axes.filter(a => a.ticks.some(t => within(t.rect, zone, em * 3)));
		const upright = here.filter(a => a.upright && standsAlone(a, runs, ticks, zone));
		if (upright.length && (here.length > 1 || upright[0]!.ticks.length > 4)) plots.add(id);
	}
	if (!plots.size) return blocks;
	return blocks.map(b => {
		if (!b.tableId || !plots.has(b.tableId)) return b;
		const { preserveReason: _, ...plain } = withoutTable(b);
		// What was kept as printed (a formula beside the curve) is not sent to be translated for this.
		return b.translationMode !== 'preserve' && /\p{L}{2}/u.test(b.sourceText)
			? { ...plain, type: 'paragraph' as const, translationMode: 'translate' as const, figureLabel: true, imageTextRegionPdf: bounds(b.lineRectsPdf!) }
			: { ...plain, type: 'paragraph' as const, translationMode: 'preserve' as const, preserveReason: 'figure-text' };
	});
}
