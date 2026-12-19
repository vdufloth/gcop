import {
	type AnyColumn,
	and,
	asc,
	between,
	desc,
	eq,
	gt,
	type SQL,
	sql,
} from "drizzle-orm";
import type {
	EntryFilter,
	EntryListItem,
	EntryRepository,
} from "../../../core/ports/entry.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import {
	entries,
	followUps,
	partners,
	patients,
	payers,
	procedures,
	receipts,
} from "../schema.ts";

const columns = {
	id: entries.id,
	kind: entries.kind,
	date: entries.date,
	patientId: entries.patientId,
	payerId: entries.payerId,
	procedureId: entries.procedureId,
	description: entries.description,
	durationMinutes: entries.durationMinutes,
	partnerId: entries.partnerId,
	amountCents: entries.amountCents,
	hasInvoice: entries.hasInvoice,
	taxRateBps: entries.taxRateBps,
	commissionRateBps: entries.commissionRateBps,
	materialCents: entries.materialCents,
	notes: entries.notes,
};

const receivedCents = sql<number>`coalesce(sum(${receipts.amountCents}), 0)`.mapWith(
	Number,
);

const listItemColumns = {
	...columns,
	patientName: patients.name,
	payerName: payers.name,
	procedureName: procedures.name,
	partnerName: partners.name,
	receivedCents,
};

/** The conditions of a filter, always starting with the clinic. */
function conditionsOf(clinicId: string, filter: Omit<EntryFilter, "order">): SQL[] {
	const conditions: SQL[] = [eq(entries.clinicId, clinicId)];
	if (filter.from !== undefined && filter.to !== undefined) {
		conditions.push(between(entries.date, filter.from, filter.to));
	}
	if (filter.kind !== undefined) conditions.push(eq(entries.kind, filter.kind));
	if (filter.partnerId !== undefined) {
		conditions.push(eq(entries.partnerId, filter.partnerId));
	}
	if (filter.patientId !== undefined) {
		conditions.push(eq(entries.patientId, filter.patientId));
	}
	if (filter.payerId !== undefined)
		conditions.push(eq(entries.payerId, filter.payerId));
	return conditions;
}

/**
 * Entries with the names they point to and the sum of their receipts. Every
 * joined table is matched on the clinic too, and grouped by its key so the
 * query is valid on databases stricter than SQLite.
 */
function selectListItems(db: Db, conditions: SQL[]) {
	const sameClinic = (table: { clinicId: AnyColumn }) =>
		eq(table.clinicId, entries.clinicId);
	return db
		.select(listItemColumns)
		.from(entries)
		.leftJoin(patients, and(eq(patients.id, entries.patientId), sameClinic(patients)))
		.leftJoin(payers, and(eq(payers.id, entries.payerId), sameClinic(payers)))
		.leftJoin(
			procedures,
			and(eq(procedures.id, entries.procedureId), sameClinic(procedures)),
		)
		.leftJoin(partners, and(eq(partners.id, entries.partnerId), sameClinic(partners)))
		.leftJoin(receipts, and(eq(receipts.entryId, entries.id), sameClinic(receipts)))
		.where(and(...conditions))
		.groupBy(entries.id, patients.id, payers.id, procedures.id, partners.id);
}

export function createEntryRepository(db: Db): EntryRepository {
	const byId = (clinicId: string, entryId: string) =>
		and(eq(entries.clinicId, clinicId), eq(entries.id, entryId));

	return {
		async insert(clinicId, entry) {
			await db.insert(entries).values({ ...entry, clinicId });
		},
		async findById(clinicId, entryId) {
			const [row] = await db
				.select(columns)
				.from(entries)
				.where(byId(clinicId, entryId));
			return row ?? null;
		},
		async findListItem(clinicId, entryId) {
			const conditions = [...conditionsOf(clinicId, {}), eq(entries.id, entryId)];
			const [row]: EntryListItem[] = await selectListItems(db, conditions);
			return row ?? null;
		},
		async list(clinicId, filter) {
			const direction = filter.order === "newest" ? desc : asc;
			const query = selectListItems(db, conditionsOf(clinicId, filter));
			const filtered = filter.withBalance
				? query.having(gt(entries.amountCents, receivedCents))
				: query;
			return filtered.orderBy(direction(entries.date), direction(entries.id));
		},
		async update(clinicId, entryId, changes) {
			await db.update(entries).set(changes).where(byId(clinicId, entryId));
		},
		async delete(clinicId, entryId) {
			await rejecting(
				"foreignKey",
				"Este lançamento tem recebimentos ou retornos vinculados. Exclua-os antes de excluir o lançamento.",
				() => db.delete(entries).where(byId(clinicId, entryId)),
			);
		},
		async countFollowUps(clinicId, entryId) {
			return db.$count(
				followUps,
				and(eq(followUps.clinicId, clinicId), eq(followUps.entryId, entryId)),
			);
		},
		async listWithReceived(clinicId, from, to) {
			return db
				.select({
					id: entries.id,
					kind: entries.kind,
					date: entries.date,
					partnerId: entries.partnerId,
					amountCents: entries.amountCents,
					hasInvoice: entries.hasInvoice,
					taxRateBps: entries.taxRateBps,
					commissionRateBps: entries.commissionRateBps,
					materialCents: entries.materialCents,
					receivedCents,
				})
				.from(entries)
				.leftJoin(
					receipts,
					and(
						eq(receipts.entryId, entries.id),
						eq(receipts.clinicId, entries.clinicId),
					),
				)
				.where(and(eq(entries.clinicId, clinicId), between(entries.date, from, to)))
				.groupBy(entries.id);
		},
	};
}
