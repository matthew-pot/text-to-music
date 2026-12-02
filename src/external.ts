/**
 * Opens a web page in the system's default browser, not in Obsidian's web
 * viewer. Obsidian routes window.open() and external links to its web viewer
 * when "Open external links" is on, where signing in to the services does not
 * work, so on desktop the page is handed to Electron's shell directly.
 */

import { Platform } from "obsidian";

interface ElectronShell {
	shell?: { openExternal(url: string): Promise<void> };
}

export function openInDefaultBrowser(url: string): void {
	if (!/^https?:\/\//i.test(url)) return;
	if (Platform.isDesktopApp) {
		try {
			// Electron only exists on desktop, so it is loaded when needed.
			const electron = require("electron") as ElectronShell;
			if (electron.shell) {
				void electron.shell.openExternal(url);
				return;
			}
		} catch {
			// fall back below
		}
	}
	window.open(url, "_blank");
}

/** Links the plugin creates: the link under a player and in-sentence links. */
const OWN_LINKS = "a.ttmu-link, a.ttmu-inline-link";

/**
 * Click handler for a window (capture phase, so it runs before Obsidian's
 * own link handling): sends the plugin's links to the default browser.
 */
export function handleOwnLinkClick(ev: MouseEvent): void {
	if (ev.type === "click" && ev.button !== 0) return;
	if (ev.type === "auxclick" && ev.button !== 1) return;
	// Not `instanceof Element`: that fails for clicks in pop-out windows.
	const a = (ev.target as Element | null)?.closest?.(OWN_LINKS);
	const href = a?.getAttribute("href");
	if (!a || !href || !/^https?:\/\//i.test(href)) return;
	ev.preventDefault();
	ev.stopPropagation();
	openInDefaultBrowser(href);
}
