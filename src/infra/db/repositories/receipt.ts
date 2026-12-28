import { and, asc, between, eq, isNotNull, type SQL } from "drizzle-orm";
import type {
	NewReceipt,
	ReceiptFilter,
	ReceiptListItem,
	ReceiptRecord,
	ReceiptRepository,
	ReceiptSource,
	StatementReceipt,
} from "../../../core/ports/receipt.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import {
	appointments,
	partners,
	patients,
	payers,
	paymentMethods,
	procedures,
	receipts,
} from "../schema.ts";
import {
	appointmentJoins,
	appointmentNameColumns,
	invoicedPerRevenue,
	invoicedSoFar,
	receiptsOfAppointmentsPaidIn,
	receivedPerAppointment,
	receivedSum,
} from "./revenue-sql.ts";

const columns = {
	id: receipts.id,
	date: receipts.date,
	amountCents: receipts.amountCents,
	paymentMethodId: receipts.paymentMethodId,
	notes: receipts.notes,
	version: receipts.version,
	terms: {
		partnerId: receipts.partnerId,
		commissionRateBps: receipts.commissionRateBps,
	},
};

/** The conditions of a filter, always starting with the clinic. Only money that arrived. */
function conditionsOf(clinicId: string, filter: ReceiptFilter): SQL[] {
	const conditions: SQL[] = [eq(receipts.clinicId, clinicId), isNotNull(receipts.date)];
	if (filter.from !== undefined && filter.to !== undefined) {
		conditions.push(between(receipts.date, filter.from, filter.to));
	}
	if (filter.appointmentId !== undefined)
		conditions.push(eq(receipts.appointmentId, filter.appointmentId));
	return conditions;
}

/** Narrows the received totals to the appointments the filter's receipts belong to. */
function appointmentsOf(
	db: Db,
	clinicId: string,
	filter: ReceiptFilter,
): SQL | undefined {
	if (filter.appointmentId !== undefined)
		return eq(receipts.appointmentId, filter.appointmentId);
	if (filter.from === undefined || filter.to === undefined) return undefined;
	return receiptsOfAppointmentsPaidIn(db, clinicId, {
		from: filter.from,
		to: filter.to,
	});
}

/**
 * Receipts with where they came from (the appointment with its names and its total
 * received, or the payer), all within the clinic. The partner is the one
 * frozen on the receipt.
 */
function selectListItems(db: Db, clinicId: string, filter: ReceiptFilter) {
	const received = receivedPerAppointment(
		db,
		clinicId,
		appointmentsOf(db, clinicId, filter),
	);
	const invoiced = invoicedPerRevenue(db, clinicId);
	const inClinic = (
		table:
			| typeof appointments
			| typeof payers
			| typeof partners
			| typeof paymentMethods,
	) => eq(table.clinicId, receipts.clinicId);
	return db
		.select({
			...columns,
			paymentMethodName: paymentMethods.name,
			partnerName: partners.name,
			appointmentId: receipts.appointmentId,
			appointmentDate: appointments.date,
			appointmentAmountCents: appointments.amountCents,
			appointmentReceivedCents: received.totalCents,
			...appointmentNameColumns,
			payerId: receipts.payerId,
			payerName: payers.name,
			description: receipts.description,
			expectedDate: receipts.expectedDate,
			hasInvoice: receipts.hasInvoice,
			invoiceCount: invoiced.count,
			invoicedCents: invoiced.totalCents,
		})
		.from(receipts)
		.leftJoin(
			appointments,
			and(eq(appointments.id, receipts.appointmentId), inClinic(appointments)),
		)
		.leftJoin(patients, appointmentJoins.patient)
		.leftJoin(procedures, appointmentJoins.procedure)
		.leftJoin(payers, and(eq(payers.id, receipts.payerId), inClinic(payers)))
		.leftJoin(partners, and(eq(partners.id, receipts.partnerId), inClinic(partners)))
		.leftJoin(
			paymentMethods,
			and(eq(paymentMethods.id, receipts.paymentMethodId), inClinic(paymentMethods)),
		)
		.leftJoin(received, eq(received.appointmentId, receipts.appointmentId))
		.leftJoin(invoiced, eq(invoiced.revenueId, receipts.id));
}

/**
 * Whether the money of a row arrived. The queries here already ask for it
 * (`conditionsOf`); this tells the compiler, since the column is null for other
 * revenue still expected.
 */
