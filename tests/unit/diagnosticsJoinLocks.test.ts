import { test } from 'node:test';
import assert from 'node:assert/strict';

// ---- 3.1.6: 回声块 = 原文即译文,记 preserved/echo,不算未放回 ---------------

test('3.1.6:严格页在 too-small 门槛之前就把回声块放过 —— 原文留在页上即正确', async () => {
	const { isEcho } = await import('../../src/typeset/strictPageReplacement.js');
	assert.equal(isEcho('P1/P2/P3/P4', 'P1/P2/P3/P4'), true);
	assert.equal(isEcho('P1/P2/P3/P4', 'p1 / p2 / p3 / p4'), true, '大小写、空白、标点不算差异');
	assert.equal(isEcho('ACS unlikely', 'ACS 不太可能'), false);
	const { readFileSync } = await import('node:fs');
	const { join } = await import('node:path');
	const src = readFileSync(join(process.cwd(), 'src/typeset/strictPageReplacement.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(
		/(^|[^:])\/\/.*$/gm,
		'$1'
	);
	const echo = src.indexOf("skipped.push({ id: block.id, reason: 'echo' })");
	const small = src.indexOf("skipped.push({ id: block.id, reason: 'too-small' })");
	assert.ok(echo > 0 && small > echo, '回声判定必须排在 too-small 之前,否则回声的短标签仍被计成放弃');
});
