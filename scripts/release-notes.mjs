/** The changelog's entry for the version in package.json. */
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const entry = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split(/^## /m).find(s => s.startsWith(version));
if (!entry) throw new Error(`CHANGELOG.md has no entry for ${version}`);
console.log(entry.replace(/^.*\n/, '').trim());
