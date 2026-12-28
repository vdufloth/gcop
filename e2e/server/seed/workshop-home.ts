import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import {
	getClinicSettings,
	updateClinicSettings,
} from "../../../src/core/use-cases/clinic-settings.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createExpense } from "../../../src/core/use-cases/expenses.ts";
import { createFollowUp } from "../../../src/core/use-cases/follow-ups.ts";
import { createPartner } from "../../../src/core/use-cases/partners.ts";
import { setPatientActive } from "../../../src/core/use-cases/patients.ts";
import {
	HOME_ALERT_DAYS,
	HOME_APPOINTMENTS,
	HOME_EXPENSE,
	HOME_FOLLOW_UPS,
	HOME_INACTIVE_PATIENT,
	HOME_PARTNER,
} from "../../support/home-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-inicio" needs beyond the common registrations:
 * an alert window of 3 days, visits around its edges, one of a deactivated
 * patient, and very large amounts.
 *
 * Example: `await seedHomeWorkshop(kit, context, registry)`.
 */
export async function seedHomeWorkshop(
	{ repos }: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	await updateClinicSettings(repos, context, {
		...getClinicSettings(context),
		followUpAlertDays: HOME_ALERT_DAYS,
	});
	const patients = {
		teste: registry.patientTeste,
		dois: registry.patientDois,
		inativo: await seedPatient(repos, context, { name: HOME_INACTIVE_PATIENT }),
	};
	for (const { patient, dueDate } of HOME_FOLLOW_UPS) {
		await createFollowUp(repos, context, { patientId: patients[patient], dueDate });
	}
	await setPatientActive(repos, context, { id: patients.inativo, active: false });
	const partner = await createPartner(repos, context, {
		name: HOME_PARTNER,
		commissionRateBps: 4000,
	});
	for (const { patient, date, amount } of HOME_APPOINTMENTS) {
		await createAppointment(repos, context, {
			patientId: patients[patient],
			procedureId: registry.cleaning,
			date,
			partnerId: partner.id,
			amountCents: amount,
			hasInvoice: false,
		});
	}
	const categories = await repos.chartOfAccounts.listCategories(context.clinic.id);
	const rent = categories.find((category) => category.name === "Aluguel e condomínio");
	if (!rent)
		throw new Error('Seed: the default chart has no category "Aluguel e condomínio".');
	await createExpense(repos, context, {
		description: "Aluguel do prédio",
		categoryId: rent.id,
		amountCents: HOME_EXPENSE,
		dueDate: "2027-03-10",
		paidDate: "2027-03-10",
	});
}
