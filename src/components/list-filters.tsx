import { SlidersHorizontal, X } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";
import { counted } from "../core/domain/text.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import { useEntryState } from "./use-entry-memory.ts";

/** A filter that is on: what it shows, and how to take it off. */
export interface ActiveFilter {
	/** Names the filter ("Situação"). */
	name: string;
	/** What it keeps ("Em aberto"). */
	value: string;
	clear: () => void;
}

const COLUMNS = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" } as const;

/**
 * The filters of a list. From `sm` on, all in a row. On a phone the search by
 * name stays in sight and the others open under a "Filtros" button that says how
 * many are on; those are listed below it, each with its way off, so that a list
 * is never narrowed by something out of sight.
 *
 * Example: `<ListFilters columns={3} search={<NameFilter … />} active={[{ name:
 * "Situação", value: "Pago", clear }]}><OptionSelect … /></ListFilters>`.
 */
export function ListFilters({
	columns,
	search,
	active,
	children,
}: {
	/** How many controls there are, the search included: a column for each. */
	columns: keyof typeof COLUMNS;
	/** The search by name, in the lists that have one. */
	search?: ReactNode;
	active: readonly ActiveFilter[];
	/** The other controls. */
	children: ReactNode;
}) {
	// "Back" finds it open: folded, the list would be higher than it was left.
	const [open, setOpen] = useEntryState("filters", false);
	const button = useRef<HTMLButtonElement>(null);
	const controls = useId();

	function clear(filter: ActiveFilter) {
		// The one pressed goes away: the focus stays with the filters.
		button.current?.focus();
		filter.clear();
	}

	return (
		<div className={`grid grid-cols-[1fr_auto] gap-2 ${COLUMNS[columns]}`}>
			{search ? <div className="min-w-0">{search}</div> : null}
			<Button
				ref={button}
				type="button"
				variant="outline"
				aria-expanded={open}
				aria-controls={controls}
				className={`sm:hidden ${search ? "" : "col-span-2 justify-self-start"}`}
				onClick={() => setOpen(!open)}
			>
				<SlidersHorizontal aria-hidden="true" />
				Filtros
				{active.length > 0 ? (
					<Badge className="px-1.5 tabular-nums">
						<span aria-hidden="true">{active.length}</span>
						<span className="sr-only">{counted(active.length, "ativo", "ativos")}</span>
					</Badge>
				) : null}
			</Button>
			<div
				id={controls}
				className={`col-span-2 gap-2 sm:contents ${open ? "grid" : "hidden"}`}
			>
				{children}
			</div>
			{active.length > 0 ? (
				<ul
					aria-label="Filtros ativos"
					className="col-span-2 flex flex-wrap gap-2 sm:hidden"
				>
					{active.map((filter) => (
						<li key={filter.name} className="max-w-full">
							<Button
								type="button"
								variant="secondary"
								size="sm"
								className="max-w-full rounded-full"
								onClick={() => clear(filter)}
							>
								<span className="sr-only">Tirar o filtro {filter.name}: </span>
								<span className="truncate">{filter.value}</span>
								<X aria-hidden="true" />
							</Button>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}

/**
 * The filter of a select as `ListFilters` lists it, or nothing when it is off
 * or keeps something the list does not offer.
 *
 * Example: `active={[...activeOption("Situação", shown.status, OPTIONS, clear)]}`.
 */
export function activeOption(
	name: string,
	value: string | undefined,
	options: readonly { value: string; label: string }[],
	clear: () => void,
): ActiveFilter[] {
	const chosen = options.find((option) => option.value === value);
	return value && chosen ? [{ name, value: chosen.label, clear }] : [];
}
