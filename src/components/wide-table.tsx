import type { ReactNode } from "react";

/*
 * "Table on wide screens, stacked rows on phones": the one place that says
 * where the switch happens (`xl`, 1280 px — a twelve-month grid does not fit
 * in less) and how a wide table is framed. The yearly statement, the
 * fixed-cost grid and the partner report all use it.
 */

/**
 * Shows `stacked` on narrow screens and `wide` from `xl` on; only one of the
 * two is ever visible. `breakout` lets the wide one take the page margins (a
 * table wider than the text column): it then reaches past the white panel,
 * over the theme's flowers, so its frame is a white card of its own. `printWide` sends the wide one to paper
 * whatever the screen: a table is what repeats its header on every page.
 *
 * Example: `<WideOrStacked wide={<YearTable … />} stacked={<MonthCards … />} breakout />`.
 */
export function WideOrStacked({
	wide,
	stacked,
	breakout = false,
	printWide = false,
}: {
	wide: ReactNode;
	stacked: ReactNode;
	breakout?: boolean;
	printWide?: boolean;
}) {
	return (
		<>
			<div className={printWide ? "xl:hidden print:hidden" : "xl:hidden"}>
				{stacked}
			</div>
			<div
				className={[
					"hidden xl:block",
					breakout ? "xl:-mx-28" : "",
					printWide ? "print:block" : "",
				].join(" ")}
			>
				{wide}
			</div>
		</>
	);
}

/**
 * The first column of a wide table: it stays in place while the table scrolls
 * sideways. Add the cell's own padding and weight.
 */
export const STICKY_FIRST = "sticky left-0 z-10 bg-card text-left";

/**
 * The frame of a wide table: a white card with a border, and sideways
 * scrolling kept inside it, so the page itself never scrolls sideways.
 *
 * Example: `<WideTableFrame><table className="w-full …">…</table></WideTableFrame>`.
 */
export function WideTableFrame({ children }: { children: ReactNode }) {
	return (
		<div className="overflow-x-auto rounded-lg border bg-card shadow-panel print:shadow-none">
			{children}
		</div>
	);
}
