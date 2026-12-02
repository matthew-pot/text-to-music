import type { Extension } from "@codemirror/state";
import {
	App,
	debounce,
	Editor,
	getLanguage,
	MarkdownRenderChild,
	MarkdownView,
	Notice,
	Plugin,
	setIcon,
	SuggestModal,
	WorkspaceLeaf,
} from "obsidian";
import { classify } from "./classify";
import { effectiveCountry } from "./country";
import { handleOwnLinkClick, openInDefaultBrowser } from "./external";
import { isServicePage } from "./servicePages";
import { I18nKey, Lang, normalizeLang, t } from "./i18n";
import { livePreviewExtension, resetScanCache } from "./livePreview";
import { configureTriggers, findInline, lineContexts, maskNonText, parseCodeBlock, parseLine } from "./parser";
import { makeReadingModeProcessor } from "./readingMode";
import { currentDeezerTheme, refreshInlineLinks, renderPlayer, RenderHost, retintDeezerPlayers } from "./render";
import { mergeCountryKeys, sanitizeCache } from "./cache";
import { Resolver } from "./resolver";
import { formatDuration, isSearchable } from "./search";
import { Candidate, getService, SERVICE_IDS, ServiceId } from "./services";
import { COUNTRY_RE, DEFAULT_SETTINGS, PluginData, TextToMusicSettings } from "./settings";
import { TextToMusicSettingTab } from "./settingsTab";
import { effectiveTriggers, sanitizeOverrides, TRIGGER_TARGETS } from "./triggers";

/** A new web viewer tab is checked every 100 ms, for at most 3 s. */
const WEB_LEAF_CHECK_MS = 100;
const WEB_LEAF_CHECKS = 30;

/** Format of data.json (see PluginData.version). */
const DATA_VERSION = 3;

/** Plugin ID used up to 0.1.1, when the plugin was called "Text to Media". */
const OLD_PLUGIN_ID = "text-to-media";

/** A directive the commands act on: which service, which words. */
interface Target {
	service: ServiceId;
	query: string;
}

export default class TextToMusicPlugin extends Plugin implements RenderHost {
	settings: TextToMusicSettings = { ...DEFAULT_SETTINGS };
	resolver!: Resolver;
	private data: PluginData = { settings: this.settings, resolveCache: {} };
	/** Bumped when views must re-render (settings change, new pick, cache cleared). */
	private generation = 0;
	/**
	 * Registered once; its contents are swapped on refresh and applied with
	 * workspace.updateOptions() (Obsidian's documented pattern).
	 */
	private editorExtensions: Extension[] = [];
	/** Code block languages registered so far (cannot be unregistered until reload). */
	private codeBlocks = new Set<string>();
	/** The player the user last clicked or focused (for commands in reading view). */
	private lastUsed: Target | null = null;
	/** The object the resolver reads and writes; kept across reloads of data.json. */
	private cacheStore: PluginData["resolveCache"] = {};
	private deezerTheme: "dark" | "light" = "light";

	async onload() {
		await this.loadPluginData();
		this.cacheStore = this.data.resolveCache;
		this.resolver = new Resolver(
			() => ({ ...this.settings, appleCountry: this.appleCountry() }),
			this.cacheStore,
			() => this.persist(),
			this.manifest.version,
			() => this.refreshInlineLinksSoon(),
		);

		this.addSettingTab(new TextToMusicSettingTab(this.app, this));

		// Reading mode: `@trigger words` at line start, `@trigger(words)` in sentences
		this.registerMarkdownPostProcessor(makeReadingModeProcessor(this.app, this));

		// Live Preview
		this.editorExtensions.push(livePreviewExtension(this, () => this.generation));
		this.registerEditorExtension(this.editorExtensions);

		// Code block form: ```music / ```niconico / ...
		this.registerCodeBlocks();

		// The plugin's links open in the default browser, not in Obsidian's web
		// viewer (where signing in to the services fails). Main window and pop-outs.
		const watchLinks = (win: Window) => {
			this.registerDomEvent(win, "click", handleOwnLinkClick, { capture: true });
			this.registerDomEvent(win, "auxclick", handleOwnLinkClick, { capture: true });
		};
		watchLinks(window);
		this.registerEvent(this.app.workspace.on("window-open", (w) => watchLinks(w.win)));
		// Buttons inside a player (Sign In, View in Apple Music…) open a window
		// that Obsidian puts in its web viewer when "Open external links" is on,
		// where signing in does not work. Move such a page to the default browser.
		this.app.workspace.onLayoutReady(() => this.markWebLeavesSeen());
		this.registerEvent(this.app.workspace.on("layout-change", () => this.movePlayerPagesToBrowser()));

		// Deezer players carry the theme in their URL: follow Obsidian's light/dark switch.
		this.deezerTheme = currentDeezerTheme(this.settings);
		this.registerEvent(this.app.workspace.on("css-change", () => this.followTheme()));

		const lang = this.uiLang();
		this.addCommand({
			id: "insert-media",
			name: t(lang, "command.insertMedia"),
			editorCallback: (editor: Editor) => {
				new ServiceModal(this.app, this, (service) => this.insertTrigger(editor, service)).open();
			},
		});
		this.addCommand({
			id: "choose-result",
			name: t(lang, "command.chooseResult"),
			callback: () => void this.chooseResult(false),
		});
		this.addCommand({
			id: "research",
			name: t(lang, "command.research"),
			callback: () => void this.chooseResult(true),
		});
		this.addCommand({
			id: "clear-cache",
			name: t(lang, "command.clearCache"),
			callback: async () => {
				const n = await this.clearCache();
				new Notice(t(this.uiLang(), "notice.cacheCleared", { count: n }));
			},
		});
	}

