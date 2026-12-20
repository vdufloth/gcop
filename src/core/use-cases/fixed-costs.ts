import { z } from "zod";
import {
	addMonths,
	FIRST_MONTH,
	formatMonth,
	LAST_MONTH,
	monthsOfYear,
	type YearMonth,
} from "../domain/dates.ts";
import {
	type FixedCost,
	type FixedCostCell,
	fixedCostCell,
	fixedCostHasHistory,
	overridesWhere,
	pastMonthsChanged,
	splitMonthOf,
} from "../domain/fixed-cost.ts";
import { newId } from "../domain/id.ts";
import { type Cents, sumCents } from "../domain/money.ts";
import { compareNames, TEXT_LIMITS } from "../domain/text.ts";
import type {
	FixedCostChanges,
	FixedCostRecord,
	NewFixedCost,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertSameVersion,
	assertSaved,
	clientId,
	currentMonth,
	knownMonth,
	moneyCents,
	recordId,
	recordVersion,
} from "./shared.ts";
import { currentYear, optionalYear } from "./year.ts";

type WriteRepos = Pick<Repositories, "transaction">;
type Tx = Pick<Repositories, "fixedCosts">;

const NOT_FOUND = "Custo fixo não encontrado.";

/** The months the app works with; the same range the month pickers offer. */
export { FIRST_MONTH, LAST_MONTH };

const month = knownMonth;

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
		.max(
			TEXT_LIMITS.name,
			`A descrição deve ter no máximo ${TEXT_LIMITS.name} caracteres.`,
		),
	category: z
		.string({ error: "Categoria inválida." })
		.trim()
		.max(
			TEXT_LIMITS.category,
			`A categoria deve ter no máximo ${TEXT_LIMITS.category} caracteres.`,
		)
		.nullish()
		.transform((value) => value || null),
	/** Null: the item has no standard amount, only what is typed month by month. */
	defaultCents: amount.nullish().transform((value) => value ?? null),
	/**
	 * Required: an item without a first month would count in every past month,
	 * also before the clinic existed.
	 */
	activeFrom: z
		.string({ error: "Informe o mês em que o custo começa a contar." })
		.min(1, "Informe o mês em que o custo começa a contar.")
		.pipe(month),
	activeUntil: openMonth,
});

/** The user saw how many past months change and said yes. */
const confirmPastMonths = z.boolean({ error: "Confirmação inválida." }).default(false);

export const listFixedCostsInput = z.object({ year: optionalYear }).default({});
export const createFixedCostInput = fixedCostFields.extend({ id: clientId });
export const updateFixedCostInput = fixedCostFields.extend({
	id: recordId,
	version: recordVersion,
	/**
	 * "A partir de": the first month the new standard amount counts in, for an
	 * item with history. Absent: the clinic's current month.
	 */
	fromMonth: month.optional(),
	confirmPastMonths,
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
	confirmPastMonths,
});
export const deleteFixedCostInput = z.object({ id: recordId });

export type ListFixedCostsInput = z.input<typeof listFixedCostsInput>;
export type CreateFixedCostInput = z.input<typeof createFixedCostInput>;
export type UpdateFixedCostInput = z.input<typeof updateFixedCostInput>;
export type SetFixedCostMonthInput = z.input<typeof setFixedCostMonthInput>;
export type EndFixedCostInput = z.input<typeof endFixedCostInput>;
export type DeleteFixedCostInput = z.input<typeof deleteFixedCostInput>;

/**
 * What an edit or an ending answers. "confirm": nothing was written, because
 * `pastMonths` months before the clinic's current one would change (and
 * `pastTypedAmounts` amounts typed for them would be erased); sending the same
 * again with `confirmPastMonths: true` writes it.
 */
export type FixedCostChangeOutcome =
	| { status: "saved" }
	| { status: "confirm"; pastMonths: number; pastTypedAmounts: number };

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
	/** False: no month of the year has an amount, standard or typed. */
	inYear: boolean;
	/**
	 * True when it counts, or had an amount typed, in a month already past
	 * (`fixedCostHasHistory`): it cannot be deleted, and a new standard amount
	 * takes an "a partir de" month.
	 */
	hasHistory: boolean;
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

