# Changelog

## 0.7.3

- New plugin description: "Write @music and a song title to play it from Apple Music in your note. Spotify, YouTube Music, Amazon Music, NetEase Cloud Music, Deezer, niconico, Rutube and Bilibili work too. No API key needed." The old one spoke of "a song or video title" and did not say that `@music` is Apple Music.

## 0.7.2

- Examples in the settings and the README: titles that are distinctive on their own are written without the artist (`@music Bohemian Rhapsody`, `@youtube Despacito`), and the README's opening examples show a different song for each service.

## 0.7.1

- Fixes the scorecard warning "Uses document.createElement instead of Obsidian's createEl helpers": the page preview's `<webview>` is now created with `createEl()`, fully set up before it is put in the page, so it still uses its own separate session. No change in behaviour.

## 0.7.0

- **Amazon Music (`@amusic`).** Words become a link to Amazon Music's search page. ASINs and Amazon Music track or album links show Amazon's embedded player (previews play without signing in).
- **YouTube Music (`@youtube`, `@ytmusic`, `@ymusic`).** Words become a link to YouTube Music's search page. YouTube and YouTube Music links (`watch`, `youtu.be`, `shorts`, `music.youtube.com`) play through Obsidian's own YouTube embed, since YouTube refuses a plain embedded player inside Obsidian. Start times work (`?t=`, `| from 1:30`).
- **NetEase Cloud Music (`@nemusic`).** Words become a link to NetEase's search page. Song IDs and song, album or playlist links show NetEase's embedded player. Outside mainland China many songs cannot be played; the link under the player still opens the page.
- **Link cards with a page preview.** When words only become a link (the services above, Spotify and Bilibili), the link is a card with a small, live, non-interactive preview of the page it opens (desktop only). A click opens the page in the default browser. Previews load when scrolled into view, are muted and keep nothing; turn them off with *Page previews for links*. Showing a preview sends the words to the service.

## 0.6.3

- **Buttons inside a player open in the default browser** (*Sign In*, *View in Apple Music* and so on). With Obsidian's web viewer set to open external links, these pages opened in a web viewer window, where signing in does not work. The plugin now closes such a window at once and opens the page in the default browser. Only a new web viewer tab that shows a page of one of the services, opened while a player has the focus, is moved; tabs you open yourself are left alone.

## 0.6.2

- Fixes the scorecard warning "A `require()` style import is forbidden": Electron (used to open links in the default browser) is now loaded with `import()`, only on desktop and only when a link is clicked. No change in behaviour.
- The lint setup now checks this rule too, so it cannot come back unnoticed.

## 0.6.1

- The examples in the settings (*How triggers work*, *Commands inside sentences*) and in the "put the cursor on a media line" notice now show the trigger names you set, instead of always `@music`.
- README: how to rename the triggers.

## 0.6.0

- **New trigger `@spotify`.** Words become a link to the search page of Spotify's web player (`open.spotify.com/search/…`), which opens in the default browser: Spotify's search needs an API key, so nothing is searched in the background. A Spotify link, a `spotify:track:…` URI or a track ID shows Spotify's embedded player (tracks, albums, playlists, artists and podcasts); previews play without signing in.
- A Spotify link or URI plays on Spotify whatever the trigger, like the links of the other services.

## 0.5.1

- The link under each player and in-sentence links now always open in the system's default browser. Before, they opened in Obsidian's web viewer when its *Open external links* setting was on, where signing in to the services does not work. Other links in notes still follow Obsidian's setting.
- README: buttons inside a player (*Sign In* and so on) are opened by Obsidian; turn off *Settings → Web viewer → Open external links* to send them to the default browser too.

## 0.5.0

- **Saved results are shared by all devices.** Apple Music results used to be saved per store, so the same vault opened on devices with different languages searched again on each and could show different songs. A result is now saved once and used everywhere, and a result chosen on one device appears on the others. To search this device's store instead, run *Search again for this line*.
- Results saved per store by earlier versions are merged on the first start: a result you chose wins, then the one from this device's store, then the newest. The merge is saved at once, and is repeated whenever a device still on an older version writes per-store results.

## 0.4.1

