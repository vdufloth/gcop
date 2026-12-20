import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { FILTER_ENTRIES, FILTER_PATIENTS } from "../../support/entry-workshop-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";
import { seedEntries } from "./seeded-entries.ts";

/**
 * What the workshop "oficina-lancamentos" needs beyond the common registrations.
 *
 * Example: `await seedEntriesWorkshop(kit, context, registry)`.
 */
export async function seedEntriesWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	// A month of its own for the list filters and totals; no test writes to it.
	await seedEntries(kit.repos, context, registry, FILTER_PATIENTS, FILTER_ENTRIES);
}
