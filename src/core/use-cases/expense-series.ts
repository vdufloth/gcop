import { z } from "zod";
import {
	addMonths,
	formatMonth,
	type IsoDate,
	LAST_MONTH,
	latestRecordDate,
	monthOf,
	type YearMonth,
	yearOf,
} from "../domain/dates.ts";
import {
	dueDateIn,
	type EndingCounts,
	MAX_DUE_DAY,
	MIN_DUE_DAY,
	type OpenSeriesExpense,
	openExpensesOf,
	seriesEnding,
	seriesHorizon,
	seriesMonthsBetween,
} from "../domain/expense-series.ts";
import { newId } from "../domain/id.ts";
import type { Cents } from "../domain/money.ts";
import type { ExpenseSeries, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertCategory,
	assertPaidDate,
	expenseAmount,
	expenseCategoryId,
	expenseDescription,
	newExpenseAmount,
} from "./expenses.ts";
import {
	assertSameVersion,
	assertSaved,
	clientId,
	currentMonth,
	isoDate,
	knownMonth,
	notesText,
	recordId,
	recordVersion,
} from "./shared.ts";

type WriteRepos = Pick<Repositories, "transaction">;
type Tx = Pick<Repositories, "expenses" | "expenseSeries" | "chartOfAccounts">;

const NOT_FOUND = "Despesa recorrente não encontrada.";

/**
 * The last month "gerar até" may reach: the month before the one of the
 * latest date a record accepts (five years from today), so every due date it
 * generates can still be edited.
 *
 * Example: `latestExtendMonth("2027-03-15")` → `"2032-02"`.
 */
export function latestExtendMonth(today: IsoDate): YearMonth {
	return lastOf(addMonths(monthOf(latestRecordDate(today)), -1), LAST_MONTH);
}

const dueDay = z
	.number({ error: "Informe o dia do vencimento." })
	.int("Dia do vencimento inválido.")
	.min(MIN_DUE_DAY, "O dia do vencimento deve ficar entre 1 e 31.")
	.max(MAX_DUE_DAY, "O dia do vencimento deve ficar entre 1 e 31.");

/** "" and null: no end. */
const openMonth = z
	.union([knownMonth, z.literal("")])
	.nullish()
	.transform((value) => value || null);

const seriesFields = z.object({
	description: expenseDescription,
	categoryId: expenseCategoryId,
	amountCents: expenseAmount,
	dueDay,
	notes: notesText,
});

export const createExpenseSeriesInput = seriesFields.extend({
	id: clientId,
	amountCents: newExpenseAmount,
	startMonth: knownMonth,
	endMonth: openMonth,
	/** The first month's expense was already paid on this day. */
	firstPaidDate: z
		.union([isoDate, z.literal("")])
		.nullish()
		.transform((value) => value || null),
});
export const updateExpenseSeriesInput = seriesFields.extend({
	id: recordId,
	version: recordVersion,
	/** "Este e os seguintes": the first month the change applies to. */
	fromMonth: knownMonth,
});
const countSeen = z.int().nonnegative();
export const endExpenseSeriesInput = z.object({
	id: recordId,
	version: recordVersion,
	/** The first month without the expense. */
	fromMonth: knownMonth,
	/**
	 * What the caller was told would be deleted (`seriesEnding`). When it is no
	 * longer that, nothing is deleted.
	 */
	seen: z
		.object({ count: countSeen, overdue: countSeen, different: countSeen })
		.optional(),
});
export const seriesIdInput = z.object({ id: recordId });
export const extendExpenseSeriesInput = z.object({ until: knownMonth });

export type CreateExpenseSeriesInput = z.input<typeof createExpenseSeriesInput>;
export type UpdateExpenseSeriesInput = z.input<typeof updateExpenseSeriesInput>;
export type EndExpenseSeriesInput = z.input<typeof endExpenseSeriesInput>;
export type SeriesIdInput = z.input<typeof seriesIdInput>;
export type ExtendExpenseSeriesInput = z.input<typeof extendExpenseSeriesInput>;

async function findSeries(
	tx: Tx,
	clinicId: string,
	id: string,
): Promise<ExpenseSeries> {
	const series = await tx.expenseSeries.findById(clinicId, id);
	if (!series) throw new DomainError("not_found", NOT_FOUND);
	return series;
}

/**
 * Writes the expenses of `series` for its months after `after` up to `until`
 * that do not exist yet (a month deleted by hand is not one of them: it is
 * before `generatedUntil`). Answers how many were written.
 */
