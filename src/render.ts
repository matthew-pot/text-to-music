/**
 * Builds the DOM for one player directive (spec §8) and for in-sentence
 * links. Shared by reading mode, Live Preview and code blocks.
 */

import { App, Component, MarkdownRenderer, setIcon } from "obsidian";
import { Classified, classify, classifyUrl, asUrl } from "./classify";
import { I18nKey, Lang, t } from "./i18n";
import type { InlineDirective, MediaDirective } from "./parser";
import type { Resolver } from "./resolver";
import { isSearchable } from "./search";
import { PREVIEW_HEIGHT, previewsSupported, renderLinkCard } from "./preview";
import {
	getService,
	Media,
	MediaKind,
	playerUrl,
	searchPageUrl,
	ServiceId,
	SERVICES,
	youtubeWatchUrl,
} from "./services";
import { MUSIC_HEIGHT, parseSize, playerSize, SizeSpec } from "./size";
import type { TextToMusicSettings } from "./settings";
import { extractStartTime } from "./startTime";

export interface RenderHost {
	app: App;
	settings: TextToMusicSettings;
	resolver: Resolver;
	uiLang(): Lang;
	linkLang(): Lang;
	/** The Apple Music country in effect (the setting, or the one for Obsidian's language). */
	appleCountry(): string;
	/** Remembers the player the user last interacted with (for commands). */
	notePlayerUsed(service: ServiceId, query: string): void;
}

/** iframe permissions, following Apple's official embed code (spec §8.4). */
const IFRAME_ALLOW = "autoplay *; encrypted-media *; fullscreen *; clipboard-write";
const IFRAME_SANDBOX = [
	"allow-scripts",
	"allow-same-origin",
	"allow-popups",
	"allow-popups-to-escape-sandbox",
	"allow-forms",
	"allow-storage-access-by-user-activation",
	"allow-top-navigation-by-user-activation",
].join(" ");

/** Calls `onVisible` once when the element comes within 200 px of the viewport. */
function whenVisible(el: HTMLElement, onVisible: () => void): () => void {
	if (typeof IntersectionObserver === "undefined") {
		onVisible();
		return () => {};
	}
	const io = new IntersectionObserver(
		(entries) => {
			if (entries.some((e) => e.isIntersecting)) {
				io.disconnect();
				onVisible();
			}
		},
		{ rootMargin: "200px" },
	);
	io.observe(el);
	return () => io.disconnect();
}

function isVideo(service: ServiceId, kind: MediaKind): boolean {
	return getService(service).video || kind === "video";
}

/** Fixed height of a music player of this kind. */
function musicHeight(service: ServiceId, kind: MediaKind): number {
	if (service === "apple") return kind === "song" ? MUSIC_HEIGHT.appleSong : MUSIC_HEIGHT.appleList;
	if (service === "amazon") return MUSIC_HEIGHT.amazon;
	if (service === "netease") return kind === "song" ? MUSIC_HEIGHT.neteaseSong : MUSIC_HEIGHT.neteaseList;
	if (service === "spotify") {
		return kind === "track" || kind === "episode" ? MUSIC_HEIGHT.spotifyTrack : MUSIC_HEIGHT.spotifyList;
	}
	return kind === "track" || kind === "episode" ? MUSIC_HEIGHT.deezerTrack : MUSIC_HEIGHT.deezerList;
}

/** Kind of player expected before anything is resolved. */
function expectedKind(service: ServiceId): MediaKind {
	if (service === "apple") return "song";
	if (service === "deezer" || service === "spotify" || service === "amazon") return "track";
	if (service === "netease") return "song";
	return "video";
}

function sizeFor(spec: SizeSpec, service: ServiceId, kind: MediaKind, s: TextToMusicSettings) {
	return playerSize(spec, { video: isVideo(service, kind), musicHeight: musicHeight(service, kind) }, s.videoHeight);
}

function deezerTheme(s: TextToMusicSettings): "dark" | "light" {
	if (s.deezerTheme !== "auto") return s.deezerTheme;
	return activeDocument.body.hasClass("theme-dark") ? "dark" : "light";
}

