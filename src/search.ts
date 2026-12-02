/**
 * Keyless search APIs (spec §5): request URLs and response parsing.
 * Pure functions, unit tested; the network calls live in resolver.ts.
 */

import {
	appleSongMedia,
	Candidate,
	deezerMedia,
	niconicoMedia,
	rutubeMedia,
	ServiceId,
} from "./services";

export const MAX_CANDIDATES = 10;

export interface SearchOptions {
	appleCountry: string;
	rutubeAllowAdult: boolean;
}

/** Services whose words are searched (Bilibili words only become a link). */
export type SearchableService = Exclude<ServiceId, "bilibili" | "spotify">;

export function isSearchable(service: ServiceId): service is SearchableService {
	return service !== "bilibili" && service !== "spotify";
}

export function searchRequestUrl(service: SearchableService, query: string, o: SearchOptions): string {
	const q = encodeURIComponent(query);
	switch (service) {
		case "apple":
			return `https://itunes.apple.com/search?term=${q}&country=${o.appleCountry}&entity=song&limit=${MAX_CANDIDATES}`;
		case "deezer":
			return `https://api.deezer.com/search?q=${q}&limit=${MAX_CANDIDATES}`;
		case "niconico":
			return (
				"https://snapshot.search.nicovideo.jp/api/v2/snapshot/video/contents/search" +
				`?q=${q}&targets=title,tags&fields=contentId,title,viewCounter,lengthSeconds` +
				`&_sort=-viewCounter&_limit=${MAX_CANDIDATES}&_context=text-to-music`
			);
		case "rutube":
			return `https://rutube.ru/api/search/video/?query=${q}`;
	}
}

type Json = Record<string, unknown>;

function obj(x: unknown): Json {
	return typeof x === "object" && x !== null ? (x as Json) : {};
}
function arr(x: unknown): unknown[] {
	return Array.isArray(x) ? x : [];
}
function str(x: unknown): string | undefined {
	return typeof x === "string" ? x : typeof x === "number" ? String(x) : undefined;
}
function num(x: unknown): number | undefined {
	return typeof x === "number" && Number.isFinite(x) ? x : undefined;
}

/** Thrown when a service answers with something other than the expected JSON. */
export class UnexpectedResponseError extends Error {
	constructor(service: ServiceId) {
		super(`Unexpected response from ${service}`);
	}
}

/**
 * Turns a search response into candidates in the order the service ranks
 * them, after the filters of spec §5. The first one is the top hit.
 */
export function parseSearchResponse(service: SearchableService, json: unknown, o: SearchOptions): Candidate[] {
	const root = obj(json);
	const out: Candidate[] = [];
	switch (service) {
		case "apple": {
			if (!Array.isArray(root.results)) throw new UnexpectedResponseError(service);
			for (const r of arr(root.results).map(obj)) {
				if (r.kind !== "song" || r.isStreamable === false) continue;
				const trackId = str(r.trackId);
				const collectionId = str(r.collectionId);
				if (!trackId || !collectionId || !/^\d+$/.test(trackId) || !/^\d+$/.test(collectionId)) continue;
				const ms = num(r.trackTimeMillis);
				out.push({
					...appleSongMedia(o.appleCountry, collectionId, trackId, str(r.trackName), str(r.artistName)),
					duration: ms !== undefined ? Math.round(ms / 1000) : undefined,
				});
			}
			break;
		}
		case "deezer": {
			if (!Array.isArray(root.data)) throw new UnexpectedResponseError(service);
			for (const r of arr(root.data).map(obj)) {
				const type = r.type ?? "track";
				if (type !== "track" || r.readable !== true) continue;
				const id = str(r.id);
				if (!id || !/^\d+$/.test(id)) continue;
				out.push({
					...deezerMedia("track", id, str(r.title), str(obj(r.artist).name)),
					duration: num(r.duration),
				});
			}
			break;
		}
		case "niconico": {
			if (!Array.isArray(root.data)) throw new UnexpectedResponseError(service);
			for (const r of arr(root.data).map(obj)) {
				const id = str(r.contentId);
				if (!id || !/^[a-z]{2}\d+$/i.test(id)) continue;
				out.push({ ...niconicoMedia(id, str(r.title)), duration: num(r.lengthSeconds) });
			}
			break;
		}
		case "rutube": {
			if (!Array.isArray(root.results)) throw new UnexpectedResponseError(service);
			for (const r of arr(root.results).map(obj)) {
				if (r.is_livestream === true || r.is_hidden === true) continue;
				if (r.is_adult === true && !o.rutubeAllowAdult) continue;
				const id = str(r.id);
				if (!id || !/^[0-9a-f]{32}$/i.test(id)) continue;
				out.push({
					...rutubeMedia(id, str(r.title), str(obj(r.author).name)),
					duration: num(r.duration),
				});
			}
			break;
		}
	}
	return out.slice(0, MAX_CANDIDATES);
}

