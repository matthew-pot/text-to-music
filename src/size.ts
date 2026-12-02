/**
 * Interprets the size words in the options after `|`. Ported unchanged from
 * Text to Map, plus the per-player sizing rules of Text to Music (spec §6.1).
 * Pure functions, unit tested.
 */

import { SIZE_VOCAB, SizeVocab } from "./sizeVocab";

export type SizePreset = "small" | "medium" | "large" | "xlarge";

export const PRESET_HEIGHT: Record<SizePreset, number> = {
	small: 200,
	medium: 300,
	large: 500,
	xlarge: 800,
};

/** Minimum for both height and width of video players. */
export const MIN_PX = 200;

export interface SizeSpec {
	preset: SizePreset | null;
	heightPx: number | null;
	width: { value: number; unit: "px" | "%" } | null;
	/** True if some part of the text could not be interpreted. */
	unrecognized: boolean;
}

export interface ResolvedSize {
	heightPx: number;
	/** CSS width value, e.g. "100%" or "600px". */
	width: string;
	unrecognized: boolean;
}

export function normalize(s: string): string {
	return s.normalize("NFKC").trim().toLowerCase();
}

function escapeRe(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collect(key: keyof SizeVocab): string[] {
	const words = new Set<string>();
	for (const v of Object.values(SIZE_VOCAB)) for (const w of v[key]) words.add(normalize(w));
	// longest first so that 特大 wins over 大, "extra large" over "large"
	return [...words].sort((a, b) => b.length - a.length);
}

function alt(words: string[]): string {
	return words.map(escapeRe).join("|");
}

/**
 * Words of space-separated scripts (Latin, Cyrillic) need word boundaries
 * ("xl" must not match inside "xlarge", "to" inside "torre"). Japanese,
 * Chinese and Korean words are matched anywhere.
 */
function bounded(words: string[]): string {
	return words
		.map((w) =>
			/^[\p{Script=Latin}\p{Script=Cyrillic}\p{N} -]+$/u.test(w) ? `(?<!\\p{L})${escapeRe(w)}(?!\\p{L})` : escapeRe(w),
		)
		.join("|");
}

const NUM = String.raw`(\d+(?:\.\d+)?)`;

export function parseSize(text: string | null): SizeSpec {
	const spec: SizeSpec = { preset: null, heightPx: null, width: null, unrecognized: false };
	if (text === null) return spec;

	let s = normalize(text).replace(/に$/, "");
	if (s === "") return spec;

	const H = alt(collect("height"));
	const W = alt(collect("width"));
	const HALF = alt(collect("half"));

	const take = (re: RegExp, fn: (m: RegExpExecArray) => void) => {
		s = s.replace(re, (...args) => {
			fn(args as unknown as RegExpExecArray);
			return " ";
		});
	};

	// 幅半分 / 半分の幅 / half width / width half
	take(new RegExp(`(?:${W})[\\s-]*(?:${HALF})|(?:${HALF})[\\s-]*(?:の\\s*)?(?:${W})`, "g"), () => {
		spec.width = { value: 50, unit: "%" };
	});

	// 高さ400 / height: 400px / 高度500
	take(new RegExp(`(?:${H})\\s*[:=]?\\s*${NUM}\\s*(px|%)?`, "g"), (m) => {
		if (m[2] === "%") spec.unrecognized = true; // height in % is not supported
		else spec.heightPx = parseFloat(m[1]);
	});

	// 幅60% / width 600px (no unit = %)
	take(new RegExp(`(?:${W})\\s*[:=]?\\s*${NUM}\\s*(px|%)?`, "g"), (m) => {
		spec.width = { value: parseFloat(m[1]), unit: m[2] === "px" ? "px" : "%" };
	});

	// bare 400px / 400 => height
	take(new RegExp(`${NUM}\\s*(px)?`, "g"), (m) => {
		spec.heightPx = parseFloat(m[1]);
	});

	const presets: SizePreset[] = ["xlarge", "large", "medium", "small"];
	const presetWords: [string, SizePreset][] = [];
	for (const p of presets) for (const w of collect(p)) presetWords.push([w, p]);
	presetWords.sort((a, b) => b[0].length - a[0].length);
	for (const [w, p] of presetWords) {
		take(new RegExp(bounded([w]), "gu"), () => {
			spec.preset = p;
		});
	}

	// Anything left besides spaces / separators could not be read.
	if (s.replace(/[\s,、，;；・]+/g, "") !== "") spec.unrecognized = true;
	return spec;
}

export function resolveSize(spec: SizeSpec, defaultHeightPx: number): ResolvedSize {
	// 「中（既定）」: an explicit "medium" means the configured default height.
	const presetHeight =
		spec.preset && spec.preset !== "medium" ? PRESET_HEIGHT[spec.preset] : defaultHeightPx;
	let height = spec.heightPx ?? presetHeight;
	height = Math.max(MIN_PX, Math.round(height));

	let width = "100%";
	if (spec.width) {
		if (spec.width.unit === "px") {
			width = `${Math.max(MIN_PX, Math.round(spec.width.value))}px`;
		} else {
			width = `${Math.min(100, Math.max(1, spec.width.value))}%`;
		}
	}
	return { heightPx: height, width, unrecognized: spec.unrecognized };
}

// ---------------------------------------------------------------------------
// Per-player sizing (spec §6.1)

/** Default heights of the music players (tuned in M0). */
export const MUSIC_HEIGHT = {
	appleSong: 175,
	appleList: 450,
	deezerTrack: 150,
	deezerList: 380,
	// Spotify's own embed code uses 152 and 352. Its player switches to a
	// smaller layout below those, so 2 px are added for the box's border.
	spotifyTrack: 154,
	spotifyList: 354,
	// Amazon Music's embed is one size (352) for tracks and albums.
	amazon: 354,
	// NetEase's outchain player: 66 (song) or 430 (list) plus its 20 px frame.
	neteaseSong: 88,
	neteaseList: 452,
} as const;

/** Explicit heights below this are raised for music players. */
export const MIN_MUSIC_PX = 100;

/**
 * Size of one player.
 * - Video players: height and width both follow the options, as in Text to Map.
 * - Music players: the height is fixed by the kind of player (song, album…);
 *   only an explicit height (`height 300`, `300`) changes it. Width applies.
 */
export function playerSize(
	spec: SizeSpec,
	player: { video: boolean; musicHeight: number },
	videoHeightPx: number,
): ResolvedSize {
	if (player.video) return resolveSize(spec, videoHeightPx);
	const base = resolveSize({ ...spec, preset: null, heightPx: null }, MIN_PX);
	const height = spec.heightPx !== null ? Math.max(MIN_MUSIC_PX, Math.round(spec.heightPx)) : player.musicHeight;
	return { ...base, heightPx: height };
}