async function generate(
	tx: Tx,
	clinicId: string,
	series: Omit<ExpenseSeries, "version">,
	after: YearMonth | null,
	until: YearMonth,
	firstPaidDate: IsoDate | null = null,
): Promise<number> {
	const months = seriesMonthsBetween(series, after, until);
	if (months.length === 0) return 0;
	const existing = new Set(
		(await tx.expenses.listOfSeries(clinicId, series.id)).map(
			(each) => each.seriesMonth,
		),
	);
	let written = 0;
	for (const month of months) {
		if (existing.has(month)) continue;
		await tx.expenses.insert(clinicId, {
			id: newId(),
			description: series.description,
			categoryId: series.categoryId,
			amountCents: series.amountCents,
			dueDate: dueDateIn(month, series.dueDay),
			paidDate: month === series.startMonth ? firstPaidDate : null,
			seriesId: series.id,
			seriesMonth: month,
			notes: series.notes,
		});
		written += 1;
	}
	return written;
}

function lastOf(endMonth: YearMonth | null, until: YearMonth): YearMonth {
	return endMonth !== null && endMonth < until ? endMonth : until;
}

/**
 * Creates a recurring expense and its expenses, one per month, from
 * `startMonth` to `endMonth` or, without an end, up to December of next year
 * (`seriesHorizon`); "Gerar até" goes further later. Each one is due on
 * `dueDay` (the last day of shorter months). Idempotent on `id`.
 *
 * Example: `createExpenseSeries(repos, context, { description: "Aluguel",
 * categoryId, amountCents: 250_000, dueDay: 10, startMonth: "2027-03" })` → `{ id }`.
 */
export async function createExpenseSeries(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const {
		id: sentId,
		firstPaidDate,
		...input
	} = createExpenseSeriesInput.parse(rawInput);
	if (input.endMonth !== null && input.endMonth < input.startMonth) {
		throw new DomainError(
			"invalid",
			`O último mês (${formatMonth(input.endMonth)}) não pode ser anterior ao primeiro (${formatMonth(input.startMonth)}).`,
		);
	}
	if (firstPaidDate !== null) assertPaidDate(firstPaidDate, context);
	const clinicId = context.clinic.id;
	const id = sentId ?? newId();
	const generatedUntil = lastOf(input.endMonth, seriesHorizon(currentMonth(context)));
	await repos.transaction(async (tx) => {
		if (sentId && (await tx.expenseSeries.findById(clinicId, sentId))) return;
		await assertCategory(tx, clinicId, input.categoryId, false);
		const series = { id, ...input, generatedUntil };
		await tx.expenseSeries.insert(clinicId, series);
		await generate(tx, clinicId, series, null, generatedUntil, firstPaidDate);
	});
	return { id };
}

/**
 * A recurring expense writes new ones, which are never of zero: only one that
 * already was of zero (recorded before that rule) may stay so.
 */
function assertSeriesAmount(amountCents: Cents, series: ExpenseSeries): void {
	if (amountCents > 0 || series.amountCents === 0) return;
	throw new DomainError(
		"invalid",
		"O valor de uma despesa que se repete deve ser maior que zero. Para zerar um mês, altere só ele.",
		"amountCents",
	);
}

/**
 * "Este e os seguintes": changes the recurring expense and every expense of
 * it from `fromMonth` on that is **not paid**. Paid ones, and earlier months,
 * keep what they have. Answers how many expenses changed.
 */
export async function updateExpenseSeries(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ updated: number }> {
	const { id, version, fromMonth, ...changes } =
		updateExpenseSeriesInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const series = await findSeries(tx, clinicId, id);
		assertSameVersion(series.version, version);
		assertSeriesAmount(changes.amountCents, series);
		await assertCategory(
			tx,
			clinicId,
			changes.categoryId,
			changes.categoryId === series.categoryId,
		);
		assertSaved(await tx.expenseSeries.update(clinicId, id, changes, version));
		const expenses = await tx.expenses.listOfSeries(clinicId, id);
		let updated = 0;
		for (const expense of expenses) {
			const month = expense.seriesMonth;
			if (month === null || month < fromMonth || expense.paidDate !== null) continue;
			const { dueDay: day, ...fields } = changes;
			const saved = await tx.expenses.update(
				clinicId,
				expense.id,
				{ ...fields, dueDate: dueDateIn(month, day) },
				expense.version,
			);
			assertSaved(saved);
			updated += 1;
		}
		return { updated };
	});
}

/**
 * The unpaid expenses of a recurring one: `seriesEnding` says from them what
 * ending it in a given month deletes.
 */
