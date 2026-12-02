import { test } from "node:test";
import assert from "node:assert/strict";
import { MUSIC_HEIGHT, parseSize, playerSize, resolveSize } from "../src/size";

void test("presets in en, ja, zh", () => {
	assert.equal(resolveSize(parseSize("small"), 360).heightPx, 200);
	assert.equal(resolveSize(parseSize("大きい"), 360).heightPx, 500);
	assert.equal(resolveSize(parseSize("特大"), 360).heightPx, 800);
	assert.equal(resolveSize(parseSize("medium"), 360).heightPx, 360, "medium = default");
});

void test("height, width and bare numbers", () => {
	assert.equal(resolveSize(parseSize("height 400"), 360).heightPx, 400);
	assert.equal(resolveSize(parseSize("450"), 360).heightPx, 450);
	assert.equal(resolveSize(parseSize("width half"), 360).width, "50%");
	assert.equal(resolveSize(parseSize("幅半分"), 360).width, "50%");
	assert.equal(resolveSize(parseSize("width 600px"), 360).width, "600px");
	assert.equal(resolveSize(parseSize("100"), 360).heightPx, 200, "minimum 200");
});

void test("unrecognized options", () => {
	assert.equal(parseSize("blah").unrecognized, true);
	assert.equal(parseSize(null).unrecognized, false);
});

void test("music players: height by kind, width applies", () => {
	const song = { video: false, musicHeight: MUSIC_HEIGHT.appleSong };
	assert.equal(playerSize(parseSize("large"), song, 360).heightPx, 175);
	assert.equal(playerSize(parseSize("width half"), song, 360).width, "50%");
	assert.equal(playerSize(parseSize("height 300"), song, 360).heightPx, 300);
	assert.equal(playerSize(parseSize(null), { video: true, musicHeight: 0 }, 360).heightPx, 360);
});
