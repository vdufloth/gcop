import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createOtherRevenue } from "../../../src/core/use-cases/other-revenues.ts";
import {
	CASH_ENTRIES,
	CASH_PATIENTS,
	CASH_REVENUE,
	LONG_ENTRIES,
	LONG_PATIENTS,
	WIDE_ENTRIES,
	WIDE_PATIENTS,
} from "../../support/entry-workshop-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";
import { seedEntries } from "./seeded-entries.ts";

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
	await seedEntries(kit.repos, context, registry, CASH_PATIENTS, CASH_ENTRIES);
	await createOtherRevenue(kit.repos, context, {
		payerId: registry.payer,
		description: CASH_REVENUE.description,
		date: CASH_REVENUE.receipt.date,
		amountCents: CASH_REVENUE.receipt.amount,
		hasInvoice: CASH_REVENUE.invoice,
	});
	// A month longer than the list's first step, for "Mostrar mais".
	await seedEntries(kit.repos, context, registry, LONG_PATIENTS, LONG_ENTRIES);
	// The widest rows the table must hold without cutting anything.
	await seedEntries(kit.repos, context, registry, WIDE_PATIENTS, WIDE_ENTRIES);
}