	onunload() {
		void this.resolver?.flush();
	}

	/** data.json changed on disk (Obsidian Sync, another device): take it over. */
	async onExternalSettingsChange() {
		await this.loadPluginData();
		this.resolver.replaceCache(this.data.resolveCache);
		this.data.resolveCache = this.cacheStore;
		this.registerCodeBlocks();
		this.refreshViews();
	}

	/** Every document root that may hold players or links (main window and pop-outs). */
	private eachViewRoot(fn: (root: HTMLElement) => void) {
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof MarkdownView) fn(leaf.view.containerEl);
		});
	}

	/** In-sentence links only read the cache: point them at a result pinned just now. */
	private refreshInlineLinksSoon = debounce(
		() => this.eachViewRoot((root) => refreshInlineLinks(root, this)),
		300,
		true,
	);

	private followTheme() {
		const theme = currentDeezerTheme(this.settings);
		if (theme === this.deezerTheme) return;
		this.deezerTheme = theme;
		this.eachViewRoot((root) => retintDeezerPlayers(root, theme));
	}

	/**
	 * A web viewer tab that a player has just opened is closed and its page is
	 * opened in the default browser instead. "Opened by a player" means: the
	 * tab is new, shows a page of one of the services, and a player of this
	 * plugin has the keyboard focus (a button inside it was just clicked).
	 * Other web viewer tabs are never touched.
	 */
	private movePlayerPagesToBrowser() {
		const fromPlayer = this.playerHasFocus();
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view.getViewType() !== "webviewer" || this.seenWebLeaves.has(leaf)) return;
			this.seenWebLeaves.add(leaf);
			if (fromPlayer) this.watchNewWebLeaf(leaf);
		});
	}

	/**
	 * A new web viewer tab gets its address a moment after it is created, and
	 * Obsidian sends no event then: check it a few times.
	 */
	private watchNewWebLeaf(leaf: WorkspaceLeaf) {
		let tries = 0;
		const timer = window.setInterval(() => {
			const url: unknown = (leaf.getViewState().state as { url?: unknown } | undefined)?.url;
			if (typeof url === "string" && url !== "") {
				window.clearInterval(timer);
				if (isServicePage(url)) {
					leaf.detach();
					void openInDefaultBrowser(url);
				}
			} else if (++tries >= WEB_LEAF_CHECKS) {
				window.clearInterval(timer);
			}
		}, WEB_LEAF_CHECK_MS);
		this.register(() => window.clearInterval(timer));
	}

	/** True if a player iframe of this plugin is the focused element of an open window. */
	private playerHasFocus(): boolean {
		// Every window that holds a leaf (the main window and pop-outs).
		const docs = new Set<Document>([activeDocument]);
		this.app.workspace.iterateAllLeaves((leaf) => docs.add(leaf.view.containerEl.ownerDocument));
		for (const doc of docs) {
			const el = doc.activeElement;
			if (el?.tagName === "IFRAME" && el.closest(".ttmu-player")) return true;
		}
		return false;
	}

	private markWebLeavesSeen() {
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view.getViewType() === "webviewer") this.seenWebLeaves.add(leaf);
		});
	}

	/** Web viewer tabs already looked at (only new ones are moved). */
	private seenWebLeaves = new WeakSet<WorkspaceLeaf>();

	// ---- RenderHost ----

	/** Obsidian's UI language. */
	uiLang(): Lang {
		return normalizeLang(getLanguage());
	}

	linkLang(): Lang {
		return this.settings.linkLang === "auto" ? this.uiLang() : this.settings.linkLang;
	}

	appleCountry(): string {
		return effectiveCountry(this.settings.appleCountry, getLanguage());
	}

	notePlayerUsed(service: ServiceId, query: string): void {
		this.lastUsed = { service, query };
	}

	// ---- commands ----

	private insertTrigger(editor: Editor, service: ServiceId) {
		const insert = `@${effectiveTriggers(service, this.settings.triggers)[0]} `;
		const cur = editor.getCursor();
		const line = editor.getLine(cur.line);
		if (line.trim() === "") {
			editor.setLine(cur.line, insert);
			editor.setCursor({ line: cur.line, ch: insert.length });
		} else {
			editor.replaceRange(`\n${insert}`, { line: cur.line, ch: line.length });
			editor.setCursor({ line: cur.line + 1, ch: insert.length });
		}
	}

	/** The directive at the editor cursor, or else the player last used. */
	private currentTarget(): Target | null {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (view && view.getMode() === "source") {
			const found = directiveAt(view.editor);
			if (found) return found;
		}
		return this.lastUsed;
	}

	private async chooseResult(searchAgain: boolean) {
		const ui = this.uiLang();
		const target = this.currentTarget();
		if (!target) {
			new Notice(t(ui, "notice.noDirective", { apple: effectiveTriggers("apple", this.settings.triggers)[0] }));
			return;
		}
		const c = classify(target.service, target.query, this.appleCountry());
		if (c.type !== "words") {
			new Notice(t(ui, "notice.notSearch"));
			return;
		}
		const serviceName = t(ui, `service.${c.service}` as I18nKey);
		if (!isSearchable(c.service)) {
			new Notice(t(ui, "notice.linkOnly", { service: serviceName }));
			return;
		}
		try {
			let candidates: Candidate[];
			if (searchAgain) {
				const hadPick = this.resolver.entry(c.service, c.query) !== null;
				candidates = await this.resolver.research(c.service, c.query);
				if (!hadPick && candidates.length > 0) this.refreshViews();
			} else {
				const entry =
					this.resolver.entry(c.service, c.query) ?? (await this.resolver.resolveWords(c.service, c.query, true));
				candidates = entry?.candidates ?? [];
			}
			if (candidates.length === 0) {
				new Notice(t(ui, "error.noResults", { query: c.query, service: serviceName }));
				return;
			}
			new ChooseResultModal(this.app, this, c.service, c.query).open();
		} catch (e) {
			const error = e instanceof Error ? e.message : String(e);
			new Notice(t(ui, "error.network", { service: serviceName, error }));
		}
	}

	async choose(service: ServiceId, query: string, pick: Candidate) {
		const entry = this.resolver.entry(service, query);
		await this.resolver.choose(service, query, pick, entry?.candidates ?? [pick]);
		this.refreshViews();
	}

	async clearCache(): Promise<number> {
		const n = await this.resolver.clearCache();
		this.refreshViews();
		return n;
	}

	// ---- settings / data ----

	/**
	 * Registers a code block processor for every current trigger name not yet
	 * registered. A name the user later removes stays registered until reload,
	 * so the handler re-checks it and falls back to a plain code block.
	 */
	private registerCodeBlocks() {
		for (const target of TRIGGER_TARGETS) {
			for (const trigger of effectiveTriggers(target, this.settings.triggers)) {
				for (const name of new Set([trigger, trigger.toLowerCase()])) {
					if (this.codeBlocks.has(name)) continue;
					this.codeBlocks.add(name);
					try {
						this.registerMarkdownCodeBlockProcessor(name, (source, el, ctx) => {
							const d = parseCodeBlock(name, source);
							if (!d) {
								el.createEl("pre").createEl("code", { text: source });
								return;
							}
							const child = new MarkdownRenderChild(el);
							child.register(renderPlayer(el, d, this));
							ctx.addChild(child);
						});
					} catch (e) {
						// e.g. another plugin already owns this code block language
						console.warn(`[text-to-music] could not register code block "${name}"`, e);
					}
				}
			}
		}
	}

	private async loadPluginData() {
		const raw = ((await this.loadData()) ?? (await this.dataFromOldId()) ?? {}) as Partial<PluginData>;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings ?? {});
		const s = this.settings;
		if (typeof s.appleCountry !== "string" || (s.appleCountry !== "" && !COUNTRY_RE.test(s.appleCountry))) {
			s.appleCountry = DEFAULT_SETTINGS.appleCountry;
		}
		// Before 0.3.0 the default was a fixed "jp", written into data.json on the
		// first save. Treat it as the new default: follow Obsidian's language.
		if ((raw.version ?? 1) < DATA_VERSION && s.appleCountry === "jp") s.appleCountry = "";
		if (typeof s.videoHeight !== "number" || !Number.isFinite(s.videoHeight)) {
			s.videoHeight = DEFAULT_SETTINGS.videoHeight;
		}
		s.videoHeight = Math.max(200, Math.round(s.videoHeight));
		if (!["auto", "dark", "light"].includes(s.deezerTheme)) s.deezerTheme = DEFAULT_SETTINGS.deezerTheme;
		s.triggers = sanitizeOverrides(s.triggers);
		configureTriggers(s.triggers);
		// Results are shared by all devices (0.5.0). Run on every load, since a
		// synced device with an older version may still write per-country keys.
		const loaded = sanitizeCache(raw.resolveCache);
		const resolveCache = mergeCountryKeys(loaded, this.appleCountry());
		this.data = { settings: s, resolveCache, version: DATA_VERSION };
		// Save the merge at once, so that every device sees the same choice.
		if ((raw.version ?? 1) < DATA_VERSION || Object.keys(resolveCache).length !== Object.keys(loaded).length) {
			await this.persist();
		}
	}

	/**
	 * Until 0.1.1 the plugin was called "Text to Media" with the ID
	 * `text-to-media`. On the first start under the new ID, settings and saved
	 * results are taken over from the old folder (it is left in place).
	 */
	private async dataFromOldId(): Promise<unknown> {
		const path = `${this.app.vault.configDir}/plugins/${OLD_PLUGIN_ID}/data.json`;
		try {
			if (!(await this.app.vault.adapter.exists(path))) return null;
			const data: unknown = JSON.parse(await this.app.vault.adapter.read(path));
			if (!data || typeof data !== "object") return null;
			await this.saveData(data);
			return data;
		} catch (e) {
			console.warn("[text-to-music] could not read the settings of Text to Media", e);
			return null;
		}
	}

	private async persist() {
		this.data.settings = this.settings;
		await this.saveData(this.data);
	}

	async saveSettings() {
		await this.persist();
		// Trigger names take effect at once; rendering follows (debounced).
		configureTriggers(this.settings.triggers);
		this.registerCodeBlocks();
		this.refreshViewsSoon();
	}

	/** Debounced: text settings save on every keystroke, and each refresh reloads every player. */
	private refreshViewsSoon = debounce(() => this.refreshViews(), 500, true);

	/** Re-render Live Preview widgets and reading views. */
	refreshViews() {
		this.deezerTheme = currentDeezerTheme(this.settings);
		this.generation++;
		resetScanCache();
		// A new StateField instance is created from scratch in every editor,
		// so all Live Preview widgets are rebuilt.
		this.editorExtensions.length = 0;
		this.editorExtensions.push(livePreviewExtension(this, () => this.generation));
		this.app.workspace.updateOptions();
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof MarkdownView) leaf.view.previewMode?.rerender(true);
		});
	}
}

