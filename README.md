# Text to Music

**English** | [日本語](README.ja.md)

An [Obsidian](https://obsidian.md) plugin that plays music in your notes: write `@music` and a song title, and Apple Music's player appears. Other triggers use Spotify (`@spotify`), YouTube Music (`@youtube`), Amazon Music (`@amusic`), NetEase Cloud Music (`@nemusic`), Deezer (`@deezer`), niconico (`@niconico`), Rutube (`@rutube`) and Bilibili (`@bilibili`). No API key, no account and no server of its own.

![Typing @music Bohemian Rhapsody and @music Adele Hello in an Obsidian note shows Apple Music players](docs/demo.gif)

```markdown
@music Bohemian Rhapsody
@spotify Get Lucky
@youtube Despacito
@amusic Adele Hello
@nemusic Shape of You
@deezer Billie Jean
@niconico Bad Apple!! | large
@rutube Маша и Медведь
@bilibili BV1GJ411x7h7
```

For Apple Music, Deezer, niconico and Rutube, the plugin searches the service, takes the top hit, **saves (pins) that result** and shows the official player. The note looks the same tomorrow as it does today: a pinned result is never searched again on its own. Spotify, YouTube Music, Amazon Music, NetEase Cloud Music and Bilibili cannot be searched without an API key, so the title becomes a link to their search page, shown as a card with a preview of that page. A link to a song plays in the official player on every service.

> Formerly **Text to Media** (until 0.1.1). Upgrading: install Text to Music, enable it, then remove Text to Media; settings and saved results are taken over on the first start.

## Installation

Requires Obsidian 1.13.0 or later. Works on desktop and mobile.

Download `main.js`, `manifest.json` and `styles.css` from [Releases](https://github.com/matthew-pot/text-to-music/releases), put them in `.obsidian/plugins/text-to-music/` inside your vault, and enable **Text to Music** under *Settings → Community plugins*.

## Services

| Trigger | Service | Words | ID / URL |
| --- | --- | --- | --- |
| `@music` | Apple Music | Searched; top song is played | Song ID (7+ digits) or `music.apple.com` URL |
| `@spotify` | Spotify | **Link to the search page of Spotify's web player only** (Spotify's search needs an API key) | Track ID (22 characters), `open.spotify.com` or `spotify.link` URL, or `spotify:track:…` URI (tracks, albums, playlists, artists, podcasts) |
| `@youtube` (`@ytmusic`, `@ymusic`) | YouTube Music | **Link to YouTube Music's search page only** (YouTube's search needs an API key) | YouTube or YouTube Music URL (`youtube.com/watch`, `youtu.be`, `music.youtube.com/watch`, `/shorts/`), played with Obsidian's own YouTube embed |
| `@amusic` | Amazon Music | **Link to Amazon Music's search page only** (no keyless search) | ASIN (`B…`, 10 characters) or `music.amazon.com` (and other Amazon Music sites) track or album URL |
| `@nemusic` | NetEase Cloud Music | **Link to NetEase Cloud Music's search page only** | Song ID (6+ digits) or `music.163.com` song, album or playlist URL (outside mainland China many songs cannot be played) |
| `@deezer` | Deezer | Searched; top track is played | Track ID (7+ digits) or `deezer.com` URL |
| `@niconico` | niconico | Searched; the **most-viewed** matching video is played | `sm…` / `so…` / `nm…` or `nicovideo.jp`, `nico.ms` URL |
| `@rutube` | Rutube | Searched; top video (no live streams, hidden or adult videos) | 32-character ID or `rutube.ru` URL |
| `@bilibili` | Bilibili | **Link to the search page only** (Bilibili blocks keyless search) | `BV…` ID or `bilibili.com`, `b23.tv` URL |

- A URL always plays on its own service, whatever the trigger: `@music https://www.deezer.com/track/4091937401` shows Deezer.
- IDs are only recognised for the trigger's own service. `@music 1999` (fewer than 7 digits) is searched as words; add a word to search for a long number (`@music 1999 Prince`).
- Short links (`nico.ms/…`, `b23.tv/…`, `link.deezer.com/…`) are followed once and the result is saved.
- Apple Music uses one country's store; see [Apple Music country or region](#apple-music-country-or-region). Without a signed-in session, Apple Music may play 30-second previews.
- niconico's search index is rebuilt once a day, so videos posted in the last 24 hours cannot be found yet.

## Usage

Write `@<trigger>`, a half-width space and the title **at the start of a line**.

```markdown
@music Bohemian Rhapsody
@niconico https://nico.ms/sm8628149?from=30
\@music This line stays plain text
```

