/** Seeded pseudo-random input for property tests (linear congruential generator): failures can be repeated. */
export function randomSource(seed: number): (below: number) => number {
	let state = seed >>> 0;
	return (below) => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

/** Strings built from pieces that are dangerous for the code under test. */
export function randomStrings(pieces: readonly string[], count: number, maxPieces: number, seed = 7): string[] {
	const random = randomSource(seed);
	return Array.from({ length: count }, () => Array.from({ length: random(maxPieces + 1) }, () => pieces[random(pieces.length)]!).join(''));
}

/** Runs `work` and returns the milliseconds it took. */
export function timed(work: () => unknown): number {
	const start = performance.now();
	work();
	return performance.now() - start;
}
