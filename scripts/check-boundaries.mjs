/**
 * The engine stays independent of its hosts:
 *   - no source file names a host's API (Zotero, Gecko, WebKit message handlers), outside comments;
 *   - only src/typeset uses the DOM;
 *   - no import leaves src/ except the packages in DEPENDENCIES;
 *   - no import cycle that runs code.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), src = join(root, 'src');
const DEPENDENCIES = new Set(['pdf-lib', '@pdf-lib/fontkit']);
const HOST = /(?<![.\w$'"])(?:Zotero|Services|IOUtils|PathUtils|ChromeUtils|Components|Cc|Ci|Zotero_Tabs)\s*[.[?]|\bwrappedJSObject\b|\bmessageHandlers\b/;
const DOM = /(?<![.\w$'"])(?:document|window)\s*\.|\bcreateElement(?:NS)?\s*\(/;

const files = readdirSync(src, { recursive: true }).filter(f => f.endsWith('.ts')).map(f => join(src, f));
const problems = [], graph = new Map();
for (const file of files) {
	const name = relative(root, file).replace(/\\/g, '/');
	const text = readFileSync(file, 'utf8');
	const code = text.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '');
	if (!text.startsWith('// SPDX-License-Identifier: Apache-2.0\n')) problems.push(`${name}: no SPDX header`);
	if (HOST.test(code)) problems.push(`${name}: names a host API (${HOST.exec(code)[0]})`);
	if (!name.startsWith('src/typeset/') && DOM.test(code)) problems.push(`${name}: uses the DOM (${DOM.exec(code)[0]})`);
	const edges = [];
	for (const [, typeOnly, , spec] of code.matchAll(/^(?:import|export)\s+(type\s+)?((?:[^'";]*?\sfrom\s+)?)['"]([^'"]+)['"]/gm)) {
		if (!spec.startsWith('.')) {
			if (!DEPENDENCIES.has(spec)) problems.push(`${name}: imports ${spec}`);
			continue;
		}
		const target = resolve(dirname(file), spec.replace(/\.js$/, '.ts'));
		if (!files.includes(target)) problems.push(`${name}: ${spec} is outside src/`);
		if (!typeOnly) edges.push(target);
	}
	graph.set(file, edges);
}
const state = new Map(), path = [];
const visit = file => {
	if (state.get(file) === 'done') return;
	if (state.get(file) === 'open') {
		return void problems.push(`import cycle: ${path.slice(path.indexOf(file)).concat(file).map(f => relative(src, f)).join(' → ')}`);
	}
	state.set(file, 'open');
	path.push(file);
	graph.get(file)?.forEach(visit);
	path.pop();
	state.set(file, 'done');
};
files.forEach(visit);
if (problems.length) {
	console.error(problems.join('\n'));
	process.exit(1);
}
console.log(`boundaries: ${files.length} files, no host API, no foreign import, no cycle`);
