import type { ReactNode } from "react";

/*
 * "Table on wide screens, stacked rows on phones": the one place that says
 * where the switch happens and how a wide table is framed. Three switch points:
 * `xl` (1280 px, the default) for the twelve-month grids, which do not fit in
 * less (the yearly statement, the cash flow, the partner report); `lg`
 * (1024 px) for the expenses, whose columns need the whole content column of a
 * computer; and `md` (768 px) for appointments, receipts and patients, which
 * show fewer columns until `lg` (`WIDE_ONLY`, `UnderName` in `record-table.tsx`).
 */

/** Where the switch happens. Literal class names: Tailwind only sees whole words. */
const SWITCH = {
	md: { stacked: "md:hidden", wide: "hidden md:block" },
	lg: { stacked: "lg:hidden", wide: "hidden lg:block" },
	xl: { stacked: "xl:hidden", wide: "hidden xl:block" },
} as const;

/**
 * Shows `stacked` on narrow screens and `wide` from `breakpoint` (`xl` unless
 * said) on; only one of the two is ever visible. A twelve-month grid does not
 * fit the usual panel: its route asks for a wider one with
 * `staticData: { widePanel: true }`, and the table stays inside the panel.
 * `printWide` sends the wide one to paper whatever the screen: a table is what
 * repeats its header on every page.
 *
 * Example: `<WideOrStacked wide={<YearGrid … />} stacked={<MonthCards … />} />`.
 */
export function WideOrStacked({
	wide,
	stacked,
	breakpoint = "xl",
	printWide = false,
}: {
	wide: ReactNode;
	stacked: ReactNode;
	breakpoint?: keyof typeof SWITCH;
	printWide?: boolean;
}) {
	const at = SWITCH[breakpoint];
	return (
		<>
			<div className={printWide ? `${at.stacked} print:hidden` : at.stacked}>
				{stacked}
			</div>
			<div className={printWide ? `${at.wide} print:block` : at.wide}>{wide}</div>
		</>
	);
}

/**
 * The first column of a wide table: it stays in place while the table scrolls
 * sideways. Add the cell's own padding and weight.
 */
export const STICKY_FIRST = "sticky left-0 z-10 bg-card text-left";

/**
 * A month still ahead in a twelve-month grid: grey and italic, so that what is
 * forecast is never read as done. Its losses are not in red: they have not happened.
 */
export const FORECAST_CELL = "bg-muted text-muted-foreground italic";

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