/**
 * Finds the directive at the editor cursor: a line-start player, an
 * in-sentence command under the cursor, or the code block around it.
 */
function directiveAt(editor: Editor): Target | null {
	const cur = editor.getCursor();
	const lines = editor.getValue().split("\n");
	const contexts = lineContexts(lines);
	const line = lines[cur.line] ?? "";

	if (contexts[cur.line] === "line") {
		const d = parseLine(line);
		if (d) return { service: d.service, query: d.query };
	}
	if (contexts[cur.line] !== "skip") {
		const hit = findInline(maskNonText(line)).find((d) => !d.escaped && d.start <= cur.ch && cur.ch <= d.end);
		if (hit) return { service: hit.service, query: hit.query };
	}

	// Code block form: find the fence that encloses the cursor.
	let open: { line: number; ch: string; len: number; lang: string } | null = null;
	for (let i = 0; i < lines.length; i++) {
		const f = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(lines[i]);
		if (open) {
			if (f && f[1][0] === open.ch && f[1].length >= open.len && lines[i].trim() === f[1]) {
				if (cur.line > open.line && cur.line < i) {
					const d = parseCodeBlock(open.lang, lines.slice(open.line + 1, i).join("\n"));
					return d ? { service: d.service, query: d.query } : null;
				}
				open = null;
			}
		} else if (f) {
			if (i > cur.line) break;
			open = { line: i, ch: f[1][0], len: f[1].length, lang: f[2] };
		}
	}
	return null;
}

