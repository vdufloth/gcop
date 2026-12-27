import { and, asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type {
	ClinicalNoteRecord,
	ClinicalNoteRepository,
} from "../../../core/ports/clinical-note.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { appointments, clinicalNotes, procedures, user } from "../schema.ts";

/** The account of whoever last changed the text, beside the author's. */
const editor = alias(user, "editor");

const columns = {
	id: clinicalNotes.id,
	patientId: clinicalNotes.patientId,
	appointmentId: clinicalNotes.appointmentId,
	complementsId: clinicalNotes.complementsId,
	date: clinicalNotes.date,
	writtenOn: clinicalNotes.writtenOn,
	text: clinicalNotes.text,
	createdBy: clinicalNotes.createdBy,
	updatedBy: clinicalNotes.updatedBy,
	version: clinicalNotes.version,
};

export function createClinicalNoteRepository(db: Db): ClinicalNoteRepository {
	const byId = (clinicId: string, noteId: string) =>
		and(eq(clinicalNotes.clinicId, clinicId), eq(clinicalNotes.id, noteId));

	async function first(
		condition: ReturnType<typeof and>,
	): Promise<ClinicalNoteRecord | null> {
		const [row] = await db.select(columns).from(clinicalNotes).where(condition);
		return row ?? null;
	}

	return {
		async listOf(clinicId, patientId) {
			const rows = await db
				.select({
					...columns,
					authorName: user.name,
					editorName: editor.name,
					appointmentDate: appointments.date,
					procedureName: procedures.name,
				})
				.from(clinicalNotes)
				.leftJoin(user, eq(user.id, clinicalNotes.createdBy))
				.leftJoin(editor, eq(editor.id, clinicalNotes.updatedBy))
				.leftJoin(
					appointments,
					and(
						eq(appointments.id, clinicalNotes.appointmentId),
						eq(appointments.clinicId, clinicalNotes.clinicId),
					),
				)
				.leftJoin(
					procedures,
					and(
						eq(procedures.id, appointments.procedureId),
						eq(procedures.clinicId, appointments.clinicId),
					),
				)
				.where(
					and(
						eq(clinicalNotes.clinicId, clinicId),
						eq(clinicalNotes.patientId, patientId),
					),
				)
				.orderBy(asc(clinicalNotes.createdAt), asc(clinicalNotes.id));
			return rows.map(({ appointmentDate, procedureName, ...note }) => ({
				...note,
				appointment:
					appointmentDate === null ? null : { date: appointmentDate, procedureName },
			}));
		},
		findById: (clinicId, noteId) => first(byId(clinicId, noteId)),
		findByAppointment: (clinicId, appointmentId) =>
			first(
				and(
					eq(clinicalNotes.clinicId, clinicId),
					eq(clinicalNotes.appointmentId, appointmentId),
				),
			),
		async insert(clinicId, note) {
			await rejecting(
				"unique",
				"Este atendimento já tem uma anotação, escrita em outra tela.",
				() => db.insert(clinicalNotes).values({ ...note, clinicId, version: 1 }),
			);
		},
		async updateText(clinicId, noteId, change, expectedVersion) {
			const saved = await db
				.update(clinicalNotes)
				.set({ ...change, version: expectedVersion + 1 })
				.where(and(byId(clinicId, noteId), eq(clinicalNotes.version, expectedVersion)))
				.returning({ id: clinicalNotes.id });
			return saved.length > 0;
		},
		async delete(clinicId, noteId) {
			await rejecting(
				"foreignKey",
				"Esta anotação tem complementos e não pode ser excluída.",
				() => db.delete(clinicalNotes).where(byId(clinicId, noteId)),
			);
		},
	};
}
