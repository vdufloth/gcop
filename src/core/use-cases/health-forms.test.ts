import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { Answers } from "../domain/health-form/answers.ts";
import { CURRENT_QUESTIONNAIRE } from "../domain/health-form/questionnaire.ts";
import type { ClinicContext } from "./context.ts";
import {
	archiveHealthForm,
	completeHealthForm,
	discardHealthForm,
	getHealthForm,
	getPatientHealth,
	type SaveHealthFormInput,
	saveHealthForm,
	startHealthForm,
} from "./health-forms.ts";
import {
	createPatient,
	deletePatient,
	getPatient,
	setPatientActive,
	updatePatient,
} from "./patients.ts";

const ALL_SECTIONS = CURRENT_QUESTIONNAIRE.sections.map((section) => section.id);
const RESPONDENT = {
	name: "Mãe Teste",
	relationship: "mother",
	rg: "12.345.678-9",
	cpf: "529.982.247-25",
} as const;

let app: TestApp;
let context: ClinicContext;
let patientId: string;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	const made = await createPatient(app.repos, context, { name: "Paciente Teste" });
	if (made.status !== "created") throw new Error("not created");
	patientId = made.id;
});

const start = async () => (await startHealthForm(app.repos, context, { patientId })).id;
const read = (id: string) => getHealthForm(app.repos, context, { id });
const health = () => getPatientHealth(app.repos, context, { patientId });

async function save(id: string, changes: Partial<SaveHealthFormInput> = {}) {
	const { version } = await read(id);
	return saveHealthForm(app.repos, context, {
		id,
		version,
		date: context.today,
		answers: {},
		reviewedSections: ALL_SECTIONS,
		respondent: RESPONDENT,
		...changes,
	});
}

async function complete(id: string): Promise<void> {
	const { version } = await read(id);
	await completeHealthForm(app.repos, context, { id, version });
}

/** A completed form with these answers; answers its id. */
async function completed(answers: Answers, date = context.today): Promise<string> {
	const id = await start();
	await save(id, { answers, date });
	await complete(id);
	return id;
}

describe("a draft", () => {
	it("starts today and blank, with the contact as who answers", async () => {
		await updatePatient(app.repos, context, {
			id: patientId,
			version: 1,
			name: "Paciente Teste",
			guardians: [{ relationship: "mother", name: "Mãe Teste", isContact: true }],
		});
		expect(await read(await start())).toMatchObject({
			status: "draft",
			date: "2027-03-15",
			answers: {},
			reviewedSections: [],
			respondent: { name: "Mãe Teste", relationship: "mother", rg: null },
			previous: null,
		});
	});

	it("is one per patient: starting again opens the same", async () => {
		const [first, second] = await Promise.all([start(), start()]);
		expect(second).toBe(first);
		expect((await health()).forms).toHaveLength(1);
	});

	it("is saved however incomplete, and grows a version each time", async () => {
		const id = await start();
		const saved = await save(id, {
			answers: { reason: " Revisão ", bottle: ["no"], bottle_night: ["yes"] },
			reviewedSections: ["visit"],
			respondent: {},
		});
		expect(saved).toEqual({ version: 2 });
		expect(await read(id)).toMatchObject({
			version: 2,
			answers: { reason: "Revisão", bottle: ["no"] },
			reviewedSections: ["visit"],
			respondent: { name: null, relationship: null, rg: null, cpf: null },
		});
	});

	it("refuses a save over an old version", async () => {
		const id = await start();
		await save(id);
		await expect(save(id, { version: 1 })).rejects.toMatchObject({ code: "conflict" });
	});

	it.each<[string, Partial<SaveHealthFormInput>, string]>([
		["an unknown answer", { answers: { other: "x" } }, "Resposta inválida."],
		["an unknown section", { reviewedSections: ["other"] }, "Resposta inválida."],
		[
			"a date to come",
			{ date: "2027-03-16" },
			"A data da ficha não pode estar no futuro.",
		],
		["a wrong CPF", { respondent: { cpf: "123" } }, "CPF de quem respondeu inválido."],
		["a text too long", { answers: { reason: "a".repeat(501) } }, "500 caracteres"],
	])("refuses %s", async (_case, changes, message) => {
		await expect(save(await start(), changes)).rejects.toThrow(message);
	});

	it("can be discarded, leaving nothing behind", async () => {
		await discardHealthForm(app.repos, context, { id: await start() });
		expect(await health()).toEqual({ forms: [], warnings: null });
	});

	it("is not started for an inactive patient", async () => {
		await setPatientActive(app.repos, context, { id: patientId, active: false });
		await expect(start()).rejects.toThrow("Paciente inativo.");
	});

	it("does not count for the warnings", async () => {
		await save(await start(), { answers: { conditions: ["asthma"] } });
		expect((await health()).warnings).toBeNull();
	});
});