export async function listOpenExpensesOfSeries(
	repos: Pick<Repositories, "expenses" | "expenseSeries">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<OpenSeriesExpense[]> {
	const { id } = seriesIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const series = await repos.expenseSeries.findById(clinicId, id);
	if (!series) throw new DomainError("not_found", NOT_FOUND);
	const expenses = await repos.expenses.listOfSeries(clinicId, id);
	return openExpensesOf(series, expenses, context.today);
}

/** Refuses when what would be deleted is no longer what the caller was told. */
function assertAsSeen(ending: EndingCounts, seen: EndingCounts | undefined): void {
	if (!seen) return;
	const same =
		ending.count === seen.count &&
		ending.overdue === seen.overdue &&
		ending.different === seen.different;
	if (same) return;
	throw new DomainError(
		"invalid",
		"As despesas desta recorrência mudaram enquanto você conferia. Nada foi excluído: veja os números de agora e confirme de novo.",
	);
}

/**
 * Ends a recurring expense: from `fromMonth` on it no longer happens. Its
 * unpaid expenses of `fromMonth` or later are deleted; paid ones stay.
 * An ended one is not extended: a later `fromMonth` is refused.
 *
 * Example: `endExpenseSeries(repos, context, { id, version: 1, fromMonth: "2027-07" })`
 * → `{ deleted: 18 }`; June is the last month.
 */
export async function endExpenseSeries(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ deleted: number }> {
	const { id, version, fromMonth, seen } = endExpenseSeriesInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const series = await findSeries(tx, clinicId, id);
		assertSameVersion(series.version, version);
		if (fromMonth <= series.startMonth) {
			throw new DomainError(
				"invalid",
				`Esta despesa começa em ${formatMonth(series.startMonth)}: escolha um mês depois desse. Para tirar o primeiro mês, exclua a despesa dele.`,
			);
		}
		const endMonth = addMonths(fromMonth, -1);
		if (series.endMonth !== null && series.endMonth < endMonth) {
			throw new DomainError(
				"invalid",
				`Esta despesa já termina em ${formatMonth(series.endMonth)}. Para terminar antes, escolha um mês até esse.`,
			);
		}
		const expenses = await tx.expenses.listOfSeries(clinicId, id);
		const ending = seriesEnding(
			openExpensesOf(series, expenses, context.today),
			fromMonth,
		);
		assertAsSeen(ending, seen);
		const generatedUntil = lastOf(endMonth, series.generatedUntil);
		assertSaved(
			await tx.expenseSeries.update(
				clinicId,
				id,
				{ endMonth, generatedUntil },
				version,
			),
		);
		for (const expenseId of ending.ids) await tx.expenses.delete(clinicId, expenseId);
		return { deleted: ending.count };
	});
}

/** Recurring expenses that still have months to generate up to `until`. */
export function seriesToExtend(
	series: readonly ExpenseSeries[],
	until: YearMonth,
): ExpenseSeries[] {
	return series.filter(
		(each) =>
			each.generatedUntil < until &&
			(each.endMonth === null || each.endMonth > each.generatedUntil),
	);
}

/** What a period lacks of the recurring expenses (`missingRecurring`). */
export interface MissingRecurring {
	/** How far "Gerar até" goes; null when it would write nothing of the period. */
	extendTo: YearMonth | null;
	/**
	 * The last month the app generates to, when a recurring expense has months
	 * of the period after it: those stay missing. Null when "Gerar até"
	 * completes the period.
	 */
	limit: YearMonth | null;
}

/**
 * Whether the months from `from` to `to` lack expenses of a recurring one, and
 * what can be done about it: generate to the December of that year or, when
 * that is too far, to the last month allowed (`latestExtendMonth`). Null when
 * nothing is missing. A month deleted by hand is not missing.
 *
 * Example: on 15/03/2027, with rent generated to 2028-12, the year 2029 →
 * `{ extendTo: "2029-12", limit: null }`; 2032 → `{ extendTo: "2032-02", limit:
 * "2032-02" }`; 2035 → `{ extendTo: null, limit: "2032-02" }`.
 */
export function missingRecurring(
	series: readonly ExpenseSeries[],
	{ from, to }: { from: YearMonth; to: YearMonth },
	today: IsoDate,
): MissingRecurring | null {
	const lacksUpTo = (until: YearMonth, since = from) =>
		series.some((each) =>
			seriesMonthsBetween(each, each.generatedUntil, until).some(
				(month) => month >= from && month >= since,
			),
		);
	if (!lacksUpTo(to)) return null;
	const latest = latestExtendMonth(today);
	const extendTo = lastOf(latest, `${yearOf(to)}-12`);
	return {
		extendTo: lacksUpTo(extendTo) ? extendTo : null,
		limit: lacksUpTo(to, addMonths(latest, 1)) ? latest : null,
	};
}

/**
 * "Gerar até": writes the expenses of every recurring expense up to `until`
 * (at most five years after the current month). Answers how many were
 * written; running it again writes nothing.
 *
 * Example: `extendExpenseSeries(repos, context, { until: "2029-12" })` → `{ created: 24 }`.
 */
export async function extendExpenseSeries(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ created: number }> {
	const { until } = extendExpenseSeriesInput.parse(rawInput);
	const latest = latestExtendMonth(context.today);
	if (until > latest) {
		throw new DomainError("invalid", `Gere no máximo até ${formatMonth(latest)}.`);
	}
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		let created = 0;
		for (const series of seriesToExtend(await tx.expenseSeries.list(clinicId), until)) {
			created += await generate(tx, clinicId, series, series.generatedUntil, until);
			const generatedUntil = lastOf(series.endMonth, until);
			assertSaved(
				await tx.expenseSeries.update(
					clinicId,
					series.id,
					{ generatedUntil },
					series.version,
				),
			);
		}
		return { created };
	});
}
