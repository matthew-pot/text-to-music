/**
 * The Apple Music storefront for Obsidian's language, used when the
 * "Apple Music country or region" setting is Auto. Pure functions, unit tested.
 */

/**
 * Obsidian language code (lower case) → storefront. Every other language,
 * including plain Portuguese and Spanish, uses FALLBACK_COUNTRY.
 */
const BY_LANGUAGE: Record<string, string> = {
	en: "us",
	"en-gb": "gb",
	de: "de",
	fr: "fr",
	id: "id",
	it: "it",
	ja: "jp",
	ko: "kr",
	"pt-br": "br",
	ru: "ru",
	tr: "tr",
	uk: "ua",
	vi: "vn",
	th: "th",
	ar: "eg",
	pl: "pl",
	he: "il",
	iw: "il", // old code for Hebrew
	zh: "cn",
	"zh-cn": "cn",
	"zh-hans": "cn",
	"zh-tw": "tw",
	"zh-hant": "tw",
};

/** Storefront for any language not listed above. */
export const FALLBACK_COUNTRY = "us";

/** Two-letter Apple Music storefront for an Obsidian language code ("en", "en-GB", "zh-TW", …). */
export function countryForLanguage(code: string | null | undefined): string {
	if (!code) return FALLBACK_COUNTRY;
	return BY_LANGUAGE[code.toLowerCase().replace(/_/g, "-")] ?? FALLBACK_COUNTRY;
}

/** The storefront actually used: the setting if one is chosen, else the one for the language. */
export function effectiveCountry(setting: string, languageCode: string | null | undefined): string {
	const s = setting.trim().toLowerCase();
	return /^[a-z]{2}$/.test(s) ? s : countryForLanguage(languageCode);
}

/**
 * Countries and regions with an Apple Music store (167). Checked on
 * 2026-12-02 against the iTunes Search API: a song search answers with
 * results in each, except South Korea and Mainland China, which are searched
 * through another store (APPLE_SEARCH_VIA in search.ts).
 */
export const APPLE_MUSIC_COUNTRIES: readonly string[] = [
	"ae", "ag", "ai", "am", "ao", "ar", "at", "au", "az", "ba", "bb", "be", "bf", "bg", "bh", "bj",
	"bm", "bn", "bo", "br", "bs", "bt", "bw", "bz", "ca", "cd", "cg", "ch", "ci", "cl", "cm", "cn",
	"co", "cr", "cv", "cy", "cz", "de", "dk", "dm", "do", "dz", "ec", "ee", "eg", "es", "fi", "fj",
	"fm", "fr", "ga", "gb", "gd", "ge", "gh", "gm", "gr", "gt", "gw", "gy", "hk", "hn", "hu", "id",
	"ie", "il", "in", "iq", "it", "jm", "jo", "jp", "ke", "kg", "kh", "kn", "kr", "kw", "ky", "kz",
	"la", "lb", "lc", "lk", "lr", "lt", "lu", "lv", "ly", "ma", "md", "me", "mg", "ml", "mm", "mn",
	"mo", "mr", "ms", "mt", "mu", "mv", "mw", "mx", "my", "mz", "na", "ne", "ng", "ni", "nl", "no",
	"np", "nz", "om", "pa", "pe", "pg", "ph", "pk", "pl", "pt", "py", "qa", "ro", "rs", "ru", "rw",
	"sa", "sb", "sc", "se", "sg", "si", "sk", "sl", "sn", "sr", "st", "sv", "sz", "tc", "td", "th",
	"tj", "tm", "tn", "to", "tr", "tt", "tw", "tz", "ua", "ug", "us", "uy", "uz", "vc", "ve", "vg",
	"vn", "vu", "xk", "ye", "za", "zm", "zw",
];

/**
 * Names that follow Apple's own wording instead of the system's: "China
 * mainland" for the Mainland China store, and the short names Apple uses for
 * Hong Kong and Macau (the system gives "Hong Kong SAR China" and similar).
 * Keyed by interface language; a language not listed falls back to English.
 */
const APPLE_NAMES: Record<string, Record<string, string>> = {
	cn: {
		en: "China mainland",
		de: "China (Festland)",
		es: "China continental",
		fr: "Chine continentale",
		id: "Tiongkok Daratan",
		it: "Cina continentale",
		ja: "中国大陸",
		ko: "중국 본토",
		"pt-BR": "China continental",
		ru: "Материковый Китай",
		tr: "Çin anakarası",
		uk: "Материковий Китай",
		vi: "Trung Quốc đại lục",
		zh: "中国大陆",
		"zh-TW": "中國大陸",
	},
	hk: {
		en: "Hong Kong",
		de: "Hongkong",
		es: "Hong Kong",
		fr: "Hong Kong",
		id: "Hong Kong",
		it: "Hong Kong",
		ja: "香港",
		ko: "홍콩",
		"pt-BR": "Hong Kong",
		ru: "Гонконг",
		tr: "Hong Kong",
		uk: "Гонконг",
		vi: "Hồng Kông",
		zh: "香港",
		"zh-TW": "香港",
	},
	mo: {
		en: "Macau",
		de: "Macau",
		es: "Macao",
		fr: "Macao",
		id: "Makau",
		it: "Macao",
		ja: "マカオ",
		ko: "마카오",
		"pt-BR": "Macau",
		ru: "Макао",
		tr: "Makao",
		uk: "Макао",
		vi: "Ma Cao",
		zh: "澳门",
		"zh-TW": "澳門",
	},
};

/** Name of a country or region in the given language ("gb" → "United Kingdom" / "イギリス"). */
export function countryName(code: string, lang: string): string {
	const apple = APPLE_NAMES[code.toLowerCase()];
	if (apple) return apple[lang] ?? apple.en;
	try {
		return new Intl.DisplayNames([lang, "en"], { type: "region" }).of(code.toUpperCase()) ?? code.toUpperCase();
	} catch {
		return code.toUpperCase();
	}
}
