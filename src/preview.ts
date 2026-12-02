/**
 * Link cards: when words only become a link (Spotify, Amazon Music, YouTube
 * Music, NetEase Cloud Music, Bilibili), the link is shown as a card with a
 * small, live, non-interactive preview of the page it opens.
 *
 * The preview uses Electron's <webview> (as Obsidian's own web viewer does):
 * these search pages refuse to be shown in an iframe. It exists on desktop
 * only; on mobile the card has no preview. A click anywhere on the card opens
 * the page in the default browser.
 */

import { Platform, setIcon } from "obsidian";
import { openInDefaultBrowser } from "./external";

/** Height of the preview area (px). The page is drawn at twice the size and scaled down. */
export const PREVIEW_HEIGHT = 220;
const SCALE = 0.5;

/** Separate, in-memory session: nothing the previews set is kept or shared with Obsidian. */
const PARTITION = "text-to-music-preview";

/** The part of Electron's <webview> element that is used here. */
interface WebviewElement extends HTMLElement {
	setAudioMuted?(muted: boolean): void;
}

export interface LinkCardOptions {
	url: string;
	/** Text of the link, e.g. "Search “Lemon” on Spotify". */
	label: string;
	icon: string;
	/** Show the live preview (desktop only). */
	preview: boolean;
	/** Calls `start` once the card is near the viewport; returns a cleanup. */
	whenVisible(el: HTMLElement, start: () => void): () => void;
}

/** True where a preview can be shown. */
export function previewsSupported(): boolean {
	return Platform.isDesktopApp;
}

/** Builds the card into `parent`. Returns a cleanup function. */
export function renderLinkCard(parent: HTMLElement, o: LinkCardOptions): () => void {
	const card = parent.createDiv({ cls: "ttmu-card", attr: { role: "link", tabindex: "0", title: o.url } });
	const head = card.createDiv({ cls: "ttmu-card-head" });
	setIcon(head.createSpan({ cls: "ttmu-card-icon" }), o.icon);
	head.createEl("a", {
		cls: "external-link ttmu-link",
		text: o.label,
		href: o.url,
		attr: { target: "_blank", rel: "noopener noreferrer" },
	});
	let host = "";
	try {
		host = new URL(o.url).hostname;
	} catch {
		// no host shown
	}
	if (host) head.createSpan({ cls: "ttmu-card-host", text: host });

	const open = (ev: Event) => {
		// The link itself is handled by the plugin's global link handler.
		if ((ev.target as Element | null)?.closest?.("a")) return;
		ev.preventDefault();
		void openInDefaultBrowser(o.url);
	};
	card.addEventListener("click", open);
	card.addEventListener("keydown", (ev) => {
		if (ev.key === "Enter" || ev.key === " ") open(ev);
	});

	const cleanups: Array<() => void> = [];
	if (o.preview && previewsSupported()) {
		const area = card.createDiv({ cls: "ttmu-card-preview" });
		area.setCssProps({ "--ttmu-preview-height": `${PREVIEW_HEIGHT}px` });
		const frame = area.createDiv({ cls: "ttmu-card-frame" });
		frame.setCssProps({
			"--ttmu-preview-scale": String(SCALE),
			"--ttmu-preview-inner-height": `${PREVIEW_HEIGHT / SCALE}px`,
		});
		let view: WebviewElement | null = null;
		cleanups.push(
			o.whenVisible(area, () => {
				const v: WebviewElement = area.doc.createElement("webview");
				v.addClass("ttmu-card-webview");
				v.setAttribute("partition", PARTITION);
				v.setAttribute("src", o.url);
				// A preview must never play sound.
				v.addEventListener("dom-ready", () => v.setAudioMuted?.(true));
				frame.appendChild(v);
				view = v;
			}),
		);
		cleanups.push(() => view?.remove());
	}
	return () => cleanups.forEach((f) => f());
}
