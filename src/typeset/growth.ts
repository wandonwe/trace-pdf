// SPDX-License-Identifier: Apache-2.0
/** Room to grow for a translated block: downwards only, into empty paper only. */

export interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
} // CSS px, y down

/**
 * Descenders reach about 0.2–0.25 em below the baseline. In the worst case (tight leading) the block ends at the
 * baseline of its last line, so they need that much; the rest is a sliver of white so that ink does not touch ink.
 */
const CLEARANCE_EM = 0.3;
/** Below this, rounding of coordinates (half a pixel on either side) and anti-aliasing eat the gap. */
const MIN_CLEARANCE_PX = 2;
/** Two boxes rounded to whole pixels may seem to overlap by this much without touching. */
const HAIR_PX = 1;
/** Leading of comfortable Chinese body text; Latin text is a little tighter. */
const LINE_EM = 1.5;
/** A one-line block may need a second and a third line; beyond that it reads as another paragraph. */
const MIN_GROWTH_LINES = 3;
/** Half as much again covers a translation 50 % longer, and the block still sits where the original did. */
const GROWTH_SHARE = 0.5;
/**
 * What is missing is often no more than the depth of the last line's descenders (about 0.2 em), and the next ink may
 * be close: steps of half that. Measured on real pages: half-line steps lost 3 of 415 blocks, these none.
 */
const STEP_EM = 0.1;
/**
 * The caller looks for ink in the new strip, on a bitmap: thinner than this, rounding can leave the strip without the
 * row that matters. Less is neither tried nor taken for room.
 */
const MIN_STEP_PX = 1.25;
/**
 * The strip starts at the block's own edge, so only the first one can be that thin: after it, half a pixel at a time.
 * A block that lacks 0.3 to 1 px, with ink close below, fits between two larger steps or not at all.
 */
const FINE_STEP_PX = 0.5;
const FINE_STEP_EM = 0.05;
/** A block that needs much may get a little more than it needs: up to an eighth. */
const STEP_SHARE = 0.125;
const MAX_STEPS = 32;

function isBox(box: Box): boolean {
	return Number.isFinite(box.left) && Number.isFinite(box.top)
		&& Number.isFinite(box.width) && Number.isFinite(box.height) && box.width >= 0 && box.height >= 0;
}

/** Free height below `box`, in px. An unreadable obstacle could be anywhere, hence gives 0 like other bad input. */
export function roomBelow(box: Box, obstacles: readonly Box[], page: { width: number; height: number }, fontPx: number): number {
	if (!isBox(box) || box.width === 0 || !(page.width > 0) || !Number.isFinite(page.height)) return 0;
	if (!(fontPx > 0) || !Number.isFinite(fontPx)) return 0;

	const bottom = box.top + box.height;
	const clearance = Math.max(MIN_CLEARANCE_PX, CLEARANCE_EM * fontPx);
	let floor = page.height;
	for (const obstacle of obstacles) {
		if (!isBox(obstacle)) return 0;
		const overlap = Math.min(box.left + box.width, obstacle.left + obstacle.width) - Math.max(box.left, obstacle.left);
		// A vertical rule is itself thinner than a hair and still an obstacle: half of it is enough.
		if (overlap <= Math.min(HAIR_PX, obstacle.width / 2, box.width / 2)) continue;
		if (obstacle.top + obstacle.height <= bottom) continue;
		if (obstacle.top <= bottom) return 0;
		floor = Math.min(floor, obstacle.top);
	}
	const bound = Math.max(MIN_GROWTH_LINES * LINE_EM * fontPx, GROWTH_SHARE * box.height);
	return Math.max(0, Math.min(bound, floor - clearance - bottom));
}

/** Heights to try, smallest first, last = height + room. */
export function growthSteps(height: number, room: number, fontPx: number): number[] {
	const full = height + room;
	if (!(height >= 0) || !(room >= MIN_STEP_PX) || !(fontPx > 0) || !Number.isFinite(full) || full === height) return [];
	const steps: number[] = [], fine = Math.max(FINE_STEP_PX, fontPx * FINE_STEP_EM);
	// What is left at the end goes into the last step: a sliver more is no height of its own.
	for (let grown = Math.max(MIN_STEP_PX, fontPx * STEP_EM); grown < room - fine / 2 && steps.length < MAX_STEPS - 1;) {
		steps.push(height + grown);
		grown += Math.max(fine, grown * STEP_SHARE);
	}
	return [...steps, full];
}
