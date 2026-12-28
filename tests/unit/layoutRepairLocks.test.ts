import test from 'node:test';
import assert from 'node:assert/strict';

// 验证补锁 (2026-09-15): "禁止跨格扩展" 与 "格内遮罩不碰格线" 此前没有任何测试 ——
// 把扩边禁令整个删掉,1334 项测试照样全绿。

test('table cells never expand and their masks stay inside the cell (structural lock)', async () => {
	const { readFileSync } = await import('node:fs');
	const { join } = await import('node:path');
	const src = readFileSync(join(process.cwd(), 'src/typeset/strictPageReplacement.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(
		/(^|[^:])\/\/.*$/gm,
		'$1'
	);
	assert.match(
		src,
		/const roomFor = [\s\S]{0,160}item\.node\.hasAttribute\('data-pm-cell'\)[\s\S]{0,140}return 0;/,
		'单元格的扩边余量必须恒为 0 —— 跨格扩展是排版禁令'
	);
	assert.match(
		src,
		/const inset = block\.tableRectPdf \? Math\.min\(pxPerPoint, whole\.width \/ 4, whole\.height \/ 4\) : 0;/,
		'格内遮罩要向内缩 inset,不能盖到格线'
	);
	assert.match(
		src,
		/if \(isTableCellBlock\(block\) && block\.boundingBox\) \{\s*replaceable\.push\(block\);\s*continue;/,
		'提取期已定格的单元格直接进排版,不再二次猜结构'
	);
});
