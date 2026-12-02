import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidCandidate, sanitizeCache } from "../src/cache";
import { deezerMedia, niconicoMedia } from "../src/services";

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
