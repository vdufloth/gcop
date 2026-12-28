import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createOtherRevenue } from "../../../src/core/use-cases/other-revenues.ts";
import { SEEDED_EXPECTED, SEEDED_MONTH } from "../../support/revenue-screen.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-receitas" needs beyond the common registrations
 * (the payer "Prefeitura Exemplo" is one of them): enough still to arrive to push
 * the month off a phone's first screen, and a month with one receipt.
 *
 * Example: `await seedOtherRevenueWorkshop(kit, context, registry)`.
 */
export async function seedOtherRevenueWorkshop(
	{ repos }: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	const common = { payerId: registry.payer, amountCents: 30_000, hasInvoice: false };
	for (let index = 0; index < SEEDED_EXPECTED; index += 1) {
		await createOtherRevenue(repos, context, {
			...common,
			description: `Horas previstas ${index + 1}`,
			expectedDate: `2027-06-0${index + 1}`,
		});
	}
	await createOtherRevenue(repos, context, {
		...common,
		description: "Horas recebidas",
		date: `${SEEDED_MONTH}-05`,
		paymentMethodId: registry.pix,
	});
}
