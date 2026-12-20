import { z } from "zod";
import { monthsOfYear, type YearMonth } from "../domain/dates.ts";
import {
	type FixedCost,
	type FixedCostSource,
	fixedCostCell,
	totalFixedCosts,
} from "../domain/fixed-cost.ts";
import type { Cents } from "../domain/money.ts";
import {
	type KindRevenue,
	type ProcedureRevenue,
	revenueByKind,
	revenueByProcedure,
} from "../domain/statement.ts";
import {
	isForecastMonth,
	type MonthlySummary,
	monthlySummaries,
	monthlySummary,
	realizedTotals,
	type SummaryTotals,
} from "../domain/summary.ts";
import { type MethodTotal, totalsByMethod } from "../domain/totals.ts";
import { sumTransfers, type TransferRow, transferRows } from "../domain/transfers.ts";
import type { FixedCostRecord, NamedItem, Repositories } from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { type PeriodRecords, readPeriodRecords } from "./period-records.ts";
import { currentMonth, optionalMonth } from "./shared.ts";
import { currentYear, knownYear, optionalYear } from "./year.ts";

type Repos = Pick<Repositories, "entries" | "receipts" | "fixedCosts">;
type StatementRepos = Repos & Pick<Repositories, "partners">;
type MonthRepos = StatementRepos & Pick<Repositories, "procedures" | "paymentMethods">;

export const getMonthlySummaryInput = z.object({ month: optionalMonth }).default({});
export const getYearlySummaryInput = z.object({ year: knownYear });
export const getYearlyStatementInput = z.object({ year: optionalYear }).default({});

export type GetMonthlySummaryInput = z.input<typeof getMonthlySummaryInput>;
export type GetYearlySummaryInput = z.input<typeof getYearlySummaryInput>;
export type GetYearlyStatementInput = z.input<typeof getYearlyStatementInput>;

/** Everything a statement of `months` is computed from. */
async function readPeriod(
	repos: Repos,
	clinicId: string,
	months: readonly [YearMonth, ...YearMonth[]],
): Promise<PeriodRecords & { fixedCosts: FixedCostRecord[] }> {
	const [records, fixedCosts] = await Promise.all([
		readPeriodRecords(repos, clinicId, months),
		repos.fixedCosts.list(clinicId),
	]);
	return { ...records, fixedCosts };
}

/**
 * The statement of one month (default: the clinic's current month), reading
 * only that month's entries and receipts. Realized figures come from the terms
 * frozen on each receipt, so editing an entry never changes a past month.
 * Net profit already has the month's fixed costs taken out.
 *
 * Example: `getMonthlySummary(repos, context, { month: "2027-03" })`.
 */
