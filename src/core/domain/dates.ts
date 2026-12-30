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

/**
 * The year of a month or of a date, as a number.
 *
 * Example: `yearOf("2027-03")` → `2027`; `yearOf("2027-03-15")` → `2027`.
 */
export function yearOf(monthOrDate: YearMonth | IsoDate): number {
	return Number(monthOrDate.slice(0, 4));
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

/**
 * The date `count` days later (or earlier, with a negative `count`).
 *
 * Example: `addDays("2027-02-27", 3)` → `"2027-03-02"`.
 */
export function addDays(date: IsoDate, count: number): IsoDate {
	const moved = new Date(Date.parse(`${date}T00:00:00Z`) + count * 86_400_000);
	return moved.toISOString().slice(0, 10);
}

/**
 * Today's date in the clinic's time zone. Built from the parts of the date, so
 * it does not depend on how any locale happens to write dates.
 *
 * Example: `todayIn("America/Sao_Paulo", new Date("2027-03-16T01:00:00Z"))` → `"2027-03-15"`.
 */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone,
		calendar: "gregory",
		numberingSystem: "latn",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(now);
	const part = (type: "year" | "month" | "day"): string => {
		const found = parts.find((item) => item.type === type);
		if (!found) throw new Error(`No ${type} in the date parts of ${now.toISOString()}`);
		return found.value;
	};
	return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
}

/**
 * The time of the day of an instant in the clinic's time zone, for display.
 *
 * Example: `clockIn("America/Sao_Paulo", new Date("2027-03-15T17:05:00Z"))` → `"14:05"`.
 */
export function clockIn(timeZone: string, instant: Date): string {
	return new Intl.DateTimeFormat("pt-BR", {
		timeZone,
		numberingSystem: "latn",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).format(instant);
}

/** "2027-03-10" → "10/03/2027", for display. */
export function formatDate(date: IsoDate): string {
	const [year, month, day] = date.split("-");
	return `${day}/${month}/${year}`;
}

/** Moves a month forward (or back, with a negative `count`): ("2027-01", -1) → "2026-12". */
export function addMonths(month: YearMonth, count: number): YearMonth {
	const [year, monthNumber] = month.split("-").map(Number) as [number, number];
	const index = year * 12 + (monthNumber - 1) + count;
	const newYear = Math.floor(index / 12);
	return `${newYear}-${String(index - newYear * 12 + 1).padStart(2, "0")}`;
}

/**
 * How many months from `from` to `to` (positive when `to` is later).
 *
 * Example: `monthsBetween("2026-12", "2027-03")` → `3`.
 */
export function monthsBetween(from: YearMonth, to: YearMonth): number {
	const years = yearOf(to) - yearOf(from);
	return years * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
}

const MONTH_NAMES = [
	"janeiro",
	"fevereiro",
	"março",
	"abril",
	"maio",
	"junho",
	"julho",
	"agosto",
	"setembro",
	"outubro",
	"novembro",
	"dezembro",
];

/** "2027-03" → "março de 2027", for display. */
export function formatMonth(month: YearMonth): string {
	const [year, monthNumber] = month.split("-");
	return `${MONTH_NAMES[Number(monthNumber) - 1]} de ${year}`;
}

const WEEKDAY_NAMES = [
	"domingo",
	"segunda-feira",
	"terça-feira",
	"quarta-feira",
	"quinta-feira",
	"sexta-feira",
	"sábado",
];

/** The day of the week, for display: `weekdayOf("2027-03-15")` → `"segunda-feira"`. */
export function weekdayOf(date: IsoDate): string {
	return WEEKDAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? "";
}

/**
 * A date written out, without the year: the heading of the home.
 *
 * Example: `formatLongDate("2027-03-15")` → `"Segunda-feira, 15 de março"`.
 */
export function formatLongDate(date: IsoDate): string {
	const weekday = weekdayOf(date);
	const month = MONTH_NAMES[Number(date.slice(5, 7)) - 1];
	return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${Number(date.slice(8))} de ${month}`;
}

/**
 * The same day `count` years later (or earlier); 29/02 lands on 28/02 when the
 * target year is not a leap year.
 *
 * Example: `addYears("2027-03-15", 5)` → `"2032-03-15"`.
 */
export function addYears(date: IsoDate, count: number): IsoDate {
	const [year, month, day] = date.split("-") as [string, string, string];
	const moved = `${String(Number(year) + count).padStart(4, "0")}-${month}-${day}`;
	const exists: boolean = isIsoDate(moved);
	return exists ? moved : `${moved.slice(0, 8)}28`;
}

/**
 * The years the app works with. Every bound is derived from these two: the
 * month and year pickers, the yearly screens and the recurring expenses.
 */
export const FIRST_YEAR = 2000;
export const LAST_YEAR = 2099;
export const FIRST_MONTH: YearMonth = `${FIRST_YEAR}-01`;
export const LAST_MONTH: YearMonth = `${LAST_YEAR}-12`;

/**
 * Whether a year is one the app works with.
 *
 * Example: `isKnownYear(2027)` → `true`; `isKnownYear(2100)` → `false`.
 */
export function isKnownYear(year: number): boolean {
	return Number.isInteger(year) && year >= FIRST_YEAR && year <= LAST_YEAR;
}

/**
 * Whether a text is a month the app works with (`FIRST_MONTH`..`LAST_MONTH`).
 *
 * Example: `isKnownMonth("2027-03")` → `true`; `isKnownMonth("0001-01")` → `false`.
 */
export function isKnownMonth(value: string): value is YearMonth {
	return isYearMonth(value) && value >= FIRST_MONTH && value <= LAST_MONTH;
}

/** The oldest date an appointment or a receipt may carry. */
export const EARLIEST_RECORD_DATE: IsoDate = `${FIRST_YEAR}-01-01`;
/** How many years ahead of today an appointment or a receipt may be dated. */
export const RECORD_DATE_YEARS_AHEAD = 5;
/** The oldest birth date a patient may have. */
export const EARLIEST_BIRTH_DATE: IsoDate = "1900-01-01";

/** The last date an appointment or a receipt may carry, seen from `today`. */
export function latestRecordDate(today: IsoDate): IsoDate {
	return addYears(today, RECORD_DATE_YEARS_AHEAD);
}

/**
 * Whether a date is within what an appointment or a receipt accepts: from 2000 to
 * five years after today.
 *
 * Example: `isRecordDate("1999-12-31", "2027-03-15")` → `false`.
 */
export function isRecordDate(date: IsoDate, today: IsoDate): boolean {
	return date >= EARLIEST_RECORD_DATE && date <= latestRecordDate(today);
}

/**
 * Whether a date is more than a year away from today, either way: probably a
 * typo in the year, so the screens ask before saving.
 *
 * Example: `isFarFromToday("2025-03-14", "2027-03-15")` → `true`.
 */
export function isFarFromToday(date: IsoDate, today: IsoDate): boolean {
	return date < addYears(today, -1) || date > addYears(today, 1);
}
