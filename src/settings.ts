import type { Lang } from "./i18n";
import type { Candidate } from "./services";
import type { TriggerOverrides } from "./triggers";

export type DeezerTheme = "auto" | "dark" | "light";

export interface TextToMusicSettings {
	/** Default height of video players (px, min 200). */
	videoHeight: number;
	showLink: boolean;
	/** Link cards show a live preview of the page they open (desktop only). */
	linkPreview: boolean;
	/** `@cmd(words)` inside sentences (link only). */
	inlineEnabled: boolean;
	linkLang: "auto" | Lang;
	/** ISO 3166-1 alpha-2, lower case: the Apple Music storefront. Empty: follow Obsidian's language. */
	appleCountry: string;
	deezerTheme: DeezerTheme;
	rutubeAllowAdult: boolean;
	/** Trigger names the user changed, per service. Others use the built-in names. */
	triggers: TriggerOverrides;
}

export const DEFAULT_SETTINGS: TextToMusicSettings = {
	videoHeight: 360,
	showLink: true,
	linkPreview: true,
	inlineEnabled: true,
	linkLang: "auto",
	appleCountry: "",
	deezerTheme: "auto",
	rutubeAllowAdult: false,
	triggers: {},
};

export const COUNTRY_RE = /^[a-z]{2}$/;

/** A pinned search result (spec §7.1). */
export interface ResolvedEntry {
	pick: Candidate;
	/** Up to 10, from the original search (or the latest "Search again"). */
	candidates: Candidate[];
	/** ISO date */
	resolvedAt: string;
	/** True if chosen by the user. */
	manual: boolean;
}

/** A resolved short link: where it points. */
export interface ShortUrlEntry {
	target: string;
	resolvedAt: string;
}

export type CacheValue = ResolvedEntry | ShortUrlEntry;

/** Shape of data.json */
export interface PluginData {
	settings: TextToMusicSettings;
	/** key: see cacheKey() / shortUrlKey() in search.ts */
	resolveCache: Record<string, CacheValue>;
	/** Format of this file. Missing in files written before 0.3.0. */
	version?: number;
}
