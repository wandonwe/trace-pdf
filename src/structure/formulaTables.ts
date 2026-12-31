// SPDX-License-Identifier: Apache-2.0
/**
 * TRACE P2 (A6) · a "table" that is really an aligned display formula.
 *
 * Display mathematics set in aligned columns (3200, a mathematics book) is
 * found as a table: every operator and sub-expression becomes a cell, the text
 * cells go to the translator one by one, and fragments such as "logSn∗ =" come
 * back unchanged and are marked untranslated. When nearly every cell of a table
 * is a formula fragment, the table is aligned mathematics: its fragment cells
 * are kept in the source language, any sentence among them is still translated. Where nothing but mathematics
 * is in it, and nothing says that it is a table, it stops being one: its pieces are formulas of the page.
 */
import type { SourceBlock } from '../types/models.js';
import { isTableCaptionAnchor } from './tableGuard.js';

/** Function names that are not words; a name may run straight into its argument ("logSn", "logb"). */
const MATH_NAMES =
	/\b(?:log|ln|lg|exp|sin|cos|tan|cot|sinh|cosh|tanh|arcsin|arccos|arctan|lim|liminf|limsup|max|min|sup|inf|det|var|cov|mod|arg|deg|dim|ker|gcd|lcm|Pr|tr|sgn|diag|erf)(?![a-z]{2})/g;
/** Short connective words that sit inside displayed formulas. */
const MATH_WORDS = /\b(?:for|all|and|if|or|iff|a\.s|i\.i\.d|as|then|with)\b/gi;
const MATH_CHAR = /[=<>≤≥≠≈∼≃≡∈∉⊂⊆∪∩∑∏∫∂∇∞→←↔⇒⇔±×÷·∗√^_|‖()[\]{}+\-−/\p{Script=Greek}]/u;

/** A cell that is a piece of a formula: no run of three or more Latin letters once function names are taken out. */
export function isFormulaFragment(text: string): boolean {
	const t = text.trim();
	if (!t) return false;
	const rest = t.replace(MATH_NAMES, ' ').replace(MATH_WORDS, ' ');
	// A word: three lower-case letters, or a capital and two lower-case ("tXi" is not one).
	if (/[a-z]{3,}|[A-Z][a-z]{2,}/.test(rest)) return false;
	return MATH_CHAR.test(t) || t.length <= 4;
}

export const FORMULA_TABLE_SHARE = 0.6;
export const MATH_OPERATOR_SHARE = 0.15;
const MATH_OPERATOR = /[=∑∏∫∂∇√→←↔⇒⇔∈∉⊂⊆∪∩≡≈∼]/u;

const NUMBER = String.raw`[-+−]?\d[\d.,]*\s*%?`;
/** A number of a table, with or without its comparator ("0.81", "= 0.81", "12%"). "(4.100)" is an equation's number. */
const VALUE = new RegExp(String.raw`^[=<>≤≥≈~±]?\s*${NUMBER}$`, 'u');
/** What was measured, and its number: "AUC = 0.80", "P < .001", "OR = 1.4 (1.1–1.8)". "OR = a/b" is an equation. */
const STATISTIC = new RegExp(String.raw`^(?:[A-Z][A-Za-z]{1,5}|[NnPp])\s*[=<>≤≥≈]\s*(?:${NUMBER}|\.\d+)(?:\s*[(\[][\d\s.,;%–−-]+[)\]])?$`, 'u');
/** A cell that says something about its own table, not about algebra. */
const isRecord = (t: string): boolean => STATISTIC.test(t) || /^[A-Z]{3,}$/.test(t);

/** An operator and something it is applied to: "H(X) =", "∑ p(x)"; not "= 0.81". */
const isEquation = (t: string): boolean => MATH_OPERATOR.test(t) && /\p{L}/u.test(t) && !STATISTIC.test(t);

/** "(12.3)" at the right end of a row that holds an equation. In a table it is a spread, with a number before it. */
const EQUATION_NUMBER = /^\(\d{1,3}[.:]\d{1,3}[a-z]?\)$/;
function hasNumberedEquation(cells: readonly SourceBlock[]): boolean {
	return cells.some(n => {
		if (!EQUATION_NUMBER.test(n.sourceText.trim())) return false;
		const row = cells.filter(c => c !== n && c.tableRow === n.tableRow && c.sourceText.trim());
		return row.length > 0 && row.every(c => (c.tableCol ?? 0) < (n.tableCol ?? 0)) && row.some(c => isEquation(c.sourceText.trim()));
	});
}

