/**
 * Start times: in the options (`| 1分30秒から`, `| from 1:30`, `| ab 1:30`,
 * `| 从1分30秒`, `| с 1:30` …) and in URL parameters (`?t=90`, `?from=1m30s`).
 * Words of all 15 UI languages are accepted whatever Obsidian's language is,
 * so a note behaves the same on every device. Pure functions, unit tested.
 */

/** Unit words → seconds. */
const UNIT_TABLE: Record<number, string[]> = {
	3600: [
		"hours", "hour", "hrs", "hr", "h", // en
		"stunden", "stunde", "std", // de
		"horas", "hora", // es, pt
		"heures", "heure", // fr
		"jam", // id
		"ore", "ora", // it
		"saat", "sa", // tr
		"часов", "часа", "час", "ч", // ru
		"годин", "години", "година", "год", // uk
		"giờ", // vi
		"時間", "小时", "小時", "시간", // ja, zh, ko
	],
	60: [
		"minutes", "minute", "mins", "min", "m", // en, fr
		"minuten", // de
		"minutos", "minuto", // es, pt
		"menit", // id
		"minuti", // it
		"dakika", "dk", // tr
		"минуты", "минута", "минут", "мин", "м", // ru
		"хвилин", "хвилини", "хвилина", "хв", // uk
		"phút", // vi
		"分钟", "分鐘", "分", "분", // ja, zh, ko
	],
	1: [
		"seconds", "second", "secs", "sec", "s", // en
		"sekunden", "sekunde", "sek", // de
		"segundos", "segundo", "seg", // es, pt
		"secondes", "seconde", // fr
		"detik", // id
		"secondi", // it
		"saniye", "sn", // tr
		"секунды", "секунда", "секунд", "сек", "с", // ru
		"секунди", // uk
		"giây", // vi
		"秒钟", "秒鐘", "秒", "초", // ja, zh, ko
	],
};

const UNITS: Array<[string, number]> = Object.entries(UNIT_TABLE).flatMap(([sec, words]) =>
	words.map((w): [string, number] => [w, Number(sec)]),
);

function escapeRe(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Words of alphabetic scripts must not be followed by another letter ("s" in "small"). */
const UNIT_ALT = [...UNITS]
	.sort((a, b) => b[0].length - a[0].length)
	.map(([w]) => (/^[\p{Script=Latin}\p{Script=Cyrillic}]+$/u.test(w) ? `${escapeRe(w)}(?!\\p{L})\\.?` : escapeRe(w)))
	.join("|");

/** One time value: `1:30`, `1:02:03`, `90`, `90s`, `1m30s`, `1h2m`, `1分30秒`, `1 мин 30 сек`. */
const TIME = String.raw`\d+(?::\d{1,2}){1,2}(?![\d:])|(?:\d+(?:\.\d+)?\s*(?:${UNIT_ALT})\s*)+(?:\d+(?![\d.:]))?|\d+(?![\d.:])`;

function unitSeconds(word: string): number {
	const w = word.replace(/\.$/, "");
	return UNITS.find(([u]) => u === w)?.[1] ?? 0;
}

function normalize(s: string): string {
	return s.normalize("NFKC").toLowerCase();
}

/**
 * Parses one time value into seconds, or null if it is not a time.
 * Accepts `90`, `90s`, `1m30s`, `1h2m`, `1:30`, `1:02:03`, `1分30秒` and similar.
 */
export function parseDuration(text: string): number | null {
	const s = normalize(text).trim();
	if (s === "") return null;
	if (!new RegExp(`^(?:${TIME})\\s*$`, "u").test(s)) return null;
	if (/^\d+(?::\d{1,2}){1,2}$/.test(s)) {
		return s
			.split(":")
			.map((x) => parseInt(x, 10))
			.reduce((acc, n) => acc * 60 + n, 0);
	}
	if (/^\d+$/.test(s)) return parseInt(s, 10);
	let total = 0;
	const re = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNIT_ALT})?`, "gu");
	let m: RegExpExecArray | null;
	while ((m = re.exec(s))) {
		const n = parseFloat(m[1]);
		// A trailing number without a unit after "1m" means seconds ("1m30").
		total += m[2] ? n * unitSeconds(m[2]) : n;
	}
	return Math.floor(total);
}

/** Words that come before the time (alphabetic scripts; whole words only). */
const BEFORE = [
	"starting at", "start at", "start", "from", "at", // en
	"ab", // de
	"a partir de", "desde", "empezar en", "comenzar en", // es, pt
	"à partir de", "dès", "depuis", // fr
	"mulai dari", "mulai", "dari", // id
	"a partire da", "dal", "da", // it
	"começar em", "iniciar em", // pt
	"başlangıç", // tr
	"начиная с", "с", // ru
	"починаючи з", "з", // uk
	"bắt đầu từ", "bắt đầu", "từ", // vi
]
	.sort((a, b) => b.length - a.length)
	.map((w) => escapeRe(w).replace(/ /g, "\\s+"))
	.join("|");

/** Start-time phrases. The time value is capture group 1. */
const PHRASES: RegExp[] = [
	// ja: 1分30秒から / 90秒から / 1:30から
	new RegExp(`(${TIME})\\s*から`, "gu"),
	// ko: 1분 30초부터 / 1:30부터
	new RegExp(`(${TIME})\\s*부터`, "gu"),
	// tr: 1:30'dan / 90 saniyeden itibaren
	new RegExp(`(${TIME})\\s*['’]?(?:dan|den|tan|ten)(?!\\p{L})(?:\\s+itibaren)?`, "gu"),
	// zh: 从1分30秒 / 從1分30秒开始
	new RegExp(`(?:从|從)\\s*(${TIME})\\s*(?:开始|開始)?`, "gu"),
	// en, de, es, fr, id, it, pt, tr, ru, uk, vi: from 1:30 / ab 1:30 / desde 1:30 / с 1:30 / từ 1:30 …
	new RegExp(`(?<!\\p{L})(?:${BEFORE})\\s*(${TIME})`, "gu"),
];

export interface StartTimeResult {
	/** Seconds, or null when no start time was written. */
	startSec: number | null;
	/** The option text with the start-time phrase removed (null if the input was null). */
	rest: string | null;
}

/**
 * Finds a start-time phrase in the option text and removes it, so that the
 * size parser does not see it. The last phrase wins if there are several.
 */
export function extractStartTime(optionsText: string | null): StartTimeResult {
	if (optionsText === null) return { startSec: null, rest: null };
	let s = normalize(optionsText);
	let startSec: number | null = null;
	for (const re of PHRASES) {
		s = s.replace(re, (whole: string, time: string) => {
			const sec = parseDuration(time);
			if (sec === null) return whole;
			startSec = sec;
			return " ";
		});
	}
	return { startSec, rest: s.trim() };
}
