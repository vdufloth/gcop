import { z } from "zod";
import {
	firstDayOf,
	lastDayOf,
	monthsOfYear,
	type YearMonth,
} from "../domain/dates.ts";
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
	type MonthlySummary,
	monthlySummaries,
	monthlySummary,
	type PartnerTransfer,
	type SummaryTotals,
	sumSummaries,
} from "../domain/summary.ts";
import { type MethodTotal, totalsByMethod } from "../domain/totals.ts";
import type { FixedCostRecord, Partner, Repositories } from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { currentMonth, optionalMonth } from "./shared.ts";
import { currentYear, optionalYear } from "./year.ts";

type Repos = Pick<Repositories, "entries" | "receipts" | "fixedCosts">;
type StatementRepos = Repos & Pick<Repositories, "partners">;

export const getMonthlySummaryInput = z.object({ month: optionalMonth }).default({});
export const getYearlySummaryInput = z.object({
	year: z
		.number({ error: "Ano inválido." })
		.int("Ano inválido.")
		.min(2000, "Ano inválido.")
		.max(2200, "Ano inválido."),
});
export const getYearlyStatementInput = z.object({ year: optionalYear }).default({});

export type GetMonthlySummaryInput = z.input<typeof getMonthlySummaryInput>;
export type GetYearlySummaryInput = z.input<typeof getYearlySummaryInput>;
export type GetYearlyStatementInput = z.input<typeof getYearlyStatementInput>;

/** Everything a statement of the period [from, to] is computed from. */
async function readPeriod(repos: Repos, clinicId: string, months: YearMonth[]) {
	const from = firstDayOf(months[0] as YearMonth);
	const to = lastDayOf(months[months.length - 1] as YearMonth);
	const [entries, receipts, fixedCosts] = await Promise.all([
		repos.entries.list(clinicId, { from, to, order: "oldest" }),
		repos.receipts.list(clinicId, { from, to }),
		repos.fixedCosts.list(clinicId),
	]);
	return { entries, receipts, fixedCosts };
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
	const months = monthsOfYear(year);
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

export interface StatementPartner {
	partnerId: string;
	name: string;
}

export interface YearlyStatement {
	year: number;
	currentMonth: YearMonth;
	/** January first. */
	months: MonthlySummary[];
	/** Column by column, the sum of `months`. */
	totals: SummaryTotals;
	/** Partners with any transfer in the year, by name: one column each. */
	partners: StatementPartner[];
}

/** The partners among `transfers` that are owed something, in the order of `partners`. */
function partnersOwed(
	partners: Partner[],
	transfers: PartnerTransfer[],
): StatementPartner[] {
	const owed = new Set(
		transfers.filter((row) => row.transferCents !== 0).map((row) => row.partnerId),
	);
	return partners
		.filter((partner) => owed.has(partner.id))
		.map((partner) => ({ partnerId: partner.id, name: partner.name }));
}

/**
 * The yearly statement (default: the clinic's current year): the twelve
 * months, the year's totals and the partners that get a transfer column. A
 * year is read in a fixed number of queries, whatever it holds.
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
	const [months, partners] = await Promise.all([
		summariesOfYear(repos, clinicId, year),
		repos.partners.list(clinicId),
	]);
	const totals = sumSummaries(months);
	return {
		year,
		currentMonth: currentMonth(context),
		months,
		totals,
		partners: partnersOwed(partners, totals.partners),
	};
}

export interface NamedTransfer extends PartnerTransfer {
	name: string;
}

export interface MonthFixedCost {
	id: string;
	description: string;
	category: string | null;
	amountCents: Cents;
	/** "override": typed for this month; "default": the item's standard amount. */
	source: Exclude<FixedCostSource, "none">;
}

/** The month's statement with what each figure is made of. */
export interface MonthStatement {
	month: YearMonth;
	summary: MonthlySummary;
	/** Partners owed something in the month, by name. */
	transfers: NamedTransfer[];
	/** Appointments and contracts, billed and received. */
	byKind: KindRevenue[];
	/** Billed per procedure, largest first. */
	byProcedure: ProcedureRevenue[];
	/** Received per payment method, largest first. */
	byMethod: MethodTotal[];
	/** The items that make up `summary.fixedCostsCents`, largest first. */
	fixedCosts: MonthFixedCost[];
}

function namedTransfers(
	partners: Partner[],
	transfers: PartnerTransfer[],
): NamedTransfer[] {
	return partnersOwed(partners, transfers).map(({ partnerId, name }) => {
		const row = transfers.find((each) => each.partnerId === partnerId);
		return { ...(row as PartnerTransfer), name };
	});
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
	repos: StatementRepos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<MonthStatement> {
	const month = getMonthlySummaryInput.parse(rawInput).month ?? currentMonth(context);
	const clinicId = context.clinic.id;
	const [{ entries, receipts, fixedCosts }, partners] = await Promise.all([
		readPeriod(repos, clinicId, [month]),
		repos.partners.list(clinicId),
	]);
	const summary = monthlySummary({
		month,
		entries,
		receipts,
		fixedCostsCents: totalFixedCosts(fixedCosts, month),
	});
	return {
		month,
		summary,
		transfers: namedTransfers(partners, summary.partners),
		byKind: revenueByKind(entries, receipts),
		byProcedure: revenueByProcedure(entries),
		byMethod: totalsByMethod(receipts),
		fixedCosts: fixedCostsOfMonth(fixedCosts, month),
	};
}
