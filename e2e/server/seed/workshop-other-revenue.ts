import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-receitas" needs beyond the common registrations
 * (the payer "Prefeitura Exemplo" is one of them).
 *
 * Example: `await seedOtherRevenueWorkshop(kit, context, registry)`.
 */
export async function seedOtherRevenueWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
