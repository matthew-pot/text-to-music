import { test } from "node:test";
import assert from "node:assert/strict";
import { extractStartTime, parseDuration } from "../src/startTime";
import { parseSize } from "../src/size";

void test("duration values", () => {
	assert.equal(parseDuration("90"), 90);
	assert.equal(parseDuration("90s"), 90);
	assert.equal(parseDuration("1m30s"), 90);
	assert.equal(parseDuration("1:30"), 90);
	assert.equal(parseDuration("1h2m"), 3720);
	assert.equal(parseDuration("1分30秒"), 90);
	assert.equal(parseDuration("abc"), null);
});

void test("start-time phrases in en, ja, zh, ru", () => {
	const sec = (s: string) => extractStartTime(s).startSec;
	assert.equal(sec("1分30秒から"), 90);
	assert.equal(sec("90秒から"), 90);
	assert.equal(sec("1:30から"), 90);
	assert.equal(sec("1時間2分から"), 3720);
	assert.equal(sec("from 1:30"), 90);
	assert.equal(sec("start 90"), 90);
	assert.equal(sec("at 1m30s"), 90);
	assert.equal(sec("from 1h2m"), 3720);
	assert.equal(sec("从1分30秒"), 90);
	assert.equal(sec("從1分30秒开始"), 90);
	assert.equal(sec("с 1:30"), 90);
	assert.equal(sec("с 1 мин 30 сек"), 90);
	assert.equal(sec("large"), null);
	assert.equal(extractStartTime(null).startSec, null);
});

void test("the phrase is removed before the size parser runs", () => {
	const { startSec, rest } = extractStartTime("大きい 1分30秒から");
	assert.equal(startSec, 90);
	const size = parseSize(rest);
	assert.equal(size.preset, "large");
	assert.equal(size.unrecognized, false);
});
