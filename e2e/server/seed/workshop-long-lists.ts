import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createFollowUp } from "../../../src/core/use-cases/follow-ups.ts";
import {
	OPEN_APPOINTMENTS,
	OPEN_PATIENT,
	PENDING_APPOINTMENTS,
	PENDING_PATIENT,
} from "../../support/appointment-workshop-data.ts";
import {
	CLOSED_FOLLOW_UPS,
	CLOSED_PATIENT,
	OLDEST_CLOSED_PATIENT,
} from "../../support/follow-up-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";
import { seedAppointments } from "./seeded-appointments.ts";

/**
 * What the workshop "oficina-listas" needs beyond the common registrations:
 * more open appointments than the "Em aberto" screen shows at first, more invoices
 * to issue than their list does, and more than two pages of closed follow-ups.
 *
 * Example: `await seedLongListsWorkshop(kit, context, registry)`.
 */
export async function seedLongListsWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	await seedAppointments(
		kit.repos,
		context,
		registry,
		[OPEN_PATIENT],
		OPEN_APPOINTMENTS,
	);
	await seedAppointments(
		kit.repos,
		context,
		registry,
		[PENDING_PATIENT],
		PENDING_APPOINTMENTS,
	);
	await seedClosedFollowUps(kit.repos, context);
}

/** The oldest first. Written by the repository: no use case closes one without a day. */
async function seedClosedFollowUps(
	repos: SeedKit["repos"],
	context: ClinicContext,
): Promise<void> {
	const oldest = await seedPatient(repos, context, { name: OLDEST_CLOSED_PATIENT });
	const patient = await seedPatient(repos, context, { name: CLOSED_PATIENT });
	const { dated, undated } = CLOSED_FOLLOW_UPS;
	for (let index = 0; index < undated + dated; index += 1) {
		const { id } = await createFollowUp(repos, context, {
			patientId: index === 0 ? oldest : patient,
			dueDate: "2027-01-05",
		});
		const day = String(1 + (index % 28)).padStart(2, "0");
		await repos.followUps.update(
			context.clinic.id,
			id,
			{
				dueDate: "2027-01-05",
				status: index % 2 === 0 ? "attended" : "dropped",
				closedOn: index < undated ? null : `2027-02-${day}`,
				notes: null,
			},
			1,
		);
	}
}
