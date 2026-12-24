import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { addDays } from "../domain/dates.ts";
import type { Answers } from "../domain/health-form/answers.ts";
import { CURRENT_QUESTIONNAIRE } from "../domain/health-form/questionnaire.ts";
import { newId } from "../domain/id.ts";
import {
	addNote,
	deleteNote,
	getAppointmentRecord,
	listPatientNotes,
	updateNote,
} from "./clinical-notes.ts";
import type { ClinicContext } from "./context.ts";
import { createEntry, deleteEntry, getEntry, updateEntry } from "./entries.ts";
import { completeHealthForm, saveHealthForm, startHealthForm } from "./health-forms.ts";
import {
	createPatient,
	deletePatient,
	getPatient,
	setPatientActive,
} from "./patients.ts";
import { createPayer } from "./payers.ts";

let app: TestApp;
let context: ClinicContext;
let tomorrow: ClinicContext;
let patientId: string;
let entryId: string;

async function patient(name: string): Promise<string> {
	const made = await createPatient(app.repos, context, { name });
	if (made.status !== "created") throw new Error("not created");
	return made.id;
}

const ENTRY = { kind: "appointment", amountCents: 10_000, hasInvoice: false } as const;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	tomorrow = { ...context, today: addDays(context.today, 1) };
	patientId = await patient("Paciente Teste");
	const entry = { ...ENTRY, date: "2027-03-10", patientId };
	entryId = (await createEntry(app.repos, context, entry)).id;
});

/** A health form completed today with these answers. */
async function completeFormWith(answers: Answers): Promise<void> {
	const { id } = await startHealthForm(app.repos, context, { patientId });
	const form = {
		id,
		date: context.today,
		answers,
		reviewedSections: CURRENT_QUESTIONNAIRE.sections.map((section) => section.id),
		respondent: {
			name: "Mãe Teste",
			relationship: "mother",
			rg: "12.345.678-9",
			cpf: "529.982.247-25",
		},
	};
	await saveHealthForm(app.repos, context, { ...form, version: 1 });
	await completeHealthForm(app.repos, context, { id, version: 2 });
}

const notes = (as = context) => listPatientNotes(app.repos, as, { patientId });
const noteEntry = (text = "Profilaxia.") =>
	addNote(app.repos, context, { about: "entry", entryId, text });

describe("a note about an appointment", () => {
	it("takes the patient and the date from it, and says who wrote it", async () => {
		const { id } = await noteEntry("  Profilaxia.  ");
		expect(await notes()).toEqual([
			{
				id,
				text: "Profilaxia.",
				date: "2027-03-10",
				writtenOn: "2027-03-15",
				authorName: "Pessoa user-1",
				editedBy: null,
				version: 1,
				editable: true,
				entry: { id: entryId, procedureName: null },
				complements: [],
			},
		]);
	});

	it("is one per appointment, and sending the same one twice writes it once", async () => {
		const note = { about: "entry", id: newId(), entryId, text: "Uma vez" };
		await addNote(app.repos, context, note);
		await addNote(app.repos, context, note);
		expect(await notes()).toHaveLength(1);
		await expect(noteEntry("Outra")).rejects.toThrow("já tem uma anotação");
	});

	it("sent again after a lost answer, keeps what was typed since", async () => {
		const note = { about: "entry", id: newId(), entryId } as const;
		await addNote(app.repos, context, { ...note, text: "Primeira." });
		await addNote(app.repos, context, { ...note, text: "Primeira. E mais." });
		expect(await notes()).toMatchObject([
			{ text: "Primeira. E mais.", editedBy: null },
		]);
		// Changed since, by whoever: the older form must not win, nor pretend to.
		await expect(
			addNote(app.repos, context, { ...note, text: "Terceira." }),
		).rejects.toMatchObject({ code: "conflict" });
		// The same id for something else is refused, not swallowed.
		const visit = { about: "visit", patientId, date: "2027-03-01" };
		await expect(
			addNote(app.repos, context, { ...visit, id: note.id, text: "Primeira. E mais." }),
		).rejects.toMatchObject({ code: "conflict" });
	});

	it("waits for the day of the appointment", async () => {
		const later = { ...ENTRY, date: "2027-03-16", patientId };
		const { id } = await createEntry(app.repos, context, later);
		await expect(
			addNote(app.repos, context, { about: "entry", entryId: id, text: "x" }),
		).rejects.toThrow("ainda não aconteceu");
	});

	it("follows the date of the appointment when that is corrected", async () => {
		await noteEntry();
		const { entry } = await getEntry(app.repos, context, { id: entryId });
		await updateEntry(app.repos, context, {
			...ENTRY,
			id: entryId,
			version: entry.version,
			date: "2027-03-11",
			patientId,
		});
		expect((await notes())[0]?.date).toBe("2027-03-11");
	});

	it("keeps the entry from being deleted or given to another patient", async () => {
		await noteEntry();
		await expect(deleteEntry(app.repos, context, { id: entryId })).rejects.toThrow(
			"Exclua a anotação antes",
		);
		await expect(deleteEntry(app.repos, tomorrow, { id: entryId })).rejects.toThrow(
			"não pode ser excluído",
		);
		const { entry } = await getEntry(app.repos, context, { id: entryId });
		const other = await patient("Outro Paciente");
		await expect(
			updateEntry(app.repos, context, {
				...ENTRY,
				id: entryId,
				version: entry.version,
				date: "2027-03-10",
				patientId: other,
			}),
		).rejects.toThrow("não pode ser trocado");
	});

	it("is read on the entry with the patient's warnings, never the private one", async () => {
		await noteEntry();
		const record = () => getAppointmentRecord(app.repos, context, { entryId });
		expect(await record()).toMatchObject({
			note: { text: "Profilaxia." },
			warnings: null,
		});
		await completeFormWith({
			drug_allergy: ["yes"],
			drug_allergy_what: "Remédio Teste",
			contagious: ["yes"],
			contagious_what: "Doença reservada",
		});
		const read = JSON.stringify(await record());
		expect(read).toContain("Remédio Teste");
		expect(read).not.toContain("Doença reservada");
	});

	it("does not exist on a contract", async () => {
		const { id: payerId } = await createPayer(app.repos, context, {
			name: "Prefeitura Exemplo",
		});
		const { id } = await createEntry(app.repos, context, {
			kind: "contract",
			date: "2027-03-10",
			payerId,
			amountCents: 10_000,
			hasInvoice: true,
		});
		expect(await getAppointmentRecord(app.repos, context, { entryId: id })).toBeNull();
		await expect(
			addNote(app.repos, context, { about: "entry", entryId: id, text: "x" }),
		).rejects.toThrow("Atendimento não encontrado");
	});
});

