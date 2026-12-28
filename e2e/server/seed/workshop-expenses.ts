import { randomUUID } from "node:crypto";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { ZERO_EXPENSES, ZERO_EXPENSES_MONTH } from "../../support/recurring-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-despesas" needs beyond the common registrations
 * (the default chart of accounts comes with the clinic): expenses of zero,
 * which only older versions of the app could record. Hence the repository
 * and not `createExpense`, which refuses them.
 *
 * Example: `await seedExpensesWorkshop(kit, context, registry)`.
 */
export async function seedExpensesWorkshop(
	{ repos }: SeedKit,
	context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {
	const [category] = await repos.chartOfAccounts.listCategories(context.clinic.id);
	if (!category) throw new Error("Seed: the clinic has no expense category.");
	for (const description of ZERO_EXPENSES) {
		await repos.expenses.insert(context.clinic.id, {
			id: randomUUID(),
			description,
			categoryId: category.id,
			amountCents: 0,
			dueDate: `${ZERO_EXPENSES_MONTH}-10`,
			paidDate: `${ZERO_EXPENSES_MONTH}-10`,
			seriesId: null,
			seriesMonth: null,
			notes: null,
		});
	}
}
