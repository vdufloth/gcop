import { formatMonth, type YearMonth } from "../core/domain/dates.ts";
import { MONTH_RANGE, pickedMonth, stepMonth } from "./month-search.ts";
import { StepSwitcher } from "./step-switcher.tsx";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";

/**
 * Month switcher of the monthly lists: previous, next, a field to jump to any
 * month and back to the current one. `month` must be the month being shown
 * right away (see `useSearchFilters`), so quick clicks add up; `onChange` is
 * where the screen navigates.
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
			label={formatMonth(month)}
			labelClassName="min-w-36 first-letter:uppercase"
			canStepBack={month > MONTH_RANGE.first}
			canStepForward={month < MONTH_RANGE.last}
			onStep={(count) => onChange(stepMonth(month, count))}
		>
			<Input
				type="month"
				aria-label="Ir para o mês"
				className="w-auto"
				value={month}
				min={MONTH_RANGE.first}
				max={MONTH_RANGE.last}
				onChange={(event) => {
					// Empty or half-typed while the user edits the field: wait.
					const picked = pickedMonth(event.currentTarget.value);
					if (picked) onChange(picked);
				}}
			/>
			{month === currentMonth ? null : (
				<Button variant="ghost" size="sm" onClick={() => onChange(currentMonth)}>
					Mês atual
				</Button>
			)}
		</StepSwitcher>
	);
}
