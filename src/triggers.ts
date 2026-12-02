/**
 * User-editable trigger names (the `music` in `@music Bohemian Rhapsody`).
 * Pure functions only, unit tested. Ported from Text to Map.
 *
 * Settings store only the services the user changed; every other service
 * keeps its built-in names, so future default changes still reach them.
 */

import { SERVICE_IDS, SERVICES, ServiceId } from "./services";

export type TriggerOverrides = Partial<Record<ServiceId, string[]>>;

/** Display order in the settings. */
export const TRIGGER_TARGETS: readonly ServiceId[] = SERVICE_IDS;

/** Same character set as the line pattern in parser.ts. */
const NAME_RE = /^[\p{L}\p{N}_-]+$/u;

export function defaultTriggers(target: ServiceId): string[] {
	return [...SERVICES[target].triggers];
}

export function effectiveTriggers(target: ServiceId, overrides: TriggerOverrides): string[] {
	const custom = overrides[target];
	return custom && custom.length > 0 ? custom : defaultTriggers(target);
}

/** Lower-cased name → service, for every service. Used by the parser. */
export function buildTriggerTable(overrides: TriggerOverrides): Map<string, ServiceId> {
	const table = new Map<string, ServiceId>();
	for (const target of TRIGGER_TARGETS) {
		for (const name of effectiveTriggers(target, overrides)) {
			const key = name.normalize("NFKC").toLowerCase();
			if (!table.has(key)) table.set(key, target);
		}
	}
	return table;
}

export function formatTriggerList(names: readonly string[]): string {
	return names.join(", ");
}

export type TriggerListError =
	| { kind: "empty" }
	| { kind: "invalid"; name: string }
	| { kind: "duplicate"; name: string; other: ServiceId };

/**
 * Syntax only: splits on commas (full-width too), trims spaces and a leading
 * `@`, and drops repeats within the list.
 */
export function parseNames(text: string): { names: string[] } | { error: TriggerListError } {
	const names: string[] = [];
	const seen = new Set<string>();
	for (const raw of text.normalize("NFKC").split(",")) {
		const name = raw.trim().replace(/^@/, "");
		if (name === "") continue;
		if (!NAME_RE.test(name)) return { error: { kind: "invalid", name } };
		const key = name.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		names.push(name);
	}
	return names.length === 0 ? { error: { kind: "empty" } } : { names };
}

/** First name in `names` that another service already uses, if any. */
export function findConflict(
	names: readonly string[],
	target: ServiceId,
	overrides: TriggerOverrides,
): TriggerListError | null {
	for (const other of TRIGGER_TARGETS) {
		if (other === target) continue;
		const taken = new Set(effectiveTriggers(other, overrides).map((n) => n.toLowerCase()));
		const clash = names.find((n) => taken.has(n.toLowerCase()));
		if (clash) return { kind: "duplicate", name: clash, other };
	}
	return null;
}

/** Parses the text typed in the settings for one service and checks it against the others. */
export function parseTriggerList(
	text: string,
	target: ServiceId,
	overrides: TriggerOverrides,
): { names: string[] } | { error: TriggerListError } {
	const parsed = parseNames(text);
	if ("error" in parsed) return parsed;
	const conflict = findConflict(parsed.names, target, overrides);
	return conflict ? { error: conflict } : parsed;
}

/** Returns new overrides with `target` set; the entry is removed when it equals the defaults. */
export function withTriggers(overrides: TriggerOverrides, target: ServiceId, names: string[]): TriggerOverrides {
	const next: TriggerOverrides = { ...overrides };
	const defaults = defaultTriggers(target);
	const same =
		names.length === defaults.length && names.every((n, i) => n.toLowerCase() === defaults[i].toLowerCase());
	if (same) delete next[target];
	else next[target] = names;
	return next;
}

/** Drops invalid or conflicting entries, e.g. from a hand-edited data.json. */
export function sanitizeOverrides(raw: unknown): TriggerOverrides {
	if (typeof raw !== "object" || raw === null) return {};

	// Pass 1: keep syntactically valid lists, ignoring conflicts for now, so
	// that a saved swap (A↔B) is judged against the whole saved set.
	let candidate: TriggerOverrides = {};
	for (const target of TRIGGER_TARGETS) {
		const list = (raw as Record<string, unknown>)[target];
		if (!Array.isArray(list)) continue;
		const parsed = parseNames(list.filter((x): x is string => typeof x === "string").join(","));
		if ("names" in parsed) candidate = withTriggers(candidate, target, parsed.names);
	}

	// Pass 2: drop any entry that still clashes with another service.
	for (const target of TRIGGER_TARGETS) {
		const names = candidate[target];
		if (!names) continue;
		if (findConflict(names, target, candidate)) delete candidate[target];
	}
	return candidate;
}
