/**
 * The five supported services: triggers, ID patterns, search pages and
 * embed URL builders. Pure functions only (no Obsidian imports).
 */

export type ServiceId =
	| "apple"
	| "deezer"
	| "niconico"
	| "rutube"
	| "bilibili"
	| "spotify"
	| "amazon"
	| "youtube"
	| "netease";

export const SERVICE_IDS: readonly ServiceId[] = [
	"apple",
	"deezer",
	"spotify",
	"amazon",
	"youtube",
	"niconico",
	"rutube",
	"bilibili",
	"netease",
];

/** What one embedded item is. Decides the default player height. */
export type MediaKind = "song" | "track" | "album" | "playlist" | "video" | "episode" | "show" | "artist";

export interface ServiceInfo {
	id: ServiceId;
	/** Built-in trigger names (first one is used by the insert command). */
	triggers: string[];
	/** Lucide icon for in-sentence links. */
	icon: "music" | "play";
	/** Video services accept a start time. */
	video: boolean;
	/** Natural-language words are searched (false: link to the search page only). */
	searchable: boolean;
	/** Full-match ID pattern (only for the trigger's own service). */
	idPattern: RegExp;
}

export const SERVICES: Record<ServiceId, ServiceInfo> = {
	apple: {
		id: "apple",
		triggers: ["music"],
		icon: "music",
		video: false,
		searchable: true,
		idPattern: /^\d{7,}$/,
	},
	deezer: {
		id: "deezer",
		triggers: ["deezer"],
		icon: "music",
		video: false,
		searchable: true,
		idPattern: /^\d{7,}$/,
	},
	niconico: {
		id: "niconico",
		triggers: ["niconico"],
		icon: "play",
		video: true,
		searchable: true,
		idPattern: /^(sm|so|nm)\d+$/i,
	},
	rutube: {
		id: "rutube",
		triggers: ["rutube"],
		icon: "play",
		video: true,
		searchable: true,
		idPattern: /^[0-9a-fA-F]{32}$/,
	},
	bilibili: {
		id: "bilibili",
		triggers: ["bilibili"],
		icon: "play",
		video: true,
		searchable: false,
		idPattern: /^BV[0-9A-Za-z]{10}$/,
	},
	// Spotify's search needs an API key, so words only become a link to the
	// search page of Spotify's web player. Track IDs and links are embedded.
	spotify: {
		id: "spotify",
		triggers: ["spotify"],
		icon: "music",
		video: false,
		searchable: false,
		idPattern: /^[0-9A-Za-z]{22}$/,
	},
	// No keyless search: words become a link to Amazon Music's search page.
	// ASINs (B…) and Amazon Music links show the official embedded player.
	amazon: {
		id: "amazon",
		triggers: ["amusic"],
		icon: "music",
		video: false,
		searchable: false,
		idPattern: /^B[0-9A-Z]{9}$/,
	},
	// No keyless search: words become a link to YouTube Music's search page.
	// YouTube and YouTube Music links play through Obsidian's own YouTube embed.
	// Bare video IDs are not recognised: an 11-letter word would look like one.
	youtube: {
		id: "youtube",
		triggers: ["youtube", "ytmusic", "ymusic"],
		icon: "play",
		video: true,
		searchable: false,
		idPattern: /(?!)/,
	},
	// No keyless search: words become a link to NetEase Cloud Music's search
	// page. Song IDs and links show NetEase's official "outchain" player.
	netease: {
		id: "netease",
		triggers: ["nemusic"],
		icon: "music",
		video: false,
		searchable: false,
		idPattern: /^\d{6,}$/,
	},
};

export function getService(id: ServiceId): ServiceInfo {
	return SERVICES[id];
}

/**
 * One playable item. `embedUrl` is the player URL without the start time;
 * Deezer URLs carry the theme placeholder `{theme}` (filled in at render
 * time, so the player follows Obsidian's light/dark switch).
 */
export interface Media {
	service: ServiceId;
	kind: MediaKind;
	id: string;
	/** Canonical page on the service (for the link row and in-sentence links). */
	url: string;
	embedUrl: string;
	title?: string;
	artist?: string;
}

/** A search result as stored in the cache (spec §7.1). */
export interface Candidate extends Media {
	/** Seconds, when known. */
	duration?: number;
}

export const THEME_PLACEHOLDER = "{theme}";

export function searchPageUrl(service: ServiceId, query: string, appleCountry: string): string {
	const q = encodeURIComponent(query);
	switch (service) {
		case "apple":
			return `https://music.apple.com/${appleCountry}/search?term=${q}`;
		case "deezer":
			return `https://www.deezer.com/search/${q}`;
		case "niconico":
			return `https://www.nicovideo.jp/search/${q}`;
		case "rutube":
			return `https://rutube.ru/search/?query=${q}`;
		case "bilibili":
			return `https://search.bilibili.com/all?keyword=${q}`;
		case "spotify":
			return `https://open.spotify.com/search/${q}`;
		case "amazon":
			return `https://music.amazon.com/search/${q}`;
		case "youtube":
			return `https://music.youtube.com/search?q=${q}`;
		case "netease":
			return `https://music.163.com/#/search/m/?s=${q}`;
	}
}

// ---- builders shared by URL/ID classification and the search resolvers ----

