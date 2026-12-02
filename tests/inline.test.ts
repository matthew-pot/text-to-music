import { test } from "node:test";
import assert from "node:assert/strict";
import { configureTriggers, findInline, findInlineInDocument, maskNonText } from "../src/parser";

configureTriggers({});
const queries = (text: string) => findInline(maskNonText(text)).filter((d) => !d.escaped).map((d) => d.query);

void test("half- and full-width brackets", () => {
	assert.deepEqual(queries("Listen to @music(米津玄師 Lemon) now."), ["米津玄師 Lemon"]);
	assert.deepEqual(queries("今日は@niconico（マトリョシカ）を見た。"), ["マトリョシカ"]);
});

void test("whitespace between trigger and bracket is allowed", () => {
	assert.deepEqual(queries("@music (Lemon)"), ["Lemon"]);
	assert.deepEqual(queries("Listen to @music　（Lemon） now."), ["Lemon"]);
	assert.deepEqual(queries("x @music\t(Lemon)"), ["Lemon"]);
});

void test("(They Long to Be) Close to You: chip for the bracket only", () => {
	const text = "@music (They Long to Be) Close to You";
	const [d] = findInline(text);
	assert.equal(d.query, "They Long to Be");
	assert.equal(text.slice(d.end), " Close to You");
	assert.equal(d.start, 0);
});

void test("nested and mismatched brackets", () => {
	assert.deepEqual(queries("@music(Lemon (Live)) is good"), ["Lemon (Live)"]);
	assert.deepEqual(queries("@music(Lemon）"), []);
	assert.deepEqual(queries("@music()"), []);
});

void test("e-mail addresses and escapes", () => {
	assert.deepEqual(queries("mail me@music(x).com"), []);
	const [d] = findInline("say \\@music(Lemon)");
	assert.equal(d.escaped, true);
});

void test("URL inside the brackets survives masking", () => {
	assert.deepEqual(queries("Play @music(https://music.apple.com/jp/album/x/1537460443?i=1537460612) now"), [
		"https://music.apple.com/jp/album/x/1537460443?i=1537460612",
	]);
	// A URL outside a command is still masked.
	assert.deepEqual(queries("https://example.com/@music(x)"), []);
});

void test("code spans and links are skipped", () => {
	assert.deepEqual(queries("`@music(Lemon)` and [@music(x)](http://a)"), []);
});

void test("document scan skips player lines and code", () => {
	const lines = ["@music Lemon", "a @deezer(Lemon) b", "```", "@music(x)", "```", "- item @rutube(маша)"];
	const found = findInlineInDocument(lines).map((d) => [d.line, d.query]);
	assert.deepEqual(found, [
		[1, "Lemon"],
		[5, "маша"],
	]);
});
