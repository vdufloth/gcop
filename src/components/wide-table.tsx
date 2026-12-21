import type { ReactNode } from "react";

/*
 * "Table on wide screens, stacked rows on phones": the one place that says
 * where the switch happens and how a wide table is framed. Three switch points:
 * `xl` (1280 px, the default) for the twelve-month grids, which do not fit in
 * less (the yearly statement, the fixed-cost grid, the partner report); `lg`
 * (1024 px) for the money lists (entries, receipts), whose nine or ten columns
 * need the whole content column of a computer; and `md` (768 px) for the
 * patient list, whose six columns fit a tablet.
 */

/** Where the switch happens. Literal class names: Tailwind only sees whole words. */
const SWITCH = {
	md: { stacked: "md:hidden", wide: "hidden md:block" },
	lg: { stacked: "lg:hidden", wide: "hidden lg:block" },
	xl: { stacked: "xl:hidden", wide: "hidden xl:block" },
} as const;

/**
 * Shows `stacked` on narrow screens and `wide` from `breakpoint` (`xl` unless
 * said) on; only one of the two is ever visible. `breakout` (only with `xl`)
 * lets the wide one take the page margins (a
 * table wider than the text column): it then reaches past the white panel,
 * over the theme's flowers, so its frame is a white card of its own. `printWide` sends the wide one to paper
 * whatever the screen: a table is what repeats its header on every page.
 *
 * Example: `<WideOrStacked wide={<YearTable … />} stacked={<MonthCards … />} breakout />`.
 */
export function WideOrStacked({
	wide,
	stacked,
	breakpoint = "xl",
	breakout = false,
	printWide = false,
}: {
	wide: ReactNode;
	stacked: ReactNode;
	breakpoint?: keyof typeof SWITCH;
	breakout?: boolean;
	printWide?: boolean;
}) {
	const at = SWITCH[breakpoint];
	return (
		<>
			<div className={printWide ? `${at.stacked} print:hidden` : at.stacked}>
				{stacked}
			</div>
			<div
				className={[
					at.wide,
					breakout && breakpoint === "xl" ? "xl:-mx-28" : "",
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