- `@` is only recognised at the very start of a top-level paragraph line (not in list items, headings or quotes — use the in-sentence form there). Write `\@music` to keep a line as plain text.
- Works in Reading view and Live Preview. In Live Preview, put the cursor on the line to edit it.
- The same thing can be written as a code block: line 1 is the title, line 2 (optional) the options.

````markdown
```music
Bohemian Rhapsody
width half
```
````

### Changing the triggers

Every trigger can be renamed under *Settings → Text to Music → Triggers*, in any of the plugin's 15 interface languages. Write the names for a service separated by commas, for example `am, applemusic` for Apple Music: `@am Bohemian Rhapsody`, `@applemusic(Bohemian Rhapsody)` and ```` ```am ```` code blocks then work, and `@music` no longer does. Letters of any script, digits, `-` and `_` are allowed; upper and lower case are the same. A name used by another service is refused with a message, and *Reset all triggers* restores the built-in names.

### Inside a sentence

Put the words in brackets after the trigger to use it in the middle of a sentence. It becomes a small link (no player), to the saved result if there is one, otherwise to the service's search page. In-sentence links never search on their own.

```markdown
Listen to @music(Bohemian Rhapsody) while reading.
I watched @niconico(Bad Apple!!) last night.
```

- Full-width brackets `（ ）`, used in Chinese and Japanese text, work as well, and spaces between the trigger and the bracket are allowed: `@music (Bohemian Rhapsody)`.
- Because of that, a line that starts with `@music (` is always the in-sentence form: `@music (They Long to Be) Close to You` links only “They Long to Be”. Reword such a title (`@music Carpenters Close to You`).
- Ignored right after letters, digits, `.` `/` `@` and similar (e-mail addresses, URLs), inside code, math and links, and when written as `\@music(…)`.
- Turn it off with *Commands inside sentences* in the settings.

### Options

Add `|` after the title and write the options in plain words. Words from any supported language are accepted, whatever language Obsidian is set to.

| Option | Examples |
| --- | --- |
| Size | `small`, `large`, `extra large` |
| Height / width | `height 400`, `400`, `width 60%`, `width 600px`, `width half` |
| Start time (video only) | `from 1:30`, `start 90`, `at 1m30s`, `from 1h2m` |

Size words also work in Japanese and Chinese, and start times in Japanese, Chinese and Russian, so notes written in those languages need no English.

- Video players (niconico, Rutube, Bilibili) use the *Video player height* setting (360px) by default; small 200px, large 500px, extra large 800px.
- Music players have fixed heights per kind (Apple Music song 175px, album/playlist 450px; Deezer track 150px, album/playlist 380px). The width options apply; an explicit `height N` overrides the height.
- A start time written in the options overrides one in the URL (`?t=`, `?from=`). Apple Music and Deezer have no start time; a short note says so.
- To use `|` inside a title, write `\|`.

### Apple Music country or region

Apple Music searches and plays from one country's store. Choose it under *Settings → Text to Music → Apple Music country or region*. The default, **Auto**, picks the store from Obsidian's language:

| Obsidian's language | Store |
| --- | --- |
| English (`en`) | United States |
| English (UK) (`en-GB`) | United Kingdom |
| German (`de`) | Germany |
| French (`fr`) | France |
| Indonesian (`id`) | Indonesia |
| Italian (`it`) | Italy |
| Japanese (`ja`) | Japan |
| Korean (`ko`) | South Korea |
| Portuguese (Brazil) (`pt-BR`) | Brazil |
| Russian (`ru`) | Russia |
| Turkish (`tr`) | Türkiye |
| Ukrainian (`uk`) | Ukraine |
| Vietnamese (`vi`) | Vietnam |
| Thai (`th`) | Thailand |
| Arabic (`ar`) | Egypt |
| Polish (`pl`) | Poland |
| Hebrew (`he`) | Israel |
| Chinese (Simplified) (`zh`) | China mainland |
| Chinese (Traditional) (`zh-TW`) | Taiwan |
| Any other language (including Spanish and European Portuguese) | United States |

Apple's search does not cover the South Korea and China mainland stores. For those two, the words are searched in another store (United States for South Korea, Taiwan for China mainland), and only the results available in the chosen store are shown. The player and the song itself always come from the store you chose.

> **Note on China mainland and Taiwan.** Searching the Taiwan store for China mainland is a purely technical workaround and carries no political intent. Apple's public search API returns no songs for the China mainland store, so another store has to be searched in its place. Taiwan was chosen only because it gave the best results in testing: it finds Chinese titles written in simplified characters, and most of its results are also available in China mainland (for example, 7 of 10 results for "周杰伦 晴天", against 0 of 10 from Hong Kong). If Apple's search starts to cover China mainland, the plugin will search it directly.
>
> 关于中国大陆与台湾：在中国大陆的设置下借用台湾商店进行搜索，纯属技术上的变通办法，不含任何政治意图。Apple 的公开搜索 API 无法检索中国大陆商店的歌曲，只能借用其他商店搜索，再仅保留中国大陆商店中有的结果。选择台湾仅因为测试中效果最好。
>
> 關於中國大陸與台灣：在中國大陸的設定下借用台灣商店進行搜尋，純屬技術上的變通辦法，不含任何政治意圖。

