/**
 * Natural-language search, Apple Music ID lookups and short-link resolution,
 * with pinning (spec §5, §7).
 *
 * - The first successful result is pinned in data.json (`resolveCache`) and
 *   never searched again automatically (no TTL).
 * - "No results" and network errors are kept in memory for this session
 *   only, so a failed search is not repeated on every redraw.
 * - One queue per service, at least 1 s between requests; identical
 *   requests in flight are shared.
 */

import { appleIdFallback, classifyUrl, asUrl, findTargetInHtml } from "./classify";
import { httpGet } from "./http";
import {
	appleLookupManyUrl,
	appleLookupUrl,
	appleSearchStore,
	cacheKey,
	isSearchable,
	parseAppleLookup,
	parseAppleLookupMany,
	parseSearchResponse,
	searchRequestUrl,
	SearchableService,
	shortUrlKey,
} from "./search";
import { isResolved, isShortUrl } from "./cache";
import type { Candidate, ServiceId } from "./services";
import type { CacheValue, ResolvedEntry, TextToMusicSettings } from "./settings";

const MIN_INTERVAL_MS = 1000;
/** Saves are debounced: many players may resolve at once when a note opens. */
const SAVE_DELAY_MS = 1000;

type Failure = { kind: "none" } | { kind: "error"; error: Error };

class RequestQueue {
	private tail: Promise<unknown> = Promise.resolve();
	private last = 0;

	run<T>(job: () => Promise<T>): Promise<T> {
		const go = async () => {
			const wait = this.last + MIN_INTERVAL_MS - Date.now();
			if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
			this.last = Date.now();
			return job();
		};
		const result = this.tail.then(go, go);
		this.tail = result.catch(() => undefined);
		return result;
	}
}

export class Resolver {
	private queues = new Map<string, RequestQueue>();
	private inflight = new Map<string, Promise<unknown>>();
	private failures = new Map<string, Failure>();
	private saveTimer: number | null = null;

	constructor(
		private getSettings: () => TextToMusicSettings,
		private cache: Record<string, CacheValue>,
		private save: () => Promise<void>,
		private version: string,
		/** Called when a new result is pinned (not for the user's own choice). */
		private onPinned: () => void = () => {},
	) {}

	/** Replaces the whole cache, e.g. after data.json changed on disk (sync). */
	replaceCache(next: Record<string, CacheValue>): void {
		for (const k of Object.keys(this.cache)) delete this.cache[k];
		Object.assign(this.cache, next);
	}

	// ---- cache reads (never touch the network) ----

	/** The pinned result for these words (or Apple Music ID), if any. */
	entry(service: ServiceId, query: string): ResolvedEntry | null {
		const v = this.cache[cacheKey(service, query, this.getSettings().appleCountry)];
		return isResolved(v) ? v : null;
	}

	/** Where a short link points, if it was resolved before. */
	shortUrlTarget(url: string): string | null {
		const v = this.cache[shortUrlKey(url)];
		return isShortUrl(v) ? v.target : null;
	}

	cacheSize(): number {
		return Object.keys(this.cache).length;
	}

	async clearCache(): Promise<number> {
		const n = this.cacheSize();
		for (const k of Object.keys(this.cache)) delete this.cache[k];
		this.failures.clear();
		await this.flush();
		return n;
	}

	// ---- resolution ----

	/**
	 * Searches the words and pins the top hit. Resolves to null when nothing
	 * was found; rejects on network errors. `force` ignores a failure
	 * remembered earlier in this session (the Retry button).
	 */
	resolveWords(service: ServiceId, query: string, force = false): Promise<ResolvedEntry | null> {
		if (!isSearchable(service)) return Promise.resolve(null);
		const s = this.getSettings();
		const key = cacheKey(service, query, s.appleCountry);
		const hit = this.cache[key];
		if (isResolved(hit)) return Promise.resolve(hit);
		if (force) this.failures.delete(key);
		const failed = this.failures.get(key);
		if (failed) return failed.kind === "none" ? Promise.resolve(null) : Promise.reject(failed.error);

		return this.once(key, async () => {
			try {
				const candidates = await this.search(service, query);
				if (candidates.length === 0) {
					this.failures.set(key, { kind: "none" });
					return null;
				}
				const entry: ResolvedEntry = {
					pick: candidates[0],
					candidates,
					resolvedAt: new Date().toISOString(),
					manual: false,
				};
				this.cache[key] = entry;
				this.saveSoon();
			this.onPinned();
				return entry;
			} catch (e) {
				this.failures.set(key, { kind: "error", error: e instanceof Error ? e : new Error(String(e)) });
				throw e;
			}
		});
	}

	/**
	 * Searches again and replaces the stored candidates ("Search again").
	 * The current pick stays until the user chooses another one.
	 * Resolves to the new candidate list (may be empty); rejects on errors.
	 */
	async research(service: ServiceId, query: string): Promise<Candidate[]> {
		if (!isSearchable(service)) return [];
		const key = cacheKey(service, query, this.getSettings().appleCountry);
		const candidates = await this.search(service, query);
		this.failures.delete(key);
		const old = this.cache[key];
		if (candidates.length > 0) {
			this.cache[key] = {
				pick: isResolved(old) ? old.pick : candidates[0],
				candidates,
				resolvedAt: new Date().toISOString(),
				manual: isResolved(old) ? old.manual : false,
			};
			this.saveSoon();
			this.onPinned();
		}
		return candidates;
	}

