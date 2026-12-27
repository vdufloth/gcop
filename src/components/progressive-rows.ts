import { useState } from "react";

/** How many rows a list shows at first, and how many more each step adds. */
export const ROWS_PER_STEP = 50;

/**
 * How many rows to show after one more step: `step` more, never past
 * `total` (and never fewer than one step, even with `shown` beyond a list
 * that got shorter).
 *
 * Example: `nextShown(50, 120)` → `100`; `nextShown(100, 120)` → `120`.
 */
export function nextShown(shown: number, total: number, step = ROWS_PER_STEP): number {
	return Math.max(step, Math.min(total, shown + step));
}

/** How many rows are shown, and for which list (month and filters). */
export interface ProgressiveState {
	key: string;
	shown: number;
}

/**
 * The state for the list `key`: unchanged for the same key; any other key
 * (another month or filter, or going back to an earlier one) starts again from
 * the first step.
 *
 * Example: `followKey({ key: "2027-03", shown: 100 }, "2027-02")` →
 * `{ key: "2027-02", shown: 50 }`.
 */
export function followKey(state: ProgressiveState, key: string): ProgressiveState {
	return state.key === key ? state : { key, shown: ROWS_PER_STEP };
}

/**
 * Shows a list already loaded whole a step at a time: the first
 * `ROWS_PER_STEP` rows, then `showMore` adds the next ones (a `LoadMore`
 * calls it when its sentinel comes into view, or on its button). Every change
 * of `resetKey` (another month, another filter, back to an earlier one)
 * starts again from the first step; the same key keeps what was shown when the
 * rows are reloaded (after an edit). Totals stay with the caller: they are of
 * the whole list.
 *
 * Example: `const rows = useProgressiveRows(appointments, `${month}|${name}`)`, then
 * `rows.visible.map(…)` and `{rows.hasMore ? <LoadMore onLoadMore={rows.showMore} /> : null}`.
 */
export function useProgressiveRows<Row>(rows: readonly Row[], resetKey: string) {
	const [stored, setState] = useState<ProgressiveState>({
		key: resetKey,
		shown: ROWS_PER_STEP,
	});
	const state = followKey(stored, resetKey);
	// Remembers the new key at once, so coming back to the old one starts over too
	// (React's "adjust state while rendering" pattern).
	if (state !== stored) setState(state);
	const { shown } = state;
	return {
		visible: rows.slice(0, shown),
		hasMore: rows.length > shown,
		shown: Math.min(shown, rows.length),
		total: rows.length,
		showMore: () =>
			setState((current) => {
				const now = followKey(current, resetKey);
				return { key: resetKey, shown: nextShown(now.shown, rows.length) };
			}),
	};
}