function hasArrived<Row extends { date: string | null }>(
	row: Row,
): row is Row & { date: string } {
	return row.date !== null;
}

type ListRow = Awaited<ReturnType<typeof selectListItems>>[number] & { date: string };

/** The table's checks and foreign keys guarantee one of the two sources. */
function sourceOf(row: ListRow): ReceiptSource {
	if (row.appointmentId !== null) {
		return {
			of: "appointment",
			appointmentId: row.appointmentId,
			appointment: {
				date: row.appointmentDate ?? row.date,
				amountCents: row.appointmentAmountCents ?? 0,
				receivedCents: Number(row.appointmentReceivedCents ?? 0),
				patientName: row.patientName ?? "—",
				procedureName: row.procedureName,
			},
		};
	}
	return {
		of: "other",
		payerId: row.payerId ?? "",
		payerName: row.payerName ?? "—",
		description: row.description,
		expectedDate: row.expectedDate,
		hasInvoice: row.hasInvoice ?? false,
		invoiced: invoicedSoFar(row),
	};
}

function listItemOf(row: ListRow): ReceiptListItem {
	const { id, date, amountCents, paymentMethodId, notes, version, terms } = row;
	const { paymentMethodName, partnerName } = row;
	return {
		id,
		date,
		amountCents,
		paymentMethodId,
		notes,
		version,
		terms,
		paymentMethodName,
		partnerName,
		source: sourceOf(row),
	};
}

/** The receipt as the table stores it: the terms are two columns. */
function rowOf(clinicId: string, { terms, ...receipt }: NewReceipt) {
	return { ...receipt, ...terms, clinicId, version: 1 };
}

export function createReceiptRepository(db: Db): ReceiptRepository {
	const byId = (clinicId: string, receiptId: string) =>
		and(
			eq(receipts.clinicId, clinicId),
			eq(receipts.id, receiptId),
			isNotNull(receipts.appointmentId),
		);
	const ofAppointment = (clinicId: string, appointmentId: string) =>
		and(eq(receipts.clinicId, clinicId), eq(receipts.appointmentId, appointmentId));

	return {
		async insert(clinicId, receipt) {
			await rejecting(
				"unique",
				"Este recebimento já foi gravado. Recarregue a página para conferir.",
				() => db.insert(receipts).values(rowOf(clinicId, receipt)),
			);
		},
		async findById(clinicId, receiptId) {
			const [row] = await db
				.select({ ...columns, appointmentId: receipts.appointmentId })
				.from(receipts)
				.where(byId(clinicId, receiptId));
			if (!row || row.appointmentId === null || !hasArrived(row)) return null;
			const record: ReceiptRecord = { ...row, appointmentId: row.appointmentId };
			return record;
		},
		async list(clinicId, filter) {
			const rows = await selectListItems(db, clinicId, filter)
				.where(and(...conditionsOf(clinicId, filter)))
				.orderBy(asc(receipts.date), asc(receipts.id));
			return rows.filter(hasArrived).map(listItemOf);
		},
		async listForStatement(clinicId, { from, to }) {
			const { notes: _notes, version: _version, ...lean } = columns;
			const rows = await db
				.select({ ...lean, appointmentId: receipts.appointmentId })
				.from(receipts)
				.where(and(eq(receipts.clinicId, clinicId), between(receipts.date, from, to)))
				.orderBy(asc(receipts.date), asc(receipts.id));
			return rows.filter(hasArrived).map(
				({ appointmentId, ...receipt }): StatementReceipt => ({
					...receipt,
					source: appointmentId === null ? "other" : "appointment",
				}),
			);
		},
		async update(clinicId, receiptId, changes, expectedVersion) {
			const saved = await db
				.update(receipts)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(and(byId(clinicId, receiptId), eq(receipts.version, expectedVersion)))
				.returning({ id: receipts.id });
			return saved.length > 0;
		},
		async delete(clinicId, receiptId) {
			await db.delete(receipts).where(byId(clinicId, receiptId));
		},
		async receivedFor(clinicId, appointmentId) {
			const [row] = await db
				.select({ total: receivedSum })
				.from(receipts)
				.where(ofAppointment(clinicId, appointmentId));
			return row?.total ?? 0;
		},
		async countFor(clinicId, appointmentId) {
			return db.$count(receipts, ofAppointment(clinicId, appointmentId));
		},
	};
}