/**
 * Aligned equations and no table: found by the alignment of its text alone, without a caption above or below it,
 * nearly all of it pieces of formulas, and not a list of numbers.
 */
function isEquationArray(cells: readonly SourceBlock[], captions: readonly SourceBlock[]): boolean {
	if (cells.some(c => c.tableSource === 'border')) return false;
	const texts = cells.map(c => c.sourceText.trim()).filter(Boolean);
	const words = texts.filter(t => !isFormulaFragment(t) || isRecord(t)).length;
	// An equation with its number at the end of the row is no row of a table, whatever text runs round it.
	if ((words > 2 || words > texts.length * 0.2) && !(hasNumberedEquation(cells) && words <= texts.length * 0.5)) return false;
	if (!texts.some(isEquation) || texts.filter(t => VALUE.test(t)).length > texts.length * 0.5) return false;
	const boxes = cells.flatMap(c => (c.boundingBox ? [c.boundingBox] : []));
	if (boxes.length < cells.length) return false;
	const left = Math.min(...boxes.map(b => b.x)), right = Math.max(...boxes.map(b => b.x + b.width));
	const top = Math.min(...boxes.map(b => b.y)), bottom = Math.max(...boxes.map(b => b.y + b.height));
	const sizes = cells.map(c => c.fontSize ?? 0).filter(n => n > 0).sort((a, b) => a - b);
	const reach = (sizes[sizes.length >> 1] ?? 10) * CAPTION_REACH;
	return !captions.some(({ boundingBox: c }) =>
		!!c && Math.min(right, c.x + c.width) > Math.max(left, c.x) - reach / 4 && top - (c.y + c.height) <= reach && c.y - bottom <= reach
	);
}
/** The right-hand side of an equation, a limit run into its letter ("= nlim→∞"): no text of the page. */
const GOES_ON = /^[=≤≥≠≈≡∈⇒→](?!.*\p{Ll}{5})/u;
/** How far a table's caption may stand from it, in type sizes: a line of units or a note may be between them. */
const CAPTION_REACH = 8;

export function withoutTable(b: SourceBlock): SourceBlock {
	const out = { ...b };
	for (const key of Object.keys(out) as (keyof SourceBlock)[]) if (/^table[A-Z]/.test(key)) delete out[key];
	if (out.sourceRegion?.kind === 'table-cell') delete out.sourceRegion;
	return out;
}

export function preserveFormulaTables(blocks: SourceBlock[]): SourceBlock[] {
	const groups = new Map<string, SourceBlock[]>();
	for (const b of blocks) {
		if (b.tableId === undefined) continue;
		groups.set(b.tableId, [...(groups.get(b.tableId) ?? []), b]);
	}
	const formulaTables = new Set<string>(), arrays = new Set<string>();
	const captions = blocks.filter(b => b.tableId === undefined && isTableCaptionAnchor(b.sourceText, b.type));
	for (const [id, cells] of groups) {
		const filled = cells.filter(c => c.sourceText.trim());
		if (filled.length < 2) continue;
		const fragments = filled.filter(c => isFormulaFragment(c.sourceText) && !isRecord(c.sourceText.trim())).length;
		// Mathematics, not data: a data table is full of short numbers too ("67.73 (14.58)", "<0.001",
		// "COR", "BMI (kg/m²)"), so a quarter of its cells must carry an operator of algebra — an
		// equals sign, a sum, an arrow, membership. Comparators and ± are left out: data tables use them.
		const algebra = filled.filter(c => MATH_OPERATOR.test(c.sourceText) && !isRecord(c.sourceText.trim())).length;
		const numbered = hasNumberedEquation(filled);
		if ((fragments / filled.length >= FORMULA_TABLE_SHARE || numbered) && algebra / filled.length >= MATH_OPERATOR_SHARE) {
			formulaTables.add(id);
			if (isEquationArray(filled, captions)) arrays.add(id);
		}
	}
	if (!formulaTables.size) return blocks;
	// Only the fragments are kept in the source language; a sentence set among them ("Adding these n
	// inequalities and using the chain rule, we obtain") is still translated.
	return blocks.map(b => {
		if (b.tableId === undefined || !formulaTables.has(b.tableId)) return b;
		const array = arrays.has(b.tableId), own = array ? withoutTable(b) : b;
		return isFormulaFragment(b.sourceText) || array && GOES_ON.test(b.sourceText.trim())
			? { ...own, translationMode: 'preserve', preserveReason: 'display-formula' }
			: own;
	});
}
