import { buildStrictPage, probeStrictPlacement } from '../../src/typeset/strictPageReplacement.js';
import type { SourceBlock } from '../../src/types/models.js';

/**
 * 3244 p7: "Tropics" over a panel is 27 pt wide and 9 pt high, "热带地区" needs 36. The paper on both sides is blank, the
 * frame of the panel stands a point below. Taken as a cell of a table such a label had the whole column; as a label of a
 * figure it had its own few letters, and went back to English. It may widen, over blank paper only: between two strokes
 * it stays what it was.
 */
export function checkPlotLabels(gallery?: HTMLElement): void {
	const W = 595, H = 794;
	const labels = [
		{ id: 'free', x: 158.5, y: 430, w: 27.5, h: 9, size: 9, text: 'Tropics', to: '热带地区' },
		{ id: 'small', x: 305, y: 282, w: 20, h: 6.5, size: 6.5, text: 'Tropics', to: '热带地区' },
		{ id: 'axis', x: 82, y: 124, w: 33, h: 6.5, size: 6.5, text: 'fewer deaths', to: '死亡人数较少' },
		{ id: 'barred', x: 400, y: 430, w: 27.5, h: 9, size: 9, text: 'Tropics', to: '热带地区的死亡人数' }
	];
	for (const scale of [1, 1.333, 2]) {
		const canvas = document.createElement('canvas');
		canvas.width = W * scale;
		canvas.height = H * scale;
		const ctx = canvas.getContext('2d')!;
		ctx.fillStyle = 'white';
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.fillStyle = 'black';
		for (const l of labels) {
			// The frame of the panel under the label.
			ctx.fillRect((l.x - 20) * scale, (l.y + l.h + l.size * (l.id === 'free' ? 0.15 : 0.62)) * scale, 90 * scale, Math.max(1, 0.8 * scale));
			// Without a clean margin of half its size a label is not touched at all.
			if (l.id === 'barred') { for (const x of [l.x - 6, l.x + l.w + 5.5]) ctx.fillRect(x * scale, (l.y - 10) * scale, Math.max(1, scale), 30 * scale); }
		}
		const blocks = labels.map((l, i) => {
			const rect = [l.x, H - l.y - l.h, l.x + l.w, H - l.y];
			return {
				id: l.id,
				pageIndex: 0,
				order: i,
				type: 'paragraph',
				sourceText: l.text,
				fontSize: l.size,
				figureLabel: true,
				translationMode: 'translate',
				imageTextRegionPdf: rect,
				lineRectsPdf: [rect],
				boundingBox: { x: l.x, y: l.y, width: l.w, height: l.h },
				protectedTokens: [],
				reviewFlags: [],
				glossaryTermIds: []
			} as unknown as SourceBlock;
		});
		const built = buildStrictPage(document, {
			pageIndex: 0,
			blocks,
			translations: new Map(labels.map(l => [l.id, l.to])),
			render: { canvas, scale, viewportWidth: canvas.width, viewportHeight: canvas.height, toViewport: (x, y) => [x * scale, (H - y) * scale] }
		})!;
		const place = document.createElement('div');
		if (gallery) place.setAttribute('data-gate-page', `labels@${scale}`);
		place.style.cssText = `position:relative;width:${W * scale}px;height:${H * scale}px`;
		place.append(built.element);
		(gallery ?? document.body).append(place);
		const p = built.element as any;
		p.pmRevert(p.pmShrinkFit(p.pmExpandFit(p.pmSettleStrict(true).map((b: any) => b.id))));
		const state = new Map(probeStrictPlacement(built.element, false)!.map(b => [b.id, b.state]));
		const box = (id: string): DOMRect => built.element.querySelector(`[data-pm-block="${id}"]`)!.getBoundingClientRect();
		const left = built.element.getBoundingClientRect().left,
			font = (id: string): number => parseFloat((built.element.querySelector(`[data-pm-block="${id}"]`) as HTMLElement).style.fontSize);
		const seen = labels.map(l =>
			`${l.id} ${state.get(l.id)} ${(font(l.id) / scale).toFixed(2)}pt ${((box(l.id).left - left) / scale).toFixed(1)}+${
				(box(l.id).width / scale).toFixed(1)
			}`
		).join('; ');
		const wrong = labels.filter(l =>
			l.id === 'barred'
				? state.get(l.id) === 'committed' && (box(l.id).left - left < (l.x - 6) * scale || box(l.id).right - left > (l.x + l.w + 7) * scale)
				: state.get(l.id) !== 'committed' || font(l.id) < l.size * scale * 0.97 && font(l.id) < 5.99
		);
		if (!gallery) place.remove();
		if (wrong.length && !gallery) throw Error(`labels of a plot at ${scale}: ${seen}`);
	}
}
