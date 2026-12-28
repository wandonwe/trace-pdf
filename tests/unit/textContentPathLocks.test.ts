/**
 * 不依赖渲染的抽取路径 (2.9.7, 真机第九轮)。
 *
 * ## 为什么这条路是正解
 *
 * 两个决定性的数字:
 *
 *   `charsPath: { "threw:EXTRACTION_FAILED/present": 97 }`
 *      —— fork 的私有 `getPageData` **方法在**(`present`),但 97/97 页调用都失败。
 *         路径 1 从来就没通过。
 *   `textContentApi: "available"`
 *      —— 标准 PDF.js 的 `getPage()` 可用。
 *
 * 于是插件一直只剩 DOM 文本层一条路,而**文本层只对 PDF.js 正在渲染的那几页存在**。
 * 2.9.0–2.9.6 七个版本(释放记账、事件补回、原因分流、距离闸、两套重试预算……)
 * 全都是在给这个固有属性打补丁。`getTextContent()` 走 worker 的解析结果,
 * **任何页随时可读** —— 从根上不需要那些补丁。
 *
 * ## 这个文件盯什么
 *
 * 新代码只有一处真正的新逻辑:`transform` → 包围盒。建块之后的每一步都与文本层
 * 路径共用同一个实现(`blocksFromSpanPage`),所以 37 个布局快照就是下游的回归
 * 测试;这里只需把几何算对,并钉住"两条路共用一份实现"这件事。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string): string => readFileSync(join(process.cwd(), p), 'utf8');

// ---- 1. transform → 包围盒 ----------------------------------------------------

// ---- 2. 路径顺序: 不依赖渲染的那条要排在前面 ----------------------------------

// ---- 3. 2.9.9: 穿过 Xray ------------------------------------------------------
//
// 2.9.7 上线后的真机:`extractPath` **一次 `text-content` 都没有**,
// `textContentMs` 整轮只有 **5 ms / 21 页** —— 它在 `getPage` 之后、
// `getTextContent` 之前就退出了。
//
// 三件事指向同一条边界:
//   - `getTextLayerItems` 一直能用 —— 走的是 DOM,DOM 有完整 Xray 支持;
//   - `getPageData` typeof 为 function,但 97/97 页调用都抛错;
//   - `getPage` 探针说 available,而 `getTextContent` 在那个视角下不可见。
//
// **凡是走 JS 对象方法的路都不通,走 DOM 的路都通。** 而这个代码库从头到尾
// 没有一处 `wrappedJSObject` —— 从来没穿过 Xray。

// ---- 4. 2.10.1: 下伸部必须被盖住 ---------------------------------------------
//
// 真机 2.10.0 的截图:作者名单那种标点密集的段落,原文被遮罩盖住之后,
// **每一行的逗号分号尾巴从遮罩下沿漏出来**,在译文页上留下一片规则排布的小点。
// 遮罩自己的 padding 补不了 —— 它按字号 8% 算、上限 3px,而下伸部约 0.22em,
// 小字号下差一个数量级。错的是矩形,不是遮罩。

test('建块、阅读序、表格、区域合并只在 structureSpanPage 一处串起来 (2.9.7)', () => {
	const pipeline = read('src/structure/pagePipeline.ts');
	assert.equal((pipeline.match(/buildBlocksFromSpans\(/g) ?? []).length, 1);
	assert.ok(/orderBlocksForReading\(/.test(pipeline) && /structureTableCells\(/.test(pipeline) && /finalizePageRegions\(/.test(pipeline));
});
