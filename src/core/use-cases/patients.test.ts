import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import {
	createPatient,
	getPatient,
	PATIENT_CHOICES_LIMIT,
	PATIENT_SEARCH_LIMIT,
	searchPatientChoices,
	searchPatients,
	updatePatient,
} from "./patients.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;

async function create(
	name: string,
	extra: Partial<Parameters<typeof createPatient>[2]> = {},
	as: ClinicContext = context,
): Promise<string> {
	const result = await createPatient(app.repos, as, { name, ...extra });
	if (result.status !== "created") throw new Error(`"${name}" was not created`);
	return result.id;
}

async function namesFor(query: string, as: ClinicContext = context) {
	const { patients } = await searchPatients(app.repos, as, { query });
	return patients.map((patient) => patient.name);
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

describe("createPatient and getPatient", () => {
	it("stores the record with normalized optional fields", async () => {
		const id = await create("  Paciente Teste ", {
			birthDate: "2020-05-17",
			guardianName: " Responsável Teste ",
			guardianPhone: "(11) 98765-4321",
			notes: "  Observação inventada. ",
		});
		expect(await getPatient(app.repos, context, { id })).toEqual({
			id,
			name: "Paciente Teste",
			birthDate: "2020-05-17",
			guardianName: "Responsável Teste",
			guardianPhone: "11987654321",
			notes: "Observação inventada.",
			active: true,
			version: 1,
			sex: null,
			cpf: null,
			address: null,
			addressNumber: null,
			district: null,
			city: null,
			zipCode: null,
			guardians: [
				{
					relationship: "unknown",
					name: "Responsável Teste",
					phone: "11987654321",
					profession: null,
					workplace: null,
					cpf: null,
					email: null,
					isContact: true,
				},
			],
			deletable: true,
			openFollowUps: 0,
		});
	});

	it("turns blank optional fields into null", async () => {
		const id = await create("Paciente Teste", {
			birthDate: "",
			guardianName: "  ",
			guardianPhone: "",
			notes: "",
		});
		expect(await getPatient(app.repos, context, { id })).toMatchObject({
			birthDate: null,
			guardianName: null,
			guardianPhone: null,
			notes: null,
		});
	});

	it("rejects an empty name, impossible or future birth dates and bad phones", async () => {
		const today = context.today;
		const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4, 8)}01`;
		for (const bad of [
			{ name: "  " },
			{ name: "Paciente Teste", birthDate: "2020-02-30" },
			{ name: "Paciente Teste", birthDate: "17/05/2020" },
			{ name: "Paciente Teste", birthDate: nextYear },
		]) {
			await expect(createPatient(app.repos, context, bad)).rejects.toThrow();
		}
		// The form checks it too, with words of its own; this is the server's refusal.
		await expect(
			createPatient(app.repos, context, {
				name: "Paciente Teste",
				guardianPhone: "98765",
			}),
		).rejects.toThrow("WhatsApp inválido: informe o DDD e o número.");
		expect(await namesFor("")).toEqual([]);
	});

	it("warns about a same-name patient and saves only after confirmation", async () => {
		const firstId = await create("João Teste");

		const warned = await createPatient(app.repos, context, { name: "joao  TESTE" });
		expect(warned).toMatchObject({
			status: "duplicate",
			matches: [{ id: firstId, name: "João Teste" }],
		});
		expect(await namesFor("")).toEqual(["João Teste"]);

		const confirmed = await createPatient(app.repos, context, {
			name: "joao  TESTE",
			allowDuplicate: true,
		});
		expect(confirmed.status).toBe("created");
		expect(await namesFor("")).toHaveLength(2);
	});

	it("does not warn about a same-name patient of another clinic", async () => {
		await create("Paciente Teste", {}, other);
		const result = await createPatient(app.repos, context, { name: "Paciente Teste" });
		expect(result.status).toBe("created");
	});
});

describe("searchPatients", () => {
	beforeEach(async () => {
		await create("Ângela Teste");
		await create("Joao Exemplo");
		await create("João Teste");
		await create("Maria da Conceição");
	});

	it("lists everyone by name when the query is empty", async () => {
		expect(await namesFor("")).toEqual([
			"Ângela Teste",
			"Joao Exemplo",
			"João Teste",
			"Maria da Conceição",
		]);
	});

	it("ignores case and accents on both sides", async () => {
		expect(await namesFor("joão")).toEqual(["Joao Exemplo", "João Teste"]);
		expect(await namesFor("JOAO")).toEqual(["Joao Exemplo", "João Teste"]);
		expect(await namesFor("angela")).toEqual(["Ângela Teste"]);
		expect(await namesFor("CONCEICAO")).toEqual(["Maria da Conceição"]);
		expect(await namesFor("  da   conceição ")).toEqual(["Maria da Conceição"]);
		expect(await namesFor("inexistente")).toEqual([]);
	});

	it("treats SQL wildcards as plain text", async () => {
		expect(await namesFor("jo_o")).toEqual([]);
		expect(await namesFor("j%o")).toEqual([]);
	});

	it("pages the list by name, each page after the last one", async () => {
		for (let index = 0; index < PATIENT_SEARCH_LIMIT + 5; index++) {
			await create(`Paciente Lote ${String(index).padStart(2, "0")}`);
		}
		const first = await searchPatients(app.repos, context, { query: "lote" });
		expect(first.patients).toHaveLength(PATIENT_SEARCH_LIMIT);
		expect(first.hasMore).toBe(true);
		expect(first.nextCursor).toBe(first.patients.at(-1)?.id);
		const second = await searchPatients(app.repos, context, {
			query: "lote",
			after: first.nextCursor,
		});
		expect(second.patients.map((patient) => patient.name)).toEqual([
			"Paciente Lote 50",
			"Paciente Lote 51",
			"Paciente Lote 52",
			"Paciente Lote 53",
			"Paciente Lote 54",
		]);
		expect(second).toMatchObject({ hasMore: false, nextCursor: null });
		const narrowed = await searchPatients(app.repos, context, { query: "lote 1" });
		expect(narrowed).toMatchObject({ hasMore: false, nextCursor: null });
	});

	it("pages homonyms by id, so none is skipped or repeated", async () => {
		const ids: string[] = [];
		for (let index = 0; index < PATIENT_SEARCH_LIMIT + 2; index++) {
			ids.push(await create("Paciente Homônimo", { allowDuplicate: true }));
		}
		const first = await searchPatients(app.repos, context, { query: "homonimo" });
		const second = await searchPatients(app.repos, context, {
			query: "homonimo",
			after: first.nextCursor,
		});
		const listed = [...first.patients, ...second.patients].map((patient) => patient.id);
		expect(listed).toEqual([...ids].sort());
	});

	it("refuses a page cursor of no patient of the clinic", async () => {
		const foreign = await create("Paciente De Outra", {}, other);
		await expect(
			searchPatients(app.repos, context, { query: "", after: foreign }),
		).rejects.toMatchObject({ code: "invalid" });
		await expect(
			searchPatients(app.repos, context, { query: "", after: 42 }),
		).rejects.toThrow("Página inválida.");
	});

	it("also finds a patient by the guardian's name, ignoring case and accents", async () => {
		const id = await create("Criança Teste", { guardianName: "Mãe Exemplar" });
		expect(await namesFor("MAE exemplar")).toEqual(["Criança Teste"]);
		await updatePatient(app.repos, context, {
			id,
			version: 1,
			name: "Criança Teste",
			guardians: [{ relationship: "father", name: "Pai Exemplar" }],
		});
		expect(await namesFor("mae")).toEqual([]);
		expect(await namesFor("pai exemplar")).toEqual(["Criança Teste"]);
	});

	it("finds a patient by the new name after an edit", async () => {
		const id = await create("Paciente Antigo");
		await updatePatient(app.repos, context, {
			id,
			version: 1,
			name: "Paciente Renomeado",
			guardians: [{ relationship: "mother", phone: "11 3456-7890" }],
		});
		expect(await namesFor("antigo")).toEqual([]);
		expect(await namesFor("renomeado")).toEqual(["Paciente Renomeado"]);
		expect(await getPatient(app.repos, context, { id })).toMatchObject({
			guardianPhone: "1134567890",
			birthDate: null,
		});
	});
});

describe("searchPatientChoices", () => {
	it("offers a few active patients by their name or their guardian's", async () => {
		for (let index = 0; index < PATIENT_CHOICES_LIMIT + 2; index++) {
			await create(`Paciente Escolha ${index}`);
		}
		const child = await create("Criança Teste", { guardianName: "Mãe Escolhida" });
		await app.repos.patients.update(context.clinic.id, child, { active: true }, 1);
		const many = await searchPatientChoices(app.repos, context, { query: "escolha" });
		expect(many).toHaveLength(PATIENT_CHOICES_LIMIT);
		const byGuardian = await searchPatientChoices(app.repos, context, {
			query: "mae escolhida",
		});
		expect(byGuardian.map((patient) => patient.name)).toEqual(["Criança Teste"]);
		const inactive = await create("Paciente Escolha Inativo");
		await app.repos.patients.update(context.clinic.id, inactive, { active: false }, 1);
		const names = (
			await searchPatientChoices(app.repos, context, { query: "inativo" })
		).map((patient) => patient.name);
		expect(names).toEqual([]);
		expect(await searchPatientChoices(app.repos, other, { query: "escolha" })).toEqual(
			[],
		);
	});
});

describe("tenant isolation", () => {
	it("does not let another clinic search, read or change a patient", async () => {
		const id = await create("Paciente Teste", { notes: "Nota original." });

		expect(await namesFor("", other)).toEqual([]);
		expect(await namesFor("paciente", other)).toEqual([]);
		await expect(getPatient(app.repos, other, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(
			updatePatient(app.repos, other, {
				id,
				version: 1,
				name: "Invadido",
				guardians: [],
			}),
		).rejects.toMatchObject({ code: "not_found" });
		// Even calling the repository directly with the wrong clinic changes nothing.
		await app.repos.patients.update(other.clinic.id, id, { name: "Invadido" }, 1);
		expect(await getPatient(app.repos, context, { id })).toMatchObject({
			name: "Paciente Teste",
			notes: "Nota original.",
		});
	});
});
