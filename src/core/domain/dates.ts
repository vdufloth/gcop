/** Calendar date without time zone: "YYYY-MM-DD". */
export type IsoDate = string;
/** Calendar month: "YYYY-MM". */
export type YearMonth = string;

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isIsoDate(value: string): value is IsoDate {
	if (!ISO_DATE.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return date.toISOString().slice(0, 10) === value;
}

export function isYearMonth(value: string): value is YearMonth {
	return YEAR_MONTH.test(value);
}

export function monthOf(date: IsoDate): YearMonth {
	return date.slice(0, 7);
}

export function isInMonth(date: IsoDate, month: YearMonth): boolean {
	return monthOf(date) === month;
}

export function monthsOfYear(year: number): YearMonth[] {
	return Array.from(
		{ length: 12 },
		(_, index) => `${year}-${String(index + 1).padStart(2, "0")}`,
	);
}

export function firstDayOf(month: YearMonth): IsoDate {
	return `${month}-01`;
}

export function lastDayOf(month: YearMonth): IsoDate {
	const [year, monthNumber] = month.split("-").map(Number) as [number, number];
	const day = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
	return `${month}-${String(day).padStart(2, "0")}`;
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
	const start = Date.parse(`${from}T00:00:00Z`);
	const end = Date.parse(`${to}T00:00:00Z`);
	return Math.round((end - start) / 86_400_000);
}

/** Today's date in the clinic's time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now);
}

/** "2027-03-10" → "10/03/2027", for display. */
export function formatDate(date: IsoDate): string {
	const [year, month, day] = date.split("-");
	return `${day}/${month}/${year}`;
}
