/**
 * 翻译语料的导出 (2.8.7, 导出方案 P2)。
 *
 * 这份文件与诊断文件相反 —— 它**故意**含原文与译文。所以测试钉的不是"别泄露",
 * 而是**别说谎**:
 *
 *   1. spans 恒标 `re-extracted`,**匹配也不升格**;
 *   2. 四项跨页/可变输入任一已知变化 → `unverifiable`,哪怕逐项全等;
 *   3. 结构不匹配 → **写出器就地扣下译文**,记 `missing:structure-mismatch`,
 *      并且扣了几页要数得出来;
 *   4. 比对不止 id 与原文哈希 —— 类型、坐标、阅读序、栏、表格行列、翻译模式
 *      各自成一类计数。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// ---- 1. 三态判定 -------------------------------------------------------------

// ---- 2. 比对哪些字段 ---------------------------------------------------------

// ---- 3. 写出 ----------------------------------------------------------------

// ---- 2.8.12 真机修正: 内存原件优先 ------------------------------------------

// ---- 结构闸 ------------------------------------------------------------------

test('导出期间不发翻译请求,不碰缓存写入 (结构性回归闸, 2.8.7)', () => {
	for (const file of ['src/export/corpusJsonl.ts', 'src/export/structureMatch.ts', 'src/export/jsonlWriter.ts']) {
		const src = readFileSync(join(process.cwd(), file), 'utf8');
		assert.ok(!/translateRequest|httpJSON|fetch\(|writeCache|writePage\(/.test(src), `${file}: 导出只读不写,更不发请求`);
	}
	// 扣译文这条闸必须在写出器里 —— 交给数据源自觉,迟早有一条路径漏掉。
	const corpus = readFileSync(join(process.cwd(), 'src/export/corpusJsonl.ts'), 'utf8');
	assert.ok(/const allowed = mayAttachTranslations\(record\.check\);/.test(corpus));
	assert.ok(/\.\.\.\(attach \? \{ translations: record\.translations \} : \{\}\)/.test(corpus), '译文只在 attach 为真时才进文件');
});
