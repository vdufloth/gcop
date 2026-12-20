import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { CASH_ENTRIES, CASH_PATIENTS } from "../../support/entry-workshop-data.ts";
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
}
