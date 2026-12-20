import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createEntry } from "../../../src/core/use-cases/entries.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import {
	FROZEN_ENTRY,
	FROZEN_PATIENT,
	UNINVOICED_ENTRY,
	UNINVOICED_PATIENT,
} from "../../support/frozen-rates-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-percentuais" needs beyond the common
 * registrations: two entries created while the clinic's tax rate is still the
 * 6% it was born with. The spec raises the rate and checks they did not move;
 * through the screen there would be no way to get back an entry "from before".
 *
 * Example: `await seedFrozenRatesWorkshop(kit, context, registry)`.
 */
export async function seedFrozenRatesWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	const invoiced = await createEntry(kit.repos, context, {
		kind: "appointment",
		patientId: await seedPatient(kit.repos, context, { name: FROZEN_PATIENT }),
		procedureId: registry.cleaning,
		partnerId: registry.partnerA,
		date: FROZEN_ENTRY.date,
		amountCents: FROZEN_ENTRY.amount,
		materialCents: FROZEN_ENTRY.material,
		hasInvoice: true,
	});
	await registerReceipt(kit.repos, context, {
		entryId: invoiced.id,
		date: FROZEN_ENTRY.date,
		amountCents: FROZEN_ENTRY.received,
		paymentMethodId: registry.pix,
	});
	await createEntry(kit.repos, context, {
		kind: "appointment",
		patientId: await seedPatient(kit.repos, context, { name: UNINVOICED_PATIENT }),
		partnerId: null,
		date: UNINVOICED_ENTRY.date,
		amountCents: UNINVOICED_ENTRY.amount,
		hasInvoice: false,
	});
}
