// SPDX-License-Identifier: Apache-2.0
/**
 * Notes under a table or a figure: "Values are n (%).", "Abbreviations: BMI, body mass index", "HRP indicates …; LAP, …".
 * They belong to the float above them. Left as paragraphs they looked like body text, and a sentence of the column could
 * be followed into them.
 */
import type { SourceBlock } from '../types/models.js';

const NAMED = /^[*†‡]?\s*(?:(?:Foot)?notes?|Abbreviations?(?:\s+used)?)\s*[.:—–]/i;
/** Body text may begin so too: only in type smaller than the body's. */
const VALUES = /^[*†‡]?\s*(?:Values?|Data|Numbers)\s+(?:are|is|in\s+(?:parentheses|brackets)|for\s)/i;
/** One short form explained: "HU Hounsfield unit", "CAD ¼ coronary …", "HRP indicates …", "NRS, napkin-ring sign". */
const TERM = /^\p{Lu}[\p{L}\d/-]{0,7}(?:\s*[=¼,:]\s*|\s+(?:indicates?\s+)?)\p{L}[\p{L}\s-]{4,}/u;
const isCaps = (word: string): boolean => (word.match(/\p{Lu}/gu) ?? []).length >= 2;

function explainsShortForms(text: string): boolean {
	const parts = text.split(/;\s*/).filter(p => p.trim());
	return parts.length >= 2 && parts.slice(0, 4).every(p => TERM.test(p.trim()) && isCaps(p.trim().split(/[\s,=¼:]/)[0]!));
}

export function labelFloatNotes(blocks: SourceBlock[], bodySize: number): SourceBlock[] {
	if (!bodySize) return blocks;
	const isFloat = (b: SourceBlock): boolean => !!b.tableId || b.type === 'table' || b.type === 'caption' || !!b.figureLabel;
	const floats = blocks.filter(b => isFloat(b) && b.boundingBox).map(b => b.boundingBox!);
	if (!floats.length) return blocks;
	return blocks.map(b => {
		const box = b.boundingBox, size = b.fontSize ?? 0;
		if (
			(b.type !== 'paragraph' && b.type !== 'list') || b.tableId || b.isReference || b.translationMode === 'preserve' || !box || !size
			|| size > bodySize * 1.02
			|| !(NAMED.test(b.sourceText) || explainsShortForms(b.sourceText) || (size <= bodySize * 0.95 && VALUES.test(b.sourceText)))
		) return b;
		const under = floats.some(f => Math.abs(box.y - (f.y + f.height)) <= size * 3 && Math.min(f.x + f.width, box.x + box.width) - Math.max(f.x, box.x) > 0);
		if (!under) return b;
		return {
			...b,
			type: 'caption' as const,
			...(b.sourceRegion
				? {
					sourceRegion: {
						...b.sourceRegion,
						id: `page-${b.pageIndex}-caption-${b.id}`,
						kind: 'caption' as const,
						evidence: 'caption-continuation' as const
					}
				}
				: {})
		};
	});
}
