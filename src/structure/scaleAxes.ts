// SPDX-License-Identifier: Apache-2.0
/**
 * The scale of a plot, told from its numbers alone.
 *
 * On an axis the value of a number says where it stands: v = a·y + b, or log v = a·y + b. No other text of a page obeys
 * that. A column of a table has its values where its rows are, whatever they are; a list of 1, 2, 3 runs downwards, a
 * scale upwards. So a plot is known without its lines, which many PDFs draw in a picture or as shapes nobody can tell
 * from rules, and without learning what plots look like.
 */
export type AxisRect = [number, number, number, number];
export interface AxisRun {
	text: string;
	rect: AxisRect;
}
export interface ScaleAxis {
	upright: boolean;
	/** Its numbers, in the order of their values. */
	ticks: { value: number; rect: AxisRect }[];
	log: boolean;
	rect: AxisRect;
}
interface Mark {
	value: number;
	rect: AxisRect;
	size: number;
}

/** Four numbers at even steps, each where its value says, are no coincidence. */
const LEAST = 4;
const NUMBER = /^[-+−–]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?%?$/;

/** The numbers of a page. A run that holds several ("0 20 40") is taken apart, each number where its letters stand. */
function marksOf(runs: readonly AxisRun[]): Mark[] {
	const out: Mark[] = [];
	for (const { text, rect } of runs) {
		const parts = [...text.matchAll(/\S+/g)];
		// A sentence with numbers in it is no scale.
		if (!parts.length || !parts.every(p => NUMBER.test(p[0]) && /\d/.test(p[0]))) continue;
		const per = (rect[2] - rect[0]) / Math.max(1, text.length);
		for (const p of parts) {
			const value = Number(p[0].replace(/[−–]/, '-').replace(/[,%+]/g, ''));
			if (!Number.isFinite(value)) continue;
			const x = rect[0] + p.index * per;
			out.push({ value, rect: [x, rect[1], x + p[0].length * per, rect[3]], size: rect[3] - rect[1] });
		}
	}
	return out;
}

const middle = (r: AxisRect, k: 0 | 1): number => (r[k] + r[k + 2]!) / 2;

/** a = k·b for a whole k, the numbers printed with their own rounding. */
const wholeTimes = (a: number, b: number): boolean => Math.abs(a / b - Math.round(a / b)) < 0.02;

/**
 * The longest scale that begins with two neighbouring marks and goes on where their values say. Whoever draws an axis
 * takes even steps from a multiple of the step (0, 25, 50; 4, 5, 6), or one power of ten after the other: three numbers
 * of a table fall in line now and then, not at even steps.
 */
function longest(marks: readonly Mark[], along: (m: Mark) => number, room: number): { ticks: Mark[]; log: boolean } | null {
	const sorted = [...marks].sort((a, b) => along(a) - along(b));
	let best: { ticks: Mark[]; log: boolean } | null = null;
	for (const log of [false, true]) {
		const pool = log ? sorted.filter(m => m.value > 0 && wholeTimes(Math.log10(m.value) + 1, 1)) : sorted;
		const scale = (v: number): number => (log ? Math.log10(v) : v);
		for (let i = 0; i < pool.length - LEAST + 1; i++) {
			for (let j = i + 1; j < pool.length && j <= i + 3; j++) {
				const a = pool[i]!, b = pool[j]!, d = along(b) - along(a), step = scale(b.value) - scale(a.value);
				if (d < room * 2 || step <= 0 || !wholeTimes(scale(a.value), step)) continue;
				const ticks = [a, b];
				let missing = 0;
				for (const m of pool.slice(j + 1)) {
					const k = (scale(m.value) - scale(a.value)) / step, last = (scale(ticks[ticks.length - 1]!.value) - scale(a.value)) / step;
					if (k <= last + 0.5 || !wholeTimes(k, 1) || Math.abs(along(m) - along(a) - k * d) > room) continue;
					missing += Math.round(k - last) - 1;
					ticks.push(m);
				}
				if (ticks.length >= LEAST && missing <= ticks.length / 4 && (!best || ticks.length > best.ticks.length)) best = { ticks, log };
			}
		}
	}
	return best;
}

function axisOf(found: { ticks: Mark[]; log: boolean }, upright: boolean): ScaleAxis {
	const r = found.ticks.map(t => t.rect);
	return {
		upright,
		log: found.log,
		ticks: found.ticks.map(t => ({ value: t.value, rect: t.rect })),
		rect: [Math.min(...r.map(x => x[0])), Math.min(...r.map(x => x[1])), Math.max(...r.map(x => x[2])), Math.max(...r.map(x => x[3]))]
	};
}

/** Marks that share an edge or their middle, each group once. */
function inLine(marks: readonly Mark[], edges: readonly ((m: Mark) => number)[]): Mark[][] {
	const out: Mark[][] = [];
	for (const edge of edges) {
		const sorted = [...marks].sort((a, b) => edge(a) - edge(b));
		let from = 0;
		for (let i = 1; i <= sorted.length; i++) {
			if (i < sorted.length && edge(sorted[i]!) - edge(sorted[i - 1]!) <= sorted[i]!.size * 0.2) continue;
			if (i - from >= 3) out.push(sorted.slice(from, i));
			from = i;
		}
	}
	return out;
}

/** The scales on a page: numbers growing upwards at one side of a plot, or to the right under it. */
export function scaleAxes(runs: readonly AxisRun[]): ScaleAxis[] {
	const marks = marksOf(runs), found: ScaleAxis[] = [];
	const used = new Set<Mark>();
	for (const upright of [true, false]) {
		const on = upright ? 1 : 0;
		const lines = inLine(marks, upright ? [m => m.rect[2], m => m.rect[0], m => middle(m.rect, 0)] : [m => middle(m.rect, 1)]);
		const candidates = lines.flatMap(line => {
			// Plots stand over one another on one line of edges: what is left is looked through again.
			const out: { ticks: Mark[]; log: boolean }[] = [];
			let left = line;
			for (let n = 0; n < 8 && left.length >= LEAST; n++) {
				const size = Math.min(...left.map(m => m.size)), one = longest(left, m => middle(m.rect, on), size * 0.18);
				if (!one) break;
				out.push(one);
				left = left.filter(m => !one.ticks.includes(m));
			}
			return out;
		}).sort((a, b) => b.ticks.length - a.ticks.length);
		for (const c of candidates) {
			if (c.ticks.some(t => used.has(t))) continue;
			c.ticks.forEach(t => used.add(t));
			found.push(axisOf(c, upright));
		}
	}
	return found;
}
