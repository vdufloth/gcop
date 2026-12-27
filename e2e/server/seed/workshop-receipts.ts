import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createOtherRevenue } from "../../../src/core/use-cases/other-revenues.ts";
import {
	CASH_APPOINTMENTS,
	CASH_PATIENTS,
	CASH_REVENUE,
	LONG_APPOINTMENTS,
	LONG_PATIENTS,
	WIDE_APPOINTMENTS,
	WIDE_PATIENTS,
} from "../../support/appointment-workshop-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";
import { seedAppointments } from "./seeded-appointments.ts";

/**
 * What the workshop "oficina-recebimentos" needs beyond the common registrations.
 *
 * Example: `await seedReceiptsWorkshop(kit, context, registry)`.
 */
export async function seedReceiptsWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	// A month of its own for the receipt list and its totals; no test writes to it.
	await seedAppointments(
		kit.repos,
		context,
		registry,
		CASH_PATIENTS,
		CASH_APPOINTMENTS,
	);
	await createOtherRevenue(kit.repos, context, {
		payerId: registry.payer,
		description: CASH_REVENUE.description,
		date: CASH_REVENUE.receipt.date,
		amountCents: CASH_REVENUE.receipt.amount,
		hasInvoice: CASH_REVENUE.invoice,
	});
	// A month longer than the list's first step, for "Mostrar mais".
	await seedAppointments(
		kit.repos,
		context,
		registry,
		LONG_PATIENTS,
		LONG_APPOINTMENTS,
	);
	// The widest rows the table must hold without cutting anything.
	await seedAppointments(
		kit.repos,
		context,
		registry,
		WIDE_PATIENTS,
		WIDE_APPOINTMENTS,
	);
}
