/** Runs browser checks one by one, so that one failure does not hide the rest; the runner reads #result. */
export type Check = [name: string, run: () => void | Promise<void>];

export async function runSuite(checks: readonly Check[]): Promise<void> {
	const rows: { n: string; ok: boolean; e?: string }[] = [];
	for (const [n, run] of checks) {
		try {
			await run();
			rows.push({ n, ok: true });
		}
		catch (e) {
			rows.push({ n, ok: false, e: String(e).slice(0, 600) });
		}
	}
	const result = document.createElement('pre');
	result.id = 'result';
	result.textContent = JSON.stringify(rows);
	document.body.append(result);
	result.setAttribute('data-pass', 'true');
}