describe("a note about a visit without an entry", () => {
	const visit = (changes = {}) =>
		addNote(app.repos, context, {
			about: "visit",
			patientId,
			date: "2027-03-01",
			text: "Telefonema.",
			...changes,
		});

	it("has the date typed, never one to come", async () => {
		await visit();
		expect((await notes())[0]).toMatchObject({ date: "2027-03-01", entry: null });
		await expect(visit({ date: "2027-03-16" })).rejects.toThrow("e hoje");
	});

	it("needs a text and an active patient", async () => {
		await expect(visit({ text: "   " })).rejects.toThrow("Escreva a anotação.");
		await expect(visit({ text: "a".repeat(5001) })).rejects.toThrow("5000");
		await setPatientActive(app.repos, context, { id: patientId, active: false });
		await expect(visit()).rejects.toThrow("Paciente inativo");
	});

	it("keeps the patient from being deleted", async () => {
		const other = await patient("Outro Paciente");
		await visit({ patientId: other });
		expect(await getPatient(app.repos, context, { id: other })).toMatchObject({
			deletable: false,
		});
		await expect(deletePatient(app.repos, context, { id: other })).rejects.toThrow(
			"anotações clínicas",
		);
	});
});

describe("the end of the day it was written", () => {
	it("until then the text can be corrected, over the version read", async () => {
		const { id } = await noteEntry();
		await updateNote(app.repos, context, { id, version: 1, text: "Corrigida." });
		expect((await notes())[0]).toMatchObject({ text: "Corrigida.", version: 2 });
		await expect(
			updateNote(app.repos, context, { id, version: 1, text: "Antiga" }),
		).rejects.toMatchObject({ code: "conflict" });
	});

	it("says who else changed the text", async () => {
		const { id } = await noteEntry();
		await app.seedClinic("outra", "user-2");
		const colleague = { ...context, userId: "user-2" };
		await updateNote(app.repos, colleague, { id, version: 1, text: "Revista." });
		expect((await notes())[0]).toMatchObject({
			authorName: "Pessoa user-1",
			editedBy: { name: "Pessoa user-2" },
		});
	});

	it("until then it can be deleted, and takes no complement", async () => {
		const { id } = await noteEntry();
		await expect(
			addNote(app.repos, context, { about: "note", noteId: id, text: "Mais" }),
		).rejects.toThrow("é de hoje");
		await deleteNote(app.repos, context, { id });
		expect(await notes()).toEqual([]);
	});

	it("after it the text is locked and only complements are added", async () => {
		const { id } = await noteEntry();
		const locked = { code: "locked" };
		const edit = { id, version: 1, text: "Outra" };
		await expect(updateNote(app.repos, tomorrow, edit)).rejects.toMatchObject(locked);
		await expect(deleteNote(app.repos, tomorrow, { id })).rejects.toMatchObject(locked);
		const added = await addNote(app.repos, tomorrow, {
			about: "note",
			noteId: id,
			text: "Mãe ligou.",
		});
		const [note] = await notes(tomorrow);
		expect(note).toMatchObject({ text: "Profilaxia.", editable: false });
		expect(note?.complements).toMatchObject([
			{ id: added.id, text: "Mãe ligou.", writtenOn: "2027-03-16", editable: true },
		]);
		await expect(
			addNote(app.repos, tomorrow, { about: "note", noteId: added.id, text: "x" }),
		).rejects.toThrow("anotação original");
	});
});

describe("another clinic", () => {
	it("neither reads nor writes these notes", async () => {
		const { id } = await noteEntry();
		const other = await app.seedClinic("outra", "user-2");
		expect(await notes(other)).toEqual([]);
		await expect(
			getAppointmentRecord(app.repos, other, { entryId }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			updateNote(app.repos, other, { id, version: 1, text: "x" }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(deleteNote(app.repos, other, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(
			addNote(app.repos, other, { about: "entry", entryId, text: "x" }),
		).rejects.toThrow("Atendimento não encontrado");
		await expect(
			addNote(app.repos, other, { about: "note", noteId: id, text: "x" }),
		).rejects.toMatchObject({ code: "not_found" });
	});
});