/** What a directive will show, as far as can be known without the network. */
function plan(d: { service: ServiceId; query: string }, host: RenderHost): {
	c: Classified;
	service: ServiceId;
	kind: MediaKind;
	media: Media | null;
} {
	const r = host.resolver;
	const cc = host.appleCountry();
	const c = classify(d.service, d.query, cc);
	switch (c.type) {
		case "media":
			return { c, service: c.media.service, kind: c.media.kind, media: c.media };
		case "appleId": {
			const e = r.entry("apple", c.id);
			return { c, service: "apple", kind: "song", media: e?.pick ?? null };
		}
		case "shortUrl": {
			const target = r.shortUrlTarget(c.url);
			const u = target ? asUrl(target) : null;
			const resolved = u ? classifyUrl(u, cc) : null;
			if (resolved?.type === "media") {
				return { c, service: resolved.media.service, kind: resolved.media.kind, media: resolved.media };
			}
			return { c, service: c.service, kind: expectedKind(c.service), media: null };
		}
		case "unsupportedUrl":
			return { c, service: d.service, kind: expectedKind(d.service), media: null };
		case "words": {
			const e = r.entry(c.service, c.query);
			const kind = e?.pick.kind ?? expectedKind(c.service);
			return { c, service: c.service, kind, media: e?.pick ?? null };
		}
	}
}

/** Height Live Preview should reserve for a player line (−1 when unknown/one text line). */
export function estimatedPlayerHeight(d: MediaDirective, host: RenderHost): number {
	if (d.query === "") return -1;
	const p = plan(d, host);
	if (p.c.type === "unsupportedUrl") return -1;
	if (p.c.type === "words" && !isSearchable(p.c.service)) {
		// A link card: one line, plus the preview when it is shown.
		return host.settings.linkPreview && previewsSupported() ? PREVIEW_HEIGHT + 60 : -1;
	}
	const { rest } = extractStartTime(d.optionsText);
	return sizeFor(parseSize(rest), p.service, p.kind, host.settings).heightPx + 30;
}

function serviceName(lang: Lang, id: ServiceId): string {
	return t(lang, `service.${id}` as I18nKey);
}

function linkText(lang: Lang, service: ServiceId, title: string, artist?: string): string {
	const text = artist ? t(lang, "link.titleArtist", { title, artist }) : title;
	return t(lang, "link.withService", { text, service: serviceName(lang, service) });
}

/**
 * Renders into `parent`. Returns a cleanup function that must be called
 * when the element is discarded (stops observers and pending updates).
 */
