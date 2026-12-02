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
