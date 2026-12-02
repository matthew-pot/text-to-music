import { test } from "node:test";
import assert from "node:assert/strict";
import { configureTriggers, findDirectives, lineContexts, parseCodeBlock, parseLine, splitQueryAndOptions } from "../src/parser";

configureTriggers({});

void test("line form: trigger, query and options", () => {
	assert.deepEqual(parseLine("@music 米津玄師 Lemon"), {
		trigger: "music",
		service: "apple",
		query: "米津玄師 Lemon",
		optionsText: null,
	});
	const d = parseLine("@niconico 米津玄師 | 大きい");
	assert.equal(d?.service, "niconico");
	assert.equal(d?.query, "米津玄師");
	assert.equal(d?.optionsText, "大きい");
});

void test("triggers are case-insensitive; unknown ones are text", () => {
	assert.equal(parseLine("@MUSIC Lemon")?.service, "apple");
	assert.equal(parseLine("@Deezer Lemon")?.service, "deezer");
	assert.equal(parseLine("@spotify Lemon"), null);
});

void test("column 0 only", () => {
	assert.equal(parseLine("  @music Lemon"), null);
	assert.equal(parseLine("\\@music Lemon"), null);
});

void test("empty query is still a directive (shows an error)", () => {
	assert.equal(parseLine("@music")?.query, "");
	assert.equal(parseLine("@music ")?.query, "");
});

void test("a bracket after the trigger makes it an in-sentence command", () => {
	assert.equal(parseLine("@music (Lemon)"), null);
	assert.equal(parseLine("@music　（Lemon）"), null);
	assert.equal(parseLine("@music (They Long to Be) Close to You"), null);
});

void test("escaped pipe is literal", () => {
	assert.deepEqual(splitQueryAndOptions("a \\| b | large"), { query: "a | b", optionsText: "large" });
	assert.deepEqual(splitQueryAndOptions("a \\| b"), { query: "a | b", optionsText: null });
});

void test("CR is ignored", () => {
	assert.equal(parseLine("@music Lemon\r")?.query, "Lemon");
});

void test("code block: options on line 1 or line 2", () => {
	assert.deepEqual(parseCodeBlock("music", "米津玄師 Lemon\nlarge"), {
		trigger: "music",
		service: "apple",
		query: "米津玄師 Lemon",
		optionsText: "large",
	});
	assert.equal(parseCodeBlock("music", "Lemon | small\nlarge")?.optionsText, "small");
	assert.equal(parseCodeBlock("music", "Lemon")?.optionsText, null);
	assert.equal(parseCodeBlock("nothing", "Lemon"), null);
});

void test("list items, headings and quotes are not line-form positions", () => {
	const lines = [
		"---",
		"title: x",
		"---",
		"@music A",
		"- @music B",
		"  lazy",
		"",
		"# @music C",
		"> @music D",
		"```",
		"@music E",
		"```",
		"$$",
		"@music F",
		"$$",
		"%%",
		"@music G",
		"%%",
		"@music H",
	];
	const found = findDirectives(lines).map((d) => d.directive.query);
	assert.deepEqual(found, ["A", "H"]);
	const ctx = lineContexts(lines);
	assert.equal(ctx[4], "inline");
	assert.equal(ctx[5], "inline", "lazy continuation of a list item");
	assert.equal(ctx[1], "skip", "front matter");
});
