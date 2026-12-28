/**
 * The host the tests run in. It reads the fakes a test puts on globalThis
 * (Zotero.Prefs / Zotero.HTTP / IOUtils / PathUtils / Services.logins — the
 * shape of a Gecko host) at the moment of each call, so a test swaps them
 * freely. Injected into every test bundle by scripts/test.mjs.
 */
import { setDefaultPlatform, type HttpTransport, type SecretEntry } from '../../src/host/platform.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const g = globalThis as any;
const NS = 'bilingualReader.';

const gecko: HttpTransport = {
	async request(method, url, { headers, body, timeoutMs, signal }) {
		let xhr: { abort?: () => void } | null = null;
		const abort = (): void => xhr?.abort?.();
		signal?.addEventListener('abort', abort, { once: true });
		try {
			const r = await g.Zotero.HTTP.request(method, url, {
				headers,
				body: body ?? undefined,
				timeout: timeoutMs,
				responseType: 'text',
				successCodes: false,
				logBodyLength: 0,
				noCache: true,
				requestObserver: (x: { abort?: () => void }) => {
					xhr = x;
					if (signal?.aborted) {
						abort();
					}
				}
			});
			return {
				status: r.status,
				text: typeof r.responseText === 'string' ? r.responseText : String(r.response ?? ''),
				finalURL: typeof r.responseURL === 'string' ? r.responseURL : undefined,
				retryAfter: r.getResponseHeader?.('Retry-After') ?? null
			};
		}
		finally {
			signal?.removeEventListener('abort', abort);
		}
	}
};

setDefaultPlatform(() => ({
	id: 'test',
	prefs: { get: key => g.Zotero.Prefs.get(NS + key), set: (key, value) => g.Zotero.Prefs.set(NS + key, value), clear: key => g.Zotero.Prefs.clear(NS + key) },
	log: { error: line => g.Zotero?.logError?.(line), debug: (line, level) => g.Zotero?.debug?.(line, level) },
	secrets: {
		search: (): Promise<SecretEntry[]> => g.Services.logins.searchLoginsAsync({}),
		add: async (username, password) => {
			await g.Services.logins.addLoginAsync(login(username, password));
		},
		modify: (existing, username, password) => g.Services.logins.modifyLogin(existing, login(username, password)),
		remove: existing => g.Services.logins.removeLogin(existing)
	},
	get http() {
		return g.Zotero?.HTTP ? gecko : undefined;
	},
	files: {
		exists: path => g.IOUtils.exists(path),
		read: path => g.IOUtils.read(path),
		readJSON: path => g.IOUtils.readJSON(path),
		readUTF8: path => g.IOUtils.readUTF8(path),
		write: (path, data, options) => g.IOUtils.write(path, data, options),
		writeJSON: (path, value, options) => g.IOUtils.writeJSON(path, value, options),
		writeUTF8: (path, text, options) => g.IOUtils.writeUTF8(path, text, options),
		remove: (path, options) => g.IOUtils.remove(path, options),
		makeDirectory: (path, options) => g.IOUtils.makeDirectory(path, options),
		getChildren: path => g.IOUtils.getChildren(path),
		stat: async path => g.IOUtils.stat?.(path),
		setPermissions: async (path, mode) => g.IOUtils.setPermissions?.(path, mode)
	},
	paths: {
		join: (...parts) => g.PathUtils.join(...parts),
		parent: path => g.PathUtils.parent(path),
		filename: path => g.PathUtils.filename(path),
		get tempDir() {
			return g.PathUtils.tempDir;
		},
		dataDir: () => g.Zotero.DataDirectory.dir
	}
}));

function login(username: string, password: string): unknown {
	const info = g.Components?.classes?.['@mozilla.org/login-manager/loginInfo;1']?.createInstance?.();
	if (!info) return { username, password };
	info.init('', null, '', username, password, '', '');
	return info;
}