export function appleSongMedia(cc: string, collectionId: string | number, trackId: string | number, title?: string, artist?: string): Media {
	return {
		service: "apple",
		kind: "song",
		id: String(trackId),
		url: `https://music.apple.com/${cc}/album/${collectionId}?i=${trackId}`,
		embedUrl: `https://embed.music.apple.com/${cc}/album/${collectionId}?i=${trackId}`,
		title,
		artist,
	};
}

/** Apple Music song ID without its album: the `/song/` embed (verified 200). */
export function appleSongOnlyMedia(cc: string, trackId: string): Media {
	return {
		service: "apple",
		kind: "song",
		id: trackId,
		url: `https://music.apple.com/${cc}/song/${trackId}`,
		embedUrl: `https://embed.music.apple.com/${cc}/song/${trackId}`,
	};
}

export function deezerMedia(kind: MediaKind, id: string, title?: string, artist?: string): Media {
	return {
		service: "deezer",
		kind,
		id,
		url: `https://www.deezer.com/${kind}/${id}`,
		embedUrl: `https://widget.deezer.com/widget/${THEME_PLACEHOLDER}/${kind}/${id}`,
		title,
		artist,
	};
}

export function niconicoMedia(id: string, title?: string): Media {
	const vid = id.toLowerCase();
	return {
		service: "niconico",
		kind: "video",
		id: vid,
		url: `https://www.nicovideo.jp/watch/${vid}`,
		embedUrl: `https://embed.nicovideo.jp/watch/${vid}`,
		title,
	};
}

export function rutubeMedia(id: string, title?: string, artist?: string): Media {
	const vid = id.toLowerCase();
	return {
		service: "rutube",
		kind: "video",
		id: vid,
		url: `https://rutube.ru/video/${vid}/`,
		embedUrl: `https://rutube.ru/play/embed/${vid}`,
		title,
		artist,
	};
}

/** Kinds of Spotify pages that have an embedded player. */
export const SPOTIFY_KINDS = ["track", "album", "playlist", "artist", "episode", "show"] as const;
export type SpotifyKind = (typeof SPOTIFY_KINDS)[number];

export function spotifyMedia(kind: SpotifyKind, id: string): Media {
	return {
		service: "spotify",
		kind,
		id,
		url: `https://open.spotify.com/${kind}/${id}`,
		embedUrl: `https://open.spotify.com/embed/${kind}/${id}`,
	};
}

/** Amazon Music: an ASIN of a track or an album. */
export function amazonMedia(kind: "track" | "album", asin: string): Media {
	return {
		service: "amazon",
		kind,
		id: asin,
		url: `https://music.amazon.com/${kind === "track" ? "tracks" : "albums"}/${asin}`,
		embedUrl: `https://music.amazon.com/embed/${asin}`,
	};
}

/**
 * YouTube video (YouTube Music links too). `embedUrl` names the video; it is
 * played through Obsidian's own YouTube embed, since YouTube refuses a plain
 * iframe inside Obsidian.
 */
export function youtubeMedia(videoId: string): Media {
	return {
		service: "youtube",
		kind: "video",
		id: videoId,
		url: `https://music.youtube.com/watch?v=${videoId}`,
		embedUrl: `https://www.youtube.com/embed/${videoId}`,
	};
}

/** Watch-page address that Obsidian turns into its YouTube embed, with the start time. */
export function youtubeWatchUrl(videoId: string, startSec: number | null): string {
	const t = startSec !== null && startSec > 0 ? `&t=${Math.floor(startSec)}` : "";
	return `https://www.youtube.com/watch?v=${videoId}${t}`;
}

/** NetEase Cloud Music: song, album or playlist, shown in the "outchain" player. */
export function neteaseMedia(kind: "song" | "album" | "playlist", id: string): Media {
	const type = kind === "song" ? 2 : kind === "album" ? 1 : 0;
	const height = kind === "song" ? 66 : 430;
	return {
		service: "netease",
		kind,
		id,
		url: `https://music.163.com/#/${kind}?id=${id}`,
		embedUrl: `https://music.163.com/outchain/player?type=${type}&id=${id}&auto=0&height=${height}`,
	};
}

export function bilibiliMedia(bvid: string, page = 1): Media {
	const p = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
	return {
		service: "bilibili",
		kind: "video",
		id: bvid,
		url: `https://www.bilibili.com/video/${bvid}/${p > 1 ? `?p=${p}` : ""}`,
		embedUrl: `https://player.bilibili.com/player.html?bvid=${bvid}&page=${p}&autoplay=0`,
	};
}

/**
 * Final player URL: theme for Deezer, start time for the video services
 * (niconico `from`, Rutube and Bilibili `t`). Apple Music and Deezer have no
 * start offset, so `startSec` is ignored for them.
 */
export function playerUrl(m: Media, opts: { theme: "dark" | "light"; startSec: number | null }): string {
	let url = m.embedUrl.split(THEME_PLACEHOLDER).join(opts.theme);
	if (opts.startSec !== null && opts.startSec > 0 && getService(m.service).video) {
		const param = m.service === "niconico" ? "from" : "t";
		const u = new URL(url);
		u.searchParams.set(param, String(Math.floor(opts.startSec)));
		url = u.toString();
	}
	return url;
}
