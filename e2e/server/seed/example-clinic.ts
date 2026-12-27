import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import {
	createEntry,
	getEntry,
	updateEntry,
} from "../../../src/core/use-cases/entries.ts";
import { createExpenseSeries } from "../../../src/core/use-cases/expense-series.ts";
import {
	createExpense,
	payExpense,
	updateExpense,
} from "../../../src/core/use-cases/expenses.ts";
import {
	createFollowUp,
	updateFollowUp,
} from "../../../src/core/use-cases/follow-ups.ts";
import { createInvoice } from "../../../src/core/use-cases/invoices.ts";
import {
	createOtherRevenue,
	receiveOtherRevenue,
} from "../../../src/core/use-cases/other-revenues.ts";
import {
	createPartner,
	setPartnerActive,
} from "../../../src/core/use-cases/partners.ts";
import { setPatientActive } from "../../../src/core/use-cases/patients.ts";
import { createPayer } from "../../../src/core/use-cases/payers.ts";
import { createPaymentMethod } from "../../../src/core/use-cases/payment-methods.ts";
import { createProcedure } from "../../../src/core/use-cases/procedures.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import {
	CLINIC,
	ENTRIES,
	EXPENSE_SERIES,
	FOLLOW_UPS,
	INVOICES,
	type ModelEntry,
	type ModelFollowUp,
	type ModelRevenue,
	ONE_OFF_EXPENSES,
	OTHER_CLINIC,
	OTHER_CLINIC_DATA,
	OTHER_REVENUES,
	PARTNERS,
	PATIENTS,
	PAYER,
	PAYMENT_METHODS,
	PROCEDURES,
	TODAY,
} from "../../model/dataset.ts";
import { MAIN_USER, OTHER_USER } from "../../support/accounts.ts";
import { type SeedKit, seedPatient } from "./seed-kit.ts";

/*
 * Writes model/dataset.ts into the clinic "exemplo", and a little data into
 * the clinic "outra" (another user's), through the real use cases.
 */

type Repos = SeedKit["repos"];
/** Ids by "<kind>:<key or name>", for example "partner:A" or "procedure:Limpeza". */
type Ids = Map<string, string>;

function idOf(ids: Ids, key: string): string {
	const id = ids.get(key);
	if (!id) throw new Error(`Seed: nothing registered as "${key}".`);
	return id;
}

async function seedRegistry(repos: Repos, context: ClinicContext): Promise<Ids> {
	const ids: Ids = new Map();
	for (const { key, name, rateBps } of PARTNERS) {
		const partner = await createPartner(repos, context, {
			name,
			commissionRateBps: rateBps,
		});
		ids.set(`partner:${key}`, partner.id);
	}
	for (const name of PROCEDURES) {
		ids.set(`procedure:${name}`, (await createProcedure(repos, context, { name })).id);
	}
	for (const name of PAYMENT_METHODS) {
		ids.set(`method:${name}`, (await createPaymentMethod(repos, context, { name })).id);
	}
	ids.set("payer", (await createPayer(repos, context, { name: PAYER })).id);
	for (const { key, active: _active, ...patient } of PATIENTS) {
		ids.set(`patient:${key}`, await seedPatient(repos, context, patient));
	}
	return ids;
}

/** The use-case input of an entry with the given partner and invoice flag. */
function entryInput(
	ids: Ids,
	entry: ModelEntry,
	terms: { partner: string | null; invoice: boolean },
) {
	const procedureId = entry.procedure
		? idOf(ids, `procedure:${entry.procedure}`)
		: null;
	return {
		patientId: idOf(ids, `patient:${entry.patient}`),
		procedureId,
		date: entry.date,
		partnerId: terms.partner ? idOf(ids, `partner:${terms.partner}`) : null,
		amountCents: entry.amount,
		hasInvoice: terms.invoice,
		materialCents: entry.material,
		commissionRateBps: entry.typedCommissionBps,
	};
}

async function seedEntry(
	repos: Repos,
	context: ClinicContext,
	ids: Ids,
	entry: ModelEntry,
): Promise<void> {
	const { id } = await createEntry(repos, context, entryInput(ids, entry, entry));
	ids.set(`entry:${entry.key}`, id);
	for (const [index, receipt] of entry.receipts.entries()) {
		await registerReceipt(repos, context, {
			entryId: id,
			date: receipt.date,
			amountCents: receipt.amount,
			paymentMethodId: receipt.method ? idOf(ids, `method:${receipt.method}`) : null,
		});
		if (index !== 0 || !entry.editAfterFirstReceipt) continue;
		const saved = await getEntry(repos, context, { id });
		const edited = entryInput(ids, entry, entry.editAfterFirstReceipt);
		await updateEntry(repos, context, { id, version: saved.entry.version, ...edited });
	}
}

/**
 * Other revenue: registered as received, or expected and, when the model has
 * both dates, received later.
 */
async function seedRevenue(
	repos: Repos,
	context: ClinicContext,
	ids: Ids,
	revenue: ModelRevenue,
): Promise<void> {
	const { partner } = revenue.terms;
	const paymentMethodId = revenue.method ? idOf(ids, `method:${revenue.method}`) : null;
	const { id } = await createOtherRevenue(repos, context, {
		payerId: idOf(ids, "payer"),
		description: revenue.description,
		date: revenue.expected ? null : revenue.date,
		expectedDate: revenue.expected,
		amountCents: revenue.amount,
		paymentMethodId,
		partnerId: partner ? idOf(ids, `partner:${partner}`) : null,
		hasInvoice: revenue.terms.invoice,
	});
	ids.set(`revenue:${revenue.key}`, id);
	if (revenue.expected === null || revenue.date === null) return;
	await receiveOtherRevenue(repos, context, {
		id,
		version: 1,
		date: revenue.date,
		amountCents: revenue.amount,
		paymentMethodId,
	});
}

