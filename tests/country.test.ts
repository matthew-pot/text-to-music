import { test } from "node:test";
import assert from "node:assert/strict";
import { countryForLanguage, effectiveCountry } from "../src/country";

void test("each language in the table maps to its storefront", () => {
	const table: Array<[string, string]> = [
		["en", "us"],
		["en-GB", "gb"],
		["de", "de"],
		["fr", "fr"],
		["id", "id"],
		["it", "it"],
		["ja", "jp"],
		["ko", "kr"],
		["pt-BR", "br"],
		["ru", "ru"],
		["tr", "tr"],
		["uk", "ua"],
		["vi", "vn"],
		["th", "th"],
		["ar", "eg"],
		["pl", "pl"],
		["he", "il"],
		["zh", "cn"],
		["zh-TW", "tw"],
	];
	for (const [lang, cc] of table) assert.equal(countryForLanguage(lang), cc, lang);
});

void test("case and underscores do not matter", () => {
	assert.equal(countryForLanguage("EN-gb"), "gb");
	assert.equal(countryForLanguage("pt_BR"), "br");
	assert.equal(countryForLanguage("zh-Hant"), "tw");
});

void test("every other language uses US", () => {
	for (const lang of ["pt", "es", "nl", "sv", "en-AU", "eo", "", null, undefined]) {
		assert.equal(countryForLanguage(lang), "us", String(lang));
	}
});

void test("a country chosen in the settings wins over the language", () => {
	assert.equal(effectiveCountry("gb", "ja"), "gb");
	assert.equal(effectiveCountry(" DE ", "ja"), "de");
	assert.equal(effectiveCountry("", "ja"), "jp");
	assert.equal(effectiveCountry("xyz", "en"), "us");
});