describe("completing", () => {
	it("needs every section gone through and who answered", async () => {
		const id = await start();
		await save(id, { reviewedSections: ALL_SECTIONS.slice(0, -1) });
		await expect(complete(id)).rejects.toThrow(
			"Falta conferir: Aspectos psicossociais.",
		);
		await save(id, { respondent: { ...RESPONDENT, relationship: "unknown" } });
		await expect(complete(id)).rejects.toThrow("Informe quem respondeu");
	});

	it("locks the form: no save, no discard, no second completion", async () => {
		const id = await completed({ reason: "Revisão" });
		const locked = "Ficha concluída não pode ser";
		await expect(save(id)).rejects.toThrow(locked);
		await expect(complete(id)).rejects.toThrow(locked);
		await expect(discardHealthForm(app.repos, context, { id })).rejects.toThrow(locked);
	});

	it("freezes the registration of the moment", async () => {
		const id = await completed({});
		const { version } = await getPatient(app.repos, context, { id: patientId });
		await updatePatient(app.repos, context, {
			id: patientId,
			version,
			name: "Outro Nome",
			city: "Outra Cidade",
			guardians: [],
		});
		expect((await read(id)).identity).toMatchObject({
			name: "Paciente Teste",
			city: null,
		});
	});
});

describe("a new form after a completed one", () => {
	it("brings the answers and who answered, with every section to go through", async () => {
		await completed({ conditions: ["asthma"] }, "2027-01-10");
		expect(await read(await start())).toMatchObject({
			answers: { conditions: ["asthma"] },
			respondent: { name: "Mãe Teste", cpf: "52998224725" },
			reviewedSections: [],
			previous: { date: "2027-01-10" },
		});
	});

	it("says what changed, and leaves the earlier one as it was", async () => {
		const first = await completed({ grinding: ["no"] }, "2027-01-10");
		await completed({ grinding: ["yes"] });
		const { forms } = await health();
		expect(forms.map((form) => form.date)).toEqual(["2027-03-15", "2027-01-10"]);
		expect(forms[0]?.previous).toEqual({
			date: "2027-01-10",
			changes: [
				{
					questionId: "grinding",
					label: "Range os dentes durante a noite?",
					from: "Não",
					to: "Sim",
				},
			],
			hasPrivateChange: false,
		});
		expect((await read(first)).answers).toEqual({ grinding: ["no"] });
	});

	it("does not tell in the list what changed about a contagious disease", async () => {
		await completed({ contagious: ["no"] }, "2027-01-10");
		await completed({ contagious: ["yes"], contagious_what: "Doença Teste" });
		const { forms } = await health();
		expect(forms[0]?.previous).toMatchObject({ changes: [], hasPrivateChange: true });
		expect(JSON.stringify(forms)).not.toContain("Doença Teste");
	});

	it("says what was not answered, so that no alert is not read as none", async () => {
		await completed({});
		const { warnings } = await health();
		expect(warnings?.alerts).toEqual([]);
		expect(warnings?.unanswered).toContain("alergia a remédio");
	});

	it("is not completed with a date before the child was born", async () => {
		const { version } = await getPatient(app.repos, context, { id: patientId });
		await updatePatient(app.repos, context, {
			id: patientId,
			version,
			name: "Paciente Teste",
			birthDate: "2020-05-17",
			guardians: [],
		});
		const id = await start();
		await save(id, { date: "2019-01-10" });
		await expect(complete(id)).rejects.toThrow("anterior ao nascimento");
	});

	it("refuses a text past the limit, naming the question", async () => {
		const id = await start();
		await expect(save(id, { answers: { reason: "a".repeat(501) } })).rejects.toThrow(
			"Motivo da consulta",
		);
	});

	it("warns by the latest date, even when an older paper is typed in later", async () => {
		await completed({ conditions: ["asthma"] });
		await completed({ conditions: ["none"] }, "2025-05-10");
		const { forms, warnings } = await health();
		expect(warnings).toMatchObject({ formDate: "2027-03-15", alerts: ["Asma"] });
		// Nothing "changed since" a form of a later date.
		expect(forms[1]).toMatchObject({ date: "2025-05-10", previous: null });
	});

	it("says there is nothing to warn about, which is not the same as no form", async () => {
		await completed({ conditions: ["none"] });
		expect((await health()).warnings).toMatchObject({
			formDate: "2027-03-15",
			alerts: [],
		});
	});
});

