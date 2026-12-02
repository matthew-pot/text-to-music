/**
 * Pages of the supported services (sign-in, "View in Apple Music"…). Used to
 * recognise the windows a player opens. Pure function, unit tested.
 */

const SERVICE_DOMAINS = [
	"apple.com", // music.apple.com, authorize.music.apple.com, idmsa.apple.com
	"deezer.com",
	"spotify.com",
	"nicovideo.jp",
	"nico.ms",
	"rutube.ru",
	"bilibili.com",
	"b23.tv",
];

export function isServicePage(url: string): boolean {
	let host: string;
	try {
		const u = new URL(url);
		if (u.protocol !== "https:" && u.protocol !== "http:") return false;
		host = u.hostname.toLowerCase();
	} catch {
		return false;
	}
	return SERVICE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}
