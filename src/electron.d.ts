/**
 * The part of Electron the plugin uses (desktop only). Electron is provided
 * by Obsidian at run time and is not a dependency of the plugin.
 */
declare module "electron" {
	export const shell: { openExternal(url: string): Promise<void> } | undefined;
}

/** Electron's <webview> element (desktop), as far as the link previews use it. */
interface ElectronWebviewElement extends HTMLElement {
	setAudioMuted?(muted: boolean): void;
}

/** Lets Obsidian's createEl() create a <webview>. */
interface HTMLElementTagNameMap {
	webview: ElectronWebviewElement;
}
