import { z } from "zod";
import {
	addMonths,
	formatMonth,
	isYearMonth,
	monthsOfYear,
	type YearMonth,
} from "../domain/dates.ts";
import {
	type FixedCostCell,
	fixedCostCell,
	fixedCostHasHistory,
	isActiveIn,
} from "../domain/fixed-cost.ts";
import { newId } from "../domain/id.ts";
import { type Cents, sumCents } from "../domain/money.ts";
import { compareNames } from "../domain/text.ts";
import type { FixedCostRecord, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertSameVersion,
	assertSaved,
	clientId,
	currentMonth,
	moneyCents,
	recordId,
	recordVersion,
} from "./shared.ts";
import { currentYear, optionalYear } from "./year.ts";

type WriteRepos = Pick<Repositories, "transaction">;
type Tx = Pick<Repositories, "fixedCosts">;

const NOT_FOUND = "Custo fixo não encontrado.";

/** The months the app works with; the same range the month pickers offer. */
export const FIRST_MONTH: YearMonth = "2000-01";
export const LAST_MONTH: YearMonth = "2099-12";

function isKnownMonth(value: string): boolean {
	return isYearMonth(value) && value >= FIRST_MONTH && value <= LAST_MONTH;
}

const month = z
	.string({ error: "Mês inválido." })
	.refine(isKnownMonth, "Mês inválido.");

/** A month that may be left empty: "" and null mean "no limit". */
const openMonth = z
	.union([month, z.literal("")])
	.nullish()
	.transform((value) => value || null);

const amount = moneyCents("Informe o valor.").nonnegative(
	"O valor não pode ser negativo.",
);

const fixedCostFields = z.object({
	description: z
		.string({ error: "Informe a descrição." })
		.trim()
		.min(1, "Informe a descrição.")
		.max(120, "A descrição deve ter no máximo 120 caracteres."),
	category: z
		.string({ error: "Categoria inválida." })
		.trim()
		.max(60, "A categoria deve ter no máximo 60 caracteres.")
		.nullish()
		.transform((value) => value || null),
	/** Null: the item has no standard amount, only what is typed month by month. */
	defaultCents: amount.nullish().transform((value) => value ?? null),
	activeFrom: openMonth,
	activeUntil: openMonth,
});

export const listFixedCostsInput = z.object({ year: optionalYear }).default({});
export const createFixedCostInput = fixedCostFields.extend({ id: clientId });
export const updateFixedCostInput = fixedCostFields.extend({
	id: recordId,
	version: recordVersion,
});
export const setFixedCostMonthInput = z.object({
	id: recordId,
	month,
	/** Null goes back to the standard amount. */
	amountCents: amount.nullable(),
});
export const endFixedCostInput = z.object({
	id: recordId,
	version: recordVersion,
	/** The first month in which the item no longer counts. */
	fromMonth: month,
});
export const deleteFixedCostInput = z.object({ id: recordId });

export type ListFixedCostsInput = z.input<typeof listFixedCostsInput>;
export type CreateFixedCostInput = z.input<typeof createFixedCostInput>;
export type UpdateFixedCostInput = z.input<typeof updateFixedCostInput>;
export type SetFixedCostMonthInput = z.input<typeof setFixedCostMonthInput>;
export type EndFixedCostInput = z.input<typeof endFixedCostInput>;
export type DeleteFixedCostInput = z.input<typeof deleteFixedCostInput>;

/** One item of the yearly grid. */
export interface FixedCostRow {
	id: string;
	description: string;
	category: string | null;
	defaultCents: Cents | null;
	activeFrom: YearMonth | null;
	activeUntil: YearMonth | null;
	version: number;
	/** The amount of each month of the year, January first, and where it comes from. */
	cells: FixedCostCell[];
	totalCents: Cents;
	/** False: the active period is wholly outside the year and no month has an amount. */
	inYear: boolean;
	/** True when removing it changes no month already past (see `deleteFixedCost`). */
	deletable: boolean;
}

