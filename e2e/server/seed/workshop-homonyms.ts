import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createFollowUp } from "../../../src/core/use-cases/follow-ups.ts";
import { createOtherRevenue } from "../../../src/core/use-cases/other-revenues.ts";
import { createPartner } from "../../../src/core/use-cases/partners.ts";
import {
	LATE_CHARGE,
	LONG_PARTNER,
	TWIN_CHARGE,
	TWINS,
} from "../../support/homonym-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-homonimos" needs beyond the common registrations
 * (support/homonym-data.ts).
 *
 * Example: `await seedHomonymsWorkshop(kit, context, registry)`.
 */
export async function seedHomonymsWorkshop(
	{ repos }: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	const twins = [
		await seedPatient(repos, context, {
			name: TWINS[0].name,
			guardianName: "Responsável Gêmea",
			guardianPhone: "11987654321",
		}),
		await seedPatient(repos, context, {
			name: TWINS[1].name,
			birthDate: "2020-05-17",
		}),
	];
	const partner = await createPartner(repos, context, {
		name: LONG_PARTNER,
		commissionRateBps: 4000,
	});
	await createAppointment(repos, context, {
		patientId: twins[0],
		procedureId: registry.cleaning,
		date: "2027-03-01",
		amountCents: TWIN_CHARGE,
		hasInvoice: false,
	});
	await createFollowUp(repos, context, { patientId: twins[0], dueDate: "2027-03-16" });
	await createAppointment(repos, context, {
		patientId: twins[1],
		partnerId: partner.id,
		procedureId: registry.cleaning,
		date: "2027-03-17",
		amountCents: TWIN_CHARGE,
		hasInvoice: false,
	});
	await createAppointment(repos, context, {
		patientId: registry.patientDois,
		procedureId: registry.cleaning,
		date: "2027-03-20",
		amountCents: TWIN_CHARGE,
		hasInvoice: false,
	});
	await createOtherRevenue(repos, context, {
		payerId: registry.payer,
		expectedDate: LATE_CHARGE.expected,
		amountCents: LATE_CHARGE.amount,
		hasInvoice: false,
	});
}