/** The invoices, each for the entry or the other revenue its key names. */
async function seedInvoices(
	repos: Repos,
	context: ClinicContext,
	ids: Ids,
): Promise<void> {
	for (const invoice of INVOICES) {
		const entryId = ids.get(`entry:${invoice.of}`);
		const source = entryId
			? { of: "entry", entryId }
			: { of: "other", revenueId: idOf(ids, `revenue:${invoice.of}`) };
		await createInvoice(repos, context, {
			source,
			issueDate: invoice.issued,
			amountCents: invoice.amount,
			number: invoice.number,
		});
	}
}

async function categoryIds(repos: Repos, context: ClinicContext): Promise<Ids> {
	const categories = await repos.chartOfAccounts.listCategories(context.clinic.id);
	return new Map(
		categories.map((category) => [`category:${category.name}`, category.id]),
	);
}

/**
 * Expenses: each recurring one through "Nova despesa → repete todo mês", its
 * months up to `paidThrough` paid on their due date and the `changed` months
 * edited on their own; then the one-off expenses.
 */
async function seedExpenses(repos: Repos, context: ClinicContext): Promise<void> {
	const ids = await categoryIds(repos, context);
	for (const series of EXPENSE_SERIES) {
		const { id } = await createExpenseSeries(repos, context, {
			description: series.description,
			categoryId: idOf(ids, `category:${series.category}`),
			amountCents: series.amount,
			dueDay: series.dueDay,
			startMonth: series.from,
			endMonth: series.until,
		});
		for (const expense of await repos.expenses.listOfSeries(context.clinic.id, id)) {
			const month = expense.seriesMonth ?? "";
			const amountCents = series.changed[month] ?? expense.amountCents;
			let version = expense.version;
			if (amountCents !== expense.amountCents) {
				await updateExpense(repos, context, {
					id: expense.id,
					version,
					description: expense.description,
					categoryId: expense.categoryId,
					amountCents,
					dueDate: expense.dueDate,
				});
				version += 1;
			}
			if (series.paidThrough === null || month > series.paidThrough) continue;
			await payExpense(repos, context, {
				id: expense.id,
				version,
				paidDate: expense.dueDate,
				amountCents,
			});
		}
	}
	for (const expense of ONE_OFF_EXPENSES) {
		await createExpense(repos, context, {
			description: expense.description,
			categoryId: idOf(ids, `category:${expense.category}`),
			amountCents: expense.amount,
			dueDate: expense.due,
			paidDate: expense.paid,
		});
	}
}

async function seedFollowUp(
	repos: Repos,
	context: ClinicContext,
	ids: Ids,
	followUp: ModelFollowUp,
): Promise<void> {
	const { dueDate, notes } = followUp;
	const done = followUp.status === "attended" || followUp.status === "dropped";
	const origin = followUp.entry
		? { entryId: idOf(ids, `entry:${followUp.entry}`) }
		: { patientId: idOf(ids, `patient:${followUp.patient}`) };
	const status = done ? "unscheduled" : followUp.status;
	const { id } = await createFollowUp(repos, context, {
		...origin,
		dueDate,
		status,
		notes,
	});
	if (!done) return;
	// A follow-up is born open; it is closed by an edit, as on the screen.
	await updateFollowUp(repos, context, {
		id,
		version: 1,
		dueDate,
		status: followUp.status,
		notes,
	});
}

/** Deactivations come last: an inactive partner or patient takes no new records. */
async function deactivate(
	repos: Repos,
	context: ClinicContext,
	ids: Ids,
): Promise<void> {
	for (const partner of PARTNERS.filter((each) => !each.active)) {
		await setPartnerActive(repos, context, {
			id: idOf(ids, `partner:${partner.key}`),
			active: false,
		});
	}
	for (const patient of PATIENTS.filter((each) => !each.active)) {
		await setPatientActive(repos, context, {
			id: idOf(ids, `patient:${patient.key}`),
			active: false,
		});
	}
}

async function seedOtherClinic(kit: SeedKit): Promise<void> {
	const context = await kit.openClinic(OTHER_CLINIC, OTHER_USER);
	const partner = await createPartner(kit.repos, context, {
		name: OTHER_CLINIC_DATA.partner,
		commissionRateBps: 5000,
	});
	const patientId = await seedPatient(kit.repos, context, {
		name: OTHER_CLINIC_DATA.patient,
	});
	await createEntry(kit.repos, context, {
		patientId,
		date: TODAY,
		partnerId: partner.id,
		amountCents: OTHER_CLINIC_DATA.entryAmount,
		hasInvoice: false,
	});
}

/** Example: `await seedExampleClinics(kit)`. */
export async function seedExampleClinics(kit: SeedKit): Promise<void> {
	const context = await kit.openClinic(CLINIC, MAIN_USER);
	if (context.today !== TODAY) {
		throw new Error(`Seed: today is ${context.today}; the dataset expects ${TODAY}.`);
	}
	const ids = await seedRegistry(kit.repos, context);
	for (const entry of ENTRIES) await seedEntry(kit.repos, context, ids, entry);
	for (const revenue of OTHER_REVENUES) {
		await seedRevenue(kit.repos, context, ids, revenue);
	}
	await seedInvoices(kit.repos, context, ids);
	await seedExpenses(kit.repos, context);
	for (const followUp of FOLLOW_UPS)
		await seedFollowUp(kit.repos, context, ids, followUp);
	await deactivate(kit.repos, context, ids);
	await seedOtherClinic(kit);
}
