/**
 * The part of Electron the plugin uses (desktop only). Electron is provided
 * by Obsidian at run time and is not a dependency of the plugin.
 */
declare module "electron" {
	export const shell: { openExternal(url: string): Promise<void> } | undefined;
}
