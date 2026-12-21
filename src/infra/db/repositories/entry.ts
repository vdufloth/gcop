import {
	and,
	asc,
	between,
	count,
	desc,
	eq,
	gt,
	inArray,
	isNull,
	lte,
	max,
	or,
	type SQL,
	sum,
} from "drizzle-orm";
import type {
	EntryFilter,
	EntryListItem,
	EntryRepository,
	StatementEntry,
} from "../../../core/ports/entry.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import {
	entries,
	partners,
	patients,
	payers,
	procedures,
	receipts,
} from "../schema.ts";
import {
	billedToLike,
	entryJoins,
	entryNameColumns,
	receiptsOfEntriesWhere,
	receivedPerEntry,
} from "./revenue-sql.ts";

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
	version: entries.version,
};

/** What `listForStatement` reads of an entry. */
const statementColumns = {
	id: entries.id,
	kind: entries.kind,
	date: entries.date,
	partnerId: entries.partnerId,
	procedureId: entries.procedureId,
	amountCents: entries.amountCents,
	materialCents: entries.materialCents,
};

type Received = ReturnType<typeof receivedPerEntry>;

/** Amount above what was received; an entry without receipts has no sum at all. */
function hasBalance(received: Received): SQL | undefined {
	return or(isNull(received.totalCents), gt(entries.amountCents, received.totalCents));
}

type Filter = Omit<EntryFilter, "order" | "limit">;

/** The part of a filter that reads only the entry's own columns. */
function ownConditionsOf(filter: Filter): SQL[] {
	const conditions: SQL[] = [];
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

/** The conditions of a filter, always starting with the clinic. */
function conditionsOf(
	clinicId: string,
	filter: Filter,
	received: Received,
): (SQL | undefined)[] {
	return [
		eq(entries.clinicId, clinicId),
		...ownConditionsOf(filter),
		filter.withBalance ? hasBalance(received) : undefined,
		billedToLike(filter.nameTerm),
	];
}

/**
 * The received totals a list needs: only of the entries the filter can match.
 * A filter without a condition on the entry itself (the open-balance view)
 * sums every entry of the clinic.
 */
function receivedFor(db: Db, clinicId: string, filter: Filter): Received {
	const own = ownConditionsOf(filter);
	if (own.length === 0) return receivedPerEntry(db, clinicId);
	return receivedPerEntry(db, clinicId, receiptsOfEntriesWhere(db, clinicId, own));
}

/**
 * Entries with the names they point to and the total of their receipts. Every
 * joined table is matched on the clinic too.
 */
function selectListItems(db: Db, received: Received) {
	return db
		.select({
			...columns,
			...entryNameColumns,
			partnerName: partners.name,
			receivedCents: received.totalCents,
		})
		.from(entries)
		.leftJoin(patients, entryJoins.patient)
		.leftJoin(payers, entryJoins.payer)
		.leftJoin(procedures, entryJoins.procedure)
		.leftJoin(partners, entryJoins.partner)
		.leftJoin(received, eq(received.entryId, entries.id));
}

type ListItemRow = Omit<EntryListItem, "receivedCents"> & {
	receivedCents: number | null;
};

function listItemOf(row: ListItemRow): EntryListItem {
	return { ...row, receivedCents: Number(row.receivedCents ?? 0) };
}

export function createEntryRepository(db: Db): EntryRepository {
	const byId = (clinicId: string, entryId: string) =>
		and(eq(entries.clinicId, clinicId), eq(entries.id, entryId));

	return {
		async insert(clinicId, entry) {
			await rejecting(
				"unique",
				"Este lançamento já foi gravado. Recarregue a página para conferir.",
				() => db.insert(entries).values({ ...entry, clinicId, version: 1 }),
			);
		},
		async findById(clinicId, entryId) {
			const [row] = await db
				.select(columns)
				.from(entries)
				.where(byId(clinicId, entryId));
			return row ?? null;
		},
		async findListItem(clinicId, entryId) {
			const received = receivedPerEntry(db, clinicId, eq(receipts.entryId, entryId));
			const [row] = await selectListItems(db, received).where(byId(clinicId, entryId));
			return row ? listItemOf(row) : null;
		},
		async list(clinicId, { order, limit, ...filter }) {
			const direction = order === "newest" ? desc : asc;
			const received = receivedFor(db, clinicId, filter);
			const query = selectListItems(db, received)
				.where(and(...conditionsOf(clinicId, filter, received)))
				.orderBy(direction(entries.date), direction(entries.id));
			const rows = await (limit === undefined ? query : query.limit(limit));
			return rows.map(listItemOf);
		},
		async listForStatement(clinicId, { from, to }) {
			const dated = [between(entries.date, from, to)];
			const received = receivedPerEntry(
				db,
				clinicId,
				receiptsOfEntriesWhere(db, clinicId, dated),
			);
			const rows = await db
				.select({ ...statementColumns, receivedCents: received.totalCents })
				.from(entries)
				.leftJoin(received, eq(received.entryId, entries.id))
				.where(and(eq(entries.clinicId, clinicId), ...dated))
				.orderBy(asc(entries.date), asc(entries.id));
			return rows.map(
				(row): StatementEntry => ({
					...row,
					receivedCents: Number(row.receivedCents ?? 0),
				}),
			);
		},
		async lastAppointments(clinicId, patientIds, onOrBefore) {
			if (patientIds.length === 0) return [];
			const rows = await db
				.select({ patientId: entries.patientId, date: max(entries.date) })
				.from(entries)
				.where(
					and(
						eq(entries.clinicId, clinicId),
						eq(entries.kind, "appointment"),
						inArray(entries.patientId, [...patientIds]),
						lte(entries.date, onOrBefore),
					),
				)
				.groupBy(entries.patientId);
			return rows.flatMap(({ patientId, date }) =>
				patientId !== null && date !== null ? [{ patientId, date }] : [],
			);
		},
		async openBalance(clinicId, nameTerm) {
			const received = receivedPerEntry(db, clinicId);
			const filter = { withBalance: true, nameTerm };
			const [row] = await db
				.select({
					count: count(),
					billedCents: sum(entries.amountCents),
					receivedCents: sum(received.totalCents),
				})
				.from(entries)
				.leftJoin(patients, entryJoins.patient)
				.leftJoin(payers, entryJoins.payer)
				.leftJoin(received, eq(received.entryId, entries.id))
				.where(and(...conditionsOf(clinicId, filter, received)));
			const billedCents = Number(row?.billedCents ?? 0);
			return {
				count: row?.count ?? 0,
				openCents: billedCents - Number(row?.receivedCents ?? 0),
			};
		},
		async update(clinicId, entryId, changes, expectedVersion) {
			const saved = await db
				.update(entries)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(and(byId(clinicId, entryId), eq(entries.version, expectedVersion)))
				.returning({ id: entries.id });
			return saved.length > 0;
		},
		async delete(clinicId, entryId) {
			await rejecting(
				"foreignKey",
				"Este lançamento tem recebimentos ou retornos vinculados. Exclua-os antes de excluir o lançamento.",
				() => db.delete(entries).where(byId(clinicId, entryId)),
			);
		},
	};
}
