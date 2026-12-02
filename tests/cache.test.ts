import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidCandidate, mergeCountryKeys, sanitizeCache } from "../src/cache";
import { appleSongMedia, deezerMedia, niconicoMedia } from "../src/services";

void test("candidates written by the plugin are valid", () => {
	assert.equal(isValidCandidate(deezerMedia("track", "1355376732", "Lemon", "米津玄師")), true);
	assert.equal(isValidCandidate(niconicoMedia("sm9")), true);
});

void test("foreign or malformed candidates are rejected", () => {
	const ok = niconicoMedia("sm9");
	assert.equal(isValidCandidate({ ...ok, embedUrl: "https://evil.example/x" }), false);
	assert.equal(isValidCandidate({ ...ok, url: "javascript:alert(1)" }), false);
	assert.equal(isValidCandidate({ ...ok, service: "youtube" }), false);
	assert.equal(isValidCandidate({ ...ok, title: 3 }), false);
	assert.equal(isValidCandidate(null), false);
});

void test("sanitizeCache keeps good entries and drops the rest", () => {
	const pick = niconicoMedia("sm9", "t");
	const out = sanitizeCache({
		good: { pick, candidates: [pick, { junk: true }], resolvedAt: "2026-12-02T00:00:00.000Z", manual: true },
		nullPick: { pick: null, candidates: [] },
		noCandidates: { pick },
		short: { target: "https://www.bilibili.com/video/BV1GJ411x7h7/", resolvedAt: "x" },
		badShort: { target: "javascript:alert(1)" },
		junk: 5,
	});
	assert.deepEqual(Object.keys(out).sort(), ["good", "short"]);
	const good = out.good as { candidates: unknown[]; manual: boolean };
	assert.equal(good.candidates.length, 1);
	assert.equal(good.manual, true);
	assert.deepEqual(sanitizeCache(null), {});
	assert.deepEqual(sanitizeCache([1, 2]), {});
});

void test("per-country Apple Music keys are merged into one shared key", () => {
	const jp = appleSongMedia("jp", "6781027361", "6781027645", "Bohemian Rhapsody", "クイーン");
	const us = appleSongMedia("us", "6781024026", "6781024437", "Bohemian Rhapsody", "Queen");
	const entry = (pick: typeof jp, manual: boolean, resolvedAt: string) => ({ pick, candidates: [pick], manual, resolvedAt });
	const nico = { pick: niconicoMedia("sm9"), candidates: [], manual: false, resolvedAt: "x" };
	const short = { target: "https://www.bilibili.com/video/BV1GJ411x7h7/", resolvedAt: "x" };
	const base = { "niconico\u0000a\u0000": nico, "url\u0000https://b23.tv/x": short };

	// This device's store wins over a newer result from another store.
	let out = mergeCountryKeys(
		{ ...base, "apple\u0000Queen\u0000jp": entry(jp, false, "2026-12-01"), "apple\u0000Queen\u0000us": entry(us, false, "2026-12-02") },
		"jp",
	);
	assert.deepEqual(Object.keys(out).sort(), ["apple\u0000Queen\u0000", "niconico\u0000a\u0000", "url\u0000https://b23.tv/x"]);
	assert.equal((out["apple\u0000Queen\u0000"] as { pick: { id: string } }).pick.id, "6781027645");

	// A result the user chose wins over everything.
	out = mergeCountryKeys(
		{ "apple\u0000Queen\u0000jp": entry(jp, false, "2026-12-02"), "apple\u0000Queen\u0000us": entry(us, true, "2026-12-01") },
		"jp",
	);
	assert.equal((out["apple\u0000Queen\u0000"] as { pick: { id: string } }).pick.id, "6781024437");

	// Otherwise the newest; an entry already under the shared key takes part.
	out = mergeCountryKeys(
		{ "apple\u0000Queen\u0000": entry(us, false, "2026-12-03"), "apple\u0000Queen\u0000gb": entry(jp, false, "2026-12-01") },
		"de",
	);
	assert.equal((out["apple\u0000Queen\u0000"] as { pick: { id: string } }).pick.id, "6781024437");

	// Nothing to merge: unchanged.
	assert.deepEqual(mergeCountryKeys(base, "jp"), base);
});
