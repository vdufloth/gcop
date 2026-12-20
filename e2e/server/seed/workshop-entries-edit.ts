import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-edicao" needs beyond the common registrations:
 * nothing, the edit specs create their own entries.
 *
 * Example: `await seedEntriesEditWorkshop(kit, context, registry)`.
 */
export async function seedEntriesEditWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
