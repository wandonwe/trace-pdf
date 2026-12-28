/**
 * Keeps the engine Apache-2.0:
 *   - every package that ships with it carries a permissive licence and is named in THIRD-PARTY-NOTICES.md;
 *   - no file holds a mark of code that may not be here: a copyleft notice, or one of the strings that identify the
 *     ported code PaperMirror contains (docs/PROVENANCE.md, "Kept out");
 *   - nothing large, binary or readable as a paper is committed (tests/fixtures holds masked text only).
 * Development tools (devDependencies) are not distributed and are only listed when copyleft.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), problems = [];
const PERMISSIVE = new Set(['Apache-2.0', 'MIT', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'Zlib', '(MIT AND Zlib)', 'CC0-1.0', 'Unlicense']);

const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages;
const notices = readFileSync(join(root, 'THIRD-PARTY-NOTICES.md'), 'utf8');
let shipped = 0;
for (const [path, p] of Object.entries(lock)) {
	if (!path || p.link) continue;
	const name = path.replace(/^.*node_modules\//, '');
	const licence = p.license ??
		(existsSync(join(root, path, 'package.json')) ? JSON.parse(readFileSync(join(root, path, 'package.json'), 'utf8')).license : undefined);
	if (p.dev || p.devOptional) {
		if (/GPL|MPL|SSPL|EUPL/i.test(String(licence))) console.log(`note: development tool ${name} is ${licence}`);
		continue;
	}
	shipped++;
	if (!PERMISSIVE.has(licence)) problems.push(`${name}: licence ${licence}`);
	if (!notices.includes(`\`${name}\``)) problems.push(`${name}: not in THIRD-PARTY-NOTICES.md`);
}

// Written in pieces, so that this file does not match itself.
const MARKS = [
	['448487', '\\.932609646'],
	['CM\\[\\^R\\]', ''],
	['GNU (?:Affero|Lesser)? ?General ', 'Public License'],
	['Mozilla ', 'Public License'],
	['formula_risk', '_score'],
	['english_', 'residue'],
	['split_short', '_lines'],
	['is_list_or', '_index_block'],
	['ttrans', 'latev3']
].map(([a, b]) => new RegExp(a + b, 'i'));
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(f =>
	f && existsSync(join(root, f))
);
for (const f of files) {
	const size = statSync(join(root, f)).size;
	if (size > 3_000_000) problems.push(`${f}: ${(size / 1e6).toFixed(1)} MB`);
	if (/\.pdf$/i.test(f)) problems.push(`${f}: a PDF`);
	if (/^(docs|scripts\/check-licenses|THIRD-PARTY|LICENSE)/.test(f) || !/\.(ts|mjs|cjs|js|css|html|json)$/.test(f) || f === 'package-lock.json') continue;
	const text = readFileSync(join(root, f), 'utf8');
	for (const m of MARKS) if (m.test(text)) problems.push(`${f}: ${m}`);
}
if (problems.length) {
	console.error(problems.join('\n'));
	process.exit(1);
}
console.log(`licences: ${shipped} shipped packages, all permissive and named; ${files.length} files without a foreign mark`);
