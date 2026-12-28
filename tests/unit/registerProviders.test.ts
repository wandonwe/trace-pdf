import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getProvider, listProviders, registerProviders } from '../../src/translate/providers/registry.js';
import type { TranslationProvider } from '../../src/translate/providers/types.js';

test('a host adds services of its own: first in the list, the fallback, and never twice', () => {
	const before = listProviders().length, fallback = getProvider('nobody').id;
	assert.equal(fallback, 'anthropic');
	const own = { ...getProvider('deepl'), id: 'house' } as TranslationProvider;
	registerProviders([own]);
	registerProviders([own]);
	assert.equal(listProviders().length, before + 1);
	assert.equal(listProviders()[0]!.id, 'house');
	assert.equal(getProvider('nobody').id, 'house');
	assert.equal(getProvider('deepl').id, 'deepl');
});
