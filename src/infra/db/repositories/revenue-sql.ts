import { and, between, eq, inArray, like, type SQL, sql } from "drizzle-orm";
import type { Db } from "../client.ts";
import { appointments, partners, patients, procedures, receipts } from "../schema.ts";

/*
 * SQL pieces shared by the appointment and the receipt repositories: how an appointment
 * joins the records it points to (always within the same clinic) and how the
 * total received is summed. Kept in one place so the two never disagree.
 */

/** The one raw SQL expression allowed (see docs/ai/arquitetura.md). */
export const receivedSum =
	sql<number>`coalesce(sum(${receipts.amountCents}), 0)`.mapWith(Number);

/** Join conditions from an appointment to what it points to, clinic included. */
export const appointmentJoins = {
	patient: and(
		eq(patients.id, appointments.patientId),
		eq(patients.clinicId, appointments.clinicId),
	),
	procedure: and(
		eq(procedures.id, appointments.procedureId),
		eq(procedures.clinicId, appointments.clinicId),
	),
	partner: and(
		eq(partners.id, appointments.partnerId),
		eq(partners.clinicId, appointments.clinicId),
	),
};

/** Names an appointment is listed with; needs the `appointmentJoins` patient and procedure. */
export const appointmentNameColumns = {
	patientName: patients.name,
	procedureName: procedures.name,
};

/**
 * Total received per appointment of one clinic, as a subquery to left-join on
 * `appointmentId`. An appointment without receipts has no row: read `totalCents` as 0.
 *
 * `onlyAppointments` narrows the sum to the appointments the caller is about to list
 * (`receiptsOfAppointmentsWhere`, or a plain `eq(receipts.appointmentId, id)`), so a month
 * does not group every receipt the clinic ever had. Without it, all of them.
 *
 * Example: `.leftJoin(received, eq(received.appointmentId, appointments.id))`.
 */
export function receivedPerAppointment(
	db: Db,
	clinicId: string,
	onlyAppointments?: SQL,
) {
	return db
		.select({
			appointmentId: receipts.appointmentId,
			totalCents: receivedSum.as("total_cents"),
		})
		.from(receipts)
		.where(and(eq(receipts.clinicId, clinicId), onlyAppointments))
		.groupBy(receipts.appointmentId)
		.as("received");
}

/**
 * Condition for `receivedPerAppointment`: receipts of the clinic's appointments that match
 * `appointmentConditions` (conditions on `appointments` columns only).
 *
 * Example: `receiptsOfAppointmentsWhere(db, clinicId, [between(appointments.date, from, to)])`.
 */
export function receiptsOfAppointmentsWhere(
	db: Db,
	clinicId: string,
	appointmentConditions: (SQL | undefined)[],
): SQL {
	const wanted = db
		.select({ id: appointments.id })
		.from(appointments)
		.where(and(eq(appointments.clinicId, clinicId), ...appointmentConditions));
	return inArray(receipts.appointmentId, wanted);
}

/**
 * Condition for `receivedPerAppointment`: receipts of the appointments that have a receipt
 * dated within [from, to] (what a list of that period's receipts shows).
 */
export function receiptsOfAppointmentsPaidIn(
	db: Db,
	clinicId: string,
	period: { from: string; to: string },
): SQL {
	// The inner `receipts` is its own scope: it does not see the outer query.
	const paid = db
		.select({ appointmentId: receipts.appointmentId })
		.from(receipts)
		.where(
			and(
				eq(receipts.clinicId, clinicId),
				between(receipts.date, period.from, period.to),
			),
		);
	return inArray(receipts.appointmentId, paid);
}

/**
 * Patient whose normalized name contains `nameTerm` (from `searchKey`: only
 * [a-z0-9 ], so there are no LIKE wildcards to escape). Undefined when the
 * term is empty. Needs the patient join.
 */
export function patientLike(nameTerm: string | undefined): SQL | undefined {
	return nameTerm ? like(patients.searchName, `%${nameTerm}%`) : undefined;
}
