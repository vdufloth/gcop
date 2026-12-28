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
	AppointmentFilter,
	AppointmentListItem,
	AppointmentRepository,
	StatementAppointment,
} from "../../../core/ports/appointment.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import {
	appointments,
	invoices,
	partners,
	patients,
	procedures,
	receipts,
} from "../schema.ts";
import {
	appointmentJoins,
	appointmentNameColumns,
	invoicedPerAppointment,
	invoicesOfAppointmentsWhere,
	patientLike,
	receiptsOfAppointmentsWhere,
	receivedPerAppointment,
} from "./revenue-sql.ts";

const columns = {
	id: appointments.id,
	date: appointments.date,
	patientId: appointments.patientId,
	procedureId: appointments.procedureId,
	partnerId: appointments.partnerId,
	amountCents: appointments.amountCents,
	hasInvoice: appointments.hasInvoice,
	taxRateBps: appointments.taxRateBps,
	commissionRateBps: appointments.commissionRateBps,
	materialCents: appointments.materialCents,
	notes: appointments.notes,
	version: appointments.version,
};

/** What `listForStatement` reads of an appointment. */
const statementColumns = {
	id: appointments.id,
	date: appointments.date,
	partnerId: appointments.partnerId,
	procedureId: appointments.procedureId,
	amountCents: appointments.amountCents,
	materialCents: appointments.materialCents,
};

type Received = ReturnType<typeof receivedPerAppointment>;
type Invoiced = ReturnType<typeof invoicedPerAppointment>;

/** Amount above what was received; an appointment without receipts has no sum at all. */
function hasBalance(received: Received): SQL | undefined {
	return or(
		isNull(received.totalCents),
		gt(appointments.amountCents, received.totalCents),
	);
}

type Filter = Omit<AppointmentFilter, "order" | "limit">;

/** The part of a filter that reads only the appointment's own columns. */
function ownConditionsOf(filter: Filter): SQL[] {
	const conditions: SQL[] = [];
	if (filter.from !== undefined && filter.to !== undefined) {
		conditions.push(between(appointments.date, filter.from, filter.to));
	}
	if (filter.partnerId !== undefined) {
		conditions.push(eq(appointments.partnerId, filter.partnerId));
	}
	if (filter.patientId !== undefined) {
		conditions.push(eq(appointments.patientId, filter.patientId));
	}
	return conditions;
}

/** The conditions of a filter, always starting with the clinic. */
function conditionsOf(
	clinicId: string,
	filter: Filter,
	received: Received,
): (SQL | undefined)[] {
	return [
		eq(appointments.clinicId, clinicId),
		...ownConditionsOf(filter),
		filter.withBalance ? hasBalance(received) : undefined,
		patientLike(filter.nameTerm),
	];
}

/**
 * The received totals a list needs: only of the appointments the filter can match.
 * A filter without a condition on the appointment itself (the open-balance view)
 * sums every appointment of the clinic.
 */
function receivedFor(db: Db, clinicId: string, filter: Filter): Received {
	const own = ownConditionsOf(filter);
	if (own.length === 0) return receivedPerAppointment(db, clinicId);
	return receivedPerAppointment(
		db,
		clinicId,
		receiptsOfAppointmentsWhere(db, clinicId, own),
	);
}

/** The invoiced totals a list needs, narrowed like `receivedFor`. */
function invoicedFor(db: Db, clinicId: string, filter: Filter): Invoiced {
	const own = ownConditionsOf(filter);
	if (own.length === 0) return invoicedPerAppointment(db, clinicId);
	return invoicedPerAppointment(
		db,
		clinicId,
		invoicesOfAppointmentsWhere(db, clinicId, own),
	);
}

/**
 * Appointments with the names they point to and the totals of their receipts and
 * of their invoices. Every joined table is matched on the clinic too.
 */
function selectListItems(db: Db, received: Received, invoiced: Invoiced) {
	return db
		.select({
			...columns,
			...appointmentNameColumns,
			patientActive: patients.active,
			partnerName: partners.name,
			receivedCents: received.totalCents,
			invoicedCents: invoiced.totalCents,
		})
		.from(appointments)
		.innerJoin(patients, appointmentJoins.patient)
		.leftJoin(procedures, appointmentJoins.procedure)
		.leftJoin(partners, appointmentJoins.partner)
		.leftJoin(received, eq(received.appointmentId, appointments.id))
		.leftJoin(invoiced, eq(invoiced.appointmentId, appointments.id));
}

type ListItemRow = Omit<AppointmentListItem, "receivedCents" | "invoicedCents"> & {
	receivedCents: number | null;
	invoicedCents: number | null;
};

