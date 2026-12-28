import type { Page } from "@playwright/test";

/*
 * Measures of a whole screen, for the specs that open it at several widths.
 */

/** Longer than this, a word may be broken: nothing else would hold it. */
const ORDINARY_WORD = 25;

/**
 * What does not fit on the screen as it is: the page wider than the window, a
 * table wider than its frame (which clips it), or an ordinary word broken in
 * two lines inside a table. Empty when all is well.
 *
 * Example: `expect(await layoutProblems(page)).toEqual([])`.
 */
export function layoutProblems(page: Page): Promise<string[]> {
	return page.evaluate((ordinaryWord) => {
		const problems = new Set<string>();
		const root = document.documentElement;
		if (root.scrollWidth > root.clientWidth) {
			problems.add(`page ${root.scrollWidth} > ${root.clientWidth}`);
		}
		const linesOf = (node: Text, start: number, length: number) => {
			const range = document.createRange();
			range.setStart(node, start);
			range.setEnd(node, start + length);
			return new Set([...range.getClientRects()].map((box) => Math.round(box.top)));
		};
		for (const table of document.querySelectorAll("table")) {
			if (!table.checkVisibility()) continue;
			const frame = table.parentElement?.clientWidth ?? 0;
			const width = Math.ceil(table.getBoundingClientRect().width);
			if (Math.max(width, table.scrollWidth) > frame) {
				problems.add(`table ${width} > ${frame}`);
			}
			const texts = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
			while (texts.nextNode()) {
				const node = texts.currentNode as Text;
				const parent = node.parentElement;
				if (!parent?.checkVisibility() || parent.closest(".sr-only")) continue;
				for (const { 0: word, index } of node.data.matchAll(/[\p{L}\d]+/gu)) {
					if (word.length > ordinaryWord) continue;
					if (linesOf(node, index, word.length).size > 1) {
						problems.add(`"${word}" broken in two lines`);
					}
				}
			}
		}
		return [...problems];
	}, ORDINARY_WORD);
}