/** "Insert media": pick one of the five services. */
class ServiceModal extends SuggestModal<ServiceId> {
	constructor(
		app: App,
		private plugin: TextToMusicPlugin,
		private onPick: (service: ServiceId) => void,
	) {
		super(app);
		this.setPlaceholder(t(plugin.uiLang(), "modal.pickService"));
	}

	private name(id: ServiceId): string {
		return t(this.plugin.uiLang(), `service.${id}` as I18nKey);
	}

	getSuggestions(query: string): ServiceId[] {
		const q = query.trim().toLowerCase();
		return SERVICE_IDS.filter(
			(id) =>
				q === "" ||
				this.name(id).toLowerCase().includes(q) ||
				effectiveTriggers(id, this.plugin.settings.triggers).some((n) => n.toLowerCase().includes(q)),
		);
	}

	renderSuggestion(id: ServiceId, el: HTMLElement): void {
		el.addClass("ttmu-suggestion");
		setIcon(el.createSpan({ cls: "ttmu-suggestion-icon" }), getService(id).icon);
		const body = el.createDiv();
		body.createDiv({ text: this.name(id) });
		body.createDiv({
			cls: "ttmu-suggestion-note",
			text: `@${effectiveTriggers(id, this.plugin.settings.triggers)[0]}`,
		});
	}

