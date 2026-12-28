import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createExpense } from "../../../src/core/use-cases/expenses.ts";
import { createFollowUp } from "../../../src/core/use-cases/follow-ups.ts";
import { createOtherRevenue } from "../../../src/core/use-cases/other-revenues.ts";
import { createPartner } from "../../../src/core/use-cases/partners.ts";
import { createPayer } from "../../../src/core/use-cases/payers.ts";
import { createPaymentMethod } from "../../../src/core/use-cases/payment-methods.ts";
import { createProcedure } from "../../../src/core/use-cases/procedures.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import { LONG_NAMES, ORDINARY_NAMES } from "../../support/long-names-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

const DAY = "2027-03-12";
/** R$ 987.654,32: as wide as the money columns get. */
const WIDE_AMOUNT = 98_765_432;

/**
 * What the workshop "oficina-nomes" needs: names without a space in every
 * column of text, with wide amounts, beside a row of ordinary names.
 *
 * Example: `await seedLongNamesWorkshop(kit, context, registry)`.
 */
export async function seedLongNamesWorkshop(
	{ repos }: SeedKit,
	context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {
	const long = await seedVisit(repos, context, LONG_NAMES, WIDE_AMOUNT);
	await seedVisit(repos, context, ORDINARY_NAMES, 28_000);
	const payer = await createPayer(repos, context, { name: LONG_NAMES.payer });
	await createOtherRevenue(repos, context, {
		payerId: payer.id,
		description: LONG_NAMES.description,
		date: DAY,
		amountCents: WIDE_AMOUNT,
		paymentMethodId: long.methodId,
		partnerId: long.partnerId,
		hasInvoice: true,
	});
	// The same still to arrive, partly invoiced.
	await createOtherRevenue(repos, context, {
		payerId: payer.id,
		description: LONG_NAMES.description,
		expectedDate: "2027-04-28",
		amountCents: WIDE_AMOUNT,
		hasInvoice: true,
		invoice: { issueDate: DAY, amountCents: 1_000_000 },
	});
	const [category] = await repos.chartOfAccounts.listCategories(context.clinic.id);
	if (!category) throw new Error("Seed: the clinic has no expense category.");
	await createExpense(repos, context, {
		description: LONG_NAMES.description,
		categoryId: category.id,
		dueDate: DAY,
		amountCents: WIDE_AMOUNT,
		notes: LONG_NAMES.notes,
	});
}

/** A patient with a partly paid appointment and an overdue follow-up. */
async function seedVisit(
	repos: SeedKit["repos"],
	context: ClinicContext,
	names: typeof ORDINARY_NAMES & { notes?: string },
	amountCents: number,
): Promise<{ methodId: string; partnerId: string }> {
	const patientId = await seedPatient(repos, context, {
		name: names.patient,
		guardianName: names.guardian,
		guardianPhone: "11987654321",
		birthDate: "2017-05-20",
	});
	const partner = { name: names.partner, commissionRateBps: 3750 };
	const partnerId = (await createPartner(repos, context, partner)).id;
	const procedure = { name: names.procedure, defaultAmountCents: amountCents };
	const procedureId = (await createProcedure(repos, context, procedure)).id;
	const method = await createPaymentMethod(repos, context, { name: names.method });
	const { id: appointmentId } = await createAppointment(repos, context, {
		date: DAY,
		patientId,
		procedureId,
		partnerId,
		amountCents,
		hasInvoice: true,
		materialCents: 3500,
	});
	await registerReceipt(repos, context, {
		appointmentId,
		date: DAY,
		amountCents: Math.round(amountCents / 2),
		paymentMethodId: method.id,
		notes: names.notes,
	});
	await createFollowUp(repos, context, { patientId, dueDate: "2027-01-05" });
	return { methodId: method.id, partnerId };
}