export function renderPlayer(parent: HTMLElement, d: MediaDirective, host: RenderHost): () => void {
	const s = host.settings;
	const ui = host.uiLang();
	const lang = host.linkLang();
	const root = parent.createDiv({ cls: "ttmu-container" });
	root.dataset.ttmuService = d.service;
	root.dataset.ttmuQuery = d.query;
	let alive = true;
	const cleanups: Array<() => void> = [() => (alive = false)];

	const remember = () => host.notePlayerUsed(d.service, d.query);
	root.addEventListener("pointerdown", remember);
	root.addEventListener("focusin", remember);

	if (d.query === "") {
		root.createDiv({ cls: "ttmu-error", text: t(ui, "error.noQuery") });
		return () => {};
	}

	const { startSec: optionStart, rest } = extractStartTime(d.optionsText);
	const spec = parseSize(rest);
	const p = plan(d, host);
	const urlStart = p.c.type === "media" ? p.c.startSec : null;
	const startSec = optionStart ?? urlStart;

	// ---- building blocks ----
	let box: HTMLElement | null = null;
	const linkRow = root.createDiv({ cls: "ttmu-link-row" });
	const notes = root.createDiv({ cls: "ttmu-notes" });

	const ensureBox = (service: ServiceId, kind: MediaKind): HTMLElement => {
		if (!box) {
			box = createDiv({ cls: "ttmu-player" });
			root.insertBefore(box, linkRow);
		}
		const size = sizeFor(spec, service, kind, s);
		box.setCssProps({ "--ttmu-height": `${size.heightPx}px`, "--ttmu-width": size.width });
		return box;
	};

	const setLink = (text: string, href: string) => {
		linkRow.empty();
		linkRow.createEl("a", {
			cls: "external-link ttmu-link",
			text,
			href,
			attr: { target: "_blank", rel: "noopener noreferrer" },
		});
	};

	const writeNotes = (service: ServiceId) => {
		notes.empty();
		if (spec.unrecognized) notes.createDiv({ cls: "ttmu-note", text: t(ui, "error.optionsUnreadable") });
		if (optionStart !== null && !getService(service).video) {
			notes.createDiv({ cls: "ttmu-note", text: t(ui, "error.startUnsupported") });
		}
	};

	/** Obsidian's own YouTube embed, rendered into the box (see youtubeMedia). */
	let youtubeEmbed: Component | null = null;
	cleanups.push(() => youtubeEmbed?.unload());

	const showMedia = (m: Media, start: number | null = startSec) => {
		if (!alive) return;
		const b = ensureBox(m.service, m.kind);
		b.empty();
		youtubeEmbed?.unload();
		youtubeEmbed = null;
		const title = m.title ?? m.id;
		if (m.service === "youtube") {
			// YouTube refuses a plain iframe inside Obsidian; Obsidian's own
			// embed of a watch-page link works (and turns `t` into `start`).
			const comp = new Component();
			comp.load();
			youtubeEmbed = comp;
			b.addClass("ttmu-youtube");
			void MarkdownRenderer.render(host.app, `![](${youtubeWatchUrl(m.id, start)})`, b, "", comp);
			if (s.showLink) setLink(linkText(lang, m.service, title, m.artist), m.url);
			else linkRow.empty();
			writeNotes(m.service);
			return;
		}
		b.createEl("iframe", {
			cls: "ttmu-iframe",
			attr: {
				src: playerUrl(m, { theme: deezerTheme(s), startSec: getService(m.service).video ? start : null }),
				loading: "lazy",
				allowfullscreen: "true",
				allow: IFRAME_ALLOW,
				sandbox: IFRAME_SANDBOX,
				title: t(lang, "link.withService", { text: title, service: serviceName(lang, m.service) }),
			},
		});
		if (s.showLink) setLink(linkText(lang, m.service, title, m.artist), m.url);
		else linkRow.empty();
		writeNotes(m.service);
	};

	const showMessage = (service: ServiceId, kind: MediaKind, message: string, retry?: () => void) => {
		if (!alive) return;
		const b = ensureBox(service, kind);
		b.empty();
		const msg = b.createDiv({ cls: "ttmu-message" });
		msg.createDiv({ text: message });
		if (retry) {
			const btn = msg.createEl("button", { text: t(ui, "button.retry") });
			btn.addEventListener("click", (ev) => {
				ev.preventDefault();
				ev.stopPropagation();
				retry();
			});
		}
	};

	const showPending = (service: ServiceId, kind: MediaKind, searching: boolean) => {
		const b = ensureBox(service, kind);
		b.empty();
		const ph = b.createDiv({ cls: "ttmu-placeholder" });
		setIcon(ph.createSpan({ cls: "ttmu-placeholder-icon" }), getService(service).icon);
		if (searching) {
			ph.createSpan({ cls: "ttmu-spinner" });
			ph.createSpan({ text: t(ui, "state.searching", { service: serviceName(ui, service) }) });
		} else {
			ph.createSpan({ text: t(lang, "link.withService", { text: d.query, service: serviceName(lang, service) }) });
		}
	};

	/** Runs `job` when the player box scrolls near the viewport. */
	const lazily = (job: () => void) => {
		if (box) cleanups.push(whenVisible(box, job));
		else job();
	};

	const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

	// ---- by input type ----
	const c = p.c;
	if (p.media) {
		showMedia(p.media);
	} else if (c.type === "unsupportedUrl") {
		setLink(c.url, c.url);
		notes.createDiv({ cls: "ttmu-note", text: t(ui, "error.urlUnsupported") });
		if (spec.unrecognized) notes.createDiv({ cls: "ttmu-note", text: t(ui, "error.optionsUnreadable") });
	} else if (c.type === "appleId") {
		showPending("apple", "song", false);
		setLink(linkText(lang, "apple", c.id), `https://music.apple.com/${host.appleCountry()}/song/${c.id}`);
		writeNotes("apple");
		lazily(() => {
			showPending("apple", "song", true);
			void host.resolver.resolveAppleId(c.id).then((e) => showMedia(e.pick));
		});
	} else if (c.type === "shortUrl") {
		const run = (force: boolean) => {
			showPending(c.service, p.kind, true);
			host.resolver.resolveShortUrl(c.service, c.url, force).then(
				(target) => {
					const u = target ? asUrl(target) : null;
					const r = u ? classifyUrl(u, host.appleCountry()) : null;
					if (r?.type === "media") {
						// A start time in the resolved URL counts too; the options win.
						showMedia(r.media, optionStart ?? r.startSec);
					} else showMessage(c.service, p.kind, t(ui, "error.shortUrlFailed"));
				},
				(e) => showMessage(c.service, p.kind, t(ui, "error.shortUrlFailed") + `: ${errorText(e)}`, () => run(true)),
			);
		};
		showPending(c.service, p.kind, false);
		setLink(c.url, c.url);
		writeNotes(c.service);
		lazily(() => run(false));
	} else if (c.type === "words") {
		const service = c.service;
		const searchUrl = searchPageUrl(service, c.query, host.appleCountry());
		if (!isSearchable(service)) {
			// Words only become a link to the service's search page, shown as a
			// card with a preview of that page.
			linkRow.remove();
			cleanups.push(
				renderLinkCard(root, {
					url: searchUrl,
					label: t(lang, "link.searchOn", { query: c.query, service: serviceName(lang, service) }),
					icon: getService(service).icon,
					preview: s.linkPreview,
					whenVisible,
				}),
			);
			root.appendChild(notes);
			writeNotes(service);
		} else {
			setLink(t(lang, "link.withService", { text: c.query, service: serviceName(lang, service) }), searchUrl);
			writeNotes(service);
			showPending(service, p.kind, false);
			const run = (force: boolean) => {
				showPending(service, p.kind, true);
				host.resolver.resolveWords(service, c.query, force).then(
					(entry) => {
						if (entry) {
							showMedia(entry.pick);
							return;
						}
						let msg = t(ui, "error.noResults", { query: c.query, service: serviceName(ui, service) });
						if (service === "niconico") msg += ` ${t(ui, "error.niconicoDelay")}`;
						showMessage(service, p.kind, msg);
					},
					(e) =>
						showMessage(
							service,
							p.kind,
							t(ui, "error.network", { service: serviceName(ui, service), error: errorText(e) }),
							() => run(true),
						),
				);
			};
			lazily(() => run(false));
		}
	}

	return () => cleanups.forEach((f) => f());
}