/**
 * Apple Music stores whose catalog the iTunes Search API cannot search
 * (songs never come back, only podcasts; checked 2026-12-02), and the store
 * searched in their place. The IDs found there are then looked up in the
 * chosen store, which keeps only songs available there and gives their names
 * in the local language.
 */
export const APPLE_SEARCH_VIA: Readonly<Record<string, string>> = {
	// South Korea: the US store finds Korean titles, and its results are
	// available in Korea (아이유, BTS, 뉴진스, 임영웅: 10 of 10 each).
	kr: "us",
	// Mainland China: Taiwan finds Chinese titles written in simplified
	// characters too, and most of its results are available in China
	// (周杰伦 晴天: 7 of 10 from Taiwan, 0 of 10 from Hong Kong).
	// A purely technical choice with no political intent; search Mainland
	// China directly as soon as Apple's search API covers it.
	cn: "tw",
};

/** Store to send a search to for the chosen storefront. */
export function appleSearchStore(appleCountry: string): string {
	return APPLE_SEARCH_VIA[appleCountry] ?? appleCountry;
}

/** iTunes lookup for several song IDs at once (at most MAX_CANDIDATES). */
export function appleLookupManyUrl(ids: readonly string[], appleCountry: string): string {
	return `https://itunes.apple.com/lookup?id=${ids.map(encodeURIComponent).join(",")}&country=${appleCountry}`;
}

/**
 * Songs of a several-ID lookup, in the order of `ids` (the search ranking).
 * IDs the store does not have, or cannot stream, are left out.
 */
export function parseAppleLookupMany(json: unknown, appleCountry: string, ids: readonly string[]): Candidate[] {
	const root = obj(json);
	if (!Array.isArray(root.results)) throw new UnexpectedResponseError("apple");
	const byId = new Map<string, Candidate>();
	for (const r of arr(root.results).map(obj)) {
		if (r.kind !== "song" || r.isStreamable === false) continue;
		const trackId = str(r.trackId);
		const collectionId = str(r.collectionId);
		if (!trackId || !collectionId || !/^\d+$/.test(trackId) || !/^\d+$/.test(collectionId)) continue;
		const ms = num(r.trackTimeMillis);
		byId.set(trackId, {
			...appleSongMedia(appleCountry, collectionId, trackId, str(r.trackName), str(r.artistName)),
			duration: ms !== undefined ? Math.round(ms / 1000) : undefined,
		});
	}
	return ids.flatMap((id) => byId.get(id) ?? []);
}

/** iTunes lookup for one song ID (to find its album for the embed). */
export function appleLookupUrl(id: string, appleCountry: string): string {
	return `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&country=${appleCountry}`;
}

export function parseAppleLookup(json: unknown, appleCountry: string): Candidate | null {
	const results = arr(obj(json).results).map(obj);
	const r = results.find((x) => x.wrapperType === "track" || x.kind === "song") ?? null;
	if (!r) return null;
	const trackId = str(r.trackId);
	const collectionId = str(r.collectionId);
	if (!trackId || !collectionId) return null;
	const ms = num(r.trackTimeMillis);
	return {
		...appleSongMedia(appleCountry, collectionId, trackId, str(r.trackName), str(r.artistName)),
		duration: ms !== undefined ? Math.round(ms / 1000) : undefined,
	};
}

/**
 * Cache key: service and normalised words. The variant part (spec §7.1) is
 * always empty: since 0.5.0 a pinned result is shared by every device, so a
 * synced note shows the same player whatever language or Apple Music country
 * each device uses. Keys written by earlier versions carried the Apple Music
 * country; see mergeCountryKeys() in cache.ts.
 */
export function cacheKey(service: ServiceId, query: string): string {
	const normalized = query.normalize("NFKC").trim().replace(/\s+/g, " ");
	return `${service}\u0000${normalized}\u0000`;
}

export function shortUrlKey(url: string): string {
	return `url\u0000${url}`;
}

/** "3:05" / "1:02:03" */
export function formatDuration(sec: number | undefined): string {
	if (sec === undefined || !Number.isFinite(sec) || sec <= 0) return "";
	const s = Math.round(sec);
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const ss = String(s % 60).padStart(2, "0");
	return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
