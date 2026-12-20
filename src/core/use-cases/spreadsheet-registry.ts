import { APPOINTMENTS_SHEET } from "../domain/spreadsheet/appointment-rows.ts";
import { PARAMETERS_SHEET } from "../domain/spreadsheet/parameters.ts";
import type { PlannedPerson } from "../domain/spreadsheet/plan.ts";
import { searchKey } from "../domain/text.ts";
import { DomainError } from "./context.ts";
import { createPartner } from "./partners.ts";
import { createPatient } from "./patients.ts";
import { createPayer } from "./payers.ts";
import { createPaymentMethod } from "./payment-methods.ts";
import { createProcedure } from "./procedures.ts";
import {
	type SpreadsheetCreated,
	type SpreadsheetRun,
	writingRow,
} from "./spreadsheet-run.ts";

/*
 * The names the workbook uses → records of the clinic. A name the clinic
 * already has (accents and case ignored) is reused; the others are created
 * through the same use cases the screens call.
 */

/** Ids by `searchKey` of the name. */
export type IdsByKey = Map<string, string>;

export interface SpreadsheetRegistry {
	partners: IdsByKey;
	procedures: IdsByKey;
	paymentMethods: IdsByKey;
	patients: IdsByKey;
	payers: IdsByKey;
}

function keyed(records: readonly { id: string; name: string }[]): IdsByKey {
	return new Map(records.map((record) => [searchKey(record.name), record.id]));
}

/** Creates the names the clinic does not have yet and answers every id by key. */
async function ensureNames(
	run: SpreadsheetRun,
	list: {
		names: readonly string[];
		existing: readonly { id: string; name: string }[];
		counter: keyof SpreadsheetCreated;
		/** The sheet a refusal is reported under. */
		sheet: string;
	},
	create: (name: string) => Promise<{ id: string }>,
): Promise<IdsByKey> {
	const ids = keyed(list.existing);
	for (const name of list.names) {
		if (ids.has(searchKey(name))) continue;
		const made = await writingRow(run, { sheet: list.sheet, row: null }, () =>
			create(name),
		);
		if (!made) continue;
		ids.set(searchKey(name), made.id);
		run.created[list.counter] += 1;
	}
	return ids;
}

async function ensurePartners(run: SpreadsheetRun): Promise<IdsByKey> {
	const { tx, context, plan } = run;
	const rates = new Map(
		plan.parameters.partners.map((partner) => [
			partner.name,
			partner.commissionRateBps,
		]),
	);
	const list = {
		names: [...rates.keys()],
		existing: await tx.partners.list(context.clinic.id),
		counter: "partners" as const,
		sheet: PARAMETERS_SHEET,
	};
	return ensureNames(run, list, (name) =>
		createPartner(tx, context, { name, commissionRateBps: rates.get(name) }),
	);
}

/** The one patient of the clinic with that name, registering it when there is none. */
async function patientIdFor(
	run: SpreadsheetRun,
	person: PlannedPerson,
): Promise<string> {
	const result = await createPatient(run.tx, run.context, { name: person.name });
	if (result.status === "created") {
		run.created.patients += 1;
		return result.id;
	}
	const [only, ...others] = result.matches;
	if (!only || others.length > 0) {
		throw new DomainError(
			"invalid",
			"a clínica já tem mais de um paciente com esse nome: não dá para saber qual é",
		);
	}
	return only.id;
}

async function ensurePatients(run: SpreadsheetRun): Promise<IdsByKey> {
	const ids: IdsByKey = new Map();
	for (const person of run.plan.patients) {
		const origin = { sheet: person.sheet, row: person.row };
		const id = await writingRow(run, origin, () => patientIdFor(run, person));
		if (id) ids.set(person.key, id);
	}
	return ids;
}

/**
 * Makes sure the clinic has every partner, procedure, payment method, payer
 * and patient the plan names, and answers their ids.
 *
 * Example: `(await ensureRegistry(run)).patients.get("paciente teste")`.
 */
export async function ensureRegistry(
	run: SpreadsheetRun,
): Promise<SpreadsheetRegistry> {
	const { tx, context, plan } = run;
	const clinicId = context.clinic.id;
	const listed = (
		names: readonly string[],
		existing: readonly { id: string; name: string }[],
		counter: keyof SpreadsheetCreated,
		sheet: string = PARAMETERS_SHEET,
	) => ({ names, existing, counter, sheet });
	const payerNames = plan.payers.map((payer) => payer.name);
	return {
		partners: await ensurePartners(run),
		procedures: await ensureNames(
			run,
			listed(plan.procedures, await tx.procedures.list(clinicId), "procedures"),
			(name) => createProcedure(tx, context, { name }),
		),
		paymentMethods: await ensureNames(
			run,
			listed(
				plan.paymentMethods,
				await tx.paymentMethods.list(clinicId),
				"paymentMethods",
			),
			(name) => createPaymentMethod(tx, context, { name }),
		),
		payers: await ensureNames(
			run,
			listed(payerNames, await tx.payers.list(clinicId), "payers", APPOINTMENTS_SHEET),
			(name) => createPayer(tx, context, { name }),
		),
		patients: await ensurePatients(run),
	};
}
