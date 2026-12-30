// SPDX-License-Identifier: Apache-2.0
/**
 * One size for every page. Many rules of the structure measure in points ("closer than 3 pt"), and were set on papers
 * whose text is about 10 pt high: the same page printed larger or smaller was divided differently. The page is brought
 * to a body size of 10 pt on the way in, and what comes out is brought back. Pure.
 */
import type { BorderGrid } from '../pdf/tableBorders.js';
import type { SourceBlock } from '../types/models.js';
import type { FurnitureLine } from './furniture.js';

type Rect = [number, number, number, number];
const BODY = 10;

/** 1 when the size is unknown or no size of text. */
export function scaleToBody(bodyFontSize: number): number {
	return bodyFontSize >= 4 && bodyFontSize <= 40 ? BODY / bodyFontSize : 1;
}
/** To a thousandth of a point: a distance that is a round number stays one. */
const by = (k: number) => (v: number): number => Math.round(v * k * 1000) / 1000;
export function scaleRect(r: Rect, k: number): Rect {
	const f = by(k);
	return [f(r[0]), f(r[1]), f(r[2]), f(r[3])];
}
export function scaleItems<T extends { rect: Rect; fontSize?: number }>(items: readonly T[], k: number): T[] {
	const f = by(k);
	return items.map(i => ({ ...i, rect: scaleRect(i.rect, k), ...(i.fontSize ? { fontSize: f(i.fontSize) } : {}) }));
}
export function scaleGrid(g: BorderGrid, k: number): BorderGrid {
	const f = by(k), r = g.region;
	return { ...g, columns: g.columns.map(f), rows: g.rows.map(f), region: { left: f(r.left), top: f(r.top), width: f(r.width), height: f(r.height) } };
}
export function scaleFurniture(l: FurnitureLine, k: number): FurnitureLine {
	return { ...l, left: l.left * k, mid: l.mid * k, right: l.right * k };
}
/** Every length of a block, by `k`. */
export function scaleBlock(b: SourceBlock, k: number): SourceBlock {
	const out: SourceBlock = { ...b }, f = by(k), rects = (list: Rect[]): Rect[] => list.map(r => scaleRect(r, k));
	if (b.fontSize !== undefined) out.fontSize = f(b.fontSize);
	if (b.lineRectsPdf) out.lineRectsPdf = rects(b.lineRectsPdf);
	if (b.layoutBarriersPdf) out.layoutBarriersPdf = rects(b.layoutBarriersPdf);
	if (b.regionParagraphs) {
		out.regionParagraphs = b.regionParagraphs.map(p => ({
			...p,
			lineRectsPdf: rects(p.lineRectsPdf),
			...(p.fontSize !== undefined ? { fontSize: f(p.fontSize) } : {})
		}));
	}
	if (b.tableRectPdf) out.tableRectPdf = scaleRect(b.tableRectPdf, k);
	if (b.imageTextRegionPdf) out.imageTextRegionPdf = scaleRect(b.imageTextRegionPdf, k);
	if (b.tableContentRectPdf) out.tableContentRectPdf = scaleRect(b.tableContentRectPdf, k);
	if (b.sourceRegion) {
		out.sourceRegion = { ...b.sourceRegion, boundsPdf: scaleRect(b.sourceRegion.boundsPdf, k) };
		if (b.sourceRegion.markerPdf) out.sourceRegion.markerPdf = scaleRect(b.sourceRegion.markerPdf, k);
	}
	if (b.boundingBox) {
		const { x, y, width, height } = b.boundingBox;
		out.boundingBox = { x: f(x), y: f(y), width: f(width), height: f(height) };
	}
	return out;
}