### Saved results are shared by all devices

A result is searched once, saved, and then used by every device that syncs the vault, whatever its language or Apple Music store. A note therefore shows the same player everywhere, and a result you choose on one device appears on the others. A player found in another country's store still plays its preview; to search this device's store instead, run **Search again for this line** and pick a result.

### Link cards with a page preview

When words only become a link (Spotify, Amazon Music, YouTube Music, NetEase Cloud Music, Bilibili), the link is shown as a card with a small, live preview of the page it opens, so you can see the search results before clicking. The preview cannot be used, only seen; a click anywhere on the card opens the page in your default browser. Previews load only when the card scrolls into view, never play sound, and keep nothing (their own temporary session, separate from Obsidian).

- Showing a preview sends the words to that service, as opening the link would. Turn previews off with *Page previews for links* in the settings.
- On mobile the card has no preview.
- A preview shows what a visitor who is not signed in sees: Spotify's web player shows no search results until you sign in, and NetEase asks visitors to sign in.

### Links and signing in

The link under each player and in-sentence links always open in your **default browser**, even when Obsidian's web viewer is set to open external links. Signing in to Apple Music and the other services does not work in the web viewer.

The buttons inside a player (*Sign In*, *View in Apple Music* and so on) open in your default browser too. When the web viewer is set to open external links, Obsidian first opens such a page in a web viewer window; the plugin closes it at once and opens the page in your browser instead. Web viewer tabs you open yourself are never touched.

Signing in in the browser lets you listen there. The player inside Obsidian keeps its own sign-in, separate from your browser's. The 30-second previews play without signing in.

### Choosing a different result

The top hit is not always the one you want (covers, the most-viewed video…). Put the cursor on the line (or click the player in Reading view) and run **Choose a different result**. Up to 10 results from the original search are listed; pick one and it is saved for that line. **Search again for this line** refreshes the list first.

## Commands

| Command | |
| --- | --- |
| Insert media | Pick a service and insert `@<trigger> ` |
| Choose a different result | Pick another of the saved search results |
| Search again for this line | Search again, then pick |
| Clear media cache | Forget every saved result (players search again) |

## Settings

- **Display:** video player height, link under players, page previews for links, commands inside sentences, link text language.
- **Services:** Apple Music country or region (Auto follows Obsidian's language), Deezer player theme (auto follows Obsidian's theme), Rutube adult videos.
- **Triggers:** change the trigger names per service (comma-separated, case-insensitive). Duplicates across services are rejected; a reset button restores the defaults.
- **Saved results:** how many results are saved, with a button to clear them.

## Known limitations

- **Bilibili:** the embedded player sometimes shows Bilibili's "sorry, this video cannot be played" clip instead of the video. Bilibili's own servers answer the player with HTTP 412 (risk control) for some networks and apps; the plugin cannot change that. The link under the player opens the video on bilibili.com.
- **Apple Music** plays 30-second previews unless you are signed in inside the player.
- Players need the network; offline and in PDF exports the link under the player is what remains.

## Privacy

Each time a player is resolved, the search words are sent to the selected service (Apple/iTunes, Deezer, niconico, Rutube). Words for Spotify, Amazon Music, YouTube Music, NetEase Cloud Music and Bilibili are not searched: they are put into a link, and that page is loaded for its preview when page previews are on. No API keys and no other servers are used, except that YouTube players load through Obsidian's own YouTube page (`releases.obsidian.md`), exactly as Obsidian's built-in YouTube embeds do. Saved results live in the plugin's `data.json` in your vault. The players themselves are loaded from each service's site, which applies its own privacy policy.

## Development

```sh
npm install
npm run dev     # watch build
npm test        # unit tests (node:test)
npm run lint    # Obsidian's ESLint rules
npm run build   # type-check + production build
```

To release, bump the version in `manifest.json`, `package.json` and `versions.json`, add a `## x.y.z` section to `CHANGELOG.md` and commit. Then push the tag **before** `main`:

```sh
git tag x.y.z && git push origin x.y.z   # the Release workflow builds and publishes x.y.z
# wait until the release exists, then:
git push origin main
```

Obsidian looks for the release that matches the version in `manifest.json` on the default branch, so `main` must not show a version whose release is not published yet. Tags have no `v` prefix.

`npm run sync-vault` copies the build into `test-vault/`, which contains a note with the acceptance examples.

## License

[MIT](LICENSE)
