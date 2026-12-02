/**
 * The Apple Music storefront that matches Obsidian's language, used when
 * the "Apple Music country" setting is left empty. Pure functions, unit tested.
 */

/** Language → the country whose store most speakers of it use. */
const BY_LANGUAGE: Record<string, string> = {
	en: "us",
	ja: "jp",
	zh: "cn",
	ko: "kr",
	de: "de",
	es: "es",
	fr: "fr",
	it: "it",
	pt: "br",
	ru: "ru",
	uk: "ua",
	tr: "tr",
	id: "id",
	vi: "vn",
	th: "th",
	ms: "my",
	nl: "nl",
	pl: "pl",
	cs: "cz",
	sk: "sk",
	hu: "hu",
	ro: "ro",
	bg: "bg",
	el: "gr",
	sv: "se",
	da: "dk",
	no: "no",
	nb: "no",
	nn: "no",
	fi: "fi",
	ar: "sa",
	he: "il",
	hi: "in",
	ca: "es",
	be: "by",
};

/** Fallback when the language says nothing about a country. */
export const FALLBACK_COUNTRY = "us";

/**
 * Two-letter Apple Music country for an Obsidian language code such as
 * "en", "ja", "pt-BR", "zh-TW" or "en-GB". A region in the code wins
 * ("en-GB" → gb, "zh-TW" → tw); otherwise the language decides.
 */
export function countryForLanguage(code: string | null | undefined): string {
	if (!code) return FALLBACK_COUNTRY;
	const parts = code.toLowerCase().replace(/_/g, "-").split("-");
	const region = parts.slice(1).find((p) => /^[a-z]{2}$/.test(p));
	if (region) return region;
	if (parts[0] === "zh" && parts.includes("hant")) return "tw";
	return BY_LANGUAGE[parts[0]] ?? FALLBACK_COUNTRY;
}

/** The country actually used: the setting if one is given, else the one for the language. */
export function effectiveCountry(setting: string, languageCode: string | null | undefined): string {
	const s = setting.trim().toLowerCase();
	return /^[a-z]{2}$/.test(s) ? s : countryForLanguage(languageCode);
}
