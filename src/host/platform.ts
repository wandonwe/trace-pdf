// SPDX-License-Identifier: Apache-2.0
/**
 * What the engine needs from the program it runs in.
 *
 * The host builds one Platform and calls setPlatform() before anything else.
 * The engine then uses `platform()` for settings, files, secrets, HTTP and the
 * PDF pages, and never touches a host's own API. Parts a host cannot offer are
 * optional or null; callers degrade.
 */

/** Settings by bare key; a host adds its own namespace. */
export interface PrefStore {
	get(key: string): unknown;
	set(key: string, value: unknown): void;
	clear(key: string): void;
}

/** Where sanitized log lines go. Must never throw. */
export interface LogSink {
	error(line: string): void;
	/** level: 2 warn, 5 debug. */
	debug(line: string, level: number): void;
}

/** A saved credential, as the platform store returns it. */
export interface SecretEntry {
	username?: string;
	password?: string;
}

/**
 * A credential store (a login manager, a keychain). The caller adds the lookup
 * timeout and the cache.
 */
export interface SecretBackend<E extends SecretEntry = SecretEntry> {
	/** Every entry this app saved. May hang (a locked store): the caller times out. */
	search(): Promise<E[]>;
	add(username: string, password: string): Promise<void>;
	modify(existing: E, username: string, password: string): void | Promise<void>;
	remove(existing: E): void | Promise<void>;
}

/** One HTTP exchange. Status 0 means the request never completed. */
export interface HttpResult {
	status: number;
	text: string;
	finalURL?: string;
	retryAfter?: string | null;
}

/**
 * The host's HTTP transport. Never throws on a non-2xx status; rejects with an
 * error named TimeoutError when `timeoutMs` passes. Must not log bodies: they
 * hold the paper's text and the key travels in the headers.
 */
export interface HttpTransport {
	request(
		method: 'GET' | 'POST',
		url: string,
		init: { headers: Record<string, string>; body: string | null; timeoutMs: number; signal?: AbortSignal }
	): Promise<HttpResult>;
}

/**
 * Files, for the cache, the page archive and the exports. The names and options
 * follow Gecko's IOUtils; paths are whatever the host's PathStore makes.
 */
export interface FileStore {
	exists(path: string): Promise<boolean>;
	read(path: string): Promise<Uint8Array>;
	readJSON(path: string): Promise<unknown>;
	readUTF8(path: string): Promise<string>;
	write(path: string, data: Uint8Array, options?: { mode?: 'create' | 'append' | 'overwrite'; tmpPath?: string }): Promise<number>;
	writeJSON(path: string, value: unknown, options?: { tmpPath?: string }): Promise<number>;
	writeUTF8(path: string, text: string, options?: { tmpPath?: string }): Promise<number>;
	remove(path: string, options?: { recursive?: boolean; ignoreAbsent?: boolean }): Promise<void>;
	makeDirectory(path: string, options?: { createAncestors?: boolean; ignoreExisting?: boolean }): Promise<void>;
	getChildren(path: string): Promise<string[]>;
	/** Undefined where the platform cannot stat (callers already degrade). */
	stat(path: string): Promise<{ size?: number; lastModified?: number; type?: string } | undefined>;
	/** A no-op where the platform has no POSIX permissions. */
	setPermissions(path: string, mode: number): Promise<void>;
}

/** Paths, and where the host keeps its data and temporary files. */
export interface PathStore {
	join(...parts: string[]): string;
	parent(path: string): string | null;
	filename(path: string): string;
	readonly tempDir: string;
	/** The folder the engine's own folders (cache) are made in. */
	dataDir(): string;
}

export interface Platform {
	/** Which host this is, for diagnostics. */
	id: string;
	/** The product's name, as log lines and exported files give it. */
	name?: string;
	prefs: PrefStore;
	log: LogSink;
	secrets: SecretBackend | null;
	files: FileStore;
	paths: PathStore;
	http?: HttpTransport;
}

let current: Platform | null = null;
let fallback: (() => Platform) | null = null;

export function platform(): Platform {
	if (current) return current;
	if (!fallback) throw new Error('TRACE PDF: no platform. Call setPlatform() before using the engine.');
	return (current = fallback());
}

/** Called once by the host's entry point; tests may set and reset it. */
export function setPlatform(p: Platform | null): void {
	current = p;
}

/** A platform made on first use, for hosts whose modules load before their entry point runs. */
export function setDefaultPlatform(make: () => Platform): void {
	fallback = make;
}
