import { test } from "node:test";
import assert from "node:assert/strict";
import { countryForLanguage, effectiveCountry } from "../src/country";

void test("Obsidian's languages map to a store", () => {
	assert.equal(countryForLanguage("en"), "us");
	assert.equal(countryForLanguage("ja"), "jp");
	assert.equal(countryForLanguage("zh"), "cn");
	assert.equal(countryForLanguage("ko"), "kr");
	assert.equal(countryForLanguage("uk"), "ua");
	assert.equal(countryForLanguage("vi"), "vn");
	assert.equal(countryForLanguage("pt"), "br");
});

void test("a region in the code wins", () => {
	assert.equal(countryForLanguage("en-GB"), "gb");
	assert.equal(countryForLanguage("pt-BR"), "br");
	assert.equal(countryForLanguage("pt_PT"), "pt");
	assert.equal(countryForLanguage("zh-TW"), "tw");
	assert.equal(countryForLanguage("zh-Hant"), "tw");
});

void test("unknown or missing languages fall back to us", () => {
	assert.equal(countryForLanguage("eo"), "us");
	assert.equal(countryForLanguage(""), "us");
	assert.equal(countryForLanguage(null), "us");
});

void test("a country in the setting wins over the language", () => {
	assert.equal(effectiveCountry("gb", "ja"), "gb");
	assert.equal(effectiveCountry(" DE ", "ja"), "de");
	assert.equal(effectiveCountry("", "ja"), "jp");
	assert.equal(effectiveCountry("xyz", "en"), "us");
});
