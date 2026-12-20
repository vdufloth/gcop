import { YEAR_RANGE } from "./month-labels.ts";
import { StepSwitcher } from "./step-switcher.tsx";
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
		<StepSwitcher
			unit="Ano"
			label={year}
			labelClassName="min-w-16 tabular-nums"
			canStepBack={year > YEAR_RANGE.first}
			canStepForward={year < YEAR_RANGE.last}
			onStep={(count) => onChange(year + count)}
		>
			{year === currentYear ? null : (
				<Button variant="ghost" size="sm" onClick={() => onChange(currentYear)}>
					Ano atual
				</Button>
			)}
		</StepSwitcher>
	);
}
