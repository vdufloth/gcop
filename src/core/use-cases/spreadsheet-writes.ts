import {
	convertFixedCosts,
	type FixedCostConversion,
	type LegacyFixedCost,
} from "../domain/fixed-cost-conversion.ts";
import { isOpen } from "../domain/follow-up.ts";
import { APPOINTMENTS_SHEET } from "../domain/spreadsheet/appointment-rows.ts";
import {
	FIXED_COSTS_SHEET,
	type FixedCostRow,
} from "../domain/spreadsheet/fixed-cost-rows.ts";
import { FOLLOW_UPS_SHEET } from "../domain/spreadsheet/follow-up-rows.ts";
import type {
	PlannedEntry,
	PlannedFollowUp,
	PlannedReceipt,
} from "../domain/spreadsheet/plan.ts";
import { RECEIPTS_SHEET } from "../domain/spreadsheet/receipt-rows.ts";
import { importedRecordId } from "../domain/spreadsheet/record-id.ts";
import { searchKey } from "../domain/text.ts";
import { DomainError } from "./context.ts";
import { createEntry } from "./entries.ts";
import { conversionOptions, writeConversion } from "./expense-migration.ts";
import { expenseDescription } from "./expenses.ts";
import { createFollowUp, updateFollowUp } from "./follow-ups.ts";
import { registerReceipt } from "./receipts.ts";
import { recordName } from "./shared.ts";
import type { IdsByKey, SpreadsheetRegistry } from "./spreadsheet-registry.ts";
import { type SpreadsheetRun, writingRow } from "./spreadsheet-run.ts";

/*
 * The rows of the plan → records, each through the use case a screen would
 * call, so validation, the clinic, frozen rates and receipt terms all apply.
 * Ids come from the sheet and the row (`importedRecordId`): a repeated import
 * finds what it already wrote. Because the key is the row, a record found
 * under a row's id must still be that row (`sameRowOrRefuse`): a row inserted
 * or removed above shifts every id, and writing on would attach receipts to
 * other people's entries.
 */

type Comparable = string | number | null | undefined;

/**
 * Refuses the row when the record already imported under its id holds
 * something else in `stored` than the row plans.
 *
 * Example: `sameRowOrRefuse([existing.date, existing.amountCents], [row.date, row.amountCents])`.
 */
export function sameRowOrRefuse(
	stored: readonly Comparable[],
	planned: readonly Comparable[],
): void {
	if (stored.every((value, index) => value === planned[index])) return;
	throw new DomainError(
		"conflict",
		"esta linha não é mais a linha importada: o registro que a clínica guarda desta linha é outro (linhas inseridas ou removidas na planilha, ou registro alterado no sistema). Só dá para importar de novo a mesma planilha, no máximo com linhas novas no fim",
	);
}

/** Entry ids by row of the appointments sheet. */
export type EntryIdsByRow = Map<number, string>;

function idOf(ids: IdsByKey, name: string | null): string | null {
	return name === null ? null : (ids.get(searchKey(name)) ?? null);
}

/** What `createEntry` receives for a planned entry; null when its person was refused. */
function entryInput(
	entry: PlannedEntry,
	registry: SpreadsheetRegistry,
	id: string,
): Record<string, unknown> | null {
	const partnerId = idOf(registry.partners, entry.partner);
	const common = {
		id,
		date: entry.date,
		partnerId,
		amountCents: entry.amountCents,
		hasInvoice: entry.hasInvoice,
		materialCents: entry.materialCents,
		// The rate of the workbook's parameters, not the partner's current one.
		commissionRateBps: partnerId === null ? null : entry.commissionRateBps,
		notes: entry.notes,
	};
	const people = entry.kind === "contract" ? registry.payers : registry.patients;
	const personId = people.get(entry.personKey);
	if (personId === undefined) return null;
	if (entry.kind === "contract") {
		return {
			...common,
			kind: "contract",
			payerId: personId,
			description: entry.description,
		};
	}
	const procedureId = idOf(registry.procedures, entry.procedure);
	return { ...common, kind: "appointment", patientId: personId, procedureId };
}