export async function getMonthlySummary(
	repos: Repos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<MonthlySummary> {
	const month = getMonthlySummaryInput.parse(rawInput).month ?? currentMonth(context);
	const { entries, receipts, fixedCosts } = await readPeriod(repos, context.clinic.id, [
		month,
	]);
	return monthlySummary({
		month,
		entries,
		receipts,
		fixedCostsCents: totalFixedCosts(fixedCosts, month),
	});
}

async function summariesOfYear(
	repos: Repos,
	clinicId: string,
	year: number,
): Promise<MonthlySummary[]> {
	const months = monthsOfYear(year) as [YearMonth, ...YearMonth[]];
	const { entries, receipts, fixedCosts } = await readPeriod(repos, clinicId, months);
	return monthlySummaries({
		months,
		entries,
		receipts,
		fixedCostsOf: (month) => totalFixedCosts(fixedCosts, month),
	});
}

/** The twelve monthly statements of a year. */
export async function getYearlySummary(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<MonthlySummary[]> {
	const { year } = getYearlySummaryInput.parse(rawInput);
	return summariesOfYear(repos, context.clinic.id, year);
}

/** A transfer column of the yearly table; `partnerId: null` is "sem parceiro". */
export interface StatementPartner {
	partnerId: string | null;
	name: string | null;
}

/** A month of the yearly table. */
export interface StatementMonth extends MonthlySummary {
	/** Still ahead of the clinic's current month: a forecast, left out of `totals`. */
	forecast: boolean;
}

export interface YearlyStatement {
	year: number;
	currentMonth: YearMonth;
	/** January first. */
	months: StatementMonth[];
	/**
	 * Column by column, the sum of the months up to the clinic's current one
	 * (`realizedTotals`): all twelve for a past year, none (`null`) for a year
	 * that has not started.
	 */
	totals: SummaryTotals | null;
	/** The last month added into `totals`; null when there is none. */
	totalsThrough: YearMonth | null;
	/** Who gets a transfer column (`transferRows` over the whole year), by name. */
	partners: StatementPartner[];
}

function lastRealized(months: StatementMonth[]): YearMonth | null {
	const realized = months.filter((month) => !month.forecast);
	return realized[realized.length - 1]?.month ?? null;
}

/**
 * The yearly statement (default: the clinic's current year): the twelve
 * months, the totals of what has already happened and who gets a transfer
 * column. Months after the clinic's current one are forecasts (their fixed
 * costs already count) and stay out of the totals. A year is read in a fixed
 * number of queries, whatever it holds.
 *
 * Example: `getYearlyStatement(repos, context, { year: 2027 })`.
 */
export async function getYearlyStatement(
	repos: StatementRepos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<YearlyStatement> {
	const year = getYearlyStatementInput.parse(rawInput).year ?? currentYear(context);
	const clinicId = context.clinic.id;
	const today = currentMonth(context);
	const [summaries, partners] = await Promise.all([
		summariesOfYear(repos, clinicId, year),
		repos.partners.list(clinicId),
	]);
	const months = summaries.map(
		(month): StatementMonth => ({
			...month,
			forecast: isForecastMonth(month.month, today),
		}),
	);
	const moved = sumTransfers(summaries.map((month) => month.partners));
	return {
		year,
		currentMonth: today,
		months,
		totals: realizedTotals(summaries, today),
		totalsThrough: lastRealized(months),
		partners: transferRows(partners, moved).map((row) => ({
			partnerId: row.partnerId,
			name: row.partner?.name ?? null,
		})),
	};
}

export interface MonthFixedCost {
	id: string;
	description: string;
	category: string | null;
	amountCents: Cents;
	/** "override": typed for this month; "default": the item's standard amount. */
	source: Exclude<FixedCostSource, "none">;
}

/** A procedure's billed total, with its name. */
export interface NamedProcedureRevenue extends ProcedureRevenue {
	procedureName: string | null;
}

/** The month's statement with what each figure is made of. */
export interface MonthStatement {
	month: YearMonth;
	/** After the clinic's current month: the figures are a forecast. */
	forecast: boolean;
	summary: MonthlySummary;
	/**
	 * Who is owed what, by name (`transferRows`): partners with movement or
	 * active, then the line without partner. Adds up to `summary.transferTotalCents`.
	 */
	transfers: TransferRow[];
	/** Appointments and contracts, billed and received. */
	byKind: KindRevenue[];
	/** Billed per kind and procedure, largest first. */
	byProcedure: NamedProcedureRevenue[];
	/** Received per payment method, largest first. */
	byMethod: MethodTotal[];
	/** The items that make up `summary.fixedCostsCents`, largest first. */
	fixedCosts: MonthFixedCost[];
}

function nameById(items: NamedItem[]): (id: string | null) => string | null {
	const names = new Map(items.map((item) => [item.id, item.name]));
	return (id) => (id === null ? null : (names.get(id) ?? null));
}

function fixedCostsOfMonth(
	costs: (FixedCost & Pick<FixedCostRecord, "description" | "category">)[],
	month: YearMonth,
): MonthFixedCost[] {
	const rows: MonthFixedCost[] = [];
	for (const cost of costs) {
		const { amountCents, source } = fixedCostCell(cost, month);
		if (source === "none") continue;
		const { id, description, category } = cost;
		rows.push({ id, description, category, amountCents, source });
	}
	return rows.sort((a, b) => b.amountCents - a.amountCents);
}

/**
 * One month in detail (default: the clinic's current month): the same figures
 * as the yearly table plus revenue by kind and procedure, receipts by payment
 * method, transfers by partner and the fixed-cost items.
 *
 * Example: `getMonthStatement(repos, context, { month: "2027-03" })`.
 */
export async function getMonthStatement(
	repos: MonthRepos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<MonthStatement> {
	const today = currentMonth(context);
	const month = getMonthlySummaryInput.parse(rawInput).month ?? today;
	const clinicId = context.clinic.id;
	const [{ entries, receipts, fixedCosts }, partners, procedures, methods] =
		await Promise.all([
			readPeriod(repos, clinicId, [month]),
			repos.partners.list(clinicId),
			repos.procedures.list(clinicId),
			repos.paymentMethods.list(clinicId),
		]);
	const summary = monthlySummary({
		month,
		entries,
		receipts,
		fixedCostsCents: totalFixedCosts(fixedCosts, month),
	});
	const procedureName = nameById(procedures);
	const methodName = nameById(methods);
	return {
		month,
		forecast: isForecastMonth(month, today),
		summary,
		transfers: transferRows(partners, summary.partners),
		byKind: revenueByKind(entries, receipts),
		byProcedure: revenueByProcedure(entries).map((row) => ({
			...row,
			procedureName: procedureName(row.procedureId),
		})),
		byMethod: totalsByMethod(
			receipts.map((receipt) => ({
				...receipt,
				paymentMethodName: methodName(receipt.paymentMethodId),
			})),
		),
		fixedCosts: fixedCostsOfMonth(fixedCosts, month),
	};
}
