import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-pacientes" needs beyond the common registrations.
 *
 * Example: `await seedPatientsWorkshop(kit, context, registry)`.
 */
export async function seedPatientsWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
