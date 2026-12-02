/**
 * Validation of the saved results in data.json (`resolveCache`).
 * Pure functions, unit tested.
 */

import { Candidate, SERVICES } from "./services";
import type { CacheValue, ResolvedEntry, ShortUrlEntry } from "./settings";

/** Player pages the plugin embeds. Anything else in data.json is ignored. */
const EMBED_ORIGINS = [
	"https://embed.music.apple.com/",
	"https://widget.deezer.com/",
	"https://embed.nicovideo.jp/",
	"https://rutube.ru/play/embed/",
	"https://player.bilibili.com/",
	"https://open.spotify.com/embed/",
	"https://music.amazon.com/embed/",
	"https://www.youtube.com/embed/",
	"https://music.163.com/outchain/",
];

/** A candidate as this plugin writes it. data.json may be hand-edited, synced or damaged. */
export function isValidCandidate(c: unknown): c is Candidate {
	if (!c || typeof c !== "object") return false;
	const x = c as Record<string, unknown>;
	return (
		typeof x.service === "string" &&
		x.service in SERVICES &&
		typeof x.kind === "string" &&
		typeof x.id === "string" &&
		typeof x.url === "string" &&
		x.url.startsWith("https://") &&
		typeof x.embedUrl === "string" &&
		EMBED_ORIGINS.some((o) => (x.embedUrl as string).startsWith(o)) &&
		(x.title === undefined || typeof x.title === "string") &&
		(x.artist === undefined || typeof x.artist === "string")
	);
}

export function isResolved(v: unknown): v is ResolvedEntry {
	if (!v || typeof v !== "object" || !("pick" in v)) return false;
	const e = v as { pick: unknown; candidates: unknown };
	return isValidCandidate(e.pick) && Array.isArray(e.candidates);
}
export function isShortUrl(v: unknown): v is ShortUrlEntry {
	return !!v && typeof v === "object" && typeof (v as { target?: unknown }).target === "string";
}

/**
 * Keeps only the well-formed entries of a loaded cache (and only the
 * well-formed candidates of each), so that a damaged data.json cannot break
 * rendering or point a player at another site.
 */
export function sanitizeCache(raw: unknown): Record<string, CacheValue> {
	const out: Record<string, CacheValue> = {};
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
	for (const [key, v] of Object.entries(raw as Record<string, unknown>)) {
		if (isResolved(v)) {
			out[key] = {
				pick: v.pick,
				candidates: v.candidates.filter(isValidCandidate),
				resolvedAt: typeof v.resolvedAt === "string" ? v.resolvedAt : "",
				manual: v.manual === true,
			};
		} else if (isShortUrl(v) && /^https:\/\//.test(v.target)) {
			out[key] = { target: v.target, resolvedAt: typeof v.resolvedAt === "string" ? v.resolvedAt : "" };
		}
	}
	return out;
}

const SEP = "\u0000";

/** Words of an Apple Music key written before 0.5.0 (`apple␀<words>␀<country>`), or null. */
function oldAppleWords(key: string): string | null {
	const parts = key.split(SEP);
	return parts.length === 3 && parts[0] === "apple" && /^[a-z]{2}$/.test(parts[2]) ? parts[1] : null;
}

/** Store of a pinned Apple Music result, from its player address. */
function storeOf(e: ResolvedEntry): string | null {
	return /^https:\/\/embed\.music\.apple\.com\/([a-z]{2})\//.exec(e.pick.embedUrl)?.[1] ?? null;
}

/**
 * Moves Apple Music results saved per country (before 0.5.0, or by a device
 * still running an older version) to the shared key. When the same words were
 * saved for several countries, one is kept: a result the user chose, then one
 * from `preferCountry` (this device's store), then the newest.
 */
export function mergeCountryKeys(cache: Record<string, CacheValue>, preferCountry: string): Record<string, CacheValue> {
	const out: Record<string, CacheValue> = {};
	const groups = new Map<string, ResolvedEntry[]>();
	for (const [key, v] of Object.entries(cache)) {
		const words = oldAppleWords(key);
		if (words === null || !isResolved(v)) {
			out[key] = v;
			continue;
		}
		const shared = `apple${SEP}${words}${SEP}`;
		const list = groups.get(shared) ?? [];
		list.push(v);
		groups.set(shared, list);
	}
	const rank = (e: ResolvedEntry): [number, number, string] => [
		e.manual ? 1 : 0,
		storeOf(e) === preferCountry ? 1 : 0,
		e.resolvedAt,
	];
	for (const [key, list] of groups) {
		const existing = out[key];
		if (isResolved(existing)) list.push(existing);
		list.sort((a, b) => {
			const [am, ap, at] = rank(a);
			const [bm, bp, bt] = rank(b);
			return bm - am || bp - ap || (bt > at ? 1 : bt < at ? -1 : 0);
		});
		out[key] = list[0];
	}
	return out;
}
