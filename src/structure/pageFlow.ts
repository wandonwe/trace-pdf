// SPDX-License-Identifier: Apache-2.0
/**
 * The order in which a finished page is read, from geometry alone.
 *
 * The ordering before this one sorts by column number, and a column number is a
 * vote of the whole page: a block voted "full width" by mistake cuts the page in
 * two at its height. In a list of references set in two columns every entry of
 * one side was, and the list was read left, right, left, right.
 *
 * Here two blocks are compared by what stands between them (T. M. Breuel, "High
 * performance document layout analysis", 2003):
 *
 *   1. one above the other, sharing a stretch of the line: the upper one first;
 *   2. side by side: the left one first, unless a third block that reaches over
 *      both lies between them in height — then rule 1 orders all three.
 *
 * and the page is read in an order that respects every such pair. What the two
 * rules do not know is added:
 *
 *   3. a table is one thing, read row by row; so is what is set sideways;
 *   4. a narrow column in smaller type at the edge of the page is a margin (how
 *      to cite, received, abbreviations): it is read after the text;
 *   5. what hangs out to the left of a text — a heading set out, the number of
 *      an entry, a term before its meaning — is read with the line it stands on,
 *      if the text begins there;
 *   6. a page may hold two settings, one under the other, with nothing between
 *      them but white: text in two columns, then references in three. The upper
 *      one is read to its end first;
 *   7. running heads and feet, with no text beyond them, order nothing: they come first and last;
 *   8. text in two columns, a figure across both, two columns again: geometry does not
 *      tell whether the columns go on past the figure. The sentences do.
 *
 * The lines of a page are put in order by the same rules before they are made
 * into paragraphs, and the blocks once more when the page is finished.
 */
import type { SourceBlock } from '../types/models.js';
import { REFERENCES_HEADINGS } from './referenceDetect.js';

