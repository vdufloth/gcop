import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-custos" needs beyond the common registrations.
 *
 * Example: `await seedFixedCostsWorkshop(kit, context, registry)`.
 */
export async function seedFixedCostsWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