/** Creates the entry of a row, or confirms the one already imported is that row. */
async function writeEntry(
	run: SpreadsheetRun,
	entry: PlannedEntry,
	input: Record<string, unknown>,
): Promise<{ existed: boolean }> {
	const existing = await run.tx.entries.findById(
		run.context.clinic.id,
		String(input.id),
	);
	if (!existing) {
		await createEntry(run.tx, run.context, input);
		return { existed: false };
	}
	const { kind, date, amountCents } = existing;
	sameRowOrRefuse(
		[kind, date, amountCents, existing.patientId ?? existing.payerId],
		[
			entry.kind,
			entry.date,
			entry.amountCents,
			String(input.patientId ?? input.payerId),
		],
	);
	return { existed: true };
}

/**
 * Creates the planned entries and answers their ids by sheet row.
 *
 * Example: `(await writeEntries(run, registry)).get(37)` → the id of row 37's entry.
 */
export async function writeEntries(
	run: SpreadsheetRun,
	registry: SpreadsheetRegistry,
): Promise<EntryIdsByRow> {
	const ids: EntryIdsByRow = new Map();
	const clinicId = run.context.clinic.id;
	for (const entry of run.plan.entries) {
		const id = await importedRecordId(clinicId, APPOINTMENTS_SHEET, entry.row);
		const input = entryInput(entry, registry, id);
		// Without its patient or payer the entry has an issue already.
		if (input === null) continue;
		const origin = { sheet: APPOINTMENTS_SHEET, row: entry.row };
		const made = await writingRow(run, origin, () => writeEntry(run, entry, input));
		if (!made) continue;
		ids.set(entry.row, id);
		if (!made.existed) run.created[`${entry.kind}s`] += 1;
	}
	return ids;
}

async function writeReceipt(
	run: SpreadsheetRun,
	receipt: PlannedReceipt,
	entryId: string,
	paymentMethods: IdsByKey,
): Promise<void> {
	const clinicId = run.context.clinic.id;
	const id = await importedRecordId(clinicId, RECEIPTS_SHEET, receipt.row);
	const existing = await run.tx.receipts.findById(clinicId, id);
	if (existing) {
		sameRowOrRefuse(
			[existing.entryId, existing.date, existing.amountCents],
			[entryId, receipt.date, receipt.amountCents],
		);
		return;
	}
	await registerReceipt(run.tx, run.context, {
		id,
		entryId,
		date: receipt.date,
		amountCents: receipt.amountCents,
		paymentMethodId: idOf(paymentMethods, receipt.paymentMethod),
		notes: receipt.notes,
	});
	run.created.receipts += 1;
}

/** Registers the planned receipts on the entries of their rows. */
export async function writeReceipts(
	run: SpreadsheetRun,
	registry: SpreadsheetRegistry,
	entryIds: EntryIdsByRow,
): Promise<void> {
	for (const receipt of run.plan.receipts) {
		const entryId = entryIds.get(receipt.entryRow);
		if (entryId === undefined) continue;
		await writingRow(run, { sheet: RECEIPTS_SHEET, row: receipt.row }, () =>
			writeReceipt(run, receipt, entryId, registry.paymentMethods),
		);
	}
}

/**
 * A follow-up is born open; one the sheet shows as closed is created and then
 * closed, as a person would do on the screen.
 */
async function writeFollowUp(
	run: SpreadsheetRun,
	followUp: PlannedFollowUp,
	link: { patientId: string; entryId: string | null },
): Promise<void> {
	const { tx, context } = run;
	const id = await importedRecordId(context.clinic.id, FOLLOW_UPS_SHEET, followUp.row);
	const existing = await tx.followUps.findById(context.clinic.id, id);
	if (existing) {
		// Status and date may have moved on the screens since then; whose it is may not.
		sameRowOrRefuse(
			[existing.patientId, existing.entryId],
			[link.patientId, link.entryId],
		);
		return;
	}
	const { dueDate, status } = followUp;
	const born = isOpen(status) ? status : "unscheduled";
	await createFollowUp(tx, context, { id, ...link, dueDate, status: born });
	run.created.followUps += 1;
	const saved = await tx.followUps.findById(context.clinic.id, id);
	if (!saved || saved.status === status) return;
	const { version, notes } = saved;
	await updateFollowUp(tx, context, { id, version, dueDate, status, notes });
}

