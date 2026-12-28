import {
	and,
	asc,
	between,
	desc,
	eq,
	inArray,
	isNull,
	lt,
	min,
	or,
	type SQL,
} from "drizzle-orm";
import type {
	ClosedFollowUpPlace,
	FollowUpFilter,
	FollowUpListItem,
	FollowUpListing,
	FollowUpRecord,
	FollowUpRepository,
} from "../../../core/ports/follow-up.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { appointments, followUps, patients, procedures } from "../schema.ts";
import { patientLike } from "./revenue-sql.ts";

const columns = {
	id: followUps.id,
	patientId: followUps.patientId,
	appointmentId: followUps.appointmentId,
	dueDate: followUps.dueDate,
	status: followUps.status,
	closedOn: followUps.closedOn,
	notes: followUps.notes,
	version: followUps.version,
};

/** The conditions of a filter, always starting with the clinic. */
function conditionsOf(clinicId: string, filter: FollowUpFilter): SQL[] {
	const conditions: SQL[] = [eq(followUps.clinicId, clinicId)];
	if (filter.statuses !== undefined) {
		conditions.push(inArray(followUps.status, [...filter.statuses]));
	}
	if (filter.patientId !== undefined) {
		conditions.push(eq(followUps.patientId, filter.patientId));
	}
	if (filter.appointmentId !== undefined) {
		conditions.push(eq(followUps.appointmentId, filter.appointmentId));
	}
	// A follow-up without a due date is never "before" anything (NULL < x is unknown).
	if (filter.dueBefore !== undefined) {
		conditions.push(lt(followUps.dueDate, filter.dueBefore));
	}
	if (filter.dueWithin !== undefined) {
		const { from, to } = filter.dueWithin;
		conditions.push(between(followUps.dueDate, from, to));
	}
	return conditions;
}

/** Whose patient's name has the term; it needs the patient's table, which only it does. */
function ofPatientLike(db: Db, clinicId: string, nameTerm: string | undefined) {
	const matches = patientLike(nameTerm);
	if (matches === undefined) return undefined;
	const ids = db
		.select({ id: patients.id })
		.from(patients)
		.where(and(eq(patients.clinicId, clinicId), matches));
	return inArray(followUps.patientId, ids);
}

/** How each listing order sorts; the id breaks ties so the order is stable. */
function orderOf(order: FollowUpListing["order"]): SQL[] {
	if (order === "due") return [asc(followUps.dueDate), desc(followUps.createdAt)];
	return [desc(followUps.createdAt)];
}

/**
 * The last closed first, those without a day at the end. The first key says
 * so, because databases do not agree on where NULL goes in an order.
 */
const CLOSED_ORDER = [
	asc(isNull(followUps.closedOn)),
	desc(followUps.closedOn),
	desc(followUps.updatedAt),
	desc(followUps.id),
];

/** After `place` in `CLOSED_ORDER`: the next page. */
function afterPlace({ closedOn, changedAt, id }: ClosedFollowUpPlace) {
	const changed = new Date(changedAt);
	const laterOfTheDay = or(
		lt(followUps.updatedAt, changed),
		and(eq(followUps.updatedAt, changed), lt(followUps.id, id)),
	);
	if (closedOn === null) return and(isNull(followUps.closedOn), laterOfTheDay);
	return or(
		lt(followUps.closedOn, closedOn),
		and(eq(followUps.closedOn, closedOn), laterOfTheDay),
		isNull(followUps.closedOn),
	);
}

/** Follow-ups with their patient and the appointment they came from, within the clinic. */
function selectListItems(db: Db) {
	return db
		.select({
			...columns,
			changedAt: followUps.updatedAt,
			patientName: patients.name,
			patientActive: patients.active,
			patientBirthDate: patients.birthDate,
			guardianName: patients.guardianName,
			guardianPhone: patients.guardianPhone,
			originDate: appointments.date,
			originProcedureName: procedures.name,
			originNotes: appointments.notes,
		})
		.from(followUps)
		.innerJoin(
			patients,
			and(
				eq(patients.id, followUps.patientId),
				eq(patients.clinicId, followUps.clinicId),
			),
		)
		.leftJoin(
			appointments,
			and(
				eq(appointments.id, followUps.appointmentId),
				eq(appointments.clinicId, followUps.clinicId),
			),
		)
		.leftJoin(
			procedures,
			and(
				eq(procedures.id, appointments.procedureId),
				eq(procedures.clinicId, appointments.clinicId),
			),
		);
}

