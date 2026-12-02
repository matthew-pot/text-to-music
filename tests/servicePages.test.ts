import { test } from "node:test";
import assert from "node:assert/strict";
import { isServicePage } from "../src/servicePages";

void test("pages of the services, including sign-in", () => {
	assert.equal(isServicePage("https://authorize.music.apple.com/woa?a=x"), true);
	assert.equal(isServicePage("https://idmsa.apple.com/IDMSWebAuth/auth"), true);
	assert.equal(isServicePage("https://accounts.spotify.com/login"), true);
	assert.equal(isServicePage("https://www.deezer.com/login"), true);
	assert.equal(isServicePage("https://account.nicovideo.jp/login"), true);
	assert.equal(isServicePage("https://passport.bilibili.com/login"), true);
});

void test("other pages are left alone", () => {
	assert.equal(isServicePage("https://example.com/"), false);
	assert.equal(isServicePage("https://notapple.com/"), false, "suffix must be a whole domain");
	assert.equal(isServicePage("https://apple.com.evil.example/"), false);
	assert.equal(isServicePage("file:///etc/passwd"), false);
	assert.equal(isServicePage("not a url"), false);
});
