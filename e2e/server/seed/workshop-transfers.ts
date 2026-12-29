import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import { saveClinicLogo } from "../../../src/core/use-cases/clinic-logo.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createExpenseCategory } from "../../../src/core/use-cases/expense-categories.ts";
import { createExpense } from "../../../src/core/use-cases/expenses.ts";
import { createPartner } from "../../../src/core/use-cases/partners.ts";
import { createProcedure } from "../../../src/core/use-cases/procedures.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import { pngFile } from "../../support/logo-files.ts";
import {
	LONG_MONTH,
	LONG_STATEMENT,
	PAY_MONTH,
	PAY_RECEIVED,
	PAYEES,
} from "../../support/transfer-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-repasses" needs beyond the common registrations:
 * a partner to pay per test that writes, one whose statement takes three pages,
 * a month whose Resumo takes more than one, and a logo to print on top of them.
 *
 * Example: `await seedTransfersWorkshop(kit, context, registry)`.
 */
export async function seedTransfersWorkshop(
	{ repos }: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	await saveClinicLogo(repos, context, { bytes: pngFile(240, 96, 0x40) });
	const partner = async (name: string) =>
		(await createPartner(repos, context, { name, commissionRateBps: 4000 })).id;
	const visit = async (
		partnerId: string,
		date: string,
		amountCents: number,
		materialCents = 0,
	) => {
		const { id: appointmentId } = await createAppointment(repos, context, {
			patientId: registry.patientTeste,
			procedureId: registry.cleaning,
			date,
			partnerId,
			amountCents,
			hasInvoice: false,
			materialCents,
		});
		await registerReceipt(repos, context, { appointmentId, date, amountCents });
	};
	for (const name of PAYEES) {
		await visit(await partner(name), `${PAY_MONTH}-05`, PAY_RECEIVED);
	}
	const { month, lines, received, material } = LONG_STATEMENT;
	const longId = await partner(LONG_STATEMENT.partner);
	for (let line = 0; line < lines; line += 1) {
		const day = String(1 + (line % 28)).padStart(2, "0");
		await visit(longId, `${month}-${day}`, received, material);
	}
	await seedLongMonth(repos, context, registry);
}

/** Before the month the partners are paid for, so it changes nothing of theirs. */
async function seedLongMonth(
	repos: SeedKit["repos"],
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	const { month, amount } = LONG_MONTH;
	for (const name of LONG_MONTH.procedures) {
		const { id: procedureId } = await createProcedure(repos, context, { name });
		await createAppointment(repos, context, {
			patientId: registry.patientTeste,
			procedureId,
			date: `${month}-05`,
			partnerId: null,
			amountCents: amount,
			hasInvoice: false,
			materialCents: 0,
		});
	}
	const [group] = await repos.chartOfAccounts.listGroups(context.clinic.id);
	if (!group) throw new Error("Seed: the clinic has no expense group.");
	for (const name of LONG_MONTH.categories) {
		const { id: categoryId } = await createExpenseCategory(repos, context, {
			name,
			groupId: group.id,
		});
		await createExpense(repos, context, {
			description: name,
			categoryId,
			amountCents: amount,
			dueDate: `${month}-10`,
		});
	}
}