	onChooseSuggestion(id: ServiceId): void {
		this.onPick(id);
	}
}

type ResultItem = { kind: "candidate"; candidate: Candidate } | { kind: "research" };

/** "Choose a different result": the stored candidates plus "Search again". */
class ChooseResultModal extends SuggestModal<ResultItem> {
	constructor(
		app: App,
		private plugin: TextToMusicPlugin,
		private service: ServiceId,
		private query: string,
	) {
		super(app);
		this.setPlaceholder(t(plugin.uiLang(), "modal.placeholder", { query }));
	}

	getSuggestions(filter: string): ResultItem[] {
		const entry = this.plugin.resolver.entry(this.service, this.query);
		const f = filter.trim().toLowerCase();
		const items: ResultItem[] = (entry?.candidates ?? [])
			.filter((c) => f === "" || `${c.title ?? ""} ${c.artist ?? ""}`.toLowerCase().includes(f))
			.map((candidate) => ({ kind: "candidate", candidate }));
		items.push({ kind: "research" });
		return items;
	}

	renderSuggestion(item: ResultItem, el: HTMLElement): void {
		const ui = this.plugin.uiLang();
		el.addClass("ttmu-suggestion");
		if (item.kind === "research") {
			setIcon(el.createSpan({ cls: "ttmu-suggestion-icon" }), "refresh-cw");
			el.createDiv({ text: t(ui, "modal.research") });
			return;
		}
		const c = item.candidate;
		const pick = this.plugin.resolver.entry(this.service, this.query)?.pick;
		const current = pick !== undefined && pick.service === c.service && pick.id === c.id;
		setIcon(el.createSpan({ cls: "ttmu-suggestion-icon" }), current ? "check" : getService(c.service).icon);
		const body = el.createDiv();
		body.createDiv({ text: c.title ?? c.id });
		const meta = [c.artist, formatDuration(c.duration)].filter((x) => x).join(" · ");
		const note = current ? [meta, t(ui, "modal.current")].filter((x) => x).join(" — ") : meta;
		if (note) body.createDiv({ cls: "ttmu-suggestion-note", text: note });
	}

	onChooseSuggestion(item: ResultItem): void {
		if (item.kind === "research") {
			// Opens again with the fresh list once the search is done.
			void this.searchAgain();
			return;
		}
		void this.plugin.choose(this.service, this.query, item.candidate);
	}

	private async searchAgain() {
		const ui = this.plugin.uiLang();
		const serviceName = t(ui, `service.${this.service}` as I18nKey);
		try {
			const hadPick = this.plugin.resolver.entry(this.service, this.query) !== null;
			const candidates = await this.plugin.resolver.research(this.service, this.query);
			if (!hadPick && candidates.length > 0) this.plugin.refreshViews();
			if (candidates.length === 0) {
				new Notice(t(ui, "error.noResults", { query: this.query, service: serviceName }));
				return;
			}
			new ChooseResultModal(this.app, this.plugin, this.service, this.query).open();
		} catch (e) {
			const error = e instanceof Error ? e.message : String(e);
			new Notice(t(ui, "error.network", { service: serviceName, error }));
		}
	}
}
