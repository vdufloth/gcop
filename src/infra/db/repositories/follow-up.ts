import { and, asc, between, desc, eq, inArray, lt, min, type SQL } from "drizzle-orm";
import type {
	FollowUpFilter,
	FollowUpListItem,
	FollowUpListing,
	FollowUpRecord,
	FollowUpRepository,
} from "../../../core/ports/follow-up.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { appointments, followUps, patients, procedures } from "../schema.ts";

const columns = {
	id: followUps.id,
	patientId: followUps.patientId,
	appointmentId: followUps.appointmentId,
	dueDate: followUps.dueDate,
	status: followUps.status,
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

/** How each listing order sorts; the id breaks ties so pages are stable. */
function orderOf(order: FollowUpListing["order"]): SQL[] {
	if (order === "due") return [asc(followUps.dueDate), desc(followUps.createdAt)];
	const newestFirst = order === "created" ? followUps.createdAt : followUps.updatedAt;
	return [desc(newestFirst)];
}

/** Follow-ups with their patient and the appointment they came from, within the clinic. */
function selectListItems(db: Db) {
	return db
		.select({
			...columns,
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
	originDate: string | null;
	originProcedureName: string | null;
	originNotes: string | null;
};

function listItemOf(row: ListItemRow): FollowUpListItem {
	const { originDate, originProcedureName, originNotes, ...followUp } = row;
	const origin =
		originDate === null
			? null
			: { date: originDate, procedureName: originProcedureName, notes: originNotes };
	return { ...followUp, origin };
}

export function createFollowUpRepository(db: Db): FollowUpRepository {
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
				.where(and(...conditionsOf(clinicId, filter)))
				.orderBy(...orderOf(order), desc(followUps.id));
			const rows = await (limit === undefined ? query : query.limit(limit));
			return rows.map(listItemOf);
		},
		async count(clinicId, filter) {
			return db.$count(followUps, and(...conditionsOf(clinicId, filter)));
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
		async closeOpenOf(clinicId, patientId, { from, status }) {
			const open = await db
				.select({ id: followUps.id, version: followUps.version })
				.from(followUps)
				.where(and(...conditionsOf(clinicId, { patientId, statuses: from })));
			for (const { id, version } of open) {
				await db
					.update(followUps)
					.set({ status, version: version + 1 })
					.where(byId(clinicId, id));
			}
			return open.length;
		},
		async delete(clinicId, followUpId) {
			await db.delete(followUps).where(byId(clinicId, followUpId));
		},
	};
}
