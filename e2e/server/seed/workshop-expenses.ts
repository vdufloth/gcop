import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-despesas" needs beyond the common registrations
 * (the default chart of accounts comes with the clinic).
 *
 * Example: `await seedExpensesWorkshop(kit, context, registry)`.
 */
export async function seedExpensesWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
