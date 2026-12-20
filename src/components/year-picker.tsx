import { ChevronLeft, ChevronRight } from "lucide-react";
import { YEAR_RANGE } from "./month-labels.ts";
import { Button } from "./ui/button.tsx";

/**
 * Year switcher of the yearly screens: previous, next and back to the current
 * one. `year` must be the year being shown right away (see `useSearchFilters`),
 * so quick clicks add up; `onChange` is where the screen navigates.
 *
 * Example: `<YearPicker year={2027} currentYear={2028} onChange={go} />`.
 */
export function YearPicker({
	year,
	currentYear,
	onChange,
}: {
	year: number;
	/** The clinic's current year, for the "Ano atual" shortcut. */
	currentYear: number;
	onChange: (year: number) => void;
}) {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="icon"
				aria-label="Ano anterior"
				disabled={year <= YEAR_RANGE.first}
				onClick={() => onChange(year - 1)}
			>
				<ChevronLeft aria-hidden="true" />
			</Button>
			<span
				aria-live="polite"
				className="min-w-16 text-center font-medium tabular-nums"
			>
				{year}
			</span>
			<Button
				variant="outline"
				size="icon"
				aria-label="Próximo ano"
				disabled={year >= YEAR_RANGE.last}
				onClick={() => onChange(year + 1)}
			>
				<ChevronRight aria-hidden="true" />
			</Button>
			{year === currentYear ? null : (
				<Button variant="ghost" size="sm" onClick={() => onChange(currentYear)}>
					Ano atual
				</Button>
			)}
		</div>
	);
}