- The Apple Music country or region list names three stores the way Apple does: **China mainland** (中国大陆 / 中國大陸 / 中国大陸; was "China"), **Hong Kong** and **Macau** (were "Hong Kong SAR China" and "Macao SAR China" or the like). Other names still come from the system.
- README: "China mainland" in English and "中国大陸" in Japanese, as Apple writes them.

## 0.4.0

- **Apple Music country or region** is now chosen from a list of every country and region with an Apple Music store, shown by name in Obsidian's language. The first entry, **Auto**, shows which store it currently picks.
- Auto now follows a fixed table: English → United States, English (UK) → United Kingdom, German → Germany, French → France, Indonesian → Indonesia, Italian → Italy, Japanese → Japan, Korean → South Korea, Portuguese (Brazil) → Brazil, Russian → Russia, Turkish → Türkiye, Ukrainian → Ukraine, Vietnamese → Vietnam, Thai → Thailand, Arabic → Egypt, Polish → Poland, Hebrew → Israel, Chinese (Simplified) → Mainland China, Chinese (Traditional) → Taiwan. Every other language, including Spanish and European Portuguese, uses the United States store.
- South Korea and Mainland China now find songs. Apple's search does not cover these two stores, so the words are searched in another store (United States for South Korea, Taiwan for Mainland China) and only results available in the chosen store are kept, with their local names. Using the Taiwan store for Mainland China is a purely technical workaround with no political intent: Apple's public search returns no songs for Mainland China, and Taiwan gave the best results in testing (see the README).

## 0.3.0

- **Apple Music country follows Obsidian's language** when the setting is left empty (the new default): English → `us`, Japanese → `jp`, Brazilian Portuguese → `br`, Traditional Chinese → `tw`, and so on. A region in the language code wins (`en-GB` → `gb`). Before, the default was always `jp`.
- A `jp` saved by an earlier version is treated as the old default and switched to the automatic setting. To keep the Japanese store under another language, enter `jp` again.
- The README no longer uses Japanese-language examples; size and start-time words in other languages are described in a note instead.

## 0.2.1

- The examples in the settings and the README now use songs and videos known worldwide (`@music Queen Bohemian Rhapsody`, `@niconico Bad Apple!!`).

## 0.2.0

- **Renamed to Text to Music.** The plugin ID is now `text-to-music` (was `text-to-media`), and the repository moved to `matthew-pot/text-to-music`.
- Upgrading from Text to Media: install Text to Music into `.obsidian/plugins/text-to-music/`, enable it, then disable and remove Text to Media. On its first start, Text to Music takes over the settings and saved results of Text to Media, so notes show the same players as before.
- CSS classes now start with `ttmu-` (was `ttmd-`).

Versions 0.1.0 and 0.1.1 below were released as Text to Media.

## 0.1.1

Fixes found by testing inside Obsidian 1.15 (desktop).

- In-sentence links (`@music(Lemon)`) now switch from the search page to the saved result as soon as a player for the same words finishes searching. Before, they kept pointing at the search page until the note was re-rendered.
- Deezer players follow Obsidian's light/dark theme when it is switched, without reloading the other players.
- Changes to `data.json` made outside the app (Obsidian Sync, another device) are picked up without a restart.
- Saved results are checked when they are loaded: damaged entries, and entries whose player address is not one of the five supported services, are ignored instead of breaking the note.
- README: Bilibili's player may refuse to play (see *Known limitations*).

## 0.1.0

First release.

- Write a title after `@music` (Apple Music), `@deezer`, `@niconico` or `@rutube` and the top search result is played in the note. `@bilibili` plays BV IDs and URLs; words become a link to Bilibili's search page.
- URLs and IDs play directly; a URL always uses its own service. Short links (`nico.ms`, `b23.tv`, `link.deezer.com`) are followed once and saved.
- Search results are pinned in `data.json` and never searched again automatically. **Choose a different result** and **Search again for this line** pick another of up to 10 results.
- In-sentence links: `@music(Lemon)` / `@niconico（マトリョシカ）`, with spaces allowed before the bracket. They never search on their own.
- Options after `|`: size words (en/ja/zh, same as Text to Map), height/width, and start times for video players (`from 1:30`, `1分30秒から`, `从1分30秒`, `с 1:30`).
- Players load only when they scroll into view; requests are queued at most one per second per service.
- Settings: video height, link row, in-sentence commands, link language, Apple Music country, Deezer theme, Rutube adult filter, trigger names, saved-result cache.
