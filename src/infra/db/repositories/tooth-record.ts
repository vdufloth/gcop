import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type {
	MarkKind,
	ToothCondition,
} from "../../../core/domain/odontogram/marks.ts";
import type { Surface } from "../../../core/domain/odontogram/teeth.ts";
import type {
	ToothRecord,
	ToothRecordRepository,
} from "../../../core/ports/tooth-record.ts";
import type { Db } from "../client.ts";
import { toothRecords, user } from "../schema.ts";

const columns = {
	id: toothRecords.id,
	patientId: toothRecords.patientId,
	date: toothRecords.date,
	tooth: toothRecords.tooth,
	surfaces: toothRecords.surfaces,
	condition: toothRecords.condition,
	kind: toothRecords.kind,
	batchId: toothRecords.batchId,
	createdBy: toothRecords.createdBy,
	voidedOn: toothRecords.voidedOn,
	voidedBy: toothRecords.voidedBy,
	openBatchId: toothRecords.openBatchId,
};

/** The account of whoever voided a record, beside its author's. */
const voider = alias(user, "voider");

type Row = Omit<ToothRecord, "surfaces" | "condition" | "kind"> & {
	surfaces: string;
	condition: string;
	kind: string;
};

/** Surfaces are one text ("biting,mesial"); only the use cases write these columns. */
function fromRow<T extends Row>(row: T) {
	return {
		...row,
		surfaces: row.surfaces === "" ? [] : (row.surfaces.split(",") as Surface[]),
		condition: row.condition as ToothCondition,
		kind: row.kind as MarkKind,
	};
}

export function createToothRecordRepository(db: Db): ToothRecordRepository {
	return {
		async listOf(clinicId, patientId) {
			const rows = await db
				.select({ ...columns, authorName: user.name, voidedByName: voider.name })
				.from(toothRecords)
				.leftJoin(user, eq(user.id, toothRecords.createdBy))
				.leftJoin(voider, eq(voider.id, toothRecords.voidedBy))
				.where(
					and(
						eq(toothRecords.clinicId, clinicId),
						eq(toothRecords.patientId, patientId),
					),
				)
				.orderBy(asc(toothRecords.createdAt), asc(toothRecords.id));
			return rows.map(fromRow);
		},
		async findById(clinicId, recordId) {
			const [row] = await db
				.select(columns)
				.from(toothRecords)
				.where(and(eq(toothRecords.clinicId, clinicId), eq(toothRecords.id, recordId)));
			return row ? fromRow(row) : null;
		},
		async insert(clinicId, records) {
			if (records.length === 0) return;
			await db.insert(toothRecords).values(
				records.map((record) => ({
					...record,
					surfaces: record.surfaces.join(","),
					clinicId,
				})),
			);
		},
		async void(clinicId, recordIds, voiding) {
			if (recordIds.length === 0) return;
			await db
				.update(toothRecords)
				.set(voiding)
				.where(
					and(
						eq(toothRecords.clinicId, clinicId),
						inArray(toothRecords.id, [...recordIds]),
					),
				);
		},
		async closeBatches(clinicId, patientId) {
			await db
				.update(toothRecords)
				.set({ openBatchId: null })
				.where(
					and(
						eq(toothRecords.clinicId, clinicId),
						eq(toothRecords.patientId, patientId),
						isNotNull(toothRecords.openBatchId),
					),
				);
		},
		async undoBatch(clinicId, patientId, batchId) {
			const open = and(
				eq(toothRecords.clinicId, clinicId),
				eq(toothRecords.patientId, patientId),
				eq(toothRecords.openBatchId, batchId),
			);
			await db.delete(toothRecords).where(and(open, eq(toothRecords.batchId, batchId)));
			// What is left was there before, and the filling voided it.
			await db
				.update(toothRecords)
				.set({ voidedOn: null, voidedBy: null, openBatchId: null })
				.where(open);
		},
	};
}