/**
 * In-sentence command: the written words become the link, so the sentence
 * reads naturally. Never searches (spec §3.2): the link goes to the pinned
 * result if there is one, otherwise to the search page.
 */
/** Where an in-sentence link points and what its tooltip says, from the cache only. */
function inlineTarget(d: { service: ServiceId; query: string }, host: RenderHost): {
	href: string;
	label: string;
	service: ServiceId;
} {
	const lang = host.linkLang();
	const p = plan(d, host);
	if (p.media) {
		return {
			href: p.media.url,
			label: linkText(lang, p.media.service, p.media.title ?? p.media.id, p.media.artist),
			service: p.service,
		};
	}
	const c = p.c;
	let href: string;
	if (c.type === "words") href = searchPageUrl(c.service, c.query, host.appleCountry());
	else if (c.type === "appleId") href = `https://music.apple.com/${host.appleCountry()}/song/${c.id}`;
	else if (c.type === "media") href = c.media.url;
	else href = c.url;
	return {
		href,
		label: t(lang, "link.withService", { text: d.query, service: serviceName(lang, p.service) }),
		service: p.service,
	};
}

export function renderInlineLink(d: InlineDirective, host: RenderHost): HTMLElement {
	const target = inlineTarget(d, host);
	const a = createEl("a", {
		cls: "external-link ttmu-inline-link",
		href: target.href,
		attr: { target: "_blank", rel: "noopener noreferrer", title: target.label, "aria-label": target.label },
	});
	a.dataset.ttmuService = d.service;
	a.dataset.ttmuQuery = d.query;
	setIcon(a.createSpan({ cls: "ttmu-inline-icon" }), getService(target.service).icon);
	a.createSpan({ text: d.query });
	return a;
}

/**
 * Points the in-sentence links under `root` at the current cache. Called
 * after a search pins a result, so links written for the same words stop
 * pointing at the search page without re-rendering the whole note.
 */
export function refreshInlineLinks(root: ParentNode, host: RenderHost): void {
	for (const a of Array.from(root.querySelectorAll<HTMLAnchorElement>("a.ttmu-inline-link"))) {
		const service = a.dataset.ttmuService as ServiceId | undefined;
		const query = a.dataset.ttmuQuery;
		if (!service || query === undefined || !(service in SERVICES)) continue;
		const target = inlineTarget({ service, query }, host);
		if (a.getAttribute("href") === target.href) continue;
		a.setAttribute("href", target.href);
		a.setAttribute("title", target.label);
		a.setAttribute("aria-label", target.label);
	}
}

/**
 * Switches the Deezer players under `root` to the given theme (their URL
 * carries it), leaving every other player untouched.
 */
export function retintDeezerPlayers(root: ParentNode, theme: "dark" | "light"): void {
	for (const f of Array.from(root.querySelectorAll<HTMLIFrameElement>("iframe.ttmu-iframe"))) {
		const src = f.getAttribute("src") ?? "";
		const next = src.replace(/^(https:\/\/widget\.deezer\.com\/widget\/)(?:dark|light)\//, `$1${theme}/`);
		if (next !== src) f.setAttribute("src", next);
	}
}

/** The Deezer theme in effect: the setting, or Obsidian's light/dark theme. */
export function currentDeezerTheme(s: TextToMusicSettings): "dark" | "light" {
	return deezerTheme(s);
}