	/** Pins a result chosen by the user. */
	async choose(service: ServiceId, query: string, pick: Candidate, candidates: Candidate[]): Promise<void> {
		const key = cacheKey(service, query, this.getSettings().appleCountry);
		this.cache[key] = { pick, candidates, resolvedAt: new Date().toISOString(), manual: true };
		this.failures.delete(key);
		await this.flush();
	}

	/**
	 * Looks up an Apple Music song ID to find its album (for the album embed
	 * with `?i=`). Never rejects: when the lookup fails, the `/song/` embed is
	 * used (not pinned, so it is tried again next session).
	 */
	resolveAppleId(id: string): Promise<ResolvedEntry> {
		const s = this.getSettings();
		const cc = s.appleCountry;
		const key = cacheKey("apple", id, cc);
		const fallback = (): ResolvedEntry => {
			const pick = appleIdFallback(id, cc);
			return { pick, candidates: [pick], resolvedAt: new Date().toISOString(), manual: false };
		};
		const hit = this.cache[key];
		if (isResolved(hit)) return Promise.resolve(hit);
		if (this.failures.has(key)) return Promise.resolve(fallback());

		return this.once(key, async () => {
			try {
				const res = await this.queue("apple").run(() => httpGet(appleLookupUrl(id, cc), this.version));
				const pick = parseAppleLookup(res.json, cc);
				if (!pick) {
					this.failures.set(key, { kind: "none" });
					return fallback();
				}
				const entry: ResolvedEntry = { pick, candidates: [pick], resolvedAt: new Date().toISOString(), manual: false };
				this.cache[key] = entry;
				this.saveSoon();
			this.onPinned();
				return entry;
			} catch (e) {
				this.failures.set(key, { kind: "error", error: e instanceof Error ? e : new Error(String(e)) });
				return fallback();
			}
		});
	}

	/**
	 * Finds where a short link (`link.deezer.com/…`, `b23.tv/xxxx`) leads.
	 * Obsidian's requestUrl follows redirects without telling the final URL,
	 * so the target is read from the page: canonical link, og:url, meta
	 * refresh, or any supported URL in it. Resolves to null when nothing
	 * usable was found; rejects on network errors.
	 */
	resolveShortUrl(service: ServiceId, url: string, force = false): Promise<string | null> {
		const key = shortUrlKey(url);
		const hit = this.cache[key];
		if (isShortUrl(hit)) return Promise.resolve(hit.target);
		if (force) this.failures.delete(key);
		const failed = this.failures.get(key);
		if (failed) return failed.kind === "none" ? Promise.resolve(null) : Promise.reject(failed.error);

		return this.once(key, async () => {
			try {
				const cc = this.getSettings().appleCountry;
				const res = await this.queue(service).run(() =>
					httpGet(url, this.version, "text/html,application/xhtml+xml,*/*;q=0.8"),
				);
				const target = findTargetInHtml(res.text, service, cc);
				const u = target ? asUrl(target) : null;
				if (!target || !u || classifyUrl(u, cc).type !== "media") {
					this.failures.set(key, { kind: "none" });
					return null;
				}
				this.cache[key] = { target, resolvedAt: new Date().toISOString() };
				this.saveSoon();
			this.onPinned();
				return target;
			} catch (e) {
				this.failures.set(key, { kind: "error", error: e instanceof Error ? e : new Error(String(e)) });
				throw e;
			}
		});
	}

	/** Writes any pending change now (on unload). */
	async flush(): Promise<void> {
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
		}
		await this.save();
	}

	// ---- internals ----

	private async search(service: SearchableService, query: string): Promise<Candidate[]> {
		const o = this.getSettings();
		const opts = { appleCountry: o.appleCountry, rutubeAllowAdult: o.rutubeAllowAdult };
		const via = service === "apple" ? appleSearchStore(o.appleCountry) : o.appleCountry;
		if (via !== o.appleCountry) {
			// This store cannot be searched: search a stand-in store, then keep
			// what the chosen store has (see APPLE_SEARCH_VIA).
			const viaOpts = { ...opts, appleCountry: via };
			const res = await this.queue(service).run(() =>
				httpGet(searchRequestUrl(service, query, viaOpts), this.version),
			);
			const ids = parseSearchResponse(service, res.json, viaOpts).map((c) => c.id);
			if (ids.length === 0) return [];
			const found = await this.queue(service).run(() =>
				httpGet(appleLookupManyUrl(ids, o.appleCountry), this.version),
			);
			return parseAppleLookupMany(found.json, o.appleCountry, ids);
		}
		const res = await this.queue(service).run(() => httpGet(searchRequestUrl(service, query, opts), this.version));
		return parseSearchResponse(service, res.json, opts);
	}

	private queue(service: string): RequestQueue {
		let q = this.queues.get(service);
		if (!q) {
			q = new RequestQueue();
			this.queues.set(service, q);
		}
		return q;
	}

	/** Shares one in-flight promise per cache key. */
	private once<T>(key: string, job: () => Promise<T>): Promise<T> {
		const pending = this.inflight.get(key) as Promise<T> | undefined;
		if (pending) return pending;
		const p = job().finally(() => this.inflight.delete(key));
		this.inflight.set(key, p);
		return p;
	}

	private saveSoon(): void {
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			void this.save();
		}, SAVE_DELAY_MS);
	}
}
