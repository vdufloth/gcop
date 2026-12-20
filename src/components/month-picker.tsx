import { formatMonth, type YearMonth } from "../core/domain/dates.ts";
import { MONTH_RANGE, stepMonth } from "./month-search.ts";
import { MonthSelect } from "./month-select.tsx";
import { StepSwitcher } from "./step-switcher.tsx";
import { Button } from "./ui/button.tsx";

/**
 * Month switcher of the monthly lists: previous, the month and the year as
 * lists (`MonthSelect`), next, and back to the current month. `month` must be
 * the month being shown right away (see `useSearchFilters`), so quick clicks
 * add up; `onChange` is where the screen navigates.
 *
 * Example: `<MonthPicker month="2027-03" currentMonth="2027-05" onChange={go} />`.
 */
export function MonthPicker({
	month,
	currentMonth,
	onChange,
}: {
	month: YearMonth;
	/** The clinic's current month, for the "Mês atual" shortcut. */
	currentMonth: YearMonth;
	onChange: (month: YearMonth) => void;
}) {
	return (
		<StepSwitcher
			unit="Mês"
			label={
				<MonthSelect
					label="Ir para o mês"
					value={month}
					onChange={(picked) => {
						if (picked !== "") onChange(picked);
					}}
				/>
			}
			announce={formatMonth(month)}
			labelClassName=""
			canStepBack={month > MONTH_RANGE.first}
			canStepForward={month < MONTH_RANGE.last}
			onStep={(count) => onChange(stepMonth(month, count))}
		>
			{month === currentMonth ? null : (
				<Button variant="ghost" size="sm" onClick={() => onChange(currentMonth)}>
					Mês atual
				</Button>
			)}
		</StepSwitcher>
	);
}
