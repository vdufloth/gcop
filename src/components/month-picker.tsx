import { ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, formatMonth, type YearMonth } from "../core/domain/dates.ts";
import { Button } from "./ui/button.tsx";

/**
 * Month switcher of the monthly lists: previous, next and back to the current
 * month. The month lives in the URL; `onChange` is where the screen navigates.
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
		<div className="flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="icon"
				aria-label="Mês anterior"
				onClick={() => onChange(addMonths(month, -1))}
			>
				<ChevronLeft aria-hidden="true" />
			</Button>
			<span
				aria-live="polite"
				className="min-w-36 text-center font-medium first-letter:uppercase"
			>
				{formatMonth(month)}
			</span>
			<Button
				variant="outline"
				size="icon"
				aria-label="Próximo mês"
				onClick={() => onChange(addMonths(month, 1))}
			>
				<ChevronRight aria-hidden="true" />
			</Button>
			{month === currentMonth ? null : (
				<Button variant="ghost" size="sm" onClick={() => onChange(currentMonth)}>
					Mês atual
				</Button>
			)}
		</div>
	);
}