type ListItemRow = Omit<FollowUpListItem, "origin"> & {
	changedAt: Date;
	originDate: string | null;
	originProcedureName: string | null;
	originNotes: string | null;
};

function listItemOf(row: ListItemRow): FollowUpListItem {
	const { changedAt, originDate, originProcedureName, originNotes, ...followUp } = row;
	const origin =
		originDate === null
			? null
			: { date: originDate, procedureName: originProcedureName, notes: originNotes };
	return { ...followUp, origin };
}

export function createFollowUpRepository(db: Db): FollowUpRepository {
	const matching = (clinicId: string, filter: FollowUpFilter) =>
		and(
			...conditionsOf(clinicId, filter),
			ofPatientLike(db, clinicId, filter.nameTerm),
		);
	const byId = (clinicId: string, followUpId: string) =>
		and(eq(followUps.clinicId, clinicId), eq(followUps.id, followUpId));

	return {
		async insert(clinicId, followUp) {
			await rejecting(
				"unique",
				"Este retorno já foi gravado. Recarregue a página para conferir.",
				() => db.insert(followUps).values({ ...followUp, clinicId, version: 1 }),
			);
		},
		async findById(clinicId, followUpId) {
			const [row]: FollowUpRecord[] = await db
				.select(columns)
				.from(followUps)
				.where(byId(clinicId, followUpId));
			return row ?? null;
		},
		async list(clinicId, { order, limit, ...filter }) {
			const query = selectListItems(db)
				.where(matching(clinicId, filter))
				.orderBy(...orderOf(order), desc(followUps.id));
			const rows = await (limit === undefined ? query : query.limit(limit));
			return rows.map(listItemOf);
		},
		async listClosed(clinicId, { limit, after, ...filter }) {
			const rows = await selectListItems(db)
				.where(and(matching(clinicId, filter), after && afterPlace(after)))
				.orderBy(...CLOSED_ORDER)
				.limit(limit);
			return rows.map((row) => ({
				followUp: listItemOf(row),
				place: {
					closedOn: row.closedOn,
					changedAt: row.changedAt.getTime(),
					id: row.id,
				},
			}));
		},
		async count(clinicId, filter) {
			return db.$count(followUps, matching(clinicId, filter));
		},
		async nextDueOf(clinicId, patientIds, statuses) {
			if (patientIds.length === 0) return [];
			// MIN ignores NULL: a patient whose open follow-ups are all undated gets null.
			return db
				.select({ patientId: followUps.patientId, dueDate: min(followUps.dueDate) })
				.from(followUps)
				.where(
					and(
						...conditionsOf(clinicId, { statuses }),
						inArray(followUps.patientId, [...patientIds]),
					),
				)
				.groupBy(followUps.patientId);
		},
		async update(clinicId, followUpId, changes, expectedVersion) {
			const saved = await db
				.update(followUps)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(and(byId(clinicId, followUpId), eq(followUps.version, expectedVersion)))
				.returning({ id: followUps.id });
			return saved.length > 0;
		},
		async closeOpenOf(clinicId, patientId, { from, status, closedOn }) {
			const open = await db
				.select({ id: followUps.id, version: followUps.version })
				.from(followUps)
				.where(and(...conditionsOf(clinicId, { patientId, statuses: from })));
			for (const { id, version } of open) {
				await db
					.update(followUps)
					.set({ status, closedOn, version: version + 1 })
					.where(byId(clinicId, id));
			}
			return open.length;
		},
		async delete(clinicId, followUpId) {
			await db.delete(followUps).where(byId(clinicId, followUpId));
		},
	};
}
