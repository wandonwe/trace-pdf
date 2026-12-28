/**
 * Bundles every *.test.ts and runs them with Node's test runner.
 *   node scripts/test.mjs [name-part …]          this repository's tests
 *   node scripts/test.mjs --papers [name-part …] the tests over real papers: a folder outside this repository
 *                                                (TRACE_PDF_PAPERS), whose texts may not be published
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), papers = args.includes('--papers'), only = args.filter(a => !a.startsWith('--'));
const base = papers ? process.env.TRACE_PDF_PAPERS && resolve(process.env.TRACE_PDF_PAPERS) : root;
if (!base) {
	console.error('Set TRACE_PDF_PAPERS to the folder with the paper tests.');
	process.exit(1);
}
const outdir = join(root, 'build', papers ? 'tests-papers' : 'tests');
rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });
const entryPoints = ['tests/unit', 'tests/integration'].map(d => join(base, d)).filter(existsSync).flatMap(d =>
	readdirSync(d).filter(f => f.endsWith('.test.ts') && (!only.length || only.some(o => f.includes(o)))).map(f => join(d, f))
);
if (!entryPoints.length) {
	console.error('No tests found.');
	process.exit(1);
}
const { metafile } = await build({
	entryPoints,
	outdir,
	entryNames: '[name]',
	bundle: true,
	metafile: true,
	format: 'esm',
	platform: 'node',
	target: 'node20',
	inject: [join(root, 'tests', 'support', 'host.ts')],
	alias: { 'trace-pdf': join(root, 'src') },
	nodePaths: [join(root, 'node_modules')],
	loader: { '.css': 'text' },
	outExtension: { '.js': '.mjs' },
	logLevel: 'error',
	external: ['node:*']
});
const files = Object.entries(metafile.outputs).filter(([, o]) => o.entryPoint).map(([f]) => resolve(f));
process.exit(spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit', cwd: base }).status ?? 1);
