// SPDX-License-Identifier: Apache-2.0
/**
 * The type size that carries most weight. Sizes within half a point are voted for together (a page mixes 9.96 and
 * 10.02), and the answer is the one of them that is used most, not the half point: 9.2 taken for 9 beside 9.8 taken for
 * 10 looked like a step in size.
 */
export class SizeVote {
	private readonly buckets = new Map<number, { weight: number; count: number; sizes: Map<number, number> }>();
	add(size: number, weight = 1): void {
		if (!(Number.isFinite(size) && size > 0)) return;
		const key = Math.round(size * 2) / 2, exact = Math.round(size * 100) / 100;
		let b = this.buckets.get(key);
		if (!b) this.buckets.set(key, b = { weight: 0, count: 0, sizes: new Map() });
		b.weight += weight;
		b.count++;
		b.sizes.set(exact, (b.sizes.get(exact) ?? 0) + weight);
	}
	/** 0 without votes. A tie goes to the larger size: body text beats a run of subscripts. */
	winner(minCount = 1): number {
		const all = [...this.buckets], enough = all.filter(([, b]) => b.count >= minCount);
		const best = (enough.length ? enough : all).sort((a, b) => b[1].weight - a[1].weight || b[0] - a[0])[0];
		return best ? this.at(best[0]) : 0;
	}
	/** The size used most within the half point `key`. */
	at(key: number): number {
		return [...this.buckets.get(key)?.sizes ?? []].sort((a, b) => b[1] - a[1] || Math.abs(a[0] - key) - Math.abs(b[0] - key) || b[0] - a[0])[0]?.[0] ?? key;
	}
}
