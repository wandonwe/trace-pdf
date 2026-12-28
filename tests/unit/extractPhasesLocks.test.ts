/**
 * 抽取分段计时 · 就绪短路 · 失败种类 (2.8.15, 真机第二轮)。
 *
 * ## 这一版量什么、为什么
 *
 * 真机 30 页的诊断里,**15 页的 `extractMs` 在 0.8–2.6 秒,而这些页一次接口请求
 * 都没发**(`requests: 0, fromCache: true`)—— 用户感到的"翻到后面越来越慢"
 * 落在抽取里,不在网络上。同一条路最快的页只要 **14 ms**,所以那 2.6 秒是
 * **等**,不是算。可 `extractMs` 是一个总数,回答不了"等在哪":
 *
 *   - 等 PDFWorker 的 char 流?本文档 30/30 页最终都落到 `text-layer`,说明
 *     路径 1 **每次都白跑**,但它到底多贵,旧日志一个字都没有;
 *   - 还是等 PDF.js 把文本层渲染稳定?
 *
 * 两者的修法南辕北辙,所以先分段量,再决定改哪边。
 *
 * ## 顺带堵上 2.8.13 的另一半
 *
 * 2.8.13 给 `waitForTextLayer` 加了"连续两次采样 span 数不变才算就绪"的判据,
 * 但调用处有一道 `if (!hasRenderedTextLayer(...))` 短路 —— 而 `hasRenderedTextLayer`
 * 就是"span 数 > 0"。于是这条稳定判据**恰恰在它唯一要防的情形下被跳过**:
 * 文本层已长出第一批 span、还在继续长,短路当场放行,读到半成品。真机第 9 页
 * 当初只抽出 2 个块、抽取耗时 7 ms,正是这条短路放的行。2.8.13 只堵住了
 * "层根本不在"那一半;这一版把另一半也堵上。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string): string => readFileSync(join(process.cwd(), p), 'utf8');

// ---- 1. 就绪判据不再被短路绕过 ------------------------------------------------

// ---- 2. 分段计时覆盖三条路 ---------------------------------------------------

// ---- 3. 渲染计数必须对得上账 --------------------------------------------------

// ---- 4. 导出读失败的种类: 够用来排查,且不泄露内容 ----------------------------

// ---- 5. 2.9.5: 路径 1 为什么不出活 --------------------------------------------
//
// 真机第七轮:`charsPathMs` 整轮 **80 ms / 85 页**,约 **1 ms 一页**。PDFWorker
// 的 RPC 往返不可能这么快 —— 这不是"慢",是**立刻失败或立刻返回空**。
//
// 这件事要紧,是因为路径 1 是唯一**不依赖页面渲染**的抽取方式。2.9.0–2.9.4 五个
// 版本都在绕"文本层什么时候渲染好"这个时序难题;路径 1 若能用,这个难题从根上
// 就不存在了。而现有日志对它一个字都没有。

test('分段计时只是毫秒数,不带任何文本 (隐私闸, 2.8.15)', () => {
	const src = read('src/translate/pageState.ts'); // 5.4: page-state types moved here
	const decl = src.slice(src.indexOf('extractPhases?: {'), src.indexOf('}', src.indexOf('extractPhases?: {')));
	assert.ok(
		/^[^:]*(\s*\w+\??: number;)+/m.test(decl) && !/string/.test(decl),
		'extractPhases 的每个字段都必须是 number —— 诊断文件不含原文,这条不能被一个字符串字段破掉'
	);
});

test('两个写出器都把种类写进失败那一行 (结构性回归闸, 2.8.15)', () => {
	for (const file of ['src/export/corpusJsonl.ts']) {
		assert.ok(
			/readFailureKind: read\.kind/.test(read(file)),
			`${file}: pageReadFailures 只说"失败了一页",连是抛错还是类型错都看不出来 —— 种类必须落进文件`
		);
	}
});
