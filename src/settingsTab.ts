/**
 * Settings screen, built with the declarative settings API (Obsidian 1.13+),
 * so every setting is indexed by Obsidian's settings search. Same layout and
 * trigger editor as Text to Map.
 */

import { App, getLanguage, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import { APPLE_MUSIC_COUNTRIES, countryForLanguage, countryName } from "./country";
import { I18nKey, Lang, LANG_NAMES, SUPPORTED_LANGS, t } from "./i18n";
import type TextToMusicPlugin from "./main";
import { getService, ServiceId } from "./services";
import { COUNTRY_RE, DEFAULT_SETTINGS, TextToMusicSettings } from "./settings";
import {
	defaultTriggers,
	effectiveTriggers,
	formatTriggerList,
	parseTriggerList,
	TRIGGER_TARGETS,
	TriggerListError,
	withTriggers,
} from "./triggers";

/** Dropdown value for "follow Obsidian's language" (stored as an empty string). */
const AUTO = "auto";

/** Control keys for trigger lists: `trigger:<service>`. Not stored under these names. */
const TRIGGER_PREFIX = "trigger:";

export class TextToMusicSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: TextToMusicPlugin,
	) {
		super(app, plugin);
	}

	private targetOf(key: string): ServiceId | null {
		if (!key.startsWith(TRIGGER_PREFIX)) return null;
		const target = key.slice(TRIGGER_PREFIX.length) as ServiceId;
		return TRIGGER_TARGETS.includes(target) ? target : null;
	}

	private serviceName(id: ServiceId): string {
		return t(this.plugin.uiLang(), `service.${id}` as I18nKey);
	}

	private triggerError(e: TriggerListError): string {
		const lang = this.plugin.uiLang();
		switch (e.kind) {
			case "empty":
				return t(lang, "error.trigger.empty");
			case "invalid":
				return t(lang, "error.trigger.invalid", { name: e.name });
			case "duplicate":
				return t(lang, "error.trigger.duplicate", { name: e.name, service: this.serviceName(e.other) });
		}
	}

	/**
	 * "Auto — <country for Obsidian's language>" first, then every Apple Music
	 * storefront by its name in the interface language. A code saved by hand
	 * that is not in the list is kept as an option, so it is not lost.
	 */
	private countryOptions(lang: Lang): Record<string, string> {
		const auto = countryForLanguage(getLanguage());
		const codes = new Set<string>(APPLE_MUSIC_COUNTRIES);
		const saved = this.plugin.settings.appleCountry;
		if (saved) codes.add(saved);
		const named = [...codes].map((cc) => [cc, countryName(cc, lang)] as const);
		named.sort((a, b) => a[1].localeCompare(b[1], lang));
		const options: Record<string, string> = {
			[AUTO]: t(lang, "option.autoCountry", { country: countryName(auto, lang) }),
		};
		for (const [cc, name] of named) options[cc] = name;
		return options;
	}

	getControlValue(key: string): unknown {
		const target = this.targetOf(key);
		if (target) return formatTriggerList(effectiveTriggers(target, this.plugin.settings.triggers));
		// Stored as "" when it follows Obsidian's language.
		if (key === "appleCountry") return this.plugin.settings.appleCountry || AUTO;
		return this.plugin.settings[key as keyof TextToMusicSettings];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const s = this.plugin.settings;
		const target = this.targetOf(key);
		if (target) {
			const parsed = parseTriggerList(String(value), target, s.triggers);
			// Invalid input is shown by `validate` and never stored.
			if ("error" in parsed) return;
			s.triggers = withTriggers(s.triggers, target, parsed.names);
			await this.plugin.saveSettings();
			return;
		}
		switch (key) {
			case "videoHeight":
				s.videoHeight =
					typeof value === "number" && Number.isFinite(value)
						? Math.max(200, Math.round(value))
						: DEFAULT_SETTINGS.videoHeight;
				break;
			case "appleCountry": {
				const cc = String(value).trim().toLowerCase();
				if (cc === AUTO) s.appleCountry = "";
				else if (COUNTRY_RE.test(cc)) s.appleCountry = cc;
				else return;
				break;
			}
			case "deezerTheme":
				s.deezerTheme = value === "dark" || value === "light" ? value : "auto";
				break;
			default:
				(s as unknown as Record<string, unknown>)[key] = value;
		}
		await this.plugin.saveSettings();
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const p = this.plugin;
		const lang = p.uiLang();
		// Examples in the texts use the current trigger names (`@{apple}` → `@music`).
		const names = { apple: effectiveTriggers("apple", p.settings.triggers)[0], rutube: effectiveTriggers("rutube", p.settings.triggers)[0] };
		const tr = (k: I18nKey, v?: Record<string, string | number>) => t(lang, k, { ...names, ...v });

		const countryOptions = this.countryOptions(lang);
		const langOptions: Record<string, string> = { auto: tr("option.auto") };
		for (const l of SUPPORTED_LANGS) langOptions[l] = LANG_NAMES[l];

		return [
			{
				type: "group",
				heading: tr("settings.heading.display"),
				items: [
					{
						name: tr("settings.videoHeight.name"),
						desc: tr("settings.videoHeight.desc"),
						control: {
							type: "number",
							key: "videoHeight",
							min: 200,
							step: 10,
							placeholder: String(DEFAULT_SETTINGS.videoHeight),
							validate: (v) => (v >= 200 ? undefined : tr("settings.videoHeight.desc")),
						},
					},
					{
						name: tr("settings.showLink.name"),
						desc: tr("settings.showLink.desc"),
						control: { type: "toggle", key: "showLink" },
					},
					{
						name: tr("settings.linkPreview.name"),
						desc: tr("settings.linkPreview.desc"),
						control: { type: "toggle", key: "linkPreview" },
					},
					{
						name: tr("settings.inline.name"),
						desc: tr("settings.inline.desc"),
						control: { type: "toggle", key: "inlineEnabled" },
					},
					{
						name: tr("settings.linkLang.name"),
						desc: tr("settings.linkLang.desc"),
						control: { type: "dropdown", key: "linkLang", options: langOptions },
					},
				],
			},
			{
				type: "group",
				heading: tr("settings.heading.services"),
				items: [
					{
						name: tr("settings.appleCountry.name"),
						desc: tr("settings.appleCountry.desc"),
						control: { type: "dropdown", key: "appleCountry", options: countryOptions },
					},
					{
						name: tr("settings.deezerTheme.name"),
						desc: tr("settings.deezerTheme.desc"),
						control: {
							type: "dropdown",
							key: "deezerTheme",
							options: { auto: tr("option.auto"), dark: tr("option.dark"), light: tr("option.light") },
						},
					},
					{
						name: tr("settings.rutubeAdult.name"),
						desc: tr("settings.rutubeAdult.desc"),
						control: { type: "toggle", key: "rutubeAllowAdult" },
					},
				],
			},
			{
				type: "group",
				heading: tr("settings.heading.triggers"),
				items: [
					{ name: tr("settings.triggers.about.name"), desc: tr("settings.triggers.about.desc") },
					...TRIGGER_TARGETS.map((target) => {
						const kind = getService(target).searchable
							? "settings.trigger.kind.search"
							: "settings.trigger.kind.link";
						const defaults = formatTriggerList(defaultTriggers(target));
						return {
							name: this.serviceName(target),
							desc: tr("settings.trigger.desc", { kind: tr(kind), value: defaults }),
							aliases: defaultTriggers(target),
							control: {
								type: "text" as const,
								key: `${TRIGGER_PREFIX}${target}`,
								placeholder: defaults,
								validate: (v: string) => {
									const parsed = parseTriggerList(v, target, this.plugin.settings.triggers);
									return "error" in parsed ? this.triggerError(parsed.error) : undefined;
								},
							},
						};
					}),
					{
						name: tr("settings.triggers.reset.name"),
						desc: tr("settings.triggers.reset.desc"),
						render: (setting) => {
							setting.addButton((b) =>
								b.setButtonText(tr("settings.triggers.reset.button")).onClick(() => {
									p.settings.triggers = {};
									void p.saveSettings().then(() => this.update());
								}),
							);
						},
					},
				],
			},
			{
				type: "group",
				heading: tr("settings.heading.cache"),
				items: [
					{
						name: tr("settings.cache.name"),
						desc: tr("settings.cache.desc", { count: p.resolver.cacheSize() }),
						render: (setting) => {
							setting.addButton((b) =>
								b.setButtonText(tr("settings.cache.clear")).onClick(() => {
									void p.clearCache().then(() => this.update());
								}),
							);
						},
					},
					{ name: tr("settings.privacy.name"), desc: tr("settings.privacy") },
				],
			},
		];
	}
}
