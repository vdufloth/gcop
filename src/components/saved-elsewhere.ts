import { formatMonth, monthOf, type YearMonth } from "../core/domain/dates.ts";

/** Where a record just saved is, when the month on the screen is another one. */
export interface Elsewhere {
	month: YearMonth;
	/** Opens the list on that month ("Ver o mês"). */
	open: () => void;
	/** Between what was done and the month; " em" by default. */
	joint?: string;
}

/** The month a list shows, and how to open it on another one. */
export interface ListedMonth {
	month: YearMonth;
	open: (month: YearMonth) => void;
}

/**
 * Where a record dated `date` went, or undefined when the screen shows it: in
 * its month, or whatever the month is (no `listed`).
 *
 * Example: `elsewhere("2027-02-10", { month: "2027-03", open })` →
 * `{ month: "2027-02", open }`.
 */
export function elsewhere(
	date: string,
	listed: ListedMonth | undefined,
): Elsewhere | undefined {
	const month = monthOf(date);
	if (listed === undefined || month === listed.month) return undefined;
	return { month, open: () => listed.open(month) };
}

/**
 * What the notice says of a record saved in a month that is not on the screen.
 *
 * Example: `messageElsewhere("Recebimento registrado.", { month: "2027-02", open })` →
 * "Recebimento registrado em fevereiro de 2027."
 */
export function messageElsewhere(
	message: string,
	{ month, joint = " em" }: Pick<Elsewhere, "month" | "joint">,
): string {
	return `${message.replace(/\.$/, "")}${joint} ${formatMonth(month)}.`;
}
