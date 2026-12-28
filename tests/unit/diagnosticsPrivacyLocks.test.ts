import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// ---- 请求级时序 (2.11.0) ------------------------------------------------------
//
// 2.10.2 真机:同一档输入大小的页,翻译阶段耗时从 **248 ms 到 28136 ms**
// (差 113 倍),而 `queuedMs` 在每一个慢页上都是 0、`rateLimited` 与 `timeouts`
// 全是 0。`queuedMs` 量的是"从 ensurePage 到调度器把这页跑起来",**不含请求闸
// 的等待** —— `requestGate.run` 在 try 之前 await 取名额,那一段谁也没记。
// 于是「等名额」与「等服务端」分不开。这一组字段就是来分开它们的。

test('第五批只加计量、不改行为: 缓存与补译路径原样 (结构性回归闸, 2.8.4)', () => {
	const src = readFileSync(join(process.cwd(), 'src/cache/cacheManager.ts'), 'utf8');
	// 计量只能出现在写盘成功之后与失败分支里,不能掺进"写什么/写到哪"的决策。
	const write = src.slice(src.indexOf('export async function writePage('), src.indexOf('/**\n * 段落级缓存 read'));
	assert.ok(/writeStats\.pageWrites\+\+;/.test(write));
	assert.ok(!/if \(writeStats/.test(src), '计量绝不参与任何分支判断 —— 那就不是"只量"了');
	// 真的分片会带来"按哈希选文件"的逻辑;注释里提到"分片"是说明动机,不算实现。
	assert.ok(!/shardOf|shardPath|segmentsPath\([^)]*shard/.test(src), '第五批不做分片,先量再改');
	assert.equal(src.split('await platform().files.writeJSON(').length - 1, 2, '仍然是页缓存 + 段落库两处整体写盘,没有引入新的写盘路径');
});

test('请求级时序只有数字与布尔,不含任何文本 (2.11.0)', () => {
	// 5.4: the page-state types live in pageState.ts.
	const src = readFileSync(join(process.cwd(), 'src/translate/pageState.ts'), 'utf8');
	const decl = src.slice(src.indexOf('export interface RequestTiming {'), src.indexOf('}', src.indexOf('export interface RequestTiming {')));
	const fields = [...decl.matchAll(/^\t(\w+):\s*([\w[\]]+);/gm)].map(m => [m[1]!, m[2]!]);
	assert.ok(fields.length >= 9, '字段应齐全');
	// 2.11.1: `provider` 是这一组里唯一的字符串,而且是**有意**加的 ——
	// 2.11.0 的数据答了「慢在等名额还是等服务端」(全在 sendMs),却答不了
	// 「是不是同一个引擎在服务」。服务商 id 是枚举,summary 里本来就按 id 导出。
	// 例外只此一个,且必须过形状闸;其余一律只许数字与布尔。
	const STRING_ALLOWED = new Set(['provider']);
	for (const [name, type] of fields) {
		if (STRING_ALLOWED.has(name!)) {
			assert.equal(type, 'string', `${name} 应为枚举形状的字符串`);
			continue;
		}
		assert.ok(
			type === 'number' || type === 'boolean',
			`${name} 是 ${type} —— 除白名单外只许数字和布尔,一旦放进字符串,` + '模型名、lane 名、端点乃至原文片段迟早会顺着它流进导出'
		);
	}
});

test('服务商 id 过形状闸,自由文本进不了导出 (2.11.1)', () => {
	const src = readFileSync(join(process.cwd(), 'src/translate/translationManager.ts'), 'utf8');
	assert.ok(/function sanitizeProviderId\(lane: string\): string \{/.test(src));
	assert.ok(
		/\/\^\[a-z0-9-\]\{1,32\}\$\/\.test\(lane\) \? lane : 'other'/.test(src),
		'lane 是运行期拼出来的字符串 —— 哪天带上 @端点 或 #网关主机名,' + '就会把端点带进一份"可以放心贴进 issue"的诊断(2.8.6 已经为 endpointHost 付过一次)'
	);
	assert.ok(/provider: sanitizeProviderId\(lane\)/.test(src), '写入时必须走这道闸,不能直接塞 lane');
});

test('门内等待与实际发送分开量 (2.11.0)', () => {
	const gate = readFileSync(join(process.cwd(), 'src/translate/requestGate.ts'), 'utf8');
	const run = gate.slice(gate.indexOf('\tasync run<T>('), gate.indexOf('\tprivate acquire('));
	// gateMs 必须在 acquire **前后**各取一次时间 —— 在 acquire 之后才开始计时,
	// 量到的就永远是 0,正是 queuedMs 现在的毛病。
	assert.ok(/const askedAt = Date\.now\(\);[\s\S]*await this\.acquire\(/.test(run), '取名额之前就要开始计时');
	assert.ok(/const gateMs = Date\.now\(\) - askedAt;/.test(run));
	assert.ok(/const sentAt = Date\.now\(\);[\s\S]*return await fn\(\)/.test(run), '发送耗时从拿到名额之后算起');
	// 在飞数要在**取名额之前**读 —— 取到之后读就把自己算进去了。
	const before = run.indexOf('const inFlightAtStart');
	assert.ok(before > 0 && before < run.indexOf('await this.acquire('), 'inFlightAtStart 必须在 acquire 之前读');
	assert.ok(/catch \{/.test(run.slice(run.indexOf('probe?.('))) || /try \{\s*probe\?\./.test(run), '观测不该把请求带崩');
});

test('时序进导出,且无请求时不写空数组 (2.11.0)', () => {
	const src = readFileSync(join(process.cwd(), 'src/translate/translationManager.ts'), 'utf8');
	const types = readFileSync(join(process.cwd(), 'src/translate/pageState.ts'), 'utf8');
	assert.ok(/requestTimings\?: RequestTiming\[\];/.test(types), '要在 PageDiagnostics 上');
	assert.ok(
		/\.\.\.\(metrics\.requestTimings\.length \? \{ requestTimings: metrics\.requestTimings \} : \{\}\)/.test(src),
		'不进导出就等于没量;但没有请求的页不该塞一个空数组'
	);
	assert.ok(/if \(metrics\.requestTimings\.length < 40\)/.test(src), '要有上限,别让一页的异常重试把导出撑爆');
});

test('只有成功的请求进吞吐统计 (2.12.0)', () => {
	// 快速失败的引擎看上去会很"快":一个一直 4xx 的服务 sendMs 极小。
	// 不设这道门,加权会把页越分越多给一个一直在失败的服务。
	const src = readFileSync(join(process.cwd(), 'src/translate/translationManager.ts'), 'utf8');
	assert.ok(/let succeeded = false;/.test(src), '要有成功标记');
	assert.ok(/succeeded = true;\n\t{6,}return r;/.test(src) || /succeeded = true;/.test(src), '只有拿回响应才置位');
	assert.ok(/if \(succeeded && t\.sendMs > 0 && promptChars > 0\) \{/.test(src), '累计吞吐必须由 succeeded 把门 —— 去掉它,失败越快的引擎分到的页越多');
	const acc = src.slice(src.indexOf('if (succeeded &&'), src.indexOf('});', src.indexOf('if (succeeded &&')));
	assert.ok(/providerSuccess\.set/.test(acc));
});
