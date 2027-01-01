import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('estimateCjkCapacity scales with the rectangle and never returns absurd budgets', async () => {
	const { estimateCjkCapacity } = await import('../../src/typeset/strictPageReplacement.js');
	// A 240×120px box at 12px type ≈ 20 cols × 8 rows ≈ 152 chars.
	const cap = estimateCjkCapacity(240, 120, 12);
	assert.ok(cap >= 120 && cap <= 170, `got ${cap}`);
	assert.ok(estimateCjkCapacity(240, 240, 12) > cap, 'taller box → bigger budget');
	assert.equal(estimateCjkCapacity(0, 100, 12), 8, 'degenerate boxes floor at 8');
});

// ---------------------------------------------------------------------------
// 0.9.28 批次5: 页面基准字号 (role_min) + 用户倍率
// ---------------------------------------------------------------------------

import { bodyAnchorPt, parseFactor } from '../../src/typeset/pageLayout.js';

test('bodyAnchorPt is the robust minimum inside the median band', () => {
	// 6pt stray superscript fragment and 14pt lead-in must NOT drag the anchor
	assert.equal(bodyAnchorPt([10, 10, 9.5, 10, 6, 14, 10]), 9.5);
	assert.equal(bodyAnchorPt([]), 0);
	assert.equal(bodyAnchorPt([12]), 12);
});

test('parseFactor clamps and defaults', () => {
	assert.equal(parseFactor('1.1'), 1.1);
	assert.equal(parseFactor('9'), 1.4);
	assert.equal(parseFactor('abc'), 1);
	assert.equal(parseFactor(undefined), 1);
	assert.equal(parseFactor('0.5'), 0.7);
});

// ---- 3.1.10: 带外字号的块保留自己的字号 (Mets 2013 p2 / CAD-RADS p1 真机) --------
//
// 基准字号只统一同一档的正文。7pt 的作者单位脚注被排成 10pt 放不下;四条 7pt 脚注把基准
// 拉到 7 时,10pt 的正文整页缩成 7pt。带 = [0.8, 1.25]×基准。
test('3.1.10:严格页只对字号带内的段落套用页面基准字号', () => {
	const src = readFileSync(join(process.cwd(), 'src/typeset/strictPageReplacement.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(
		/(^|[^:])\/\/.*$/gm,
		'$1'
	);
	assert.match(src, /const inBand = anchorPt > 0 && ownPt >= anchorPt \* 0\.8 && ownPt <= anchorPt \* 1\.25;/);
	assert.match(
		src,
		/\(block\.type === 'paragraph' \|\| block\.type === 'list'\) && inBand && !isTableCellBlock\(block\) && block\.sourceRegion\?\.kind !== 'legend-item' &&\s*!block\.figureLabel\s*\? anchorPt\s*: ownPt/,
		'带外的块(脚注、表注)必须用自己的字号,不能被基准拉大或拉小'
	);
	// 一致性:带的边界与 bodyAnchorPt 选带的边界相同。
	assert.equal(bodyAnchorPt([7, 7, 7, 7, 8.5, 10, 10, 20]), 7, 'CAD-RADS p1:四条 7pt 脚注让基准落在 7');
	assert.ok(10 > 7 * 1.25, '10pt 正文在带外 → 保留 10pt,不再整页缩成 7pt');
});
