import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createEntry } from "../../../src/core/use-cases/entries.ts";
import { createPayer } from "../../../src/core/use-cases/payers.ts";
import { BUSY_PAYER, BUSY_PAYER_MONTHS } from "../../support/entry-workshop-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-contratos" needs beyond the common registrations.
 *
 * Example: `await seedContractsWorkshop(kit, context, registry)`.
 */
export async function seedContractsWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {
	// One payer with six entries: its card shows five and offers "Ver todos".
	const payer = await createPayer(kit.repos, context, { name: BUSY_PAYER });
	for (const month of BUSY_PAYER_MONTHS) {
		await createEntry(kit.repos, context, {
			kind: "contract",
			payerId: payer.id,
			description: `Horas de ${month}`,
			date: `${month}-10`,
			partnerId: null,
			amountCents: 100000,
			hasInvoice: false,
		});
	}
}