function listItemOf(row: ListItemRow): AppointmentListItem {
	return {
		...row,
		receivedCents: Number(row.receivedCents ?? 0),
		invoicedCents: Number(row.invoicedCents ?? 0),
	};
}

export function createAppointmentRepository(db: Db): AppointmentRepository {
	const byId = (clinicId: string, appointmentId: string) =>
		and(eq(appointments.clinicId, clinicId), eq(appointments.id, appointmentId));

	return {
		async insert(clinicId, appointment) {
			await rejecting(
				"unique",
				"Este atendimento já foi gravado. Recarregue a página para conferir.",
				() => db.insert(appointments).values({ ...appointment, clinicId, version: 1 }),
			);
		},
		async findById(clinicId, appointmentId) {
			const [row] = await db
				.select(columns)
				.from(appointments)
				.where(byId(clinicId, appointmentId));
			return row ?? null;
		},
		async findListItem(clinicId, appointmentId) {
			const received = receivedPerAppointment(
				db,
				clinicId,
				eq(receipts.appointmentId, appointmentId),
			);
			const invoiced = invoicedPerAppointment(
				db,
				clinicId,
				eq(invoices.appointmentId, appointmentId),
			);
			const [row] = await selectListItems(db, received, invoiced).where(
				byId(clinicId, appointmentId),
			);
			return row ? listItemOf(row) : null;
		},
		async list(clinicId, { order, limit, ...filter }) {
			const direction = order === "newest" ? desc : asc;
			const received = receivedFor(db, clinicId, filter);
			const query = selectListItems(db, received, invoicedFor(db, clinicId, filter))
				.where(and(...conditionsOf(clinicId, filter, received)))
				.orderBy(direction(appointments.date), direction(appointments.id));
			const rows = await (limit === undefined ? query : query.limit(limit));
			return rows.map(listItemOf);
		},
		async listForStatement(clinicId, { from, to }) {
			const dated = [between(appointments.date, from, to)];
			const received = receivedPerAppointment(
				db,
				clinicId,
				receiptsOfAppointmentsWhere(db, clinicId, dated),
			);
			const rows = await db
				.select({ ...statementColumns, receivedCents: received.totalCents })
				.from(appointments)
				.leftJoin(received, eq(received.appointmentId, appointments.id))
				.where(and(eq(appointments.clinicId, clinicId), ...dated))
				.orderBy(asc(appointments.date), asc(appointments.id));
			return rows.map(
				(row): StatementAppointment => ({
					...row,
					receivedCents: Number(row.receivedCents ?? 0),
				}),
			);
		},
		async lastAppointments(clinicId, patientIds, onOrBefore) {
			if (patientIds.length === 0) return [];
			const rows = await db
				.select({ patientId: appointments.patientId, date: max(appointments.date) })
				.from(appointments)
				.where(
					and(
						eq(appointments.clinicId, clinicId),
						inArray(appointments.patientId, [...patientIds]),
						lte(appointments.date, onOrBefore),
					),
				)
				.groupBy(appointments.patientId);
			return rows.flatMap(({ patientId, date }) =>
				date !== null ? [{ patientId, date }] : [],
			);
		},
		async hasAny(clinicId) {
			const found = await db
				.select({ id: appointments.id })
				.from(appointments)
				.where(eq(appointments.clinicId, clinicId))
				.limit(1);
			return found.length > 0;
		},
		async openBalance(clinicId, nameTerm) {
			const received = receivedPerAppointment(db, clinicId);
			const filter = { withBalance: true, nameTerm };
			const [row] = await db
				.select({
					count: count(),
					billedCents: sum(appointments.amountCents),
					receivedCents: sum(received.totalCents),
				})
				.from(appointments)
				.innerJoin(patients, appointmentJoins.patient)
				.leftJoin(received, eq(received.appointmentId, appointments.id))
				.where(and(...conditionsOf(clinicId, filter, received)));
			const billedCents = Number(row?.billedCents ?? 0);
			return {
				count: row?.count ?? 0,
				openCents: billedCents - Number(row?.receivedCents ?? 0),
			};
		},
		async update(clinicId, appointmentId, changes, expectedVersion) {
			const saved = await db
				.update(appointments)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(
					and(byId(clinicId, appointmentId), eq(appointments.version, expectedVersion)),
				)
				.returning({ id: appointments.id });
			return saved.length > 0;
		},
		async delete(clinicId, appointmentId) {
			await rejecting(
				"foreignKey",
				"Este atendimento tem recebimentos, retornos ou anotação clínica e não pode ser excluído.",
				() => db.delete(appointments).where(byId(clinicId, appointmentId)),
			);
		},
	};
}