export interface FixedCostYear {
	year: number;
	/** The twelve months, January first; `cells` and `monthTotals` follow them. */
	months: YearMonth[];
	currentMonth: YearMonth;
	/** By category, then description; items without category last. */
	items: FixedCostRow[];
	monthTotals: Cents[];
	totalCents: Cents;
	/** Categories in use, for the form's suggestions. */
	categories: string[];
}

function touchesYear(cost: FixedCostRecord, months: YearMonth[]): boolean {
	return months.some((each) => isActiveIn(cost, each) || cost.overrides.has(each));
}

function rowOf(
	cost: FixedCostRecord,
	months: YearMonth[],
	today: YearMonth,
): FixedCostRow {
	const cells = months.map((each) => fixedCostCell(cost, each));
	const { overrides: _overrides, ...fields } = cost;
	return {
		...fields,
		cells,
		totalCents: sumCents(cells.map((cell) => cell.amountCents)),
		inYear: touchesYear(cost, months),
		deletable: !fixedCostHasHistory(cost, today),
	};
}

function byCategoryThenDescription(a: FixedCostRow, b: FixedCostRow): number {
	if (a.category === null && b.category !== null) return 1;
	if (a.category !== null && b.category === null) return -1;
	const byCategory = compareNames(a.category ?? "", b.category ?? "");
	return byCategory !== 0 ? byCategory : compareNames(a.description, b.description);
}

function categoriesOf(items: FixedCostRow[]): string[] {
	const names = new Set<string>();
	for (const item of items) {
		if (item.category !== null) names.add(item.category);
	}
	return [...names].sort(compareNames);
}

/**
 * The fixed costs of a year (default: the clinic's current year) as a grid:
 * one row per item, twelve month amounts each, with the totals per item and
 * per month. Month amount = the amount typed for that month, else the standard
 * amount within the active period, else nothing (`fixedCostCell`).
 *
 * Example: `listFixedCosts(repos, context, { year: 2027 })`.
 */
export async function listFixedCosts(
	repos: Pick<Repositories, "fixedCosts">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<FixedCostYear> {
	const year = listFixedCostsInput.parse(rawInput).year ?? currentYear(context);
	const months = monthsOfYear(year);
	const today = currentMonth(context);
	const costs = await repos.fixedCosts.list(context.clinic.id);
	const items = costs
		.map((cost) => rowOf(cost, months, today))
		.sort(byCategoryThenDescription);
	const monthTotals = months.map((_, index) =>
		sumCents(items.map((item) => item.cells[index]?.amountCents ?? 0)),
	);
	return {
		year,
		months,
		currentMonth: today,
		items,
		monthTotals,
		totalCents: sumCents(monthTotals),
		categories: categoriesOf(items),
	};
}

function assertPeriod(fields: {
	activeFrom: YearMonth | null;
	activeUntil: YearMonth | null;
}): void {
	const { activeFrom, activeUntil } = fields;
	if (activeFrom === null || activeUntil === null || activeFrom <= activeUntil) return;
	throw new DomainError(
		"invalid",
		`O último mês (${formatMonth(activeUntil)}) não pode ser anterior ao primeiro (${formatMonth(activeFrom)}).`,
	);
}

async function findFixedCost(
	tx: Tx,
	clinicId: string,
	id: string,
): Promise<FixedCostRecord> {
	const cost = await tx.fixedCosts.findById(clinicId, id);
	if (!cost) throw new DomainError("not_found", NOT_FOUND);
	return cost;
}

/**
 * Creates a fixed cost. Categories are free text: there is no category
 * registry, the screen only suggests the ones already in use.
 *
 * Idempotent on `id`: a repeat with an id this clinic already has writes
 * nothing. An id that belongs to another clinic is refused.
 *
 * Example: `createFixedCost(repos, context, { description: "Aluguel", category:
 * "Imóvel", defaultCents: 250_000, activeFrom: "2027-03" })` → `{ id }`.
 */
export async function createFixedCost(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const { id: sentId, ...fields } = createFixedCostInput.parse(rawInput);
	assertPeriod(fields);
	const clinicId = context.clinic.id;
	const id = sentId ?? newId();
	await repos.transaction(async (tx) => {
		if (sentId && (await tx.fixedCosts.findById(clinicId, sentId))) return;
		await tx.fixedCosts.insert(clinicId, { id, ...fields });
	});
	return { id };
}

/**
 * Edits description, category, standard amount and active period. Amounts
 * typed for specific months stay as they are. `version` must be the one the
 * caller loaded; otherwise the edit is refused (changed elsewhere).
 */
export async function updateFixedCost(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, ...fields } = updateFixedCostInput.parse(rawInput);
	assertPeriod(fields);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const cost = await findFixedCost(tx, clinicId, id);
		assertSameVersion(cost.version, version);
		assertSaved(await tx.fixedCosts.update(clinicId, id, fields, version));
	});
}

