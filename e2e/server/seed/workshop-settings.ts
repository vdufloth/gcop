import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-cadastros" needs beyond the common registrations.
 *
 * Example: `await seedSettingsWorkshop(kit, context, registry)`.
 */
export async function seedSettingsWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
