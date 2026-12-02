import { test } from "node:test";
import assert from "node:assert/strict";
import { countryForLanguage, countryName, effectiveCountry } from "../src/country";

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

void test("China mainland, Hong Kong and Macau are named as Apple names them", () => {
	assert.equal(countryName("cn", "ja"), "中国大陸");
	assert.equal(countryName("cn", "en"), "China mainland");
	assert.equal(countryName("cn", "zh"), "中国大陆");
	assert.equal(countryName("cn", "zh-TW"), "中國大陸");
	assert.equal(countryName("hk", "ja"), "香港");
	assert.equal(countryName("hk", "en"), "Hong Kong");
	assert.equal(countryName("mo", "ja"), "マカオ");
	assert.equal(countryName("cn", "xx"), "China mainland", "unknown language: English");
});

void test("other countries use the system's names", () => {
	assert.equal(countryName("tw", "ja"), "台湾");
	assert.equal(countryName("gb", "en"), "United Kingdom");
	assert.equal(countryName("jp", "ja"), "日本");
});