/** Creates the planned follow-ups for their patients and, when linked, entries. */
export async function writeFollowUps(
	run: SpreadsheetRun,
	registry: SpreadsheetRegistry,
	entryIds: EntryIdsByRow,
): Promise<void> {
	for (const followUp of run.plan.followUps) {
		const patientId = registry.patients.get(followUp.patientKey);
		if (patientId === undefined) continue;
		const entryId =
			followUp.entryRow === null ? null : (entryIds.get(followUp.entryRow) ?? null);
		// Linked to an entry that was refused: that issue is already listed.
		if (followUp.entryRow !== null && entryId === null) continue;
		await writingRow(run, { sheet: FOLLOW_UPS_SHEET, row: followUp.row }, () =>
			writeFollowUp(run, followUp, { patientId, entryId }),
		);
	}
}

/**
 * The sheet's cost as the old fixed cost it described: its standard amount
 * counts from January of the workbook's year on, with no end, and the typed
 * months win over it.
 */
function legacyCostOf(cost: FixedCostRow, year: number): LegacyFixedCost {
	return {
		id: String(cost.row),
		description: cost.description,
		category: cost.category,
		defaultCents: cost.defaultCents,
		activeFrom: `${year}-01`,
		activeUntil: null,
		overrides: new Map(
			cost.typedMonths.map((typed) => [typed.month, typed.amountCents]),
		),
	};
}

/**
 * What an earlier import of the row wrote, if anything: its recurring expense
 * or any of its months (one may have been deleted on the screens since).
 */
async function importedBefore(
	run: SpreadsheetRun,
	seriesId: string,
	conversion: FixedCostConversion,
	expenseId: (month: string) => Promise<string>,
): Promise<{ description: string } | null> {
	const clinicId = run.context.clinic.id;
	const series = await run.tx.expenseSeries.findById(clinicId, seriesId);
	if (series) return series;
	for (const expense of conversion.expenses) {
		const found = await run.tx.expenses.findById(
			clinicId,
			await expenseId(expense.month),
		);
		if (found) return found;
	}
	return null;
}

async function writeFixedCost(run: SpreadsheetRun, cost: FixedCostRow): Promise<void> {
	const { tx, context, plan } = run;
	const clinicId = context.clinic.id;
	// The same checks as the expense form: the conversion writes past the use cases.
	expenseDescription.parse(cost.description);
	if (cost.category) recordName.parse(cost.category);
	const conversion = convertFixedCosts(
		[legacyCostOf(cost, plan.parameters.year)],
		conversionOptions(context.today),
	);
	const seriesId = await importedRecordId(clinicId, FIXED_COSTS_SHEET, cost.row);
	const expenseId = (month: string) =>
		importedRecordId(clinicId, `${FIXED_COSTS_SHEET}|${month}`, cost.row);
	const existing = await importedBefore(run, seriesId, conversion, expenseId);
	if (existing) {
		// Amounts may have been edited on the screens since then; which cost it is may not.
		sameRowOrRefuse([searchKey(existing.description)], [searchKey(cost.description)]);
		return;
	}
	const written = await writeConversion(tx, clinicId, conversion, {
		series: () => seriesId,
		expense: (_source, month) => expenseId(month),
	});
	run.created.recurringExpenses += written.series;
	run.created.expenses += written.expenses;
}

/**
 * Writes the sheet's fixed costs as expenses (`convertFixedCosts`): one per
 * month with an amount, and a recurring expense for a cost with a standard
 * amount.
 */
export async function writeFixedCosts(run: SpreadsheetRun): Promise<void> {
	for (const cost of run.plan.fixedCosts) {
		await writingRow(run, { sheet: FIXED_COSTS_SHEET, row: cost.row }, () =>
			writeFixedCost(run, cost),
		);
	}
}
