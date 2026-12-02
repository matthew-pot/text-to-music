import { test } from "node:test";
import assert from "node:assert/strict";
import { appleLookupManyUrl, appleSearchStore, cacheKey, formatDuration, parseAppleLookup, parseAppleLookupMany, parseSearchResponse, searchRequestUrl } from "../src/search";
import { searchPageUrl } from "../src/services";

const o = { appleCountry: "jp", rutubeAllowAdult: false };

void test("request URLs", () => {
	assert.equal(
		searchRequestUrl("apple", "米津玄師 Lemon", o),
		"https://itunes.apple.com/search?term=%E7%B1%B3%E6%B4%A5%E7%8E%84%E5%B8%AB%20Lemon&country=jp&entity=song&limit=10",
	);
	assert.match(searchRequestUrl("niconico", "x", o), /_sort=-viewCounter&_limit=10&_context=text-to-music$/);
	assert.equal(searchRequestUrl("rutube", "маша", o), "https://rutube.ru/api/search/video/?query=%D0%BC%D0%B0%D1%88%D0%B0");
});

void test("Apple Music: first streamable song", () => {
	const json = {
		results: [
			{ kind: "music-video", trackId: 1, collectionId: 2 },
			{ kind: "song", isStreamable: false, trackId: 3, collectionId: 4 },
			{ kind: "song", trackId: 1537460612, collectionId: 1537460443, trackName: "Lemon", artistName: "米津玄師", trackTimeMillis: 255000 },
		],
	};
	const [c] = parseSearchResponse("apple", json, o);
	assert.equal(c.id, "1537460612");
	assert.equal(c.embedUrl, "https://embed.music.apple.com/jp/album/1537460443?i=1537460612");
	assert.equal(c.title, "Lemon");
	assert.equal(c.artist, "米津玄師");
	assert.equal(c.duration, 255);
});

void test("Deezer: readable tracks only", () => {
	const json = {
		data: [
			{ type: "track", id: 1, readable: false },
			{ type: "track", id: 1355376732, readable: true, title: "Lemon", artist: { name: "Kenshi Yonezu" }, duration: 255 },
		],
	};
	const [c] = parseSearchResponse("deezer", json, o);
	assert.equal(c.id, "1355376732");
	assert.equal(c.artist, "Kenshi Yonezu");
});

void test("niconico: API order (most viewed)", () => {
	const json = { data: [{ contentId: "sm11809611", title: "マトリョシカ", lengthSeconds: 213 }] };
	const [c] = parseSearchResponse("niconico", json, o);
	assert.equal(c.embedUrl, "https://embed.nicovideo.jp/watch/sm11809611");
});

void test("Rutube: no live, hidden or adult results", () => {
	const id = (n: number) => String(n).repeat(32).slice(0, 32);
	const json = {
		results: [
			{ id: "a".repeat(32), is_livestream: true },
			{ id: "b".repeat(32), is_hidden: true },
			{ id: "c".repeat(32), is_adult: true },
			{ id: id(1), title: "Маша и Медведь", author: { name: "Маша" } },
		],
	};
	assert.equal(parseSearchResponse("rutube", json, o)[0].id, id(1));
	assert.equal(parseSearchResponse("rutube", json, { ...o, rutubeAllowAdult: true })[0].id, "c".repeat(32));
});

void test("unexpected responses throw", () => {
	assert.throws(() => parseSearchResponse("deezer", { error: {} }, o));
	assert.throws(() => parseSearchResponse("apple", "nope", o));
});

void test("lookup", () => {
	const c = parseAppleLookup({ results: [{ wrapperType: "track", trackId: 9, collectionId: 8, trackName: "T" }] }, "us");
	assert.equal(c?.embedUrl, "https://embed.music.apple.com/us/album/8?i=9");
	assert.equal(parseAppleLookup({ results: [] }, "us"), null);
});

void test("cache keys", () => {
	assert.equal(cacheKey("apple", " ＬＥＭＯＮ  x "), "apple\u0000LEMON x\u0000", "no country: shared by all devices");
	assert.equal(cacheKey("deezer", "Lemon"), "deezer\u0000Lemon\u0000");
});

void test("search pages and durations", () => {
	assert.equal(searchPageUrl("bilibili", "初音ミク", "jp"), "https://search.bilibili.com/all?keyword=%E5%88%9D%E9%9F%B3%E3%83%9F%E3%82%AF");
	assert.equal(searchPageUrl("apple", "Lemon", "us"), "https://music.apple.com/us/search?term=Lemon");
	assert.equal(formatDuration(255), "4:15");
	assert.equal(formatDuration(3723), "1:02:03");
	assert.equal(formatDuration(undefined), "");
});

void test("Korea and Mainland China are searched through another store", () => {
	assert.equal(appleSearchStore("kr"), "us");
	assert.equal(appleSearchStore("cn"), "tw");
	assert.equal(appleSearchStore("jp"), "jp");
	assert.equal(
		appleLookupManyUrl(["409076748", "1528831888"], "kr"),
		"https://itunes.apple.com/lookup?id=409076748,1528831888&country=kr",
	);
});

void test("several-ID lookup keeps the search order and drops what the store lacks", () => {
	const json = {
		results: [
			{ wrapperType: "track", kind: "song", trackId: 2, collectionId: 20, trackName: "B", artistName: "y" },
			{ wrapperType: "track", kind: "song", trackId: 1, collectionId: 10, trackName: "A", artistName: "x" },
			{ wrapperType: "track", kind: "song", trackId: 3, collectionId: 30, isStreamable: false },
		],
	};
	const out = parseAppleLookupMany(json, "kr", ["1", "4", "2", "3"]);
	assert.deepEqual(out.map((c) => c.id), ["1", "2"]);
	assert.equal(out[0].embedUrl, "https://embed.music.apple.com/kr/album/10?i=1");
	assert.throws(() => parseAppleLookupMany({}, "kr", ["1"]));
});

void test("Spotify words go to the web player's search page, never to an API", () => {
	assert.equal(searchPageUrl("spotify", "Queen Bohemian Rhapsody", "us"), "https://open.spotify.com/search/Queen%20Bohemian%20Rhapsody");
	assert.equal(searchPageUrl("spotify", "米津玄師 Lemon", "jp"), "https://open.spotify.com/search/%E7%B1%B3%E6%B4%A5%E7%8E%84%E5%B8%AB%20Lemon");
});

void test("search pages of the link-only services", () => {
	assert.equal(searchPageUrl("amazon", "Queen Bohemian Rhapsody", "jp"), "https://music.amazon.com/search/Queen%20Bohemian%20Rhapsody");
	assert.equal(searchPageUrl("youtube", "Queen Bohemian Rhapsody", "jp"), "https://music.youtube.com/search?q=Queen%20Bohemian%20Rhapsody");
	assert.equal(searchPageUrl("netease", "周杰伦", "jp"), "https://music.163.com/#/search/m/?s=%E5%91%A8%E6%9D%B0%E4%BC%A6");
});
