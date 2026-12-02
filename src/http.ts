/**
 * HTTP requests through Obsidian's requestUrl (no CORS limits, works on
 * mobile). The plugin identifies itself with its own User-Agent, as the
 * niconico snapshot API asks clients to do.
 */

import { requestUrl, RequestUrlResponse } from "obsidian";

export function httpGet(url: string, version: string, accept = "application/json"): Promise<RequestUrlResponse> {
	return requestUrl({
		url,
		headers: { "User-Agent": `ObsidianTextToMusic/${version}`, Accept: accept },
	});
}
