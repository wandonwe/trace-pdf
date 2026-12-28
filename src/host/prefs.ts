// SPDX-License-Identifier: Apache-2.0
/**
 * Settings, read through the host. Keys are bare ('localOnlyMode'); a host that
 * keeps its settings under a namespace adds it itself.
 *
 * The engine reads: localOnlyMode, allowHTTPEndpoint, timeoutMs, customPrompt,
 * providerProfiles, apiKeyFallback, fontSizeFactor, lineHeightFactor.
 */
import { platform } from './platform.js';

export function getPref<T = unknown>(key: string, fallback?: T): T {
	try {
		const value = platform().prefs.get(key);
		return (value === undefined || value === null ? fallback : value) as T;
	}
	catch {
		return fallback as T;
	}
}

export function setPref(key: string, value: unknown): void {
	platform().prefs.set(key, value);
}

export function clearPref(key: string): void {
	try {
		platform().prefs.clear(key);
	}
	catch {
		// nothing to clear
	}
}
