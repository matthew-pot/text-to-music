import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, findTargetInHtml } from "../src/classify";
import { playerUrl } from "../src/services";

const media = (service: Parameters<typeof classify>[0], q: string) => {
	const c = classify(service, q, "jp");
	if (c.type !== "media") throw new Error(`expected media, got ${c.type}`);
	return c;
};

void test("Apple Music: IDs of 7+ digits; shorter numbers are words", () => {
	assert.deepEqual(classify("apple", "1537460612", "jp"), { type: "appleId", id: "1537460612" });
	assert.equal(classify("apple", "1999", "jp").type, "words");
	assert.equal(classify("apple", "1999 Prince", "jp").type, "words");
});

void test("IDs only for the trigger's own service", () => {
	assert.equal(classify("apple", "sm9", "jp").type, "words");
	assert.equal(media("niconico", "sm23225630").media.embedUrl, "https://embed.nicovideo.jp/watch/sm23225630");
	assert.equal(media("niconico", "SM9").media.id, "sm9");
	assert.equal(
		media("bilibili", "BV1GJ411x7h7").media.embedUrl,
		"https://player.bilibili.com/player.html?bvid=BV1GJ411x7h7&page=1&autoplay=0",
	);
	assert.equal(
		media("rutube", "9c6df91219c4bb53ded45019c8475768").media.embedUrl,
		"https://rutube.ru/play/embed/9c6df91219c4bb53ded45019c8475768",
	);
	assert.equal(media("deezer", "1355376732").media.embedUrl, "https://widget.deezer.com/widget/{theme}/track/1355376732");
});

void test("the URL's service wins over the trigger", () => {
	const c = media("apple", "https://www.deezer.com/track/1355376732");
	assert.equal(c.media.service, "deezer");
	assert.equal(playerUrl(c.media, { theme: "dark", startSec: null }), "https://widget.deezer.com/widget/dark/track/1355376732");
	assert.equal(media("apple", "https://www.deezer.com/fr/album/302127").media.kind, "album");
});

void test("Apple Music URLs keep path and i, drop tracking params", () => {
	const c = media("apple", "https://music.apple.com/jp/album/lemon/1537460443?i=1537460612&uo=4&app=music");
	assert.equal(c.media.embedUrl, "https://embed.music.apple.com/jp/album/lemon/1537460443?i=1537460612");
	assert.equal(c.media.kind, "song");
	assert.equal(media("apple", "music.apple.com/us/playlist/x/pl.123").media.kind, "playlist");
	assert.equal(media("apple", "https://itunes.apple.com/jp/album/x/id123").media.embedUrl, "https://embed.music.apple.com/jp/album/x/123");
});

void test("niconico URLs and start time", () => {
	const c = media("niconico", "https://nico.ms/sm23225630?from=30");
	assert.equal(c.startSec, 30);
	assert.equal(playerUrl(c.media, { theme: "light", startSec: c.startSec }), "https://embed.nicovideo.jp/watch/sm23225630?from=30");
	assert.equal(media("niconico", "https://sp.nicovideo.jp/watch/sm9?t=1m30s").startSec, 90);
});

void test("Rutube and Bilibili URLs", () => {
	const r = media("rutube", "https://rutube.ru/video/9c6df91219c4bb53ded45019c8475768/?t=1:30");
	assert.equal(r.startSec, 90);
	assert.equal(playerUrl(r.media, { theme: "dark", startSec: 90 }), "https://rutube.ru/play/embed/9c6df91219c4bb53ded45019c8475768?t=90");
	const b = media("bilibili", "https://www.bilibili.com/video/BV1GJ411x7h7/?p=2&t=15");
	assert.equal(b.startSec, 15);
	assert.equal(b.media.embedUrl, "https://player.bilibili.com/player.html?bvid=BV1GJ411x7h7&page=2&autoplay=0");
	assert.equal(media("bilibili", "https://b23.tv/BV1GJ411x7h7").media.id, "BV1GJ411x7h7");
});

void test("short links that need the network", () => {
	assert.deepEqual(classify("bilibili", "https://b23.tv/abcd123", "jp"), {
		type: "shortUrl",
		service: "bilibili",
		url: "https://b23.tv/abcd123",
	});
	assert.equal(classify("deezer", "https://link.deezer.com/s/30abc", "jp").type, "shortUrl");
});

void test("unsupported URLs", () => {
	assert.equal(classify("apple", "https://example.com/x", "jp").type, "unsupportedUrl");
	assert.equal(classify("apple", "https://www.nicovideo.jp/user/1", "jp").type, "unsupportedUrl");
});

void test("short-link target found in the page", () => {
	const html = `<html><head><link rel="canonical" href="https://www.bilibili.com/video/BV1GJ411x7h7/"></head></html>`;
	assert.equal(findTargetInHtml(html, "bilibili", "jp"), "https://www.bilibili.com/video/BV1GJ411x7h7/");
	const og = `<meta property="og:url" content="https://www.deezer.com/track/1355376732">`;
	assert.equal(findTargetInHtml(og, "deezer", "jp"), "https://www.deezer.com/track/1355376732");
	assert.equal(findTargetInHtml("<p>nothing</p>", "deezer", "jp"), null);
});

void test("Spotify: words only become a link, links and IDs are embedded", () => {
	assert.equal(classify("spotify", "Queen Bohemian Rhapsody", "us").type, "words");
	const id = "7tFiyTwD0nx5a1eklYtX2J";
	const embed = `https://open.spotify.com/embed/track/${id}`;
	assert.equal(media("spotify", id).media.embedUrl, embed, "track ID");
	assert.equal(media("spotify", `https://open.spotify.com/track/${id}?si=abc123`).media.embedUrl, embed);
	assert.equal(media("spotify", `https://open.spotify.com/intl-ja/track/${id}`).media.embedUrl, embed);
	assert.equal(media("spotify", `open.spotify.com/embed/track/${id}`).media.embedUrl, embed, "bare host");
	assert.equal(media("spotify", `spotify:track:${id}`).media.embedUrl, embed, "Spotify URI");
	assert.equal(media("apple", `spotify:track:${id}`).media.service, "spotify", "the link's service wins");
	assert.equal(media("spotify", "https://open.spotify.com/album/1GbtB4zTqAsyfZEsm1RZfx").media.kind, "album");
	assert.equal(media("spotify", "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M").media.url, "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M");
	assert.equal(classify("spotify", "https://open.spotify.com/user/someone", "us").type, "unsupportedUrl");
	assert.equal(classify("spotify", "spotify:user:abc", "us").type, "unsupportedUrl");
	assert.equal(classify("spotify", "https://spotify.link/AbCdEf123", "us").type, "shortUrl");
});