type Rect = [number, number, number, number];
export interface FlowUnit {
	rect: Rect;
	/** Type size and how much text is in it: what tells a margin from a column. */
	size: number;
	chars: number;
	/** The heading over a list of references. */
	references?: boolean;
	/** A running head or foot. */
	furniture?: boolean;
	/** Its words begin in the middle of a sentence; they end in the middle of one. */
	midway?: boolean;
	open?: boolean;
}
/** What the words of a unit tell. */
export function wordsOf(text: string): Pick<FlowUnit, 'chars' | 'references' | 'midway' | 'open'> {
	const t = text.trim();
	return { chars: text.length, references: REFERENCES_HEADINGS.test(t), midway: /^[\p{Ll}\d(]/u.test(t), open: !/[.:;!?]["”’)\]]?$/.test(t) };
}
interface Unit extends FlowUnit {
	blocks: SourceBlock[];
}

function union(rects: readonly Rect[]): Rect | undefined {
	let out: Rect | undefined;
	for (const r of rects) {
		if (!r.every(Number.isFinite) || r[2] <= r[0] || r[3] <= r[1]) continue;
		if (!out) out = [...r];
		else out = [Math.min(out[0], r[0]), Math.min(out[1], r[1]), Math.max(out[2], r[2]), Math.max(out[3], r[3])];
	}
	return out;
}
const midX = (r: Rect): number => (r[0] + r[2]) / 2;
const midY = (r: Rect): number => (r[1] + r[3]) / 2;
const inside = (r: Rect, area: Rect): boolean => midX(r) > area[0] && midX(r) < area[2] && midY(r) > area[1] && midY(r) < area[3];

const sideways = (b: SourceBlock): boolean =>
	b.sourceText.trim().length > 3 && !!b.lineRectsPdf?.length && b.lineRectsPdf.every(r => r[3] - r[1] > (r[2] - r[0]) * 1.8);
/** Blocks that are read as one: the cells of a table, with what little else stands among them. */
function unitsOf(blocks: readonly SourceBlock[]): Unit[] | undefined {
	const rects = blocks.map(b => union(b.lineRectsPdf ?? []));
	if (rects.some(r => !r)) return undefined;
	const tables = new Map<string, number[]>();
	blocks.forEach((b, i) => {
		if (b.tableId !== undefined) tables.set(b.tableId, [...(tables.get(b.tableId) ?? []), i]);
	});
	const length = (members: readonly number[]): number => members.reduce((n, i) => n + blocks[i]!.sourceText.length, 0);
	const owner = blocks.map((_, i) => i);
	for (const cells of tables.values()) {
		if (cells.some(c => owner[c] !== c)) continue;
		const area = union(cells.map(c => rects[c]!))!;
		const among = blocks.flatMap((b, i) => (b.tableId !== blocks[cells[0]!]!.tableId && inside(rects[i]!, area) ? [i] : []));
		// Much other text among the cells: this is no table's place, and its cells are read like any block.
		if (length(among) > length(cells) * 0.5) continue;
		for (const i of [...cells, ...among]) owner[i] = cells[0]!;
	}
	// What is set sideways — a table turned on its side, its title and its notes — is read in its own direction, and keeps
	// the order it was given there.
	const turned = blocks.flatMap((b, i) => (sideways(b) ? [i] : []));
	if (turned.length > 1) {
		const owners = new Set(turned.map(i => owner[i]!)), first = turned[0]!;
		owner.forEach((o, i) => {
			if (owners.has(o)) owner[i] = first;
		});
		owner[first] = first;
	}
	const units: Unit[] = [];
	owner.forEach((o, i) => {
		if (o !== i) return;
		const members = owner.flatMap((x, k) => (x === i ? [k] : []));
		const own = members.map(k => blocks[k]!), first = own[0]!;
		// The cells of a table in rows, whatever order they were found in.
		if (own.every(b => b.tableRow !== undefined && b.tableCol !== undefined)) own.sort((a, b) => a.tableRow! - b.tableRow! || a.tableCol! - b.tableCol!);
		units.push({
			rect: union(members.map(k => rects[k]!))!,
			size: first.fontSize ?? 0,
			...(own.length === 1 ? wordsOf(first.sourceText) : {}),
			chars: length(members),
			furniture: own.length === 1 && (first.preserveReason === 'running-head' || first.sourceRegion?.kind === 'page-furniture'),
			blocks: own
		});
	});
	return units;
}

/** Do they share a stretch of the line? A letter that hangs into the gutter is no such stretch. */
export function overX(a: Rect, b: Rect, hair: number): boolean {
	const shared = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
	return shared > Math.max(hair, 0.08 * Math.min(a[2] - a[0], b[2] - b[0]));
}
export const overY = (a: Rect, b: Rect, hair: number): boolean => Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > hair;
/** What does not count as touching: a fifth of the size most of these are set in (2pt on most pages). */
export function hairOf(units: readonly { size: number }[]): number {
	const sizes = units.map(u => u.size).filter(x => x > 0).sort((a, b) => a - b);
	return (sizes[sizes.length >> 1] ?? 10) * 0.2;
}

interface Column {
	left: number;
	right: number;
	width: number;
	size: number;
	chars: number;
}
/** Which units share a stretch of the line, and which stand at the same height, for every pair. */
interface Relations {
	overX(i: number, j: number): boolean;
	overY(i: number, j: number): boolean;
}
function relationsOf(units: readonly FlowUnit[]): Relations {
	const n = units.length, x = new Uint8Array(n * n), y = new Uint8Array(n * n), hair = hairOf(units);
	for (let i = 0; i < n; i++) {
		for (let j = i; j < n; j++) {
			x[i * n + j] = x[j * n + i] = overX(units[i]!.rect, units[j]!.rect, hair) ? 1 : 0;
			y[i * n + j] = y[j * n + i] = overY(units[i]!.rect, units[j]!.rect, hair) ? 1 : 0;
		}
	}
	return { overX: (i, j) => x[i * n + j] === 1, overY: (i, j) => y[i * n + j] === 1 };
}
/** The column a unit stands in: what is above and below it and does not reach over what is beside it. */
function columnOfUnit(units: readonly FlowUnit[], over: Relations, i: number): Column {
	const beside: number[] = [];
	for (let j = 0; j < units.length; j++) if (!over.overX(i, j) && over.overY(i, j)) beside.push(j);
	let left = Infinity, right = -Infinity, chars = 0, sized = 0;
	for (let j = 0; j < units.length; j++) {
		if (j !== i && (!over.overX(i, j) || beside.some(b => over.overX(b, j)))) continue;
		const m = units[j]!;
		left = Math.min(left, m.rect[0]);
		right = Math.max(right, m.rect[2]);
		chars += m.chars;
		sized += m.chars * m.size;
	}
	return { left, right, width: right - left, size: chars ? sized / chars : units[i]!.size, chars };
}
/** How many stand side by side along most of the text. */
function columnCount(units: readonly FlowUnit[], width: number, hair: number): number {
	const wide = units.filter(u => u.rect[2] - u.rect[0] >= width * 0.1);
	const chars = new Map<number, number>();
	for (const u of wide) {
		let n = 0, right = -Infinity;
		for (const v of wide.filter(v => v === u || overY(v.rect, u.rect, hair)).sort((a, b) => a.rect[2] - b.rect[2])) {
			if (v.rect[0] < right - hair) continue;
			n++;
			right = v.rect[2];
		}
		chars.set(n, (chars.get(n) ?? 0) + u.chars);
	}
	return [...chars].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

/** Rule 6: where a second setting begins, as the units above and below the white line; undefined on most pages. */
function settings(units: readonly FlowUnit[]): [number[], number[]] | undefined {
	const by = units.map((_, i) => i).sort((i, j) => units[j]!.rect[3] - units[i]!.rect[3]);
	const area = union(units.map(u => u.rect))!, width = area[2] - area[0], hair = hairOf(units);
	let floor = Infinity;
	for (let k = 0; k < by.length; k++) {
		const u = units[by[k]!]!;
		if (k > 0 && floor - u.rect[3] >= Math.max(hair * 3, u.size * 0.8)) {
			const upper = by.slice(0, k).map(i => units[i]!), lower = by.slice(k).map(i => units[i]!);
			const above = columnCount(upper, width, hair);
			if (above > 1) {
				const top = lower.filter(v => v.rect[3] > u.rect[3] - Math.max(hair * 4, u.size)).sort((a, b) => a.rect[0] - b.rect[0])[0]!;
				const below = columnCount(lower, width, hair);
				if ((top.references && below > 1) || below > above) return [by.slice(0, k), by.slice(k)];
			}
		}
		floor = Math.min(floor, u.rect[1]);
	}
	return undefined;
}

/**
 * How often one unit after the other breaks a sentence (ends in the middle of one before a capital, or the reverse), and
 * how often it carries one on.
 */
function sentences(units: readonly FlowUnit[], order: readonly number[]): { broken: number; whole: number } {
	let broken = 0, whole = 0;
	for (let k = 1; k < order.length; k++) {
		const a = units[order[k - 1]!]!, b = units[order[k]!]!;
		if (a.chars >= 20 && b.chars >= 20 && Math.abs(a.size - b.size) <= a.size * 0.08) {
			if (!!a.open !== !!b.midway) broken++;
			else if (a.open) whole++;
		}
	}
	return { broken, whole };
}

/**
 * Rule 8: text in two columns, a figure across both, text in two columns again. Some journals read the columns past the
 * figure, others read what is above it first, and nothing in the geometry tells which. The sentences do (3098 p5: "…to
 * iodine dose as the" goes on at the top of the next column): of the two orders the one that breaks fewer is taken, if
 * it carries one on that the plain one does not. Fewer breaks alone prove nothing: "…for all disagreements," | "RLLs
 * resulted" is one sentence with a capital in it, and setting a caption between hides it (3386 p6).
 */
function acrossWhite(units: readonly FlowUnit[], plain: readonly number[]): number[] | undefined {
	if (units.length < 4) return undefined; // two columns above, two below
	const by = units.map((_, i) => i).sort((i, j) => units[j]!.rect[3] - units[i]!.rect[3]);
	const area = union(units.map(u => u.rect))!, width = area[2] - area[0], hair = hairOf(units);
	const before = sentences(units, plain);
	if (!before.broken) return undefined;
	let floor = Infinity, best: number[] | undefined, least = before.broken;
	for (let k = 1; k < by.length; k++) {
		floor = Math.min(floor, units[by[k - 1]!]!.rect[1]);
		const u = units[by[k]!]!;
		if (floor - u.rect[3] < Math.max(hair * 8, u.size * 1.6)) continue;
		const parts = [by.slice(0, k), by.slice(k)];
		if (parts.some(p => columnCount(p.map(i => units[i]!), width, hair) < 2)) continue;
		const order = parts.flatMap(part => flowOrder(part.map(i => units[i]!)).map(i => part[i]!));
		const { broken, whole } = sentences(units, order);
		if (broken < least && whole > before.whole) {
			least = broken;
			best = order;
		}
	}
	return best;
}

/** The settings of a page from the top down, each as the positions of its units: one, on nearly every page. */
export function pageSettings(units: readonly FlowUnit[]): number[][] {
	const text = units.flatMap((u, i) => (u.furniture ? [] : [i]));
	const parts = text.length > 1 ? settings(text.map(i => units[i]!)) : undefined;
	return parts ? parts.flatMap(part => pageSettings(part.map(k => units[text[k]!]!)).map(p => p.map(k => text[part[k]!]!))) : [text];
}

/**
 * Pieces of one line. A justified line full of figures may come in two, parted at a wide space; stacked on the next
 * such line the pieces look like two columns, and were read one under the other ("PCD-CT edly improved … showed
 * mark-"). Between a line above and a line below that run across the space and are as wide as the two together, up to
 * three such rows are lines. Returned as pairs of positions, the left piece first.
 */
export function linePieces(units: readonly FlowUnit[]): Array<[number, number]> {
	const hair = hairOf(units), all = units.map((_, i) => i), em = (i: number): number => units[i]!.size || 10;
	const rect = (i: number): Rect => units[i]!.rect;
	const like = (i: number, j: number): boolean => Math.abs(em(i) - em(j)) <= em(i) * 0.08;
	const under = (i: number, j: number): boolean => {
		const gap = rect(i)[1] - rect(j)[3];
		return like(i, j) && gap >= -em(i) * 0.4 && gap <= em(i) * 0.6;
	};
	const level = (i: number, k: number): boolean =>
		like(i, k) && Math.abs(rect(k)[3] - rect(i)[3]) <= em(i) * 0.3 && Math.abs(rect(k)[1] - rect(i)[1]) <= em(i) * 0.3;
	const pairs = all.flatMap((i): Array<[number, number]> => {
		const right = all.filter(k => k !== i && rect(k)[0] >= rect(i)[2] - hair && rect(k)[0] - rect(i)[2] <= em(i) * 3 && level(i, k));
		return right.length === 1 ? [[i, right[0]!]] : [];
	});
	if (!pairs.length) return [];
	const asWide = (left: number, right: number, [i, j]: readonly [number, number]): boolean =>
		Math.abs(left - rect(i)[0]) <= em(i) * 2 && Math.abs(right - rect(j)[2]) <= em(i) * 2.5;
	/** How many such rows, this one counted, to a line across the space on this side; more than `rows`: Infinity. */
	const toEdge = (pair: readonly [number, number], above: boolean, rows: number): number => {
		const next = (i: number, k: number): boolean => (above ? under(k, i) : under(i, k));
		if (
			all.some(k =>
				next(pair[0], k) && overX(rect(k), rect(pair[0]), hair) && overX(rect(k), rect(pair[1]), hair) && asWide(rect(k)[0], rect(k)[2], pair)
			)
		) return 1;
		if (rows <= 1) return Infinity;
		return 1 +
			Math.min(
				Infinity,
				...pairs.filter(p => p !== pair && next(pair[0], p[0]) && asWide(rect(p[0])[0], rect(p[1])[2], pair)).map(p => toEdge(p, above, rows - 1))
			);
	};
	return pairs.filter(p => toEdge(p, true, 3) + toEdge(p, false, 3) <= 4);
}

/** Positions of `units` in reading order. */
export function flowOrder(units: readonly FlowUnit[]): number[] {
	const plain = plainOrder(units);
	return acrossWhite(units, plain) ?? plain;
}

/**
 * What repeats from page to page is a head or a foot only where the text ends. The same paragraph at the same height on
 * three pages, text over it and text under it, is read in its place.
 */
function headsAndFeet(units: readonly FlowUnit[]): readonly FlowUnit[] {
	if (!units.some(u => u.furniture)) return units;
	const text = units.filter(u => !u.furniture), hair = hairOf(units), area = union(text.map(u => u.rect));
	if (!area) return units;
	const margin = (area[3] - area[1]) * 0.08;
	return units.map(u => {
		// The lines of a head may be known one and not the other: at the edges they stay together.
		if (!u.furniture || u.rect[3] > area[3] - margin || u.rect[1] < area[1] + margin) return u;
		const mine = text.filter(t => overX(t.rect, u.rect, hair));
		const inside = mine.some(t => t.rect[1] >= u.rect[3] - hair) && mine.some(t => t.rect[3] <= u.rect[1] + hair);
		return inside ? { ...u, furniture: false } : u;
	});
}

function plainOrder(given: readonly FlowUnit[]): number[] {
	const units = headsAndFeet(given), all = units.map((_, i) => i);
	const text = all.filter(i => !units[i]!.furniture);
	if (!text.length) return all;
	if (text.length < all.length) {
		const area = union(text.map(i => units[i]!.rect))!,
			down = (i: number, j: number) => units[j]!.rect[3] - units[i]!.rect[3] || units[i]!.rect[0] - units[j]!.rect[0];
		const rest = all.filter(i => units[i]!.furniture).sort(down), head = rest.filter(i => midY(units[i]!.rect) > midY(area));
		return [...head, ...flowOrder(text.map(i => units[i]!)).map(k => text[k]!), ...rest.filter(i => !head.includes(i))];
	}
	const parts = settings(units);
	if (parts) return parts.flatMap(part => flowOrder(part.map(i => units[i]!)).map(k => part[k]!));

	const over = relationsOf(units), hair = hairOf(units);
	const columns = units.map((_, i) => columnOfUnit(units, over, i));
	const rects = units.map(u => u.rect);
	/** The columns a unit stands beside. */
	const beside = (i: number): number[] => all.filter(j => !over.overX(i, j) && over.overY(i, j));
	// A margin is at the edge of the page, and nothing stands between it and the text: else it is a column of a table.
	const page = union(rects)!;
	const widest = Math.max(...columns.map(c => c.width)), fullest = Math.max(...columns.map(c => c.chars)), largest = Math.max(...columns.map(c => c.size));
	const margin = all.filter(i => {
		const a = columns[i]!;
		return a.chars >= 60 && a.width < widest * 0.62 && a.size < largest * 0.93 && a.size > 0 &&
			(a.left <= page[0] + a.size || a.right >= page[2] - a.size) && all.some(j => {
				const b = columns[j]!;
				return !over.overX(i, j) && a.width < b.width * 0.62 && a.size < b.size * 0.93 && units[i]!.size < b.size && a.chars < b.chars &&
					over.overY(i, j)
					&& !all.some(k =>
						k !== i && k !== j && !over.overX(i, k) && over.overY(i, k) && !over.overX(j, k) &&
						(rects[k]![0] > rects[i]![0]) === (rects[k]![0] < rects[j]![0])
					);
			});
	});
	if (margin.length && margin.length < all.length) {
		const main = all.filter(i => !margin.includes(i));
		return [main, margin].flatMap(part => flowOrder(part.map(i => units[i]!)).map(k => part[k]!));
	}
	// Rule 5: such a unit reaches as far as the text beside it. The text begins where one of them stands; a box of
	// keywords beside an abstract starts at some line in the middle of it, and is a column of its own (3009 p1).
	const slim = (i: number): boolean => columns[i]!.width < widest * 0.5 && columns[i]!.chars < fullest * 0.15;
	const level = (i: number, j: number): boolean => Math.abs(rects[i]![3] - rects[j]![3]) <= (units[j]!.size || 10) * 0.5;
	const hangs = new Set<number>();
	const begins = (i: number, j: number): boolean => {
		const row = all.filter(k => slim(k) && Math.abs(rects[k]![0] - rects[i]![0]) <= (units[i]!.size || 10) * 2);
		let top = j;
		for (;;) {
			const em = units[top]!.size || 10, r = rects[top]!;
			const above = all.find(k =>
				k !== top && over.overX(k, j) && rects[k]![1] >= r[3] - em * 0.4 && rects[k]![1] - r[3] < em * 0.6 && Math.abs(units[k]!.size - em) <= em * 0.08
			);
			if (above === undefined) break;
			// In the middle of a sentence, and no term in this place for five lines above: none here either, whatever stands at the top.
			const near = (k: number): boolean => hangs.has(k) && rects[k]![1] >= rects[i]![3] - em * 0.4 && rects[k]![1] - rects[i]![3] < em * 5;
			if (top === j && units[j]!.midway && units[above]!.open && !row.some(near)) return false;
			top = above;
		}
		return row.some(k => level(k, top));
	};
	const reach = [...rects];
	for (const i of [...all].sort((a, b) => rects[b]![3] - rects[a]![3])) {
		if (!slim(i)) continue;
		const r = rects[i]!,
			a = columns[i]!,
			right =
				beside(i).filter(j => rects[j]![0] > r[0]).sort((x, y) =>
					rects[x]![0] - rects[y]![0] || Math.abs(rects[x]![3] - r[3]) - Math.abs(rects[y]![3] - r[3])
				)[0];
		if (right === undefined || a.width >= columns[right]!.width * 0.5 || a.chars >= columns[right]!.chars * 0.15 || !begins(i, right)) continue;
		hangs.add(i);
		reach[i] = [r[0], r[1], rects[right]![2], r[3]];
	}
	// A short line — a heading, a last line — is as wide as the text under it, when that starts at the same edge.
	all.forEach(i => {
		const r = rects[i]!, em = units[i]!.size || 10;
		if (reach[i] !== r) return;
		let under: Rect | undefined;
		for (const o of rects) if (o[3] <= r[1] + hair && r[1] - o[3] < em * 3 && Math.abs(o[0] - r[0]) <= em * 2 && (!under || o[3] > under[3])) under = o;
		if (!under || under[2] <= r[2]) return;
		const wider: Rect = [r[0], r[1], under[2], r[3]];
		if (!all.some(j => j !== i && !over.overX(i, j) && over.overY(i, j) && overX(rects[j]!, wider, hair))) reach[i] = wider;
	});
	return flow(reach, hair);
}

/**
 * Rules 1 and 2. Rule 1 alone never runs in a circle: every pair goes down the
 * page. Rule 2 can, where labels of a figure stand scattered beside a text; so
 * when nothing is left that follows from both, rule 1 alone decides.
 */
function flow(rects: readonly Rect[], hair: number): number[] {
	const n = rects.length;
	// `at[p]` is the p-th unit from the top; everything below counts in these places.
	const at = rects.map((_, i) => i).sort((i, j) => midY(rects[j]!) - midY(rects[i]!) || rects[i]![0] - rects[j]![0] || i - j);
	const words = (n + 31) >>> 5, over = new Uint32Array(n * words);
	for (let p = 0; p < n; p++) {
		for (let q = p + 1; q < n; q++) {
			if (!overX(rects[at[p]!]!, rects[at[q]!]!, hair)) continue;
			over[p * words + (q >>> 5)]! |= 1 << (q & 31);
			over[q * words + (p >>> 5)]! |= 1 << (p & 31);
		}
	}
	/** Does a unit between the two, in height, reach over both? */
	const parted = (p: number, q: number): boolean => {
		for (let w = (p + 1) >>> 5; w <= (q - 1) >>> 5; w++) {
			let both = over[p * words + w]! & over[q * words + w]!;
			for (; both; both &= both - 1) {
				const k = w * 32 + 31 - Math.clz32(both & -both);
				if (k > p && k < q) {
					const y = midY(rects[at[k]!]!);
					if (y < midY(rects[at[p]!]!) && y > midY(rects[at[q]!]!)) return true;
				}
			}
		}
		return false;
	};
	const after: Array<Array<[number, boolean]>> = rects.map(() => []);
	const above = new Int32Array(n), left = new Int32Array(n);
	for (let p = 0; p < n; p++) {
		for (let q = p + 1; q < n; q++) {
			if (over[p * words + (q >>> 5)]! & (1 << (q & 31))) {
				after[p]!.push([q, true]);
				above[q]!++;
			} else if (!parted(p, q)) {
				const [first, then] = rects[at[p]!]![0] <= rects[at[q]!]![0] ? [p, q] : [q, p];
				after[first]!.push([then, false]);
				left[then]!++;
			}
		}
	}
	const out: number[] = [], done = new Uint8Array(n);
	while (out.length < n) {
		let next = -1;
		for (let p = 0; p < n; p++) {
			if (done[p] || above[p]) continue;
			if (!left[p]) {
				next = p;
				break;
			}
			if (next < 0 || left[p]! < left[next]!) next = p;
		}
		done[next] = 1;
		out.push(at[next]!);
		for (const [q, down] of after[next]!) if (down) above[q]!--; else left[q]!--;
	}
	return out;
}

/** The blocks of a finished page in the order they are read. */
export function orderByFlow(blocks: SourceBlock[]): SourceBlock[] {
	const units = unitsOf(blocks);
	if (!units || units.length < 2) return blocks;
	const out = flowOrder(units).flatMap(i => units[i]!.blocks);
	return out.map((b, i) => (b.readingIndex === i && b.order === i ? b : { ...b, order: i, readingIndex: i }));
}
