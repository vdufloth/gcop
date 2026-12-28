import { useState } from "react";
import { type YearMonth, yearOf } from "../core/domain/dates.ts";
import { useFieldAria } from "./form-field.tsx";
import {
	clampMonth,
	MONTH_RANGE,
	type MonthRange,
	monthChoices,
	withMonthNumber,
	withYear,
	yearChoices,
} from "./month-search.ts";
import { NativeSelect, NativeSelectOption } from "./ui/native-select.tsx";

/**
 * Narrower padding than the generated select, and its arrow closer to the edge
 * on a phone: two of them and two buttons fit 320 px with the text whole.
 */
const SELECT = "pr-8 pl-2.5 max-sm:pr-6 max-sm:pl-2";
const PAIR =
	"flex min-w-0 gap-1.5 max-sm:gap-1 max-sm:[&_[data-slot=native-select-icon]]:right-1.5";

/** What an optional field holds when no month was chosen. */
const NO_MONTH = "";

interface MonthSelectProps {
	/** Names the pair ("Conta a partir de"); the two lists are "Mês" and "Ano". */
	label: string;
	/** On the month list, for a `<label htmlFor>` around it. */
	id?: string;
	/** Sends the month ("2027-03", or "" when optional and empty) with the form. */
	name?: string;
	/** The months offered; the app's range (2000 to 2099) by default. */
	range?: MonthRange;
	/** Adds an empty choice ("—") to both lists. */
	optional?: boolean;
	/** The year taken when an empty optional field gets only its month. */
	fallbackYear?: number;
	className?: string;
	/** Controlled: the month shown. Uncontrolled: give `defaultValue`. */
	value?: YearMonth | typeof NO_MONTH;
	defaultValue?: YearMonth | typeof NO_MONTH;
	onChange?: (month: YearMonth | typeof NO_MONTH) => void;
}

/**
 * A month as two native lists, month in Portuguese and year, instead of
 * `<input type="month">`, which shows its label in the browser's language and
 * is a plain text box in Firefox and in Safari on the computer. On a phone each
 * list opens the system's wheel. Choosing a year keeps the month and the other
 * way round; a choice outside `range` moves to its nearest end, and months
 * outside it are disabled. No `Date`: months are compared as text.
 *
 * Example: `<MonthSelect label="Conta a partir de" name="activeFrom"
 * defaultValue="2027-03" />`.
 */
export function MonthSelect({
	label,
	id,
	name,
	range = MONTH_RANGE,
	optional = false,
	fallbackYear,
	className = "",
	value,
	defaultValue = NO_MONTH,
	onChange,
}: MonthSelectProps) {
	const [own, setOwn] = useState(defaultValue);
	const month = value ?? own;
	const shownYear =
		month === NO_MONTH ? (fallbackYear ?? yearOf(range.first)) : yearOf(month);

	function change(next: YearMonth | typeof NO_MONTH) {
		if (value === undefined) setOwn(next);
		onChange?.(next);
	}

	function pickMonth(number: string) {
		if (number === NO_MONTH) return change(NO_MONTH);
		const base = month === NO_MONTH ? `${shownYear}-01` : month;
		change(withMonthNumber(base, number, range));
	}

	function pickYear(year: string) {
		if (year === NO_MONTH) return change(NO_MONTH);
		const base = month === NO_MONTH ? clampMonth(`${year}-01`, range) : month;
		change(withYear(base, Number(year), range));
	}

	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border and legend
		<div role="group" aria-label={label} className={`${PAIR} ${className}`}>
			<NativeSelect
				id={id}
				{...useFieldAria({ id })}
				aria-label="Mês"
				className={SELECT}
				value={month === NO_MONTH ? NO_MONTH : month.slice(5, 7)}
				onChange={(event) => pickMonth(event.currentTarget.value)}
			>
				{optional ? <NativeSelectOption value={NO_MONTH}>—</NativeSelectOption> : null}
				{monthChoices(shownYear, range).map((choice) => (
					<NativeSelectOption
						key={choice.value}
						value={choice.value}
						disabled={choice.disabled}
					>
						{choice.label}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<NativeSelect
				aria-label="Ano"
				className={SELECT}
				value={month === NO_MONTH ? NO_MONTH : month.slice(0, 4)}
				onChange={(event) => pickYear(event.currentTarget.value)}
			>
				{optional ? <NativeSelectOption value={NO_MONTH}>—</NativeSelectOption> : null}
				{yearChoices(range, month === NO_MONTH ? undefined : month).map((year) => (
					<NativeSelectOption key={year} value={String(year)}>
						{year}
					</NativeSelectOption>
				))}
			</NativeSelect>
			{name ? <input type="hidden" name={name} value={month} /> : null}
		</div>
	);
}
