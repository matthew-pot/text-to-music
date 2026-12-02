# Changelog

## 0.1.0

First release.

- Write a title after `@music` (Apple Music), `@deezer`, `@niconico` or `@rutube` and the top search result is played in the note. `@bilibili` plays BV IDs and URLs; words become a link to Bilibili's search page.
- URLs and IDs play directly; a URL always uses its own service. Short links (`nico.ms`, `b23.tv`, `link.deezer.com`) are followed once and saved.
- Search results are pinned in `data.json` and never searched again automatically. **Choose a different result** and **Search again for this line** pick another of up to 10 results.
- In-sentence links: `@music(Lemon)` / `@niconico（マトリョシカ）`, with spaces allowed before the bracket. They never search on their own.
- Options after `|`: size words (en/ja/zh, same as Text to Map), height/width, and start times for video players (`from 1:30`, `1分30秒から`, `从1分30秒`, `с 1:30`).
- Players load only when they scroll into view; requests are queued at most one per second per service.
- Settings: video height, link row, in-sentence commands, link language, Apple Music country, Deezer theme, Rutube adult filter, trigger names, saved-result cache.