/**
 * Types the amount of one month (it wins over the standard amount, also
 * outside the active period) or, with `amountCents: null`, goes back to the
 * standard amount. The last one to save a month wins; the item's `version`
 * does not move.
 *
 * Example: `setFixedCostMonth(repos, context, { id, month: "2027-03",
 * amountCents: 40_000 })`.
 */
export async function setFixedCostMonth(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const input = setFixedCostMonthInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		await findFixedCost(tx, clinicId, input.id);
		await tx.fixedCosts.deleteOverrides(clinicId, input.id, {
			from: input.month,
			until: input.month,
		});
		if (input.amountCents === null) return;
		await tx.fixedCosts.insertOverride(clinicId, {
			id: newId(),
			fixedCostId: input.id,
			month: input.month,
			amountCents: input.amountCents,
		});
	});
}

function assertEndsAfterStart(cost: FixedCostRecord, fromMonth: YearMonth): void {
	if (cost.activeFrom === null || fromMonth > cost.activeFrom) return;
	throw new DomainError(
		"invalid",
		`Este custo começa em ${formatMonth(cost.activeFrom)}: escolha um mês depois desse. Para ele não contar em mês nenhum, exclua-o.`,
	);
}

/**
 * Ends an item: from `fromMonth` on it counts nothing. The month before
 * becomes its last active month and the amounts typed for `fromMonth` or later
 * are removed. Earlier months keep what they had.
 *
 * Example: `endFixedCost(repos, context, { id, version: 1, fromMonth: "2027-07" })`
 * → last active month "2027-06".
 */
export async function endFixedCost(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, fromMonth } = endFixedCostInput.parse(rawInput);
	if (fromMonth === FIRST_MONTH) throw new DomainError("invalid", "Mês inválido.");
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const cost = await findFixedCost(tx, clinicId, id);
		assertSameVersion(cost.version, version);
		assertEndsAfterStart(cost, fromMonth);
		const changes = { activeUntil: addMonths(fromMonth, -1) };
		assertSaved(await tx.fixedCosts.update(clinicId, id, changes, version));
		await tx.fixedCosts.deleteOverrides(clinicId, id, {
			from: fromMonth,
			until: LAST_MONTH,
		});
	});
}

/**
 * Deletes an item created by mistake. Refused when it counts, or had an amount
 * typed, in a month before the clinic's current one (`fixedCostHasHistory`):
 * the statements of past months must not change. End it instead.
 */
export async function deleteFixedCost(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = deleteFixedCostInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const cost = await findFixedCost(tx, clinicId, id);
		if (fixedCostHasHistory(cost, currentMonth(context))) {
			throw new DomainError(
				"invalid",
				"Este custo já conta em meses anteriores e não pode ser excluído. Use “Encerrar” para ele deixar de contar.",
			);
		}
		await tx.fixedCosts.delete(clinicId, id);
	});
}