describe("when it was completed", () => {
	afterEach(() => void vi.useRealTimers());
	const at = (instant: string) =>
		vi.useFakeTimers({ now: new Date(instant), toFake: ["Date"] });

	it("is told only of the completed forms of a same date, in the clinic's time", async () => {
		at("2027-03-15T12:05:00Z");
		await completed({ conditions: ["asthma"] });
		expect((await health()).forms[0]?.completion).toBeNull();
		// A draft of the same date is told by its own badge.
		at("2027-03-15T12:10:00Z");
		const id = await start();
		expect((await health()).forms.map((form) => form.completion)).toEqual([null, null]);
		at("2027-03-16T01:30:00Z");
		await save(id);
		await complete(id);
		await completed({}, "2027-03-10");
		const byId = new Map((await health()).forms.map((form) => [form.id, form]));
		expect(byId.get(id)?.completion).toEqual({ date: "2027-03-15", time: "22:30" });
		expect([...byId.values()].map((form) => form.completion?.time)).toEqual([
			"22:30",
			"09:05",
			undefined,
		]);
	});

	it("is on the form itself, and is not there on a draft", async () => {
		const draft = await start();
		expect((await read(draft)).completion).toBeNull();
		at("2027-03-15T12:05:00Z");
		await save(draft);
		await complete(draft);
		const form = await read(draft);
		expect(form.completion).toEqual({ date: "2027-03-15", time: "09:05" });
		expect(form).not.toHaveProperty("completedAt");
		expect((await health()).warnings?.formId).toBe(draft);
	});
});

describe("the signed paper", () => {
	it("is marked as filed today, and the mark can be taken back", async () => {
		const id = await completed({});
		const { version } = await read(id);
		await archiveHealthForm(app.repos, context, { id, version, archived: true });
		expect((await read(id)).archivedOn).toBe("2027-03-15");
		const again = { id, version: version + 1, archived: false };
		await archiveHealthForm(app.repos, context, again);
		expect((await read(id)).archivedOn).toBeNull();
	});

	it("is not filed before the form is completed", async () => {
		const mark = { id: await start(), version: 1, archived: true };
		await expect(archiveHealthForm(app.repos, context, mark)).rejects.toThrow(
			"antes de arquivar",
		);
	});
});

describe("the patient of a form", () => {
	it("cannot be deleted, not even with only a draft", async () => {
		await start();
		expect(await getPatient(app.repos, context, { id: patientId })).toMatchObject({
			deletable: false,
		});
		await expect(deletePatient(app.repos, context, { id: patientId })).rejects.toThrow(
			"fichas de saúde",
		);
	});
});

describe("another clinic", () => {
	it("neither sees nor touches the forms", async () => {
		const id = await completed({ reason: "Revisão" });
		const draft = await start();
		const other = await app.seedClinic("outra", "user-2");
		expect(await getPatientHealth(app.repos, other, { patientId })).toEqual({
			forms: [],
			warnings: null,
		});
		await expect(startHealthForm(app.repos, other, { patientId })).rejects.toThrow(
			"Paciente não encontrado.",
		);
		const notFound = { code: "not_found" };
		await expect(getHealthForm(app.repos, other, { id })).rejects.toMatchObject(
			notFound,
		);
		await expect(
			saveHealthForm(app.repos, other, {
				id: draft,
				version: 1,
				date: "2027-03-15",
				answers: {},
				reviewedSections: [],
				respondent: {},
			}),
		).rejects.toMatchObject(notFound);
		await expect(
			completeHealthForm(app.repos, other, { id: draft, version: 1 }),
		).rejects.toMatchObject(notFound);
		await expect(
			discardHealthForm(app.repos, other, { id: draft }),
		).rejects.toMatchObject(notFound);
		await expect(
			archiveHealthForm(app.repos, other, { id, version: 3, archived: true }),
		).rejects.toMatchObject(notFound);
	});
});
