// SPDX-License-Identifier: Apache-2.0
/**
 * Translation-only links between source sentence fragments. A link never
 * changes a block's text, ID, page, geometry or order. The graph is built from
 * the complete source order, before cached/missing/risky blocks are filtered.
 */
import type { SourceBlock } from '../types/models.js';

export interface ContinuationContext {
	before: string;
	after: string;
}

type Rect = [number, number, number, number];
type Candidate = { block: SourceBlock; index: number; all: SourceBlock[] };
type Node = Candidate & { previous?: Node; next?: Node };

// Keep a complete sentence-side or omit it. Taking the last N characters of
// an oversized sentence could remove its negation, subject or temporal clause.
const MAX_SIDE_CHARS = 1800;
const CLOSERS = /[)\]}'"”’»」』]/;
const SUPERSCRIPTS = /[⁰¹²³⁴⁵⁶⁷⁸⁹]/;
const TERMINALS = /[.!?。！？]/;

// Recognise specific abbreviation roles, rather than suppressing every stop
// before a lower-case letter or every capitalised token. At the end of the
// available text even a known abbreviation remains an ambiguous sentence end.
const SENTENCE_STARTER =
	/^(?:A|An|The|This|That|These|Those|It|We|They|He|She|Our|However|Therefore|Furthermore|Moreover|Nevertheless|In|For|After|Before|When|No|Neither|All|There|Both|Each|Results|Methods|Conclusions?|Discussion)\b/;

function abbreviationPeriod(text: string, index: number, end: number): boolean {
	const following = text.slice(end).trimStart();
	if (!following) return false;
	const prefix = text.slice(0, index + 1);
	// Internal dots of an initialism (i.e., e.g., U.S.) cannot end a sentence.
	if (/^[A-Za-z]\./.test(text.slice(index + 1))) return true;
	// Explanatory/comparison abbreviations can introduce names or acronyms too.
	if (/\b(?:i\.e|e\.g|viz|cf|vs|resp)\.$/i.test(prefix)) return true;
	// Figure/equation/reference labels use numbers, letter-number labels or a
	// single/roman label. A following ordinary capitalised sentence is excluded.
	if (/\b(?:figs?|eqs?|refs?|secs?|vols?|nos?|pp?|chaps?|arts?|apps?|suppl)\.$/i.test(prefix) && /^[([]?(?:[A-Z]?\d|[IVX]+\b|[A-Z]\b)/.test(following)) {
		return true;
	}
	// Titles and personal initials are followed by a name/initial chain, not an
	// arbitrary capitalised sentence. Common sentence openers veto that reading.
	const nameFollows = !SENTENCE_STARTER.test(following)
		&& /^(?:(?:[A-Z]\.)\s*)*(?:[A-Z][\p{Ll}\p{M}'’\-]+|(?:van|von|de|del|da|di)\s+[A-Z][\p{Ll}\p{M}'’\-]+)/u.test(following);
	if (nameFollows && (/\b(?:Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St)\.$/i.test(prefix) || /\b[A-Z]\.$/.test(prefix))) return true;
	// These abbreviations can finish a sentence, so only visible continuation
	// evidence lets their internal stop remain part of the unfinished sentence.
	const continues = /^[\p{Ll}\p{N},;:]/u.test(following);
	if (continues && /\b(?:et\s+al|etc|approx|ca|Inc|Ltd|Co|Ph\.D|M\.D|B\.Sc|M\.Sc|D\.Phil)\.$/i.test(prefix)) return true;
	return continues && /(?:\b[A-Za-z]\.){2,}$/.test(prefix);
}

function clean(text: string): string {
	return text.trim().replace(/\s+/g, ' ');
}

/** Sentence stops, excluding decimals and dotted initials such as i.e./e.g. */
function sentenceStops(text: string): number[] {
	const stops: number[] = [];
	for (let i = 0; i < text.length; i++) {
		const char = text[i]!;
		if (!TERMINALS.test(char)) continue;
		if (char === '.' && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '')) continue;
		let end = i + 1;
		while (end < text.length && (CLOSERS.test(text[end]!) || SUPERSCRIPTS.test(text[end]!))) end++;
		if (char === '.' && abbreviationPeriod(text, i, end)) continue;
		// Punctuation embedded in a word/identifier is not a sentence boundary.
		if (end < text.length && !/\s/.test(text[end]!)) continue;
		stops.push(end);
	}
	return stops;
}

function unfinished(text: string): boolean {
	const value = clean(text);
	if (!value) return false;
	const stops = sentenceStops(value);
	return stops[stops.length - 1] !== value.length;
}

function tailSentence(text: string): { text: string; hasStart: boolean } {
	const value = clean(text);
	const stops = sentenceStops(value);
	const last = stops[stops.length - 1];
	return { text: last === undefined ? value : value.slice(last).trim(), hasStart: last !== undefined };
}

function headSentence(text: string): { text: string; hasEnd: boolean } {
	const value = clean(text);
	const end = sentenceStops(value)[0];
	return { text: end === undefined ? value : value.slice(0, end).trim(), hasEnd: end !== undefined };
}

function startsContinuation(text: string): boolean {
	const value = clean(text);
	// Capitals alone cannot establish continuation into a new paragraph. A
	// lower-case word, number, unfinished parenthesis/list, or comparator can.
	// A raised number before a capital is the mark of a note or an address, not the middle of a sentence.
	if (/^[⁰¹²³⁴⁵⁶⁷⁸⁹]+[a-z]?\s?\p{Lu}/u.test(value)) return false;
	return /^[\p{Ll}\p{N},;:)\]\-–—(<≤≥=]/u.test(value);
}

