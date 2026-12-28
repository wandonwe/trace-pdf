/**
 * 释放 ≠ 消失 (2.9.0, 真机第三轮)。
 *
 * ## 真机证据
 *
 * 51 页的那一轮诊断里,**第 36、41、45 页不在 scope 里** —— 不是标成失败,是整行
 * 不见,而它们两侧的页都正常处理过。同一份文件里 `attemptErrors.CANCELLED = 36`。
 * 用户看到的是这几页一片英文,而诊断文件里连一行记账都没有。
 *
 * ## 根因
 *
 * 代码里有**五处**把页状态从 `this.pages` 里删掉,然后指望"用户翻过去时自然会
 * 重抽":抽取僵尸、抽取超时、文本层未渲染(2.8.13)、导航取代、请求取消。
 * 每一处都只写一行日志。于是:
 *
 *   - 页从 `exportScope()` 里消失 —— 违反本项目第一天就定下的「不许静默漏页」;
 *   - 那个指望本身有个洞: **单向顺读时用户只经过这一页一次**。释放若发生在他
 *     已经走过之后,就再也没有第二次 —— 这一趟永远不译。
 *
 * ## 这一版钉两条
 *
 *   1. 五处删除统一走 `releasePage`,释放过的页**留在导出清单里**,带原因与次数;
 *   2. 每次翻页把近处释放过的页**主动补回**,且**有界**(MAX_RELEASES)——
 *      到次数就停下并如实标 `exhausted`,不无限重试、也不无声耗着。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// ---- 1. 记账: 释放过的页必须留在导出清单里 ------------------------------------

// ---- 2. 补回: 不能只指望"用户翻过去" ------------------------------------------

// ---- 3. 有界: 绝不无限重试 ----------------------------------------------------

// ---- 4. 结构闸: 五处删除必须全都走同一个出口 ----------------------------------

// ---- 5. 2.9.2: 事件驱动补回,别再靠翻页去猜 ------------------------------------
//
// 2.9.1 让抽取遇到"没渲染"时立刻放手,抽取人均 864 ms → 139 ms;但同一份日志里
// `text-layer-not-rendered` 释放 **29 → 52**、`releasedPending` **8 → 27**、
// 21 页 `exhausted`。原因很直白: **预取本来就发生在页面渲染之前** —— 以前那
// 2.5 秒干等里 PDF.js 常常正好把页渲染完,于是歪打正着;不等了,预取就必然落空。
//
// 靠翻页轮询补回是在**猜**"现在渲染好了吗",猜错要付一次配额。而 PDF.js 自己
// 会在渲染完文本层时发 `textlayerrendered` —— 那是确定的信号,不是猜。

// ---- 6. 2.9.2: 中间的洞必须自己跳出来 ----------------------------------------

// ---- 7. 2.9.3: 事件补回与导航取消别再打架 -------------------------------------
//
// 2.9.2 真机 103 页那轮,尾部第 88–93 页释放了 **5–11 次**,原因多为 `cancelled`;
// `attemptErrors.CANCELLED` 涨到 58/174(33%),`segmentHitRate` 从 0.851 掉到
// 0.479。那不是重试,是**抖动**: 用户在末尾来回滚动 → cancelExcept 撤掉离开窗口
// 的任务 → 释放(cancelled)→ 滚动中 `textlayerrendered` 对刚离开的页照样发 →
// 事件补回又把它拉起来 → 又被撤掉。
//
// 两类释放的语义本来就不同:
//   `text-layer-not-rendered` = "当时看不见",渲染完就该立刻重来;
//   `cancelled` / `navigation-superseded` = "**用户已经不在这页了**"。

// 5.2 (audit AH-3): the two source-text checks that stood here — the event
// retry's conditions and the per-gate counters — are covered by the behaviour
// tests around them and by 「每一道闸的计数」 below.

test('页状态的删除只剩两个合法出口: releasePage 与用户重译 (结构性回归闸, 2.9.0)', () => {
	const raw = readFileSync(join(process.cwd(), 'src/translate/translationManager.ts'), 'utf8');
	// 注释里提到这个调用是可以的(本文件的注释就在讲它),只数**语句**:
	// 行首缩进后直接是它,且这一行不是注释。
	const src = raw.split('\n').map(line => /^\s*(\*|\/\/)/.test(line) ? '' : line).join('\n');
	// `this.pages.delete(` 允许出现的地方只有两处: releasePage 自己,和
	// retranslatePage(用户亲手发起的重置,不是"释放等重试")。
	const sites = [...src.matchAll(/this\.pages\.delete\(/g)].map(m => m.index!);
	assert.equal(sites.length, 2, '多出来的每一处裸 delete 都是一页可能从诊断里凭空消失 —— 真机第 36/41/45 页就是这么没的');
	const funnel = src.indexOf('private releasePage(');
	const funnelEnd = src.indexOf('\n\t}', funnel);
	const inFunnel = sites.filter(i => i > funnel && i < funnelEnd).length;
	assert.equal(inFunnel, 1, '其中一处必须在 releasePage 里');
	// 另一处在用户重译里,且必须同时清掉释放计数。
	assert.ok(/this\.unstableFired\.delete\(pageIndex\);[\s\S]{0,200}this\.released\.delete\(pageIndex\);/.test(src), '用户重译要清掉释放计数');
});

test('补回有界、低优先级、不与当前页抢 (结构性回归闸, 2.9.0)', () => {
	const src = readFileSync(join(process.cwd(), 'src/translate/translationManager.ts'), 'utf8');
	const fn = src.slice(src.indexOf('private retryReleasedPages()'), src.indexOf('\n\t}', src.indexOf('private retryReleasedPages()')));
	assert.ok(/record\.count >= MAX_RELEASES/.test(fn), '必须有次数闸');
	assert.ok(/Math\.abs\(pageIndex - this\.currentPage\) > RELEASE_RETRY_RADIUS/.test(fn), '必须有距离闸');
	assert.ok(/PRIORITY\.RELEASED_RETRY/.test(fn) && /foreground: false/.test(fn), '补回是最低优先级的后台工作 —— 绝不跟当前页抢');
	assert.ok(/this\.pages\.has\(pageIndex\) \|\| this\.scheduler\.isScheduled/.test(fn), '已经被别的路径接手的页不重复入队');
	// 顺序: 补回必须排在预取之后,否则它会占掉预取的位置。
	const setCurrent = src.slice(src.indexOf('setCurrentPage(pageIndex: number): void'));
	assert.ok(setCurrent.indexOf('this.retryReleasedPages();') > setCurrent.indexOf('this.schedulePrefetch();'), '补回排在预取之后');
});
