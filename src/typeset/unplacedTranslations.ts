// SPDX-License-Identifier: Apache-2.0
import { parseStyledSegments } from '../translate/markers.js';
import { getString } from '../host/messages.js';
export interface UnplacedTranslation {
	source: string;
	translation: string;
	reason: string;
}
export function unplacedReason(reason: string): string {
	if (/image/.test(reason)) return getString('unplaced-image');
	if (/table/.test(reason)) return getString('unplaced-table');
	if (/geometry|audit/.test(reason)) return getString('unplaced-conflict');
	if (/both/.test(reason)) return getString('unplaced-both');
	if (/width|horizontal/.test(reason)) return getString('unplaced-width');
	if (/height|vertical/.test(reason)) return getString('unplaced-height');
	if (/shrink|compress|overflow|fit/.test(reason)) return getString('unplaced-space');
	return getString('unplaced-other');
}
/** Separate reader UI: never inserted into the printable PDF page. */
export function showUnplacedTranslations(doc: Document, rows: UnplacedTranslation[], page: number): boolean {
	if (!rows.length) return false;
	doc.getElementById('pm-unplaced-translations')?.remove();
	const el = (tag: string): HTMLElement => doc.createElementNS('http://www.w3.org/1999/xhtml', tag) as HTMLElement;
	const panel = el('section');
	panel.id = 'pm-unplaced-translations';
	panel.setAttribute('role', 'dialog');
	panel.setAttribute('aria-label', getString('unplaced-panel', { page }));
	panel.style.cssText =
		'position:fixed;z-index:2147483647;inset:10% 10% auto auto;width:min(640px,80vw);max-height:75vh;overflow:auto;padding:20px;background:Canvas;color:CanvasText;border:1px solid GrayText;border-radius:10px;box-shadow:0 8px 40px #0006;';
	const focus = doc.activeElement as HTMLElement | null;
	const close = el('button');
	close.textContent = getString('close');
	close.style.cssText = 'float:right;position:sticky;top:0';
	const dismiss = (): void => {
		panel.remove();
		focus?.focus();
	};
	close.addEventListener('click', dismiss);
	panel.append(close);
	panel.addEventListener('keydown', e => {
		if (e.key === 'Escape') {
			e.stopPropagation();
			dismiss();
		}
	});
	const title = el('h2');
	title.textContent = getString('unplaced-title', { page });
	panel.append(title);
	for (const row of rows) {
		const item = el('section'), why = el('p'), text = el('p'), source = el('details'), label = el('summary'), original = el('p');
		why.textContent = unplacedReason(row.reason);
		why.style.cssText = 'font-size:12px;opacity:.75';
		for (const part of parseStyledSegments(row.translation)) {
			const span = el(part.style ?? 'span');
			span.textContent = part.text;
			text.append(span);
		}
		text.style.cssText = 'white-space:pre-wrap;line-height:1.7;overflow-wrap:anywhere';
		label.textContent = getString('unplaced-show-source');
		original.textContent = row.source;
		original.style.cssText = text.style.cssText;
		source.append(label, original);
		item.append(why, text, source);
		item.style.cssText = 'padding:12px 0;border-top:1px solid GrayText';
		panel.append(item);
	}
	(doc.body ?? doc.documentElement).append(panel);
	close.focus();
	return true;
}
