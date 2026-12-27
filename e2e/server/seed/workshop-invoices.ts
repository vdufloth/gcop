import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-notas" needs beyond the common registrations:
 * nothing, each test creates what it invoices.
 *
 * Example: `await seedInvoicesWorkshop(kit, context, registry)`.
 */
export async function seedInvoicesWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
