// SPDX-License-Identifier: Apache-2.0
/**
 * The few sentences the engine shows to a reader, in English. A host that is
 * localised registers a lookup; an id it does not know falls back to English.
 */
const ENGLISH = {
	'block-tip': 'Double-click: explain this paragraph · Right-click: re-translate it',
	'close': 'Close',
	'error-claude-temperature': 'This Claude model does not support a custom temperature — clear it in Advanced settings.',
	'error-font-load': 'Could not load the built-in font ({url}){detail}.',
	'error-font-not-ready': 'The built-in font is not initialized.',
	'error-kimi-temperature': "This Kimi model's temperature is fixed at {expected} — clear the custom temperature in Advanced settings.",
	'error-no-api-key': 'No API key configured. Open the settings to add one.',
	'error-page-idle': 'Page {page} made no progress for {seconds} s. Use Re-translate to retry.',
	'error-temperature-rejected':
		'The model does not accept the temperature set in Advanced settings. Clear the temperature in Settings → Advanced (to use the model default) and try again. Original error: {detail}',
	'error-text-layer-not-ready': "Page {page}'s text layer is not ready yet — it retries automatically, or click refresh.",
	'error-text-layer-timeout': 'Page {page} timed out and its text layer is unavailable — use refresh to retry.',
	'kept-mark-failed': 'Not translated — the service returned nothing for this paragraph. Use Re-translate this page on the ring to try again.',
	'kept-mark-unfit': 'Kept in the original ({reason}). The full translation is in Article flow.',
	'unplaced-both': 'Not enough width or height',
	'unplaced-conflict': 'Conflicts with other page elements',
	'unplaced-height': 'Not enough height',
	'unplaced-image': 'Covered by an image: no safe place in the original position',
	'unplaced-other': 'No safe place in the original position',
	'unplaced-panel': 'Page {page}: translations not placed',
	'unplaced-show-source': 'Show the original',
	'unplaced-space': 'Not enough space',
	'unplaced-table': 'Table borders or structure',
	'unplaced-title': 'Page {page} · full translation',
	'unplaced-width': 'Not enough width'
} as const;

export type MessageId = keyof typeof ENGLISH;
export type MessageLookup = (id: MessageId, args?: Record<string, unknown>) => string | undefined;

let lookup: MessageLookup | null = null;

/** null: English again. */
export function setMessages(next: MessageLookup | null): void {
	lookup = next;
}

export const messageIds = Object.keys(ENGLISH) as MessageId[];

export function getString(id: MessageId, args?: Record<string, unknown>): string {
	const own = lookup?.(id, args);
	if (own) return own;
	return ENGLISH[id].replace(/\{(\w+)\}/g, (all, name: string) => (args && name in args ? String(args[name]) : all));
}
