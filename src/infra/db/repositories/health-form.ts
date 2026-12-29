import { and, desc, eq } from "drizzle-orm";
import type {
	HealthForm,
	HealthFormRepository,
	Respondent,
} from "../../../core/ports/health-form.ts";
import type { Db } from "../client.ts";
import { healthForms } from "../schema.ts";

type Row = typeof healthForms.$inferSelect;

function formOf(row: Row): HealthForm {
	return {
		id: row.id,
		patientId: row.patientId,
		date: row.date,
		status: row.status,
		questionnaireVersion: row.questionnaireVersion,
		answers: row.answers,
		reviewedSections: row.reviewedSections,
		identity: row.identity,
		respondent: {
			name: row.respondentName,
			relationship: row.respondentRelationship,
			rg: row.respondentRg,
			cpf: row.respondentCpf,
		},
		previousFormId: row.previousFormId,
		completedAt: row.completedAt,
		archivedOn: row.archivedOn,
		version: row.version,
	};
}

function respondentColumns(respondent: Respondent) {
	return {
		respondentName: respondent.name,
		respondentRelationship: respondent.relationship,
		respondentRg: respondent.rg,
		respondentCpf: respondent.cpf,
	};
}

export function createHealthFormRepository(db: Db): HealthFormRepository {
	const byId = (clinicId: string, formId: string) =>
		and(eq(healthForms.clinicId, clinicId), eq(healthForms.id, formId));
	/** Only a form in this status and at this version is written to. */
	const at = (
		clinicId: string,
		formId: string,
		status: HealthForm["status"],
		version: number,
	) =>
		and(
			byId(clinicId, formId),
			eq(healthForms.status, status),
			eq(healthForms.version, version),
		);

	return {
		async listOf(clinicId, patientId) {
			const rows = await db
				.select()
				.from(healthForms)
				.where(
					and(eq(healthForms.clinicId, clinicId), eq(healthForms.patientId, patientId)),
				)
				.orderBy(desc(healthForms.date), desc(healthForms.id));
			return rows.map(formOf);
		},
		async findById(clinicId, formId) {
			const [row] = await db.select().from(healthForms).where(byId(clinicId, formId));
			return row ? formOf(row) : null;
		},
		async findDraft(clinicId, patientId) {
			const [row] = await db
				.select()
				.from(healthForms)
				.where(
					and(eq(healthForms.clinicId, clinicId), eq(healthForms.draftKey, patientId)),
				);
			return row ? formOf(row) : null;
		},
		async insertDraft(clinicId, { respondent, ...form }) {
			await db.insert(healthForms).values({
				...form,
				...respondentColumns(respondent),
				clinicId,
				status: "draft",
				draftKey: form.patientId,
				source: "staff",
				version: 1,
			});
		},
		async updateDraft(clinicId, formId, { respondent, ...changes }, expectedVersion) {
			const saved = await db
				.update(healthForms)
				.set({
					...changes,
					...(respondent ? respondentColumns(respondent) : {}),
					version: expectedVersion + 1,
				})
				.where(at(clinicId, formId, "draft", expectedVersion))
				.returning({ id: healthForms.id });
			return saved.length > 0;
		},
		async complete(clinicId, formId, completion, expectedVersion) {
			const saved = await db
				.update(healthForms)
				.set({
					...completion,
					status: "completed",
					draftKey: null,
					completedAt: new Date(),
					version: expectedVersion + 1,
				})
				.where(at(clinicId, formId, "draft", expectedVersion))
				.returning({ id: healthForms.id });
			return saved.length > 0;
		},
		async deleteDraft(clinicId, formId) {
			const deleted = await db
				.delete(healthForms)
				.where(and(byId(clinicId, formId), eq(healthForms.status, "draft")))
				.returning({ id: healthForms.id });
			return deleted.length > 0;
		},
		async setArchived(clinicId, formId, archivedOn, expectedVersion) {
			const saved = await db
				.update(healthForms)
				.set({ archivedOn, version: expectedVersion + 1 })
				.where(at(clinicId, formId, "completed", expectedVersion))
				.returning({ id: healthForms.id });
			return saved.length > 0;
		},
	};
}
