/**
 * Live Preview: replaces `@trigger …` lines with a player widget, and
 * in-sentence `@trigger(words)` with an inline link, unless the selection
 * touches them (then the source is shown for editing).
 *
 * Block decorations must come from a StateField, not a ViewPlugin.
 */

import { EditorState, Extension, Range, StateField, Text, Transaction } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import {
	findDirectives,
	findInlineInDocument,
	InlineDirective,
	lineContexts,
	LocatedDirective,
	LocatedInline,
	MediaDirective,
} from "./parser";
import { estimatedPlayerHeight, renderInlineLink, renderPlayer, RenderHost } from "./render";

const cleanupFor = new WeakMap<HTMLElement, () => void>();

/**
 * Documents are immutable, so the scan result can be reused for every
 * transaction that only moves the cursor.
 */
interface Scan {
	blocks: LocatedDirective[];
	inline: LocatedInline[];
}
let scanCache = new WeakMap<Text, Scan>();

/** Must be called when the trigger names change: cached scans used the old names. */
export function resetScanCache(): void {
	scanCache = new WeakMap();
}
function scan(doc: Text): Scan {
	let found = scanCache.get(doc);
	if (!found) {
		const lines = doc.toString().split("\n");
		const contexts = lineContexts(lines);
		found = { blocks: findDirectives(lines, contexts), inline: findInlineInDocument(lines, contexts) };
		scanCache.set(doc, found);
	}
	return found;
}

class InlineMediaWidget extends WidgetType {
	constructor(
		private host: RenderHost,
		private d: InlineDirective,
		private generation: number,
	) {
		super();
	}

	eq(other: InlineMediaWidget): boolean {
		return (
			other.generation === this.generation &&
			other.d.service === this.d.service &&
			other.d.query === this.d.query
		);
	}

	toDOM(): HTMLElement {
		return renderInlineLink(this.d, this.host);
	}

	ignoreEvent(): boolean {
		// Let the browser follow the link instead of moving the cursor.
		return true;
	}
}

class MediaWidget extends WidgetType {
	constructor(
		private host: RenderHost,
		private d: MediaDirective,
		private generation: number,
	) {
		super();
	}

	eq(other: MediaWidget): boolean {
		return (
			other.generation === this.generation &&
			other.d.service === this.d.service &&
			other.d.query === this.d.query &&
			other.d.optionsText === this.d.optionsText
		);
	}

	toDOM(view: EditorView): HTMLElement {
		const dom = createDiv({ cls: "ttmu-block ttmu-live" });
		cleanupFor.set(dom, renderPlayer(dom, this.d, this.host));
		// Clicking outside the player, link or buttons moves the cursor onto the line to edit it.
		dom.addEventListener("mousedown", (ev) => {
			const target = ev.target as Element | null;
			if (target?.closest?.("a, iframe, button, .ttmu-card")) return;
			ev.preventDefault();
			const pos = view.posAtDOM(dom);
			view.dispatch({ selection: { anchor: pos } });
			view.focus();
		});
		return dom;
	}

	destroy(dom: HTMLElement): void {
		cleanupFor.get(dom)?.();
		cleanupFor.delete(dom);
	}

	ignoreEvent(): boolean {
		return true;
	}

	get estimatedHeight(): number {
		return estimatedPlayerHeight(this.d, this.host);
	}
}

export function livePreviewExtension(host: RenderHost, generation: () => number): Extension {
	const build = (state: EditorState): DecorationSet => {
		if (!state.field(editorLivePreviewField, false)) return Decoration.none;
		const doc = state.doc;
		const ranges: Range<Decoration>[] = [];
		const gen = generation();
		const touched = (from: number, to: number) =>
			state.selection.ranges.some((r) => r.from <= to && r.to >= from);
		const { blocks, inline } = scan(doc);

		for (const { line, directive } of blocks) {
			const l = doc.line(line + 1);
			if (touched(l.from, l.to)) continue;
			ranges.push(
				Decoration.replace({ widget: new MediaWidget(host, directive, gen), block: true }).range(l.from, l.to),
			);
		}

		if (host.settings.inlineEnabled) {
			for (const d of inline) {
				const l = doc.line(d.line + 1);
				const from = l.from + d.start;
				const to = l.from + d.end;
				if (touched(from, to)) continue;
				ranges.push(Decoration.replace({ widget: new InlineMediaWidget(host, d, gen) }).range(from, to));
			}
		}
		return Decoration.set(ranges, true);
	};

	const needsRebuild = (tr: Transaction) =>
		tr.docChanged ||
		tr.selection !== undefined ||
		tr.startState.field(editorLivePreviewField, false) !== tr.state.field(editorLivePreviewField, false);

	return StateField.define<DecorationSet>({
		create: build,
		update: (deco, tr) => (needsRebuild(tr) ? build(tr.state) : deco),
		provide: (f) => EditorView.decorations.from(f),
	});
}
