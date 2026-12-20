import { and, between, eq, inArray, like, or, type SQL, sql } from "drizzle-orm";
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
 * `onlyEntries` narrows the sum to the entries the caller is about to list
 * (`receiptsOfEntriesWhere`, or a plain `eq(receipts.entryId, id)`), so a month
 * does not group every receipt the clinic ever had. Without it, all of them.
 *
 * Example: `.leftJoin(received, eq(received.entryId, entries.id))`.
 */
export function receivedPerEntry(db: Db, clinicId: string, onlyEntries?: SQL) {
	return db
		.select({ entryId: receipts.entryId, totalCents: receivedSum.as("total_cents") })
		.from(receipts)
		.where(and(eq(receipts.clinicId, clinicId), onlyEntries))
		.groupBy(receipts.entryId)
		.as("received");
}

/**
 * Condition for `receivedPerEntry`: receipts of the clinic's entries that match
 * `entryConditions` (conditions on `entries` columns only).
 *
 * Example: `receiptsOfEntriesWhere(db, clinicId, [between(entries.date, from, to)])`.
 */
export function receiptsOfEntriesWhere(
	db: Db,
	clinicId: string,
	entryConditions: (SQL | undefined)[],
): SQL {
	const wanted = db
		.select({ id: entries.id })
		.from(entries)
		.where(and(eq(entries.clinicId, clinicId), ...entryConditions));
	return inArray(receipts.entryId, wanted);
}

/**
 * Condition for `receivedPerEntry`: receipts of the entries that have a receipt
 * dated within [from, to] (what a list of that period's receipts shows).
 */
export function receiptsOfEntriesPaidIn(
	db: Db,
	clinicId: string,
	period: { from: string; to: string },
): SQL {
	// The inner `receipts` is its own scope: it does not see the outer query.
	const paid = db
		.select({ entryId: receipts.entryId })
		.from(receipts)
		.where(
			and(
				eq(receipts.clinicId, clinicId),
				between(receipts.date, period.from, period.to),
			),
		);
	return inArray(receipts.entryId, paid);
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
