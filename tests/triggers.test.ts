import { test } from "node:test";
import assert from "node:assert/strict";
import { configureTriggers, parseLine } from "../src/parser";
import { buildTriggerTable, parseTriggerList, sanitizeOverrides, withTriggers } from "../src/triggers";

void test("defaults", () => {
	const t = buildTriggerTable({});
	assert.equal(t.get("music"), "apple");
	assert.equal(t.get("deezer"), "deezer");
	assert.equal(t.get("niconico"), "niconico");
	assert.equal(t.get("rutube"), "rutube");
	assert.equal(t.get("bilibili"), "bilibili");
});

void test("parse and validate lists", () => {
	assert.deepEqual(parseTriggerList("nico, ニコ動，@nicovideo", "niconico", {}), { names: ["nico", "ニコ動", "nicovideo"] });
	assert.deepEqual(parseTriggerList("", "apple", {}), { error: { kind: "empty" } });
	assert.deepEqual(parseTriggerList("a b", "apple", {}), { error: { kind: "invalid", name: "a b" } });
	assert.deepEqual(parseTriggerList("Deezer", "apple", {}), { error: { kind: "duplicate", name: "Deezer", other: "deezer" } });
});

void test("overrides equal to the defaults are dropped", () => {
	assert.deepEqual(withTriggers({}, "apple", ["Music"]), {});
	assert.deepEqual(withTriggers({}, "apple", ["am"]), { apple: ["am"] });
});

void test("custom names reach the parser", () => {
	configureTriggers({ niconico: ["nico"] });
	assert.equal(parseLine("@nico sm9")?.service, "niconico");
	assert.equal(parseLine("@niconico sm9"), null);
	configureTriggers({});
});

void test("sanitize drops conflicts and junk", () => {
	assert.deepEqual(sanitizeOverrides({ apple: ["deezer"], deezer: 3 }), {});
	assert.deepEqual(sanitizeOverrides({ apple: ["deezer"], deezer: ["dz"] }), { apple: ["deezer"], deezer: ["dz"] });
	assert.deepEqual(sanitizeOverrides(null), {});
});

void test("@spotify is a built-in trigger", () => {
	assert.equal(buildTriggerTable({}).get("spotify"), "spotify");
	configureTriggers({});
	assert.equal(parseLine("@spotify Queen Bohemian Rhapsody")?.service, "spotify");
});

void test("built-in triggers of the newer services", () => {
	const t = buildTriggerTable({});
	assert.equal(t.get("amusic"), "amazon");
	assert.equal(t.get("youtube"), "youtube");
	assert.equal(t.get("ytmusic"), "youtube");
	assert.equal(t.get("ymusic"), "youtube");
	assert.equal(t.get("nemusic"), "netease");
	assert.equal(t.get("tmusic"), undefined, "QQ Music is not supported");
});
