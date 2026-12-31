// SPDX-License-Identifier: Apache-2.0
/**
 * Some publishers' symbol fonts say "¼" where the page shows an equals sign, "þ" for plus, "ð" and "Þ" for brackets.
 * A reader saw "P ¼ 0.011", and equations were not known for what they are. Such a sign comes as a run of its own, for it
 * is set in another font than the words beside it; a real "¼" or an Icelandic word is part of the run around it.
 */
const SIGNS: Record<string, string> = { '¼': '=', 'þ': '+', 'ð': '(', 'Þ': ')' };
const ONLY_SIGNS = /^[¼þðÞ\s\u0000-\u001f.,;:()[\]]*$/;

interface Run {
	text: string;
	rect: readonly number[];
}
const sameLine = (a: Run, b: Run): boolean => {
	const size = Math.max(a.rect[3]! - a.rect[1]!, b.rect[3]! - b.rect[1]!);
	return Math.abs((a.rect[1]! + a.rect[3]!) / 2 - (b.rect[1]! + b.rect[3]!) / 2) < size * 0.5;
};

/** A quarter that happens to stand alone: "1" | "¼", "¼" | "of the patients". */
function isQuarter(runs: readonly Run[], i: number): boolean {
	const before = runs[i - 1], after = runs[i + 1];
	return !!before && sameLine(before, runs[i]!) && /\d\s*$/.test(before.text) && !(after && sameLine(after, runs[i]!) && /^\s*[-−]?\d/.test(after.text))
		|| !!after && sameLine(after, runs[i]!) && /^\s*of\b/.test(after.text);
}

export function readSymbolRuns<T extends Run>(runs: readonly T[]): T[] {
	return runs.map((run, i) => {
		if (!/[¼þðÞ]/.test(run.text) || !ONLY_SIGNS.test(run.text)) return run;
		if (run.text.trim() === '¼' && isQuarter(runs, i)) return run;
		return { ...run, text: run.text.replace(/[¼þðÞ]/g, c => SIGNS[c]!) };
	});
}