function rowOf(
	cost: FixedCostRecord,
	months: YearMonth[],
	today: YearMonth,
): FixedCostRow {
	const cells = months.map((each) => fixedCostCell(cost, each));
	const { overrides: _overrides, ...fields } = cost;
	const hasHistory = fixedCostHasHistory(cost, today);
	return {
		...fields,
		cells,
		totalCents: sumCents(cells.map((cell) => cell.amountCents)),
		// An item without standard amount and nothing typed in the year is not a
		// row of dashes: it is listed apart, outside the year.
		inYear: cells.some((cell) => cell.source !== "none"),
		hasHistory,
		deletable: !hasHistory,
	};
}

function byCategoryThenDescription(a: FixedCostRow, b: FixedCostRow): number {
	if (a.category === null && b.category !== null) return 1;
	if (a.category !== null && b.category === null) return -1;
	const byCategory = compareNames(a.category ?? "", b.category ?? "");
	if (byCategory !== 0) return byCategory;
	const byDescription = compareNames(a.description, b.description);
	// An item split by a change of amount: the older period first.
	return byDescription !== 0
		? byDescription
		: (a.activeFrom ?? "").localeCompare(b.activeFrom ?? "");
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
 * amount within the active period, else nothing (`fixedCostCell`). The grid's
 * totals are the plan for the whole year, future months included.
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

interface EditPlan {
	/** What the item itself becomes. */
	kept: FixedCostChanges;
	/** The item that carries the new amount from `splitMonth` on, when the edit splits. */
	successor: NewFixedCost | null;
	splitMonth: YearMonth | null;
}

/**
 * How an edit is carried out. A new standard amount on an item with history
 * does not touch the months before `fromMonth`: the item ends the month before
 * and a successor (same description and category) carries the new amount.
 */
function planEdit(
	cost: FixedCostRecord,
	fields: FixedCostChanges,
	fromMonth: YearMonth,
	today: YearMonth,
): EditPlan {
	const splitMonth = splitMonthOf(cost, { ...fields, fromMonth }, today);
	if (splitMonth === null) return { kept: fields, successor: null, splitMonth };
	if (fields.activeUntil !== null && splitMonth > fields.activeUntil) {
		throw new DomainError(
			"invalid",
			`O novo valor começaria em ${formatMonth(splitMonth)}, depois do último mês do item (${formatMonth(fields.activeUntil)}).`,
		);
	}
	const kept = {
		...fields,
		defaultCents: cost.defaultCents,
		activeUntil: addMonths(splitMonth, -1),
	};
	return {
		kept,
		successor: { ...fields, id: newId(), activeFrom: splitMonth },
		splitMonth,
	};
}

/** The item (and its successor) as the plan would leave them, for counting what changes. */
function afterEdit(cost: FixedCostRecord, plan: EditPlan): FixedCost[] {
	const split = plan.splitMonth;
	if (plan.successor === null || split === null) return [{ ...cost, ...plan.kept }];
	return [
		{ ...cost, ...plan.kept, overrides: overridesWhere(cost, (each) => each < split) },
		{ ...plan.successor, overrides: overridesWhere(cost, (each) => each >= split) },
	];
}

async function writeEdit(
	tx: Tx,
	clinicId: string,
	cost: FixedCostRecord,
	plan: EditPlan,
): Promise<void> {
	assertSaved(await tx.fixedCosts.update(clinicId, cost.id, plan.kept, cost.version));
	if (plan.successor === null || plan.splitMonth === null) return;
	await tx.fixedCosts.insert(clinicId, plan.successor);
	await tx.fixedCosts.moveOverrides(clinicId, {
		fromCostId: cost.id,
		toCostId: plan.successor.id,
		fromMonth: plan.splitMonth,
	});
}

/**
 * Edits description, category, standard amount and active period. `version`
 * must be the one the caller loaded; otherwise the edit is refused (changed
 * elsewhere).
 *
 * Past statements are protected:
 * - description and category always apply in place;
 * - a new standard amount on an item with history (`fixedCostHasHistory`)
 *   counts from `fromMonth` (default: the clinic's current month). The item
 *   ends the month before and a successor with the same description and
 *   category carries the new amount, with the amounts typed for `fromMonth` or
 *   later;
 * - whatever would still change a month before the current one (a `fromMonth`
 *   in the past, a period that makes past months gain or lose the cost)
 *   answers `{ status: "confirm", pastMonths }` and writes nothing until it is
 *   sent again with `confirmPastMonths: true`.
 *
 * Example: `updateFixedCost(repos, context, { id, version: 1, description:
 * "Aluguel", defaultCents: 300_000, activeFrom: "2026-01", fromMonth: "2027-04" })`
 * → `{ status: "saved" }`; March keeps the old amount.
 */
export async function updateFixedCost(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<FixedCostChangeOutcome> {
	const { id, version, fromMonth, confirmPastMonths, ...fields } =
		updateFixedCostInput.parse(rawInput);
	assertPeriod(fields);
	const clinicId = context.clinic.id;
	const today = currentMonth(context);
	return repos.transaction(async (tx) => {
		const cost = await findFixedCost(tx, clinicId, id);
		assertSameVersion(cost.version, version);
		const plan = planEdit(cost, fields, fromMonth ?? today, today);
		const pastMonths = pastMonthsChanged([cost], afterEdit(cost, plan), today);
		if (pastMonths > 0 && !confirmPastMonths) {
			return { status: "confirm", pastMonths, pastTypedAmounts: 0 };
		}
		await writeEdit(tx, clinicId, cost, plan);
		return { status: "saved" };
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

/** Ending never extends: an ended item only takes an earlier end. */
function assertNotEndedBefore(cost: FixedCostRecord, fromMonth: YearMonth): void {
	if (cost.activeUntil === null || fromMonth <= cost.activeUntil) return;
	throw new DomainError(
		"invalid",
		`Este custo já está encerrado em ${formatMonth(cost.activeUntil)} (último mês em que conta). Para encerrar antes, escolha um mês até esse.`,
	);
}

/** What ending from `fromMonth` would change in months already past. */
function pastEffectOfEnding(
	cost: FixedCostRecord,
	fromMonth: YearMonth,
	today: YearMonth,
): { pastMonths: number; pastTypedAmounts: number } {
	const ended: FixedCost = {
		...cost,
		activeUntil: addMonths(fromMonth, -1),
		overrides: overridesWhere(cost, (each) => each < fromMonth),
	};
	const erased = overridesWhere(cost, (each) => each >= fromMonth && each < today);
	return {
		pastMonths: pastMonthsChanged([cost], [ended], today),
		pastTypedAmounts: erased.size,
	};
}

/**
 * Ends an item: from `fromMonth` on it counts nothing. The month before
 * becomes its last active month and the amounts typed for `fromMonth` or later
 * are removed. Earlier months keep what they had.
 *
 * An item that is already ended is not extended: a `fromMonth` after its last
 * month is refused. A `fromMonth` before the clinic's current month changes
 * statements already past, so it answers `{ status: "confirm", pastMonths,
 * pastTypedAmounts }` and writes nothing until sent again with
 * `confirmPastMonths: true`.
 *
 * Example: `endFixedCost(repos, context, { id, version: 1, fromMonth: "2027-07" })`
 * → `{ status: "saved" }`, last active month "2027-06".
 */
export async function endFixedCost(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<FixedCostChangeOutcome> {
	const { id, version, fromMonth, confirmPastMonths } =
		endFixedCostInput.parse(rawInput);
	if (fromMonth === FIRST_MONTH) throw new DomainError("invalid", "Mês inválido.");
	const clinicId = context.clinic.id;
	const today = currentMonth(context);
	return repos.transaction(async (tx) => {
		const cost = await findFixedCost(tx, clinicId, id);
		assertSameVersion(cost.version, version);
		assertEndsAfterStart(cost, fromMonth);
		assertNotEndedBefore(cost, fromMonth);
		const past = pastEffectOfEnding(cost, fromMonth, today);
		if (past.pastMonths + past.pastTypedAmounts > 0 && !confirmPastMonths) {
			return { status: "confirm", ...past };
		}
		const changes = { activeUntil: addMonths(fromMonth, -1) };
		assertSaved(await tx.fixedCosts.update(clinicId, id, changes, version));
		await tx.fixedCosts.deleteOverrides(clinicId, id, {
			from: fromMonth,
			until: LAST_MONTH,
		});
		return { status: "saved" };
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
