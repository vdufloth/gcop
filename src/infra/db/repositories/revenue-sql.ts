import { and, eq, like, or, type SQL, sql } from "drizzle-orm";
import type { Db } from "../client.ts";
import {
	entries,
	partners,
	patients,
	payers,
	procedures,
	receipts,
} from "../schema.ts";

/*
 * SQL pieces shared by the entry and the receipt repositories: how an entry
 * joins the records it points to (always within the same clinic) and how the
 * total received is summed. Kept in one place so the two never disagree.
 */

/** The one raw SQL expression allowed (see docs/ai/arquitetura.md). */
export const receivedSum =
	sql<number>`coalesce(sum(${receipts.amountCents}), 0)`.mapWith(Number);

/** Join conditions from an entry to what it points to, clinic included. */
export const entryJoins = {
	patient: and(
		eq(patients.id, entries.patientId),
		eq(patients.clinicId, entries.clinicId),
	),
	payer: and(eq(payers.id, entries.payerId), eq(payers.clinicId, entries.clinicId)),
	procedure: and(
		eq(procedures.id, entries.procedureId),
		eq(procedures.clinicId, entries.clinicId),
	),
	partner: and(
		eq(partners.id, entries.partnerId),
		eq(partners.clinicId, entries.clinicId),
	),
};

/** Names an entry is listed with; needs the `entryJoins` patient, payer and procedure. */
export const entryNameColumns = {
	patientName: patients.name,
	payerName: payers.name,
	procedureName: procedures.name,
};

/**
 * Total received per entry of one clinic, as a subquery to left-join on
 * `entryId`. An entry without receipts has no row: read `totalCents` as 0.
 *
 * Example: `.leftJoin(received, eq(received.entryId, entries.id))`.
 */
export function receivedPerEntry(db: Db, clinicId: string) {
	return db
		.select({ entryId: receipts.entryId, totalCents: receivedSum.as("total_cents") })
		.from(receipts)
		.where(eq(receipts.clinicId, clinicId))
		.groupBy(receipts.entryId)
		.as("received");
}

/**
 * Patient or payer whose normalized name contains `nameTerm` (from
 * `searchKey`: only [a-z0-9 ], so there are no LIKE wildcards to escape).
 * Undefined when the term is empty. Needs the patient and payer joins.
 */
export function billedToLike(nameTerm: string | undefined): SQL | undefined {
	if (!nameTerm) return undefined;
	const pattern = `%${nameTerm}%`;
	return or(like(patients.searchName, pattern), like(payers.nameKey, pattern));
}
