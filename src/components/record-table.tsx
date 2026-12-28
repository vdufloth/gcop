import { cn } from "cn";
import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { TableBody, TableHead, TableHeader, TableRow } from "./ui/table.tsx";

/*
 * The table of a record list (appointments, receipts, patients) on wide screens.
 * Nothing is cut: names and descriptions wrap, only amounts and dates stay on
 * one line, and each list switches to a table only from a width where its
 * columns fit (the specs check it with long invented data).
 * The header row stays at the top of the window while the page scrolls, so the
 * frame clips its rounded corners with `overflow: clip`: unlike `hidden` or
 * `auto` (and unlike shadcn's `Table`, which scrolls sideways), it does not
 * make a scroll box, and the header keeps sticking to the window.
 */

/** A column header that sticks to the top of the window, with its rule below. */
const STUCK_HEAD =
	"sticky top-0 z-10 bg-card py-2 align-bottom whitespace-normal shadow-[inset_0_-1px_0_var(--border)]";

/**
 * Example: `<RecordTable label="Atendimentos do mês" head={<>…<RecordHead>Data</RecordHead>…</>}>
 * {rows}</RecordTable>`.
 */
export function RecordTable({
	label,
	head,
	children,
}: {
	/** The table's accessible name. */
	label: string;
	/** The `RecordHead` cells of the header row. */
	head: ReactNode;
	/** The rows (`LinkedRow` or `TableRow`). */
	children: ReactNode;
}) {
	return (
		<div className="overflow-clip rounded-lg border bg-card">
			{/* The outer cells get the frame's breathing room: no badge touches its edge. */}
			<table
				aria-label={label}
				className="w-full text-sm [&_td:first-child]:pl-3 [&_td:last-child]:pr-3 [&_th:first-child]:pl-3 [&_th:last-child]:pr-3"
			>
				<TableHeader>
					<TableRow className="hover:bg-transparent">{head}</TableRow>
				</TableHeader>
				<TableBody>{children}</TableBody>
			</table>
		</div>
	);
}

/**
 * A column header of a `RecordTable`. A long title wraps (a column is as wide
 * as its content, not as its title); `numeric` aligns it to the right, over
 * the amounts.
 */
export function RecordHead({
	numeric = false,
	className,
	...props
}: ComponentProps<typeof TableHead> & { numeric?: boolean }) {
	return (
		<TableHead
			scope="col"
			className={cn(STUCK_HEAD, numeric && "text-right", className)}
			{...props}
		/>
	);
}

/** A cell with an amount: right-aligned, tabular digits, never wrapped. */
export const NUMERIC_CELL = "text-right tabular-nums whitespace-nowrap";

/**
 * A cell with a name or a description: it wraps instead of widening the table,
 * inside a word when it has to (`break-words` would not do: the column would
 * still be as wide as the longest word). The minimum keeps ordinary words whole.
 */
export const TEXT_CELL = "min-w-28 whitespace-normal wrap-anywhere";

/** The cell of the name a row is about: wide enough that a long name is not a column of words. */
export const NAME_CELL = "min-w-36 whitespace-normal wrap-anywhere";

/**
 * From 768 to 1023 px (an upright tablet) a list of many columns shows fewer:
 * the others (`WIDE_ONLY`) go to a line under the name (`UnderName`).
 */
export const WIDE_ONLY = "hidden lg:table-cell";

/** The line under a name with what has no column of its own on a tablet. */
export function UnderName({ className, ...props }: ComponentProps<"span">) {
	return (
		<span
			className={cn("block text-xs text-muted-foreground lg:hidden", className)}
			{...props}
		/>
	);
}

/**
 * A cell that may hold two short lines (a date and what it means): it wraps
 * between them instead of widening the table.
 */
export const STACKED_CELL = "whitespace-normal tabular-nums";

/**
 * A table row that opens its record when clicked anywhere. The keyboard and
 * screen readers use the row's real link (the one with `data-row-link`, given
 * by `rowLinkProps`): the click on the row only forwards to it. Clicks on
 * another link or a button of the row, with a modifier key (a new tab is the
 * link's job), or that end a text selection are left alone.
 *
 * Example: `<LinkedRow><TableCell><Link {...rowLinkProps} …>Paciente</Link></TableCell>…</LinkedRow>`.
 */
export function LinkedRow({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	return (
		<TableRow className={cn("cursor-pointer", className)} onClick={openRowLink}>
			{children}
		</TableRow>
	);
}

/** Marks the link a `LinkedRow` forwards its clicks to. */
export const rowLinkProps = { "data-row-link": "" } as const;

function openRowLink(event: MouseEvent<HTMLTableRowElement>): void {
	if (event.defaultPrevented || event.button !== 0) return;
	if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
	const target = event.target as Element;
	if (target.closest("a, button, input, select, textarea, label")) return;
	if ((window.getSelection()?.toString() ?? "") !== "") return;
	event.currentTarget.querySelector<HTMLAnchorElement>("a[data-row-link]")?.click();
}