/** No sentence ends on such a word: what follows goes on with it even if it begins with a name or an acronym ("showing a" | "C-statistic of 0.73"). */
const DANGLING =
	/\s(?:an?|the|of|for|in|on|at|by|to|with|from|into|and|or|nor|but|that|which|whose|than|as|between|among|during|was|were|is|are|been|has|have|had|our|their|its|this|these|those|using|versus|vs\.?)$/;
/** Words that open a sentence and are written small inside one: after "the entropy of the" no "However" goes on. A symbol, "A(n)", is no such word. */
const OPENS_SENTENCE =
	/^[“"'‘(\[]?(?:An?|The|This|That|These|Those|It|We|They|He|She|Our|However|Therefore|Furthermore|Moreover|Nevertheless|Additionally|Similarly|Finally|Thus|Hence|In|For|After|Before|When|While|If|Although|Since|Because|During|Among|To|As|At|On|By|From|With|Of|No|Neither|All|There|Both|Each)(?=[\s,])/;
/** The two words at a break, when both are plain words of prose: "multiple" | "HRP". */
function wordsAtBreak(x: SourceBlock, y: SourceBlock): string | undefined {
	const a = /(?:^|\s)(\p{L}[\p{L}'’\-]+,?)$/u.exec(clean(x.sourceText))?.[1], b = /^(\p{Lu}[\p{L}'’\-]+)/u.exec(clean(y.sourceText))?.[1];
	return a && b && Math.min(x.sourceText.length, y.sourceText.length) >= 60 ? `${a} ${b}` : undefined;
}
/**
 * The paper itself says that the one word goes on to the other: they stand side by side somewhere else on the pages of the
 * two halves ("multiple HRP features"). Only these pages are asked, so that the answer is the same from either of them.
 */
function writtenTogether(x: SourceBlock, y: SourceBlock, around: readonly SourceBlock[]): boolean {
	const pair = wordsAtBreak(x, y)?.toLowerCase();
	if (!pair) return false;
	return around.some(b => {
		const text = clean(b.sourceText).toLowerCase();
		for (let at = text.indexOf(pair); at >= 0; at = text.indexOf(pair, at + 1)) {
			if (!/[\p{L}\p{N}'’\-]/u.test(text[at - 1] ?? ' ') && !/[\p{L}\p{N}]/u.test(text[at + pair.length] ?? ' ')) return true;
		}
		return false;
	});
}
function carriesOn(x: SourceBlock, y: SourceBlock, around: readonly SourceBlock[]): boolean {
	if (startsContinuation(y.sourceText)) return true;
	if (!x.isReference && !OPENS_SENTENCE.test(clean(y.sourceText)) && writtenTogether(x, y, around)) return true;
	return !x.isReference && !OPENS_SENTENCE.test(clean(y.sourceText)) && DANGLING.test(clean(x.sourceText)) && /^[“"'‘(\[]?\p{Lu}/u.test(clean(y.sourceText));
}

function isBody(block: SourceBlock): boolean {
	if (block.type !== 'paragraph' && block.type !== 'list') return false;
	// 5.0 (校验 r22, 2852 p74): a reference entry wraps across columns and pages
	// like any sentence ("…echocardiography in patients" | "with cryptogenic
	// cerebral ischaemia: a meta-analysis."). Entries link only to entries.
	if (block.translationMode === 'preserve' || block.imageTextRegionPdf) return false;
	if (block.tableId !== undefined || block.tableRow !== undefined || block.tableCol !== undefined) return false;
	return !block.sourceRegion || block.sourceRegion.kind === 'body-column';
}

/** Entries rarely end in a full stop (a DOI, a page range) and the next one opens with its number: only a lower-case tail continues one. */
function referenceLink(x: SourceBlock, y: SourceBlock): boolean {
	if (!!x.isReference !== !!y.isReference) return false;
	return !x.isReference || /^\p{Ll}/u.test(clean(y.sourceText));
}

function isSectionBarrier(block: SourceBlock): boolean {
	if (block.type !== 'heading' && block.type !== 'title') return false;
	if ((block.sourceRegion && block.sourceRegion.kind !== 'body-column') || block.imageTextRegionPdf) return false;
	// A figure/table title is not a section boundary in the body stream.
	return !/^(?:fig(?:ure)?\.?|table|图|表|圖)\s*\d/iu.test(clean(block.sourceText));
}

function candidates(blocks: SourceBlock[]): Candidate[] {
	const hasOwnedBody = blocks.some(b => isBody(b) && b.sourceRegion?.kind === 'body-column');
	return blocks.flatMap((block, index) =>
		isBody(block) && (!hasOwnedBody || block.sourceRegion?.kind === 'body-column') && clean(block.sourceText) ? [{ block, index, all: blocks }] : []
	);
}

function rects(block: SourceBlock): Rect[] | undefined {
	const lines = block.lineRectsPdf;
	if (!lines?.length || !lines.every(r => r.length === 4 && r.every(Number.isFinite) && r[2] > r[0] && r[3] > r[1])) return undefined;
	const box = block.boundingBox;
	if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width <= 0 || box.height <= 0) return undefined;
	return lines;
}

function width(block: SourceBlock): number {
	const owned = block.sourceRegion?.kind === 'body-column' ? block.sourceRegion.boundsPdf : undefined;
	return owned && owned.every(Number.isFinite) && owned[2] > owned[0] ? owned[2] - owned[0] : block.boundingBox?.width ?? 0;
}

function fontSize(block: SourceBlock): number {
	if (Number.isFinite(block.fontSize) && block.fontSize! > 0) return block.fontSize!;
	const line = block.lineRectsPdf?.[0];
	return line ? line[3] - line[1] : 0;
}

function comparable(a: SourceBlock, b: SourceBlock): boolean {
	if (!rects(a) || !rects(b)) return false;
	const like = (p: number, q: number): boolean => Math.min(p, q) / Math.max(p, q) >= 0.75;
	const fa = fontSize(a), fb = fontSize(b);
	// 4.9: one sentence is set in one size. 0.8 let a 7pt figure legend ending
	// in a comma claim the 8.5pt body paragraph below it as its continuation
	// (JAMA Neurology 2025 p2), so the legend's translation absorbed body text.
	// A wide note at the foot of a column makes the column look wider than its text (2757 p1).
	return (like(width(a), width(b)) || Math.min(a.sourceText.length, b.sourceText.length) >= 60 && like(a.boundingBox!.width, b.boundingBox!.width)) &&
		Math.min(fa, fb) / Math.max(fa, fb) >= 0.89;
}

function filledTail(block: SourceBlock): boolean {
	const lines = rects(block);
	if (!lines) return false;
	const last = lines[lines.length - 1]!;
	const owned = block.sourceRegion?.kind === 'body-column' ? block.sourceRegion.boundsPdf : undefined;
	const right = owned?.every(Number.isFinite) ? owned[2] : block.boundingBox!.x + block.boundingBox!.width;
	const w = width(block);
	return last[2] - last[0] >= w * 0.75 && Math.abs(right - last[2]) <= Math.max(fontSize(block) * 1.5, w * 0.035);
}

/**
 * A heading stands right over text, or at the foot of a page with its text on the next. The names of the panels and the
 * numbers of the axes of a figure look like headings and are none (2699 p10: "CTA 1VD", "100").
 */
function headsText(all: readonly SourceBlock[], i: number): boolean {
	const h = all[i]!, box = h.boundingBox;
	if (!/\p{L}{3}/u.test(h.sourceText)) return false;
	let k = i + 1;
	while (k < all.length && all[k]!.type === 'heading' && /\p{L}{3}/u.test(all[k]!.sourceText)) k++;
	if (all[k]?.type === 'heading') return false; // a number: the axis of a plot
	const next = all[k]?.boundingBox;
	if (!box || !next) return true;
	const below = next.y - (box.y + box.height);
	return all[k]!.column !== h.column || k - i > 1 || below < fontSize(h) * 4;
}

function sectionBetween(a: Candidate, b: Candidate): boolean {
	return a.all.slice(a.index + 1, b.index).some((x, k) => isSectionBarrier(x) && headsText(a.all, a.index + 1 + k));
}

function boundaryHasSection(item: Candidate, side: 'before' | 'after'): boolean {
	const from = side === 'before' ? 0 : item.index + 1, to = side === 'before' ? item.index : item.all.length;
	return item.all.slice(from, to).some((x, k) => isSectionBarrier(x) && headsText(item.all, from + k));
}

function samePageLink(a: Candidate, b: Candidate): boolean {
	const x = a.block, y = b.block;
	if (x.pageIndex !== y.pageIndex || sectionBetween(a, b) || !referenceLink(x, y)) return false;
	if (!unfinished(x.sourceText) || !carriesOn(x, y, a.all) || !comparable(x, y)) return false;
	const bx = x.boundingBox!, by = y.boundingBox!;
	const overlap = Math.min(bx.x + bx.width, by.x + by.width) - Math.max(bx.x, by.x);
	const sameColumn = typeof x.column === 'number' && typeof y.column === 'number' ? x.column === y.column : overlap >= Math.max(bx.width, by.width) * 0.55;
	if (sameColumn) {
		const gap = by.y - (bx.y + bx.height);
		return overlap >= Math.max(bx.width, by.width) * 0.55 && gap >= -fontSize(x) * 0.5 && gap <= Math.max(fontSize(x), fontSize(y)) * 2.5;
	}
	// A column wrap must proceed to the immediately following column. Missing
	// column stamps cannot prove a wrap, so they are deliberately not guessed.
	return typeof x.column === 'number' && x.column >= 0 && y.column === x.column + 1 && by.x > bx.x && filledTail(x) && columnEnd(a);
}

/**
 * TRACE A4: a column wraps from its last text to the next column's first. A
 * line with more text of its own column right below it is mid-column — 2609
 * p8, a reference list broken into single lines across three columns, linked
 * line to line at the same height. Text far below (a footnote, after a gap of
 * three lines) does not count. Only the end of the column is checked: the
 * next column may well open under a table or a side box (3145 p22, 3064 p1).
 */
function columnEnd(item: Candidate): boolean {
	const self = item.block;
	const box = self.boundingBox!, size = fontSize(self), bottom = box.y + box.height;
	// boundingBox is measured from the top: a larger y lies lower on the page.
	return !item.all.some(o =>
		o !== self && o.column === self.column && isBody(o) && !!o.boundingBox && !!clean(o.sourceText)
		&& o.boundingBox.y >= bottom - size * 0.5 && o.boundingBox.y - bottom <= size * 3
	);
}

function crossPageLink(a: Candidate, b: Candidate): boolean {
	return b.block.pageIndex === a.block.pageIndex + 1
		&& referenceLink(a.block, b.block)
		&& !boundaryHasSection(a, 'after') && !boundaryHasSection(b, 'before')
		&& unfinished(a.block.sourceText) && carriesOn(a.block, b.block, [...a.all, ...b.all])
		&& comparable(a.block, b.block) && filledTail(a.block);
}

/** A page may open in mid-sentence with a name, too: "Canon | Medical Systems". Only the page before can tell. */
function mayContinue(first: SourceBlock): boolean {
	const text = clean(first.sourceText);
	return startsContinuation(text) || !first.isReference && /^\p{Lu}/u.test(text) && !OPENS_SENTENCE.test(text);
}

/** Whether bounded adjacent-page extraction can supply missing body context. */
export function pageContinuityNeeds(blocks: SourceBlock[]): { previous: boolean; next: boolean } {
	const body = candidates(blocks);
	const first = pageHead(body), last = pageTail(body);
	return {
		previous: !!first && first.block.pageIndex > 0 && !!rects(first.block) && mayContinue(first.block) && !boundaryHasSection(first, 'before'),
		next: !!last && unfinished(last.block.sourceText) && filledTail(last.block) && !boundaryHasSection(last, 'after')
	};
}

function beforeContext(node: Node): string {
	let cursor = node.previous;
	let result = '';
	let first: Node | undefined;
	let confirmedStart = false;
	while (cursor) {
		first = cursor;
		const part = tailSentence(cursor.block.sourceText);
		result = clean(`${part.text} ${result}`);
		if (result.length > MAX_SIDE_CHARS) return '';
		if (part.hasStart) {
			confirmedStart = true;
			break;
		}
		cursor = cursor.previous;
	}
	return first && (confirmedStart || reliableStart(first)) ? result : '';
}

function reliableStart(node: Node): boolean {
	// A source sentence can begin with an uppercase name/acronym, including
	// opening quotation/parenthesis. A lower-case/numeric graph boundary alone
	// cannot establish that a negation was not on an unavailable earlier page.
	if (/^[“‘"'(\[]*\p{Lu}/u.test(clean(node.block.sourceText))) return true;
	const samePageBefore = node.all.slice(0, node.index).filter(b => b.pageIndex === node.block.pageIndex);
	if (node.block.pageIndex === 0 && !samePageBefore.some(isBody)) return true;
	for (let i = samePageBefore.length - 1; i >= 0; i--) {
		const preceding = samePageBefore[i]!;
		if (isSectionBarrier(preceding)) return true;
		if (isBody(preceding)) return false;
	}
	return false;
}

function afterContext(node: Node): string {
	let cursor = node.next;
	let result = '';
	while (cursor) {
		const part = headSentence(cursor.block.sourceText);
		result = clean(`${result} ${part.text}`);
		if (result.length > MAX_SIDE_CHARS) return '';
		if (part.hasEnd) return result;
		cursor = cursor.next;
	}
	// Reaching a bounded graph edge without a full stop leaves a partial
	// thought. Do not present that partial side as a complete semantic context.
	return '';
}

/**
 * TRACE P2 (A3): a float set at the end or the start of a page's body
 * candidates — a sidebar much narrower than the text column ("Abbreviations
 * and acronyms", 2609 p2), or a short finished note under a figure (2609 p7) —
 * is not where the page's running text stops or starts. The tail is the last
 * candidate before such floats, the head the first after them; a float that
 * carries a sentence on from the block before it is part of the flow and stays.
 */
function isFloat<T extends Candidate>(item: T, group: readonly T[], atTail: boolean): boolean {
	const widths = group.map(c => c.block.boundingBox?.width ?? 0).filter(w => w > 0).sort((a, b) => a - b);
	const median = widths.length ? widths[Math.floor(widths.length / 2)]! : 0;
	const width = item.block.boundingBox?.width ?? 0;
	if (median > 0 && width > 0 && width < median * 0.5) return true;
	// Only at the tail: the head of a page is often the short, finished end of the sentence carried over.
	return atTail && !unfinished(item.block.sourceText) && (item.block.lineRectsPdf?.length ?? 99) <= 3;
}
function pageTail<T extends Candidate>(group: readonly T[]): T | undefined {
	let i = group.length - 1;
	while (i > 0 && isFloat(group[i]!, group, true) && !samePageLink(group[i - 1]!, group[i]!)) i--;
	return group[i];
}
function pageHead<T extends Candidate>(group: readonly T[]): T | undefined {
	let i = 0;
	while (i < group.length - 1 && isFloat(group[i]!, group, false) && !samePageLink(group[i]!, group[i + 1]!)) i++;
	return group[i];
}

/** Text that is whole by itself: a box, a note, set between the two halves of a sentence. */
const whole = (c: Candidate, than?: Candidate): boolean =>
	!unfinished(c.block.sourceText) && !startsContinuation(c.block.sourceText)
	// So is a note in smaller type, which may end without a stop ("… available at the end of the article").
	|| !!than && fontSize(c.block) > 0 && fontSize(c.block) < fontSize(than.block) * 0.89;
/** Ends in the middle of a sentence at the end of a full line. */
const leftOpen = (c: Candidate): boolean => c.block.sourceText.length >= 60 && unfinished(c.block.sourceText) && filledTail(c.block);
const beginsSmall = (c: Candidate): boolean => /^\p{Ll}/u.test(clean(c.block.sourceText)) && c.block.sourceText.length >= 60;
const REACH = 4;

/**
 * The links on one page, as positions in `group`. First each block with the one after it; then a sentence left open at
 * the foot of a column with the small letter at the head of the next one, past boxes and notes that are whole by
 * themselves (3145 p2: "Essentials" under the first column).
 */
function pageLinks(group: readonly Candidate[]): Array<[number, number]> {
	const links: Array<[number, number]> = [];
	for (let i = 1; i < group.length; i++) if (samePageLink(group[i - 1]!, group[i]!)) links.push([i - 1, i]);
	const from = new Set(links.map(l => l[0])), to = new Set(links.map(l => l[1]));
	for (let i = 0; i < group.length - 2; i++) {
		if (from.has(i) || !leftOpen(group[i]!)) continue;
		for (let j = i + 2; j < group.length && j <= i + REACH && whole(group[j - 1]!, group[i]!); j++) {
			const a = group[i]!, b = group[j]!, x = a.block, y = b.block;
			if (to.has(j) || !beginsSmall(b)) continue;
			if (
				typeof x.column === 'number' && x.column >= 0 && y.column === x.column + 1 && x.pageIndex === y.pageIndex && !x.isReference && !y.isReference
				&& comparable(x, y) && !sectionBetween(a, b)
			) {
				links.push([i, j]);
				from.add(i);
				to.add(j);
			}
			break;
		}
	}
	return links;
}

/** The link from one page to the next, past what is whole by itself at the end of the one and the start of the other. */
function overPage<T extends Candidate>(before: readonly T[], after: readonly T[]): [T, T] | undefined {
	const tail = pageTail(before), head = pageHead(after);
	if (!tail || !head) return undefined;
	if (crossPageLink(tail, head)) return [tail, head];
	const linked = pageLinks(before), taken = pageLinks(after);
	let i = before.length - 1;
	while (i > 0 && before.length - i < REACH && whole(before[i]!)) i--;
	let j = 0;
	while (j < after.length - 1 && j < REACH - 1 && whole(after[j]!)) j++;
	const a = before[i]!, b = after[j]!;
	return leftOpen(a) && beginsSmall(b) && !linked.some(l => l[0] === i) && !taken.some(l => l[1] === j) && crossPageLink(a, b) ? [a, b] : undefined;
}

/** A break the words alone do not settle: a fragment left open, and what may go on with it. */
export interface Seam {
	from: SourceBlock;
	to: SourceBlock[];
}
const SEAM_TAIL = 160, SEAM_HEAD = 120, SEAM_OPTIONS = 3;
export const seamTail = (b: SourceBlock): string => clean(b.sourceText).slice(-SEAM_TAIL);
export const seamHead = (b: SourceBlock): string => clean(b.sourceText).slice(0, SEAM_HEAD);
/** A verdict is about two texts, wherever they stand: it is the same from either page. */
export const seamKey = (from: SourceBlock, to: SourceBlock): string => `${seamTail(from)}\u0000${seamHead(to)}`;
/** True: the one goes on with the other. False: it does not. Not there: the rules decide. */
export type SeamVerdicts = ReadonlyMap<string, boolean>;

/** The pages around `blocks` as candidates, in order: the one before, its own, the one after. */
function pagesAround(blocks: SourceBlock[], neighbors: { previous?: SourceBlock[]; next?: SourceBlock[] }): Candidate[][] {
	const current = candidates(blocks), page = current[0]?.block.pageIndex ?? -9;
	return [
		candidates(neighbors.previous ?? []).filter(c => c.block.pageIndex === page - 1),
		current,
		candidates(neighbors.next ?? []).filter(c => c.block.pageIndex === page + 1)
	];
}

/** What may go on with an open end: the heads of the next column, or of the next page. */
function mayFollow(a: Candidate, i: number, group: readonly Candidate[], after: readonly Candidate[]): Candidate[] {
	const fits = (b: Candidate): boolean => referenceLink(a.block, b.block) && comparable(a.block, b.block);
	const here = group.slice(i + 1).filter(b =>
		typeof a.block.column === 'number' && b.block.column === a.block.column + 1 && !sectionBetween(a, b) && fits(b)
	);
	if (here.length) return here.slice(0, SEAM_OPTIONS);
	return boundaryHasSection(a, 'after') ? [] : after.filter(b => !boundaryHasSection(b, 'before') && fits(b)).slice(0, SEAM_OPTIONS);
}

/** Every break on these pages that a sentence may go over: what the rules link, and open ends at the foot of a column. */
export function openSeams(blocks: SourceBlock[], neighbors: { previous?: SourceBlock[]; next?: SourceBlock[] } = {}): Seam[] {
	const seams: Seam[] = [], groups = pagesAround(blocks, neighbors);
	groups.forEach((group, g) => {
		const after = groups[g + 1] ?? [], links = new Map(pageLinks(group)), over = after.length ? overPage(group, after) : undefined;
		group.forEach((a, i) => {
			const linked = links.has(i) ? group[links.get(i)!] : over?.[0] === a ? over[1] : undefined;
			if (!linked && !(leftOpen(a) && columnEnd(a))) return;
			const options = [...new Set([...(linked ? [linked] : []), ...mayFollow(a, i, group, after)])].slice(0, SEAM_OPTIONS);
			if (options.length) seams.push({ from: a.block, to: options.map(o => o.block) });
		});
	});
	return seams;
}

/**
 * Neighbours are source-only and must belong to the immediately adjacent
 * pages. Contexts are returned only for the supplied current-page blocks.
 */
export function buildContinuityContexts(
	blocks: SourceBlock[],
	neighbors: { previous?: SourceBlock[]; next?: SourceBlock[] } = {},
	verdicts?: SeamVerdicts
): Map<string, ContinuationContext> {
	const current = candidates(blocks);
	const result = new Map<string, ContinuationContext>();
	if (!current.length) return result;
	const page = current[0]!.block.pageIndex;
	if (current.some(item => item.block.pageIndex !== page)) return result;
	const previous = candidates(neighbors.previous ?? []).filter(item => item.block.pageIndex === page - 1);
	const next = candidates(neighbors.next ?? []).filter(item => item.block.pageIndex === page + 1);
	const groups = [previous, current, next].map(group => group.map(item => ({ ...item } as Node)));
	for (const group of groups) {
		for (const [i, j] of pageLinks(group)) {
			group[i]!.next = group[j]!;
			group[j]!.previous = group[i]!;
		}
	}
	for (let i = 1; i < groups.length; i++) {
		const link = overPage(groups[i - 1]!, groups[i]!);
		if (link) {
			link[0].next = link[1];
			link[1].previous = link[0];
		}
	}
	if (verdicts?.size) applyVerdicts(groups, openSeams(blocks, neighbors), verdicts);
	const ids = new Map<string, number>();
	for (const node of groups[1]!) ids.set(node.block.id, (ids.get(node.block.id) ?? 0) + 1);
	for (const node of groups[1]!) {
		if (ids.get(node.block.id) !== 1) continue;
		const before = beforeContext(node), after = afterContext(node);
		if (before || after) result.set(node.block.id, { before, after });
	}
	return result;
}

function applyVerdicts(groups: readonly Node[][], seams: readonly Seam[], verdicts: SeamVerdicts): void {
	const nodes = new Map(groups.flat().map(n => [n.block, n]));
	for (const { from } of seams) {
		const a = nodes.get(from);
		if (a?.next && verdicts.get(seamKey(from, a.next.block)) === false) {
			delete a.next.previous;
			delete a.next;
		}
	}
	for (const { from, to } of seams) {
		const a = nodes.get(from), b = nodes.get(to.find(o => verdicts.get(seamKey(from, o)) === true)!);
		if (!a || !b || a.next || b.previous) continue;
		a.next = b;
		b.previous = a;
	}
}

/** Empty explicit contexts also version the identity after a neighbour failure. */
export function contextualSourceText(block: SourceBlock): string {
	const context = block.continuationContext;
	return context === undefined ?
		block.sourceText :
		JSON.stringify(['PaperMirror.source-continuity.v3', block.sourceText, context.before, context.after, ...(context.identity ? [context.identity] : [])]);
}

/**
 * TRACE P1.2: the sentence links the translator would draw, for evaluation
 * only. `pages` are the structured pages of one document, in page order; a link
 * is [earlier block id, later block id]. Same rules as buildContinuityContexts.
 */
export function continuityLinks(pages: readonly SourceBlock[][]): [string, string][] {
	const links: [string, string][] = [];
	let previous: Candidate[] = [], previousPage = -2;
	for (const blocks of pages) {
		const group = candidates(blocks), page = group[0]?.block.pageIndex ?? blocks[0]?.pageIndex ?? previousPage + 1;
		const over = page === previousPage + 1 ? overPage(previous, group) : undefined;
		if (over) links.push([over[0].block.id, over[1].block.id]);
		for (const [i, j] of pageLinks(group)) links.push([group[i]!.block.id, group[j]!.block.id]);
		previous = group;
		previousPage = page;
	}
	return links;
}
