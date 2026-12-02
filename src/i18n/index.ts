/**
 * UI translations. One file per language; a missing key falls back to English.
 *
 * The 15 languages below all have a translation file. Language detection
 * follows Obsidian's language codes; plain Portuguese ("pt", "pt-PT")
 * uses the Brazilian Portuguese strings, and Hong Kong / Macau / Hant
 * Chinese use Traditional Chinese.
 */

import en, { I18nKey, Strings } from "./en";
import de from "./de";
import es from "./es";
import fr from "./fr";
import id from "./id";
import it from "./it";
import ja from "./ja";
import ko from "./ko";
import ptBR from "./pt-BR";
import ru from "./ru";
import tr from "./tr";
import uk from "./uk";
import vi from "./vi";
import zh from "./zh";
import zhTW from "./zh-TW";

export type { I18nKey };

export const SUPPORTED_LANGS = [
	"en", "de", "es", "fr", "id", "it", "ja", "ko",
	"pt-BR", "ru", "tr", "uk", "vi", "zh", "zh-TW",
] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

/** Native names for the language dropdown. */
export const LANG_NAMES: Record<Lang, string> = {
	en: "English",
	de: "Deutsch",
	es: "Español",
	fr: "Français",
	id: "Bahasa Indonesia",
	it: "Italiano",
	ja: "日本語",
	ko: "한국어",
	"pt-BR": "Português (Brasil)",
	ru: "Русский",
	tr: "Türkçe",
	uk: "Українська",
	vi: "Tiếng Việt",
	zh: "简体中文",
	"zh-TW": "繁體中文",
};

export const LOCALES: Record<Lang, Strings> = {
	en,
	de,
	es,
	fr,
	id,
	it,
	ja,
	ko,
	"pt-BR": ptBR,
	ru,
	tr,
	uk,
	vi,
	zh,
	"zh-TW": zhTW,
};

/** Maps an Obsidian language code to a supported one, or "en". */
export function normalizeLang(code: string | null | undefined): Lang {
	if (!code) return "en";
	if ((SUPPORTED_LANGS as readonly string[]).includes(code)) return code as Lang;
	const lower = code.toLowerCase().replace(/_/g, "-");
	if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-mo" || lower.startsWith("zh-hant")) return "zh-TW";
	if (lower.startsWith("zh")) return "zh";
	const base = lower.split("-")[0];
	if (base === "pt") return "pt-BR";
	if ((SUPPORTED_LANGS as readonly string[]).includes(base)) return base as Lang;
	return "en";
}

export function t(lang: Lang, key: I18nKey, vars?: Record<string, string | number>): string {
	let s = LOCALES[lang]?.[key] ?? en[key];
	if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
	return s;
}
