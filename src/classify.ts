/**
 * Input classification (spec §4): URL → the trigger's own ID pattern →
 * natural-language words. Pure functions, unit tested.
 */

import {
	amazonMedia,
	appleSongOnlyMedia,
	bilibiliMedia,
	deezerMedia,
	getService,
	Media,
	MediaKind,
	neteaseMedia,
	niconicoMedia,
	rutubeMedia,
	ServiceId,
	SPOTIFY_KINDS,
	SpotifyKind,
	spotifyMedia,
	youtubeMedia,
} from "./services";
import { parseDuration } from "./startTime";

export type Classified =
	/** Playable without any network access. */
	| { type: "media"; media: Media; startSec: number | null }
	/** An Apple Music song ID: needs a lookup to find its album (falls back to the /song/ embed). */
	| { type: "appleId"; id: string }
	/** A short link whose target cannot be read from the URL itself. */
	| { type: "shortUrl"; service: ServiceId; url: string }
	/** A URL of an unsupported site, or an unknown page of a supported one. */
	| { type: "unsupportedUrl"; url: string }
	/** Natural-language words to search for. */
	| { type: "words"; service: ServiceId; query: string };

/** Hosts that may be written without `https://`. */
const BARE_HOST_RE =
	/^(?:[a-z0-9-]+\.)*(?:apple\.com|deezer\.com|deezer\.page\.link|nicovideo\.jp|nico\.ms|rutube\.ru|bilibili\.com|b23\.tv|spotify\.com|spotify\.link|amazon\.(?:com|co\.jp|co\.uk|de|fr|it|es|ca|com\.au|in|com\.br|com\.mx)|youtube\.com|youtu\.be|youtube-nocookie\.com|163\.com|163cn\.tv)(?:[/?#]|$)/i;

/** Returns the URL if the query is one (first word only), else null. */
export function asUrl(query: string): URL | null {
	const first = query.trim().split(/\s+/)[0] ?? "";
	let text: string | null = null;
	if (/^https?:\/\//i.test(first)) text = first;
	else if (BARE_HOST_RE.test(first)) text = `https://${first}`;
	if (text === null) return null;
	try {
		return new URL(text);
	} catch {
		return null;
	}
}

function host(u: URL): string {
	return u.hostname.toLowerCase().replace(/^www\./, "");
}

function startFrom(u: URL, ...params: string[]): number | null {
	for (const p of params) {
		const v = u.searchParams.get(p);
		if (v !== null) {
			const sec = parseDuration(v);
			if (sec !== null) return sec;
		}
	}
	return null;
}

const NICO_ID = /^((?:sm|so|nm)\d+|\d{6,})$/i;
const RUTUBE_ID = /^[0-9a-f]{32}$/i;
const BV_ID = /^BV[0-9A-Za-z]{10}$/;

/** Apple Music page → embed (same path and query on embed.music.apple.com, keeping only `i`). */
function classifyApple(u: URL, appleCountry: string): Classified {
	const parts = u.pathname.split("/").filter(Boolean);
	let cc = appleCountry;
	if (parts[0] && /^[a-z]{2}$/i.test(parts[0])) cc = parts.shift()!.toLowerCase();
	const type = parts[0];
	if (!type || !["album", "song", "playlist", "music-video"].includes(type) || parts.length < 2) {
		return { type: "unsupportedUrl", url: u.toString() };
	}
	// Legacy iTunes links write numeric IDs as "id123".
	const path = parts.map((p) => (/^id\d+$/.test(p) ? p.slice(2) : p));
	const last = path[path.length - 1];
	const i = u.searchParams.get("i");
	let kind: MediaKind;
	let id = last;
	if (type === "album" && i && /^\d+$/.test(i)) {
		kind = "song";
		id = i;
	} else if (type === "album") kind = "album";
	else if (type === "song") kind = "song";
	else if (type === "playlist") kind = "playlist";
	else kind = "video";
	const tail = `${cc}/${path.map(encodeURIComponent).join("/")}${i && /^\d+$/.test(i) ? `?i=${i}` : ""}`;
	return {
		type: "media",
		media: {
			service: "apple",
			kind,
			id,
			url: `https://music.apple.com/${tail}`,
			embedUrl: `https://embed.music.apple.com/${tail}`,
		},
		startSec: null,
	};
}

function classifyDeezer(u: URL): Classified {
	const h = host(u);
	if (h === "link.deezer.com" || h === "deezer.page.link") {
		return { type: "shortUrl", service: "deezer", url: u.toString() };
	}
	const m =
		/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|playlist|episode|show|artist)\/(\d+)\/?$/i.exec(u.pathname) ??
		/^\/widget\/(?:dark|light|auto)\/(track|album|playlist|episode|show|artist)\/(\d+)\/?$/i.exec(u.pathname);
	if (!m) return { type: "unsupportedUrl", url: u.toString() };
	return { type: "media", media: deezerMedia(m[1].toLowerCase() as MediaKind, m[2]), startSec: null };
}

function classifyNiconico(u: URL): Classified {
	if (host(u) === "nico.ms") {
		const id = u.pathname.replace(/^\/|\/$/g, "");
		if (/^(?:sm|so|nm)\d+$/i.test(id)) {
			return { type: "media", media: niconicoMedia(id), startSec: startFrom(u, "from", "t") };
		}
		return { type: "shortUrl", service: "niconico", url: u.toString() };
	}
	const m = /^\/watch\/([^/?#]+)\/?$/.exec(u.pathname);
	if (!m || !NICO_ID.test(m[1])) return { type: "unsupportedUrl", url: u.toString() };
	return { type: "media", media: niconicoMedia(m[1]), startSec: startFrom(u, "from", "t") };
}

function classifyRutube(u: URL): Classified {
	const m = /^\/(?:video|play\/embed|shorts)\/([0-9a-f]{32})\/?$/i.exec(u.pathname);
	if (!m) return { type: "unsupportedUrl", url: u.toString() };
	return { type: "media", media: rutubeMedia(m[1]), startSec: startFrom(u, "t") };
}

function classifyBilibili(u: URL): Classified {
	const h = host(u);
	if (h === "b23.tv") {
		const id = u.pathname.replace(/^\/|\/$/g, "");
		if (BV_ID.test(id)) {
			const page = parseInt(u.searchParams.get("p") ?? "1", 10);
			return { type: "media", media: bilibiliMedia(id, page), startSec: startFrom(u, "t") };
		}
		return { type: "shortUrl", service: "bilibili", url: u.toString() };
	}
	if (h === "player.bilibili.com") {
		const bvid = u.searchParams.get("bvid") ?? "";
		if (!BV_ID.test(bvid)) return { type: "unsupportedUrl", url: u.toString() };
		const page = parseInt(u.searchParams.get("page") ?? u.searchParams.get("p") ?? "1", 10);
		return { type: "media", media: bilibiliMedia(bvid, page), startSec: startFrom(u, "t") };
	}
	const m = /^\/video\/(BV[0-9A-Za-z]{10})\/?$/.exec(u.pathname);
	if (!m) return { type: "unsupportedUrl", url: u.toString() };
	const page = parseInt(u.searchParams.get("p") ?? "1", 10);
	return { type: "media", media: bilibiliMedia(m[1], page), startSec: startFrom(u, "t") };
}

const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/;

function isSpotifyKind(x: string): x is SpotifyKind {
	return (SPOTIFY_KINDS as readonly string[]).includes(x);
}

/**
 * Spotify: open.spotify.com/[intl-xx/][embed/]<kind>/<id>, and the
 * spotify.link short links of the app's share menu.
 */
function classifySpotify(u: URL): Classified {
	if (host(u) === "spotify.link") return { type: "shortUrl", service: "spotify", url: u.toString() };
	const parts = u.pathname.split("/").filter(Boolean);
	if (parts[0]?.startsWith("intl-")) parts.shift();
	if (parts[0] === "embed") parts.shift();
	const [kind, id] = parts;
	if (host(u) !== "open.spotify.com" || parts.length !== 2 || !isSpotifyKind(kind) || !SPOTIFY_ID.test(id)) {
		return { type: "unsupportedUrl", url: u.toString() };
	}
	return { type: "media", media: spotifyMedia(kind, id), startSec: null };
}

/** Amazon Music sites (music.amazon.com, music.amazon.co.jp, …). */
const AMAZON_MUSIC_HOST = /^music\.amazon\.(?:com|co\.jp|co\.uk|de|fr|it|es|ca|com\.au|in|com\.br|com\.mx)$/;
const ASIN = /^B[0-9A-Z]{9}$/;

/** music.amazon.*: /tracks/<ASIN>, /albums/<ASIN>[?trackAsin=<ASIN>], /embed/<ASIN>. */
function classifyAmazon(u: URL): Classified {
	const parts = u.pathname.split("/").filter(Boolean);
	const [type, asin] = parts;
	const track = u.searchParams.get("trackAsin");
	if (type === "albums" && asin && ASIN.test(asin) && track && ASIN.test(track)) {
		return { type: "media", media: amazonMedia("track", track), startSec: null };
	}
	if ((type === "tracks" || type === "embed") && asin && ASIN.test(asin)) {
		return { type: "media", media: amazonMedia("track", asin), startSec: null };
	}
	if (type === "albums" && asin && ASIN.test(asin)) {
		return { type: "media", media: amazonMedia("album", asin), startSec: null };
	}
	return { type: "unsupportedUrl", url: u.toString() };
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * YouTube and YouTube Music: watch?v=, youtu.be/, /shorts/, /embed/, /live/.
 * The start time comes from `t` or `start`.
 */
function classifyYoutube(u: URL): Classified {
	const h = host(u);
	let id: string | null = null;
	if (h === "youtu.be") id = u.pathname.split("/").filter(Boolean)[0] ?? null;
	else {
		const parts = u.pathname.split("/").filter(Boolean);
		if (parts[0] === "watch") id = u.searchParams.get("v");
		else if (["shorts", "embed", "live", "v"].includes(parts[0] ?? "")) id = parts[1] ?? null;
	}
	if (!id || !YOUTUBE_ID.test(id)) return { type: "unsupportedUrl", url: u.toString() };
	return { type: "media", media: youtubeMedia(id), startSec: startFrom(u, "t", "start") };
}

/**
 * NetEase Cloud Music: song, album and playlist pages, written with or without
 * the `#` route (music.163.com/#/song?id=…), the mobile site and the outchain
 * player. 163cn.tv short links are followed.
 */
function classifyNetease(u: URL): Classified {
	if (host(u) === "163cn.tv") return { type: "shortUrl", service: "netease", url: u.toString() };
	// The page may be in the hash: #/song?id=1
	const route = u.hash.startsWith("#/") ? new URL(u.hash.slice(1), "https://music.163.com") : u;
	const path = route.pathname.replace(/^\/m\//, "/").replace(/\/$/, "");
	const id = route.searchParams.get("id") ?? "";
	if (!/^\d+$/.test(id)) {
		if (path === "/outchain/player") {
			const type = route.searchParams.get("type");
			const oid = route.searchParams.get("id") ?? "";
			if (/^\d+$/.test(oid)) {
				const kind = type === "1" ? "album" : type === "0" ? "playlist" : "song";
				return { type: "media", media: neteaseMedia(kind, oid), startSec: null };
			}
		}
		return { type: "unsupportedUrl", url: u.toString() };
	}
	if (path === "/song") return { type: "media", media: neteaseMedia("song", id), startSec: null };
	if (path === "/album") return { type: "media", media: neteaseMedia("album", id), startSec: null };
	if (path === "/playlist") return { type: "media", media: neteaseMedia("playlist", id), startSec: null };
	if (path === "/outchain/player") {
		const type = route.searchParams.get("type");
		const kind = type === "1" ? "album" : type === "0" ? "playlist" : "song";
		return { type: "media", media: neteaseMedia(kind, id), startSec: null };
	}
	return { type: "unsupportedUrl", url: u.toString() };
}

/** `spotify:track:<id>`, as the desktop app's "Copy Spotify URI" gives it. */
const SPOTIFY_URI = /^spotify:([a-z]+):(\S+)$/i;

/** Which service a URL belongs to, by host. */
export function serviceOfUrl(u: URL): ServiceId | null {
	const h = host(u);
	if (/^(?:geo\.|embed\.)?music\.apple\.com$/.test(h) || h === "itunes.apple.com") return "apple";
	if (/^(?:[a-z0-9-]+\.)*deezer\.com$/.test(h) || h === "deezer.page.link") return "deezer";
	if (/^(?:sp\.|embed\.)?nicovideo\.jp$/.test(h) || h === "nico.ms") return "niconico";
	if (h === "rutube.ru") return "rutube";
	if (/^(?:m\.|player\.)?bilibili\.com$/.test(h) || h === "b23.tv") return "bilibili";
	if (h === "open.spotify.com" || h === "spotify.link") return "spotify";
	if (AMAZON_MUSIC_HOST.test(h)) return "amazon";
	if (/^(?:m\.|music\.)?youtube\.com$/.test(h) || h === "youtu.be" || h === "youtube-nocookie.com") return "youtube";
	if (/^(?:y\.)?music\.163\.com$/.test(h) || h === "163cn.tv") return "netease";
	return null;
}

/** Classifies a URL (the URL's service wins over the trigger). */
export function classifyUrl(u: URL, appleCountry: string): Classified {
	switch (serviceOfUrl(u)) {
		case "apple":
			return classifyApple(u, appleCountry);
		case "deezer":
			return classifyDeezer(u);
		case "niconico":
			return classifyNiconico(u);
		case "rutube":
			return classifyRutube(u);
		case "bilibili":
			return classifyBilibili(u);
		case "spotify":
			return classifySpotify(u);
		case "amazon":
			return classifyAmazon(u);
		case "youtube":
			return classifyYoutube(u);
		case "netease":
			return classifyNetease(u);
		default:
			return { type: "unsupportedUrl", url: u.toString() };
	}
}

/**
 * Classifies the query of a directive written with the trigger of `service`.
 * IDs are only recognised for the trigger's own service (`@music sm9` is words).
 */
export function classify(service: ServiceId, query: string, appleCountry: string): Classified {
	const q = query.trim();
	const uri = SPOTIFY_URI.exec(q);
	if (uri) {
		const kind = uri[1].toLowerCase();
		if (isSpotifyKind(kind) && SPOTIFY_ID.test(uri[2])) {
			return { type: "media", media: spotifyMedia(kind, uri[2]), startSec: null };
		}
		return { type: "unsupportedUrl", url: q };
	}
	const u = asUrl(q);
	if (u) return classifyUrl(u, appleCountry);

	if (getService(service).idPattern.test(q)) {
		switch (service) {
			case "apple":
				return { type: "appleId", id: q };
			case "deezer":
				return { type: "media", media: deezerMedia("track", q), startSec: null };
			case "niconico":
				return { type: "media", media: niconicoMedia(q), startSec: null };
			case "rutube":
				if (RUTUBE_ID.test(q)) return { type: "media", media: rutubeMedia(q), startSec: null };
				break;
			case "bilibili":
				return { type: "media", media: bilibiliMedia(q), startSec: null };
			case "spotify":
				return { type: "media", media: spotifyMedia("track", q), startSec: null };
			case "amazon":
				return { type: "media", media: amazonMedia("track", q), startSec: null };
			case "netease":
				return { type: "media", media: neteaseMedia("song", q), startSec: null };
			case "youtube":
				break;
		}
	}
	return { type: "words", service, query: q };
}

/** Fallback for an Apple Music ID whose lookup failed. */
export function appleIdFallback(id: string, appleCountry: string): Media {
	return appleSongOnlyMedia(appleCountry, id);
}

/**
 * Finds where a short link points, in the HTML of the page it redirects to:
 * `<link rel="canonical">`, `og:url`, a meta refresh, then any supported URL
 * in the page. Returns null when nothing usable is found.
 */
export function findTargetInHtml(html: string, service: ServiceId, appleCountry: string): string | null {
	const attr = (tag: string, name: string) =>
		new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i").exec(tag)?.[1] ?? null;
	const candidates: string[] = [];
	for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
		if (/rel\s*=\s*["']?canonical/i.test(tag)) {
			const href = attr(tag, "href");
			if (href) candidates.push(href);
		}
	}
	for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
		if (/(?:property|name)\s*=\s*["']og:url["']/i.test(tag)) {
			const c = attr(tag, "content");
			if (c) candidates.push(c);
		}
		if (/http-equiv\s*=\s*["']?refresh/i.test(tag)) {
			const c = attr(tag, "content");
			const url = c && /url\s*=\s*['"]?([^'";]+)/i.exec(c)?.[1];
			if (url) candidates.push(url);
		}
	}
	for (const m of html.matchAll(/https?:\/\/[^\s"'<>\\]+/g)) candidates.push(m[0]);
	if (service === "bilibili") {
		const bv = /BV[0-9A-Za-z]{10}/.exec(html)?.[0];
		if (bv) candidates.push(`https://www.bilibili.com/video/${bv}`);
	}

	for (const raw of candidates) {
		const text = raw.replace(/&amp;/g, "&").replace(/\\\//g, "/");
		const u = asUrl(text);
		if (!u) continue;
		const c = classifyUrl(u, appleCountry);
		if (c.type === "media") return u.toString();
	}
	return null;
}
